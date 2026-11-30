import { pageHead } from "@/lib/seo";
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Plus, Printer, UserPlus } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FillLine, Letterhead } from "@/components/print/Letterhead";
import { supabase } from "@/integrations/supabase/client";
import { classesQuery, enquiriesQuery } from "@/lib/queries";
import { shortDate } from "@/lib/format";
import { logActivity } from "@/lib/activity";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/enquiries")({
  head: () => pageHead("Student enquiries", "Student enquiries for IQRA Public Mission academic support centre."),
  component: EnquiriesPage,
});

const STATUSES = [
  { value: "new", label: "New" },
  { value: "follow_up", label: "Follow up" },
  { value: "admitted", label: "Admitted" },
  { value: "not_interested", label: "Not interested" },
] as const;

const BLANK = {
  child_name: "",
  guardian_name: "",
  mobile: "",
  class_wanted_id: "",
  current_school: "",
  address: "",
  source: "",
  follow_up_date: "",
  notes: "",
};

function EnquiriesPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const enquiries = useQuery(enquiriesQuery());
  const classes = useQuery(classesQuery());
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [filter, setFilter] = useState("open");

  const className = (id: string | null) => classes.data?.find((c) => c.id === id)?.name ?? "—";
  const rows = useMemo(
    () =>
      (enquiries.data ?? []).filter((e) =>
        filter === "all" ? true : filter === "open" ? e.status === "new" || e.status === "follow_up" : e.status === filter,
      ),
    [enquiries.data, filter],
  );

  const add = useMutation({
    mutationFn: async () => {
      if (!form.child_name.trim()) throw new Error("Enter the child's name");
      const { error } = await supabase.from("enquiries").insert({
        child_name: form.child_name.trim(),
        guardian_name: form.guardian_name.trim() || null,
        mobile: form.mobile.trim() || null,
        class_wanted_id: form.class_wanted_id || null,
        current_school: form.current_school.trim() || null,
        address: form.address.trim() || null,
        source: form.source.trim() || null,
        follow_up_date: form.follow_up_date || null,
        notes: form.notes.trim() || null,
        status: form.follow_up_date ? "follow_up" : "new",
      });
      if (error) throw error;
      await logActivity({ action: "enquiry_created", entityType: "enquiry", entityLabel: form.child_name });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["enquiries"] });
      setOpen(false);
      setForm(BLANK);
      toast.success("Enquiry saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("enquiries").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["enquiries"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  if (!can("enquiries.manage")) {
    return (
      <AppShell>
        <PageHeader title="Enquiries" description="Only office staff can see enquiries." />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Admissions"
        title="Student enquiries"
        description="Families who asked about admission. Turn an enquiry into an admission in one click."
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="mr-2 size-4" /> Print blank form
            </Button>
            <Button onClick={() => setOpen(true)}>
              <Plus className="mr-2 size-4" /> New enquiry
            </Button>
          </>
        }
      />

      <div className="mb-4 max-w-xs">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger aria-label="Show">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Open (new & follow up)</SelectItem>
            <SelectItem value="all">All enquiries</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[52rem] text-sm">
          <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Child</th>
              <th className="px-4 py-2.5 font-medium">Guardian · Mobile</th>
              <th className="px-4 py-2.5 font-medium">Class wanted</th>
              <th className="px-4 py-2.5 font-medium">Follow up</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2.5">
                  <p className="font-medium">{e.child_name}</p>
                  <p className="text-xs text-muted-foreground">
                    Asked {shortDate(e.created_at)}
                    {e.current_school ? ` · ${e.current_school}` : ""}
                  </p>
                  {e.notes && <p className="text-xs text-muted-foreground">{e.notes}</p>}
                </td>
                <td className="px-4 py-2.5">
                  {e.guardian_name ?? "—"}
                  <p className="num text-xs text-muted-foreground">{e.mobile ?? "—"}</p>
                </td>
                <td className="px-4 py-2.5">{className(e.class_wanted_id)}</td>
                <td className="px-4 py-2.5">{e.follow_up_date ? shortDate(e.follow_up_date) : "—"}</td>
                <td className="px-4 py-2.5">
                  {e.status === "admitted" ? (
                    <Badge className="bg-success text-success-foreground">Admitted</Badge>
                  ) : (
                    <Select
                      value={e.status}
                      onValueChange={(status) => setStatus.mutate({ id: e.id, status })}
                    >
                      <SelectTrigger className="h-8 w-36" aria-label={`Status for ${e.child_name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUSES.filter((s) => s.value !== "admitted").map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </td>
                <td className="px-4 py-2.5 text-right">
                  {e.status === "admitted" && e.student_id ? (
                    <Button asChild size="sm" variant="ghost">
                      <Link to="/students/$studentId" params={{ studentId: e.student_id }}>
                        View student
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild size="sm" variant="outline">
                      <Link to="/students/new" search={{ enquiry: e.id }}>
                        <UserPlus className="mr-2 size-4" /> Admit
                      </Link>
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                  {enquiries.isPending ? "Loading…" : "No enquiries in this view."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New enquiry</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Child's name *" id="enq_child">
              <Input id="enq_child" value={form.child_name} onChange={(e) => setForm({ ...form, child_name: e.target.value })} />
            </Field>
            <Field label="Guardian's name" id="enq_guardian">
              <Input id="enq_guardian" value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} />
            </Field>
            <Field label="Mobile" id="enq_mobile">
              <Input id="enq_mobile" inputMode="tel" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
            </Field>
            <div className="space-y-1.5">
              <Label>Class wanted</Label>
              <Select value={form.class_wanted_id} onValueChange={(v) => setForm({ ...form, class_wanted_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose class" />
                </SelectTrigger>
                <SelectContent>
                  {(classes.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Field label="Current school" id="enq_school">
              <Input id="enq_school" value={form.current_school} onChange={(e) => setForm({ ...form, current_school: e.target.value })} />
            </Field>
            <Field label="Follow-up date" id="enq_follow">
              <Input id="enq_follow" type="date" value={form.follow_up_date} onChange={(e) => setForm({ ...form, follow_up_date: e.target.value })} />
            </Field>
            <Field label="How did they hear about us?" id="enq_source">
              <Input id="enq_source" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
            </Field>
            <Field label="Address" id="enq_address">
              <Input id="enq_address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </Field>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="enq_notes">Notes</Label>
              <Textarea id="enq_notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => add.mutate()} disabled={add.isPending}>
              {add.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Save enquiry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div id="print-surface" className="hidden bg-card p-8 text-foreground print:block">
        <Letterhead title="Student enquiry form" />
        <div className="mt-6 space-y-4">
          <FillLine label="Date:" />
          <FillLine label="Student's name:" />
          <FillLine label="Date of birth:" />
          <FillLine label="Class seeking admission:" />
          <FillLine label="Present school & class:" />
          <FillLine label="Father's name:" />
          <FillLine label="Mother's name:" />
          <FillLine label="Guardian's name & relation:" />
          <FillLine label="Mobile:" />
          <FillLine label="WhatsApp:" />
          <FillLine label="Address:" />
          <FillLine label="" />
          <FillLine label="Hostel needed? (Yes / No):" />
          <FillLine label="Transport needed? (Yes / No):" />
          <FillLine label="How did you hear about us?" />
          <FillLine label="Remarks:" />
        </div>
        <div className="mt-16 grid grid-cols-2 gap-10 text-sm">
          <div className="border-t border-foreground pt-1">Guardian's signature</div>
          <div className="border-t border-foreground pt-1 text-right">Office use</div>
        </div>
      </div>
    </AppShell>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
