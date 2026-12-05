import { AuthorisedSignature } from "@/components/print/AuthorisedSignature";
import { pageHead } from "@/lib/seo";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Banknote, ClockPlus, Printer } from "lucide-react";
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
import { supabase } from "@/integrations/supabase/client";
import { salariesQuery, overtimeQuery, teachersQuery, type SalaryRow } from "@/lib/queries";
import { monthKey, monthLabel, PAYMENT_MODES, modeLabel } from "@/lib/fees";
import { inr, shortDate } from "@/lib/format";
import { useAuth } from "@/lib/auth";
import { overtimeAmount, salaryNet } from "@/lib/payroll";

export const Route = createFileRoute("/_authenticated/salaries")({
  head: () =>
    pageHead(
      "Salaries and extra duty",
      "Salaries and extra duty for IQRA Public Mission academic support centre.",
    ),
  component: SalariesPage,
});
function SalariesPage() {
  const { can, profile } = useAuth();
  const allowed = can("salaries.manage");
  const qc = useQueryClient();
  const teachers = useQuery(teachersQuery());
  const salaries = useQuery({ ...salariesQuery(), enabled: allowed });
  const overtime = useQuery({ ...overtimeQuery(), enabled: allowed });
  const [month, setMonth] = useState(monthKey().slice(0, 7));
  const [payFor, setPayFor] = useState("");
  const [dutyFor, setDutyFor] = useState("");
  const [slip, setSlip] = useState<SalaryRow | null>(null);
  const [pay, setPay] = useState({
    base: "0",
    deductions: "0",
    mode: "cash",
    paid_on: new Date().toISOString().slice(0, 10),
    reference: "",
    remarks: "",
  });
  const [duty, setDuty] = useState({
    date: new Date().toISOString().slice(0, 10),
    units: "1",
    rate: "0",
    unit: "hours",
    note: "",
  });
  const roster = (teachers.data ?? []).filter(
    (t) =>
      t.status === "active" ||
      (salaries.data ?? []).some((s) => s.teacher_id === t.id && s.period_month === `${month}-01`),
  );
  const monthSalaries = (salaries.data ?? []).filter((s) => s.period_month === `${month}-01`);
  const extraFor = (id: string) =>
    (overtime.data ?? [])
      .filter((o) => o.teacher_id === id && o.work_date.startsWith(month))
      .reduce((s, o) => s + Number(o.amount), 0);
  const selected = roster.find((t) => t.id === payFor);
  const net = Math.max(Number(pay.base) + extraFor(payFor) - Number(pay.deductions), 0);
  const invalidate = () => {
    for (const key of ["salary_payments", "staff_overtime", "expenses"])
      void qc.invalidateQueries({ queryKey: [key] });
  };
  const recordSalary = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error("Choose a staff member");
      salaryNet(Number(pay.base), extraFor(payFor), Number(pay.deductions));
      const { data, error } = await supabase
        .from("salary_payments")
        .insert({
          slip_no: "",
          teacher_id: payFor,
          period_month: `${month}-01`,
          base_amount: Number(pay.base),
          deductions: Number(pay.deductions),
          mode: pay.mode,
          paid_on: pay.paid_on,
          reference: pay.reference || null,
          remarks: pay.remarks || null,
          paid_by_name: profile?.full_name ?? "Office",
        })
        .select("*")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      invalidate();
      setPayFor("");
      setSlip(data);
      toast.success("Salary paid and recorded as an expense");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const recordDuty = useMutation({
    mutationFn: async () => {
      const amount = overtimeAmount(Number(duty.units), Number(duty.rate));
      const { error } = await supabase
        .from("staff_overtime")
        .insert({
          teacher_id: dutyFor,
          work_date: duty.date,
          hours: Number(duty.units),
          rate: Number(duty.rate),
          amount,
          unit: duty.unit,
          note: duty.note || null,
        });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      setDutyFor("");
      toast.success("Extra duty saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  if (!allowed)
    return (
      <AppShell>
        <PageHeader
          title="Salaries"
          description="Salary records are available only to finance staff."
        />
      </AppShell>
    );
  return (
    <AppShell>
      <PageHeader
        eyebrow="Staff accounts"
        title="Salaries & extra duty"
        actions={
          <Input
            aria-label="Salary month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-44"
          />
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Paid this month"
          value={inr(monthSalaries.reduce((s, p) => s + Number(p.net_amount), 0))}
        />
        <StatCard label="Staff paid" value={monthSalaries.length} />
        <StatCard
          label="Pending salaries"
          value={roster.filter((t) => !monthSalaries.some((p) => p.teacher_id === t.id)).length}
          tone="warning"
        />
      </div>
      <div className="overflow-x-auto border border-border rounded-lg">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-muted text-left">
            <tr>
              {["Staff", "Base salary", "Extra duty", "Status", ""].map((h, i) => (
                <th key={i} className="px-4 py-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {roster.map((t) => {
              const paid = monthSalaries.find((p) => p.teacher_id === t.id);
              return (
                <tr key={t.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">{t.full_name}</p>
                    <p className="text-xs text-muted-foreground">{t.teacher_code}</p>
                  </td>
                  <td className="px-4">{inr(paid?.base_amount ?? t.monthly_salary)}</td>
                  <td className="px-4">{inr(paid?.overtime_amount ?? extraFor(t.id))}</td>
                  <td className="px-4">{paid ? `Paid ${shortDate(paid.paid_on)}` : "Pending"}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {paid ? (
                        <Button variant="outline" size="sm" onClick={() => setSlip(paid)}>
                          <Printer className="mr-2 size-4" />
                          Slip
                        </Button>
                      ) : (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setDutyFor(t.id);
                              setDuty({ ...duty, date: `${month}-01` });
                            }}
                          >
                            <ClockPlus className="mr-2 size-4" />
                            Extra duty
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => {
                              setPayFor(t.id);
                              setPay({ ...pay, base: String(t.monthly_salary), deductions: "0" });
                            }}
                          >
                            <Banknote className="mr-2 size-4" />
                            Pay
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!roster.length && (
              <tr>
                <td colSpan={5} className="p-10 text-center text-muted-foreground">
                  No staff records yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <section className="mt-6">
        <h2 className="mb-3 font-semibold">Extra duty · {monthLabel(`${month}-01`)}</h2>
        <div className="divide-y divide-border border-y border-border">
          {(overtime.data ?? [])
            .filter((o) => o.work_date.startsWith(month))
            .map((o) => (
              <div className="flex flex-wrap justify-between gap-2 py-3 text-sm" key={o.id}>
                <span>
                  {teachers.data?.find((t) => t.id === o.teacher_id)?.full_name} ·{" "}
                  {shortDate(o.work_date)} · {o.hours} {o.unit} × {inr(o.rate)}
                  {o.note ? ` · ${o.note}` : ""}
                </span>
                <strong>{inr(o.amount)}</strong>
              </div>
            ))}
        </div>
      </section>
      <Dialog open={!!payFor} onOpenChange={(o) => !o && setPayFor("")}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pay {selected?.full_name}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{monthLabel(`${month}-01`)}</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Base salary" id="salary-base">
              <Input
                id="salary-base"
                type="number"
                min="0"
                value={pay.base}
                onChange={(e) => setPay({ ...pay, base: e.target.value })}
              />
            </Field>
            <Field label="Deductions" id="salary-deductions">
              <Input
                id="salary-deductions"
                type="number"
                min="0"
                value={pay.deductions}
                onChange={(e) => setPay({ ...pay, deductions: e.target.value })}
              />
            </Field>
            <Field label="Paid on" id="salary-date">
              <Input
                id="salary-date"
                type="date"
                value={pay.paid_on}
                onChange={(e) => setPay({ ...pay, paid_on: e.target.value })}
              />
            </Field>
            <div>
              <Label>Payment mode</Label>
              <Select value={pay.mode} onValueChange={(mode) => setPay({ ...pay, mode })}>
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
            <Field label="Reference" id="salary-reference">
              <Input
                id="salary-reference"
                value={pay.reference}
                onChange={(e) => setPay({ ...pay, reference: e.target.value })}
              />
            </Field>
            <Field label="Remarks" id="salary-remarks">
              <Input
                id="salary-remarks"
                value={pay.remarks}
                onChange={(e) => setPay({ ...pay, remarks: e.target.value })}
              />
            </Field>
          </div>
          <p className="text-sm">
            Extra duty: {inr(extraFor(payFor))} · <strong>Net payment: {inr(net)}</strong>
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayFor("")}>
              Cancel
            </Button>
            <Button disabled={recordSalary.isPending} onClick={() => recordSalary.mutate()}>
              Record payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!dutyFor} onOpenChange={(o) => !o && setDutyFor("")}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record extra duty</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Work date" id="duty-date">
              <Input
                id="duty-date"
                type="date"
                value={duty.date}
                onChange={(e) => setDuty({ ...duty, date: e.target.value })}
              />
            </Field>
            <div>
              <Label>Unit</Label>
              <Select value={duty.unit} onValueChange={(unit) => setDuty({ ...duty, unit })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hours">Hours</SelectItem>
                  <SelectItem value="days">Days</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Field label="Units worked" id="duty-units">
              <Input
                id="duty-units"
                type="number"
                min="0"
                step="0.25"
                value={duty.units}
                onChange={(e) => setDuty({ ...duty, units: e.target.value })}
              />
            </Field>
            <Field label="Rate per unit" id="duty-rate">
              <Input
                id="duty-rate"
                type="number"
                min="0"
                value={duty.rate}
                onChange={(e) => setDuty({ ...duty, rate: e.target.value })}
              />
            </Field>
            <Field label="Note" id="duty-note">
              <Input
                id="duty-note"
                value={duty.note}
                onChange={(e) => setDuty({ ...duty, note: e.target.value })}
              />
            </Field>
          </div>
          <p className="font-semibold">Amount: {inr(Number(duty.units) * Number(duty.rate))}</p>
          <DialogFooter>
            <Button onClick={() => recordDuty.mutate()} disabled={recordDuty.isPending}>
              Save extra duty
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!slip} onOpenChange={(o) => !o && setSlip(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Salary slip</DialogTitle>
          </DialogHeader>
          {slip && (
            <div id="print-surface" className="bg-card p-5">
              <Letterhead title="Salary payment slip" />
              <div className="mt-4 flex justify-between text-sm">
                <strong>{slip.slip_no}</strong>
                <span>{shortDate(slip.paid_on)}</span>
              </div>
              <p className="mt-4 font-semibold">
                {teachers.data?.find((t) => t.id === slip.teacher_id)?.full_name}
              </p>
              <p className="text-sm text-muted-foreground">{monthLabel(slip.period_month)}</p>
              <dl className="my-5 divide-y divide-border">
                {[
                  ["Base salary", slip.base_amount],
                  ["Extra duty", slip.overtime_amount],
                  ["Deductions", -slip.deductions],
                  ["Net paid", slip.net_amount],
                ].map(([k, v]) => (
                  <div className="flex justify-between py-2 text-sm" key={String(k)}>
                    <dt>{k}</dt>
                    <dd className="font-semibold">{inr(Number(v))}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-sm">
                {modeLabel(slip.mode)}
                {slip.reference ? ` · ${slip.reference}` : ""} · Paid by {slip.paid_by_name}
              </p>
              {slip.remarks && <p className="mt-2 text-sm">{slip.remarks}</p>}
              <div className="mt-8 flex items-end justify-between text-sm">
                <span>Staff signature</span>
                <AuthorisedSignature />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => window.print()}>
              <Printer className="mr-2 size-4" />
              Print slip
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
