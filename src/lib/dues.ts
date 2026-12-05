export type DueInvoice = { id: string; student_id: string; period_month: string; total_amount: number; due_date?: string | null };
export type DuePayment = { invoice_id: string | null; amount: number };

export type DueEntry = { studentId: string; due: number; months: string[] };

/**
 * Works out what each student still owes: bill total minus non-cancelled payments,
 * per bill, then summed per student. Pass a month key to look at that month only.
 */
export function buildDueList(
  invoices: DueInvoice[],
  payments: DuePayment[],
  month: string | null,
  /** Extra amount owed on a bill, such as a pending late fine. */
  extra?: (invoice: DueInvoice, owed: number) => number,
): DueEntry[] {
  const paid = new Map<string, number>();
  for (const p of payments) {
    if (!p.invoice_id) continue;
    paid.set(p.invoice_id, (paid.get(p.invoice_id) ?? 0) + Number(p.amount));
  }
  const byStudent = new Map<string, DueEntry>();
  for (const inv of invoices) {
    if (month && inv.period_month !== month) continue;
    const base = Number(inv.total_amount) - (paid.get(inv.id) ?? 0);
    const owed = base + (extra && base > 0.001 ? extra(inv, base) : 0);
    if (owed <= 0.001) continue;
    const entry = byStudent.get(inv.student_id) ?? { studentId: inv.student_id, due: 0, months: [] };
    entry.due += owed;
    entry.months.push(inv.period_month);
    byStudent.set(inv.student_id, entry);
  }
  for (const e of byStudent.values()) e.months.sort();
  return [...byStudent.values()];
}
