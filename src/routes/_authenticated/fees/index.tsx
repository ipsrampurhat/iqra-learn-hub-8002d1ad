import { pageHead } from "@/lib/seo";
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FilePlus2, Loader2, Receipt, Search, Plus } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/layout/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CollectPaymentDialog } from "@/components/fees/CollectPaymentDialog";
import { AddChargeDialog } from "@/components/fees/AddChargeDialog";
import { supabase } from "@/integrations/supabase/client";
import {
  classesQuery,
  invoicesForMonthQuery,
  lateFeesChargedQuery,
  paymentsQuery,
  settingsQuery,
  studentsQuery,
  type InvoiceRow,
} from "@/lib/queries";
import {
  STATUS_LABEL,
  invoiceFromStudent,
  invoiceStatus,
  lateFeeDue,
  monthKey,
  monthLabel,
  paidAgainst,
  recentMonths,
  todayIso,
} from "@/lib/fees";
import { downloadFile, inr, shortDate, toCsv } from "@/lib/format";
import { logActivity } from "@/lib/activity";
import { useAuth } from "@/lib/auth";
import { useAutoBills } from "@/lib/auto-bills";
import { monthlyTotal } from "@/lib/students";

export const Route = createFileRoute("/_authenticated/fees/")({
  head: () => pageHead("Fees and receipts", "Fees and receipts for IQRA Public Mission academic support centre."),
  component: FeesPage,
});

