import { pageHead } from "@/lib/seo";
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Printer, Search } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/layout/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Letterhead } from "@/components/print/Letterhead";
import {
  allInvoicesQuery,
  allPaymentsLiteQuery,
  classesQuery,
  lateFeesChargedQuery,
  settingsQuery,
  studentsQuery,
} from "@/lib/queries";
import { lateFeeDue, monthKey, monthLabel, recentMonths, todayIso } from "@/lib/fees";
import { downloadFile, inr, shortDate, toCsv } from "@/lib/format";
import { buildDueList } from "@/lib/dues";
import { ensureMonthlyBills, useAutoBills } from "@/lib/auto-bills";
import { monthlyTotal } from "@/lib/students";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/fees/dues")({
  head: () =>
    pageHead("Fee due list", "Fee due list for IQRA Public Mission academic support centre."),
  component: DueListPage,
});

function DueListPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  useAutoBills();
  const [classId, setClassId] = useState("all");
  const [month, setMonth] = useState("all");
  const [term, setTerm] = useState("");

  const students = useQuery(studentsQuery());
  const classes = useQuery(classesQuery());
  const invoices = useQuery(allInvoicesQuery());
  const payments = useQuery(allPaymentsLiteQuery());
  const settings = useQuery(settingsQuery());
  const lateCharged = useQuery(lateFeesChargedQuery());

  const className = (id: string | null) =>
    classes.data?.find((c) => c.id === id)?.name ?? "Unassigned";

  const rows = useMemo(() => {
    const list = buildDueList(
      invoices.data ?? [],
      (payments.data ?? []).map((p) => ({ invoice_id: p.invoice_id, amount: Number(p.amount) })),
      month === "all" ? null : month,
      (inv, owed) =>
        lateFeeDue({
          dueDate: inv.due_date ?? null,
          ratePerDay: Number(settings.data?.late_fee_per_day ?? 0),
          outstanding: owed,
          alreadyCharged: lateCharged.data?.[inv.id] ?? 0,
          asOf: todayIso(),
        }),
    );
    const byId = new Map((students.data ?? []).map((s) => [s.id, s]));
    const q = term.trim().toLowerCase();
    return list
      .flatMap((d) => {
        const student = byId.get(d.studentId);
        return student ? [{ ...d, student }] : [];
      })
      .filter((d) => classId === "all" || d.student.class_id === classId)
      .filter(
        (d) =>
          !q ||
          [d.student.full_name, d.student.student_code, d.student.guardian_mobile]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q)),
      )
      .sort((a, b) => b.due - a.due);
  }, [invoices.data, payments.data, students.data, settings.data, lateCharged.data, month, classId, term]);

  const totalDue = rows.reduce((s, r) => s + r.due, 0);

  const checkMonth = month === "all" ? monthKey() : month;
  const unbilled = useMemo(() => {
    const billed = new Set(
      (invoices.data ?? []).filter((i) => i.period_month === checkMonth).map((i) => i.student_id),
    );
    return (students.data ?? []).filter(
      (s) =>
        s.status === "active" &&
        !billed.has(s.id) &&
        s.admission_date.slice(0, 7) <= checkMonth.slice(0, 7),
    );
  }, [invoices.data, students.data, checkMonth]);
  const noFee = unbilled.filter((s) => monthlyTotal(s) + Number(s.discount) <= 0);
  const canBill = unbilled.length - noFee.length;

  const createBills = useMutation({
    mutationFn: ensureMonthlyBills,
    onSuccess: (made) => {
      void queryClient.invalidateQueries({ queryKey: ["fee_invoices"] });
      toast.success(made > 0 ? `${made} bills created` : "No bills were missing");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const exportCsv = () =>
    downloadFile(
      `due-list-${month === "all" ? "all-months" : month.slice(0, 7)}.csv`,
      toCsv(
        rows.map((r) => ({
          student_code: r.student.student_code,
          full_name: r.student.full_name,
          class: className(r.student.class_id),
          guardian: r.student.guardian_name ?? r.student.father_name ?? "",
          mobile: r.student.guardian_mobile ?? "",
          months: r.months.map((m) => monthLabel(m)).join("; "),
          due: r.due,
        })),
        [
          { key: "student_code", label: "Student ID" },
          { key: "full_name", label: "Name" },
          { key: "class", label: "Class" },
          { key: "guardian", label: "Guardian" },
          { key: "mobile", label: "Mobile" },
          { key: "months", label: "Months due" },
          { key: "due", label: "Amount due" },
        ],
      ),
    );

  return (
    <AppShell>
      <PageHeader
        eyebrow="Fees"
        title="Due list"
        description="Every student who still owes fees, with the months unpaid."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="mr-2 size-4" /> Download
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="mr-2 size-4" /> Print
            </Button>
          </>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label="Students with dues" value={String(rows.length)} />
        <StatCard label="Total due" value={inr(totalDue)} />
        <StatCard
          label="Months covered"
          value={month === "all" ? "All months" : monthLabel(month)}
        />
      </div>

      {!invoices.isPending && unbilled.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm print:hidden">
          <p className="min-w-0 flex-1">
            <span className="font-semibold">Bill not created</span> for {unbilled.length}{" "}
            {unbilled.length === 1 ? "student" : "students"} in {monthLabel(checkMonth)}, so they
            cannot appear in this list.
            {noFee.length > 0 &&
              ` ${noFee.length} of them have no monthly fee set — open the student and enter the fee: ${noFee
                .slice(0, 5)
                .map((s) => s.full_name)
                .join(", ")}${noFee.length > 5 ? "…" : ""}.`}
          </p>
          {can("fees.manage") && canBill > 0 && (
            <Button size="sm" onClick={() => createBills.mutate()} disabled={createBills.isPending}>
              Create missing bills
            </Button>
          )}
        </div>
      )}

      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search name, ID or mobile"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </div>
        <Select value={classId} onValueChange={setClassId}>
          <SelectTrigger aria-label="Class">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {(classes.data ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={month} onValueChange={setMonth}>
          <SelectTrigger aria-label="Month">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All months</SelectItem>
            {recentMonths(18).map((m) => (
              <SelectItem key={m} value={m}>
                {monthLabel(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div id="print-surface" className="overflow-x-auto rounded-lg border border-border bg-card">
        <div className="hidden p-4 print:block">
          <Letterhead title="Fee due list" />
          <p className="mt-2 text-center text-xs">
            {classId === "all" ? "All classes" : className(classId)} ·{" "}
            {month === "all" ? "All months" : monthLabel(month)} · Printed {shortDate(new Date())}
          </p>
        </div>
        <table className="w-full min-w-[46rem] print:min-w-0 print:text-xs text-sm">
          <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">#</th>
              <th className="px-4 py-2.5 font-medium">Student</th>
              <th className="px-4 py-2.5 font-medium">Class</th>
              <th className="px-4 py-2.5 font-medium">Guardian · Mobile</th>
              <th className="px-4 py-2.5 font-medium">Months due</th>
              <th className="px-4 py-2.5 text-right font-medium">Amount due (incl. late fee)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r, i) => (
              <tr key={r.studentId}>
                <td className="num px-4 py-2 text-muted-foreground">{i + 1}</td>
                <td className="px-4 py-2">
                  <Link
                    to="/students/$studentId"
                    params={{ studentId: r.studentId }}
                    className="font-medium hover:underline"
                  >
                    {r.student.full_name}
                  </Link>
                  <p className="num text-xs text-muted-foreground">{r.student.student_code}</p>
                </td>
                <td className="px-4 py-2">{className(r.student.class_id)}</td>
                <td className="px-4 py-2">
                  {r.student.guardian_name ?? r.student.father_name ?? "—"}
                  <p className="num text-xs text-muted-foreground">
                    {r.student.guardian_mobile ?? "—"}
                  </p>
                </td>
                <td className="px-4 py-2 text-xs">
                  {r.months.map((m) => monthLabel(m)).join(", ")}
                </td>
                <td className="num px-4 py-2 text-right font-semibold">{inr(r.due)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                  {invoices.isPending ? "Loading…" : "No dues — every bill in this view is paid."}
                </td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="border-t border-border font-semibold">
                <td colSpan={5} className="px-4 py-2.5">
                  Total
                </td>
                <td className="num px-4 py-2.5 text-right">{inr(totalDue)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </AppShell>
  );
}
