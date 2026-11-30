import { pageHead } from "@/lib/seo";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Download, Printer } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/layout/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Letterhead } from "@/components/print/Letterhead";
import { expensesQuery, expenseCategoriesQuery } from "@/lib/queries";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { monthKey, monthLabel, PAYMENT_MODES, modeLabel } from "@/lib/fees";
import { inr, shortDate, toCsv, downloadFile } from "@/lib/format";
export const Route = createFileRoute("/_authenticated/expenses")({
  head: () => pageHead("Expenses", "Expenses for IQRA Public Mission academic support centre."),
  component: ExpensesPage,
});
function ExpensesPage() {
  const { can, profile } = useAuth();
  const allowed = can("expenses.manage");
  const qc = useQueryClient();
  const expenses = useQuery({ ...expensesQuery(), enabled: allowed });
  const categories = useQuery({ ...expenseCategoriesQuery(), enabled: allowed });
  const [month, setMonth] = useState(monthKey().slice(0, 7));
  const [category, setCategory] = useState("all");
  const [open, setOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [form, setForm] = useState({
    category_id: "",
    amount: "",
    spent_on: new Date().toISOString().slice(0, 10),
    paid_to: "",
    mode: "cash",
    note: "",
  });
  const name = (id: string) => categories.data?.find((c) => c.id === id)?.name ?? "—";
  const rows = (expenses.data ?? []).filter(
    (e) => e.spent_on.startsWith(month) && (category === "all" || e.category_id === category),
  );
  const save = useMutation({
    mutationFn: async () => {
      if (!form.category_id || !Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0)
        throw new Error("Choose a category and enter a positive amount");
      const { error } = await supabase
        .from("expenses")
        .insert({
          ...form,
          amount: Number(form.amount),
          paid_to: form.paid_to || null,
          note: form.note || null,
          created_by_name: profile?.full_name ?? "Office",
        });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["expenses"] });
      setOpen(false);
      setForm({ ...form, amount: "", paid_to: "", note: "" });
      toast.success("Expense saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const addCat = useMutation({
    mutationFn: async () => {
      if (!newCat.trim()) throw new Error("Enter the category name");
      const { error } = await supabase
        .from("expense_categories")
        .insert({ name: newCat.trim(), sort_order: categories.data?.length ?? 0 });
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["expense_categories"] });
      setCatOpen(false);
      setNewCat("");
      toast.success("Category added");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const exportCsv = () =>
    downloadFile(
      `expenses-${month}.csv`,
      toCsv(
        rows.map((e) => ({
          date: e.spent_on,
          category: name(e.category_id),
          amount: e.amount,
          paid_to: e.paid_to ?? "",
          mode: modeLabel(e.mode),
          note: e.note ?? "",
        })),
        [
          { key: "date", label: "Date" },
          { key: "category", label: "Category" },
          { key: "amount", label: "Amount (INR)" },
          { key: "paid_to", label: "Paid to" },
          { key: "mode", label: "Mode" },
          { key: "note", label: "Note" },
        ],
      ),
    );
  if (!allowed)
    return (
      <AppShell>
        <PageHeader
          title="Expenses"
          description="Expense records are available only to finance staff."
        />
      </AppShell>
    );
  return (
    <AppShell>
      <PageHeader
        eyebrow="Finance"
        title="Expenses"
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="mr-2 size-4" />
              Download
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="mr-2 size-4" />
              Print
            </Button>
            <Button onClick={() => setOpen(true)}>
              <Plus className="mr-2 size-4" />
              Add expense
            </Button>
          </>
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Total expenses"
          value={inr(rows.reduce((s, e) => s + Number(e.amount), 0))}
        />
        <StatCard label="Payments" value={rows.length} />
        <StatCard
          label="Salary expenses"
          value={inr(
            rows.filter((e) => e.salary_payment_id).reduce((s, e) => s + Number(e.amount), 0),
          )}
        />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          aria-label="Expense month"
          type="month"
          className="w-44"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-48" aria-label="Expense category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {(categories.data ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="ghost" onClick={() => setCatOpen(true)}>
          <Plus className="mr-2 size-4" />
          Category
        </Button>
      </div>
      <div id="print-surface" className="overflow-x-auto rounded-lg border border-border">
        <div className="hidden p-5 print:block">
          <Letterhead title={`Expenses — ${monthLabel(`${month}-01`)}`} />
        </div>
        <table className="w-full min-w-[38rem] print:min-w-0 print:text-xs text-sm">
          <thead className="bg-muted text-left">
            <tr>
              {["Date", "Category", "Paid to", "Mode", "Note", "Amount"].map((h) => (
                <th key={h} className="p-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="p-3">{shortDate(e.spent_on)}</td>
                <td className="p-3">{name(e.category_id)}</td>
                <td className="p-3">{e.paid_to ?? "—"}</td>
                <td className="p-3">{modeLabel(e.mode)}</td>
                <td className="p-3 text-muted-foreground">
                  {e.note ?? "—"}
                  {e.salary_payment_id ? " · Salary slip" : ""}
                </td>
                <td className="p-3 font-semibold">{inr(e.amount)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={6} className="p-10 text-center text-muted-foreground">
                  No expenses for this month.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-border">
              <td colSpan={5} className="p-3 font-semibold">
                Total
              </td>
              <td className="p-3 font-semibold">
                {inr(rows.reduce((s, e) => s + Number(e.amount), 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add expense</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Category</Label>
              <Select
                value={form.category_id}
                onValueChange={(category_id) => setForm({ ...form, category_id })}
              >
                <SelectTrigger aria-label="Category">
                  <SelectValue placeholder="Choose category" />
                </SelectTrigger>
                <SelectContent>
                  {(categories.data ?? [])
                    .filter((c) => c.is_active)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            {(
              [
                { key: "amount", label: "Amount", type: "number" },
                { key: "spent_on", label: "Spent on", type: "date" },
                { key: "paid_to", label: "Paid to", type: "text" },
                { key: "note", label: "Note", type: "text" },
              ] as const
            ).map((f) => (
              <div className="space-y-1.5" key={f.key}>
                <Label htmlFor={`expense-${f.key}`}>{f.label}</Label>
                <Input
                  id={`expense-${f.key}`}
                  type={f.type}
                  value={form[f.key]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                />
              </div>
            ))}
            <div>
              <Label>Mode</Label>
              <Select value={form.mode} onValueChange={(mode) => setForm({ ...form, mode })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_MODES.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              Save expense
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={catOpen} onOpenChange={setCatOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add expense category</DialogTitle>
          </DialogHeader>
          <Label htmlFor="new-category">Category name</Label>
          <Input id="new-category" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
          <DialogFooter>
            <Button onClick={() => addCat.mutate()} disabled={addCat.isPending}>
              Add category
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
