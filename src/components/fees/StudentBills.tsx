import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import {
  lateFeesChargedQuery,
  paymentsQuery,
  settingsQuery,
  studentInvoicesQuery,
} from "@/lib/queries";
import { STATUS_LABEL, invoiceStatus, lateFeeDue, monthLabel, paidAgainst, todayIso } from "@/lib/fees";
import { inr, shortDate } from "@/lib/format";

/** One student's monthly bills with money received, late fine so far and what is still due. */
export function StudentBills({ studentId }: { studentId: string }) {
  const invoices = useQuery(studentInvoicesQuery(studentId));
  const payments = useQuery(paymentsQuery(studentId));
  const settings = useQuery(settingsQuery());
  const lateCharged = useQuery(lateFeesChargedQuery());

  const rows = (invoices.data ?? []).slice(0, 12).map((inv) => {
    const paid = paidAgainst(inv.id, payments.data ?? []);
    const total = Number(inv.total_amount);
    const fine = lateFeeDue({
      dueDate: inv.due_date,
      ratePerDay: Number(settings.data?.late_fee_per_day ?? 0),
      outstanding: total - paid,
      alreadyCharged: lateCharged.data?.[inv.id] ?? 0,
      asOf: todayIso(),
    });
    return { inv, paid, total, fine, due: Math.max(total - paid, 0) + fine, status: invoiceStatus(inv, paid) };
  });
  const totalDue = rows.reduce((s, r) => s + r.due, 0);

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full min-w-[30rem] text-sm">
        <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-4 py-2 font-medium">Month</th>
            <th className="px-4 py-2 text-right font-medium">Bill</th>
            <th className="px-4 py-2 text-right font-medium">Received</th>
            <th className="px-4 py-2 text-right font-medium">Fine</th>
            <th className="px-4 py-2 text-right font-medium">Due</th>
            <th className="px-4 py-2 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.inv.id}>
              <td className="px-4 py-2">
                {monthLabel(r.inv.period_month)}
                <span className="block text-xs text-muted-foreground">
                  Due by {shortDate(r.inv.due_date)}
                </span>
              </td>
              <td className="num px-4 py-2 text-right">{inr(r.total)}</td>
              <td className="num px-4 py-2 text-right">{inr(r.paid)}</td>
              <td className={`num px-4 py-2 text-right ${r.fine > 0 ? "text-destructive" : "text-muted-foreground"}`}>
                {inr(r.fine)}
              </td>
              <td className="num px-4 py-2 text-right font-medium">{inr(r.due)}</td>
              <td className="px-4 py-2">
                <Badge variant={r.status === "paid" ? "default" : "outline"}>
                  {STATUS_LABEL[r.status] ?? r.status}
                </Badge>
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                {invoices.isPending ? "Loading…" : "No bills raised yet."}
              </td>
            </tr>
          )}
        </tbody>
        {rows.length > 0 && (
          <tfoot>
            <tr className="border-t border-border font-semibold">
              <td colSpan={4} className="px-4 py-2">
                Total due
              </td>
              <td className="num px-4 py-2 text-right">{inr(totalDue)}</td>
              <td />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