function FeesPage() {
  const { can } = useAuth();
  useAutoBills();
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(monthKey());
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [collectFor, setCollectFor] = useState<string | null>(null);
  const [chargeFor, setChargeFor] = useState<string | null>(null);

  const students = useQuery(studentsQuery());
  const classes = useQuery(classesQuery());
  const settings = useQuery(settingsQuery());
  const invoices = useQuery(invoicesForMonthQuery(month));
  const payments = useQuery(paymentsQuery());
  const lateCharged = useQuery(lateFeesChargedQuery());

  const active = useMemo(
    () => (students.data ?? []).filter((s) => s.status === "active"),
    [students.data],
  );

  const rows = useMemo(() => {
    const byStudent = new Map<string, InvoiceRow>();
    for (const inv of invoices.data ?? []) byStudent.set(inv.student_id, inv);
    const term = search.trim().toLowerCase();

    return active
      .map((s) => {
        const invoice = byStudent.get(s.id) ?? null;
        const paid = invoice ? paidAgainst(invoice.id, payments.data ?? []) : 0;
        const total = invoice ? Number(invoice.total_amount) : 0;
        const status = invoice ? invoiceStatus(invoice, paid) : "none";
        const fine = invoice
          ? lateFeeDue({
              dueDate: invoice.due_date,
              ratePerDay: Number(settings.data?.late_fee_per_day ?? 0),
              outstanding: total - paid,
              alreadyCharged: lateCharged.data?.[invoice.id] ?? 0,
              asOf: todayIso(),
            })
          : 0;
        return { student: s, invoice, paid, total, fine, due: Math.max(total - paid, 0) + fine, status };
      })
      .filter((r) => {
        if (filter === "unpaid" && !(r.status === "unpaid" || r.status === "part_paid")) return false;
        if (filter === "paid" && r.status !== "paid") return false;
        if (filter === "nobill" && r.status !== "none") return false;
        if (!term) return true;
        return [r.student.full_name, r.student.student_code, r.student.guardian_mobile]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(term));
      });
  }, [active, invoices.data, payments.data, lateCharged.data, settings.data, search, filter]);

  const totals = useMemo(() => {
    const billed = rows.reduce((s, r) => s + r.total + r.fine, 0);
    const collected = rows.reduce((s, r) => s + r.paid, 0);
    return { billed, collected, due: Math.max(billed - collected, 0), bills: rows.filter((r) => r.invoice).length };
  }, [rows]);

  const generate = useMutation({
    mutationFn: async () => {
      const existing = new Set((invoices.data ?? []).map((i) => i.student_id));
      const pending = active.filter(
        (s) => !existing.has(s.id) && monthlyTotal(s) + Number(s.discount) > 0,
      );
      if (pending.length === 0) throw new Error("Every active student with a monthly fee already has a bill for this month");
      const dueDay = settings.data?.fee_due_day ?? 10;
      const payload = pending.map((s) => invoiceFromStudent(s, month, dueDay));
      const { error } = await supabase.from("fee_invoices").insert(payload);
      if (error) throw error;
      await logActivity({
        action: "fee_bills_generated",
        entityType: "fee_invoice",
        entityLabel: `${pending.length} bills for ${monthLabel(month)}`,
      });
      return pending.length;
    },
    onSuccess: (count) => {
      void queryClient.invalidateQueries({ queryKey: ["fee_invoices"] });
      toast.success(`${count} monthly bills created for ${monthLabel(month)}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const selected = rows.find((r) => r.student.id === collectFor) ?? null;
  const className = (id: string | null) =>
    classes.data?.find((c) => c.id === id)?.name ?? "Unassigned";

  return (
    <AppShell>
      <PageHeader
        eyebrow="Operations"
        title="Fees & receipts"
        description="Monthly bills are created automatically. Record money received and print numbered receipts."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() =>
                downloadFile(
                  `fees-${month}.csv`,
                  toCsv(
                    rows.map((r) => ({
                      student_code: r.student.student_code,
                      full_name: r.student.full_name,
                      class: className(r.student.class_id),
                      month: monthLabel(month),
                      total: r.total,
                      paid: r.paid,
                      fine: r.fine,
                      due: r.due,
                      status: STATUS_LABEL[r.status] ?? "No bill",
                    })),
                    [
                      { key: "student_code", label: "Student ID" },
                      { key: "full_name", label: "Name" },
                      { key: "class", label: "Class" },
                      { key: "month", label: "Month" },
                      { key: "total", label: "Bill" },
                      { key: "paid", label: "Received" },
                      { key: "fine", label: "Late fine" },
                      { key: "due", label: "Due" },
                      { key: "status", label: "Status" },
                    ],
                  ),
                )
              }
            >
              <Download className="mr-2 size-4" /> Export
            </Button>
            {can("fees.manage") && (
              <Button onClick={() => generate.mutate()} disabled={generate.isPending}>
                {generate.isPending ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <FilePlus2 className="mr-2 size-4" />
                )}
                Create bills now
              </Button>
            )}
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Bills this month" value={String(totals.bills)} />
        <StatCard label="Billed" value={inr(totals.billed)} />
        <StatCard label="Received" value={inr(totals.collected)} tone="success" />
        <StatCard label="Still due" value={inr(totals.due)} tone="warning" />
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by student name, ID or mobile"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={month} onValueChange={setMonth}>
          <SelectTrigger className="sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {recentMonths().map((m) => (
              <SelectItem key={m} value={m}>
                {monthLabel(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="sm:w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All students</SelectItem>
            <SelectItem value="unpaid">Due</SelectItem>
            <SelectItem value="paid">Fully paid</SelectItem>
            <SelectItem value="nobill">No bill yet</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[54rem] text-sm">
          <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Student</th>
              <th className="px-4 py-2.5 font-medium">Class</th>
              <th className="px-4 py-2.5 font-medium">Bill</th>
              <th className="px-4 py-2.5 font-medium">Received</th>
              <th className="px-4 py-2.5 font-medium">Fine</th>
              <th className="px-4 py-2.5 font-medium">Due</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.student.id} className="hover:bg-muted/60">
                <td className="px-4 py-2.5">
                  <Link
                    to="/students/$studentId"
                    params={{ studentId: r.student.id }}
                    className="font-medium hover:underline"
                  >
                    {r.student.full_name}
                  </Link>
                  <p className="num text-xs text-muted-foreground">{r.student.student_code}</p>
                </td>
                <td className="px-4 py-2.5 text-muted-foreground">
                  {className(r.student.class_id)}
                </td>
                <td className="num px-4 py-2.5">{r.invoice ? inr(r.total) : "—"}</td>
                <td className="num px-4 py-2.5">{r.invoice ? inr(r.paid) : "—"}</td>
                <td className={`num px-4 py-2.5 ${r.fine > 0 ? "font-medium text-destructive" : "text-muted-foreground"}`}>
                  {r.invoice ? inr(r.fine) : "—"}
                </td>
                <td className="num px-4 py-2.5 font-medium">{r.invoice ? inr(r.due) : "—"}</td>
                <td className="px-4 py-2.5">
                  {r.status === "none" &&
                    (monthlyTotal(r.student) + Number(r.student.discount) > 0 ? (
                      <Badge variant="secondary">No bill</Badge>
                    ) : (
                      <Link to="/students/$studentId" params={{ studentId: r.student.id }}>
                        <Badge className="bg-warning text-warning-foreground">No fee set</Badge>
                      </Link>
                    ))}
                  {r.status === "unpaid" && (
                    <Badge className="bg-warning text-warning-foreground">Unpaid</Badge>
                  )}
                  {r.status === "part_paid" && <Badge variant="outline">Part paid</Badge>}
                  {r.status === "paid" && (
                    <Badge className="bg-success text-success-foreground">Paid</Badge>
                  )}
                </td>
                <td className="space-x-2 whitespace-nowrap px-4 py-2.5 text-right">
                  {can("fees.manage") && r.invoice && (
                    <Button size="sm" variant="ghost" onClick={() => setChargeFor(r.student.id)}>
                      <Plus className="mr-1 size-4" /> Charge
                    </Button>
                  )}
                  {can("fees.manage") && r.invoice && r.due > 0 && (
                    <Button size="sm" variant="outline" onClick={() => setCollectFor(r.student.id)}>
                      <Receipt className="mr-2 size-4" /> Collect
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                  {students.isPending ? "Loading…" : "No students match this view."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold">Latest receipts</h2>
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {(payments.data ?? []).slice(0, 10).map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
              <Link to="/fees/$paymentId" params={{ paymentId: p.id }} className="num text-primary hover:underline">
                {p.receipt_no}
              </Link>
              <span className="flex-1 truncate text-muted-foreground">
                {active.find((s) => s.id === p.student_id)?.full_name ??
                  students.data?.find((s) => s.id === p.student_id)?.full_name ??
                  "Student"}
              </span>
              <span className="text-xs text-muted-foreground">{shortDate(p.paid_on)}</span>
              <span className="num font-medium">{inr(p.amount)}</span>
              {p.is_cancelled && <Badge variant="secondary">Cancelled</Badge>}
            </li>
          ))}
          {(payments.data ?? []).length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-muted-foreground">
              No payments recorded yet.
            </li>
          )}
        </ul>
      </section>

      <AddChargeDialog
        open={!!chargeFor}
        onOpenChange={(open) => setChargeFor(open ? chargeFor : null)}
        invoice={rows.find((r) => r.student.id === chargeFor)?.invoice ?? null}
        student={rows.find((r) => r.student.id === chargeFor)?.student ?? null}
      />

      <CollectPaymentDialog
        open={!!collectFor}
        onOpenChange={(open) => setCollectFor(open ? collectFor : null)}
        student={
          selected
            ? {
                id: selected.student.id,
                full_name: selected.student.full_name,
                student_code: selected.student.student_code,
              }
            : null
        }
        invoice={selected?.invoice ?? null}
        alreadyPaid={selected?.paid ?? 0}
      />
    </AppShell>
  );
}
