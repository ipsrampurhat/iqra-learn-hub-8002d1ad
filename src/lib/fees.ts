import type { InvoiceRow, PaymentRow, StudentRow } from "@/lib/queries";

export const PAYMENT_MODES = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "bank", label: "Bank transfer" },
  { value: "cheque", label: "Cheque" },
] as const;

export function modeLabel(mode: string) {
  return PAYMENT_MODES.find((m) => m.value === mode)?.label ?? mode;
}

/** First day of a month as an ISO date string, e.g. "2026-08-01". */
export function monthKey(date: Date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
}

export function monthLabel(key: string) {
  const d = new Date(key);
  if (Number.isNaN(d.getTime())) return key;
  return d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

/** The last 12 months, newest first, as month keys. */
export function recentMonths(count = 12) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
}

/** Monthly fee heads, in the order they print on bills and receipts. */
export const MONTHLY_HEADS = [
  { invoiceKey: "guide_fee", studentKey: "monthly_guide_fee", label: "Monthly guide fee" },
  { invoiceKey: "extra_guide_fee", studentKey: "extra_guide_fee", label: "Extra guide fee" },
  { invoiceKey: "drawing_fee", studentKey: "drawing_fee", label: "Drawing guide fee" },
  { invoiceKey: "abacus_fee", studentKey: "abacus_fee", label: "Abacus guide fee" },
  { invoiceKey: "karate_fee", studentKey: "karate_fee", label: "Karate guide fee" },
  { invoiceKey: "special_coaching_fee", studentKey: "special_coaching_fee", label: "Special coaching fee" },
  { invoiceKey: "traveling_fee", studentKey: "traveling_fee", label: "Traveling fee" },
  { invoiceKey: "hostel_fee", studentKey: "hostel_fee", label: "Hostel fee" },
  { invoiceKey: "other_fee", studentKey: "other_fee", label: "Other charges" },
] as const;

/** One-time charges staff can add to any bill. */
export const ONE_TIME_HEADS = [
  "Admission fee",
  "Re-admission fee",
  "Exam fee",
  "Cultural fee",
  "Book bill",
  "Other",
] as const;

/** A bill is never due before the student was admitted. */
function laterDate(due: string, admission: string | null | undefined) {
  return admission && admission.slice(0, 10) > due ? admission.slice(0, 10) : due;
}

export function invoiceFromStudent(student: StudentRow, month: string, dueDay: number) {
  const n = (v: unknown) => Number(v ?? 0) || 0;
  const heads = Object.fromEntries(
    MONTHLY_HEADS.map((h) => [h.invoiceKey, n(student[h.studentKey as keyof StudentRow])]),
  ) as Record<(typeof MONTHLY_HEADS)[number]["invoiceKey"], number>;
  const gross = Object.values(heads).reduce((a, b) => a + b, 0);
  const total = gross - n(student.discount);
  const base = new Date(month);
  const due = new Date(base.getFullYear(), base.getMonth(), Math.min(Math.max(dueDay, 1), 28));
  return {
    student_id: student.id,
    session_id: student.session_id,
    class_id: student.class_id,
    period_month: month,
    ...heads,
    extra_charges: 0,
    discount: n(student.discount),
    total_amount: Math.max(total, 0),
    due_date: laterDate(
      monthKey(due).slice(0, 8) + String(due.getDate()).padStart(2, "0"),
      student.admission_date,
    ),
    status: "unpaid",
  };
}

/** Bill total after adding one-time charges to the monthly heads. */
export function invoiceTotal(invoice: InvoiceRow) {
  const n = (v: unknown) => Number(v ?? 0) || 0;
  const heads = MONTHLY_HEADS.reduce(
    (sum, h) => sum + n(invoice[h.invoiceKey as keyof InvoiceRow]),
    0,
  );
  return Math.max(heads + n(invoice.extra_charges) - n(invoice.discount), 0);
}

export function paidAgainst(invoiceId: string, payments: PaymentRow[]) {
  return payments
    .filter((p) => p.invoice_id === invoiceId && !p.is_cancelled)
    .reduce((sum, p) => sum + Number(p.amount), 0);
}

export function invoiceStatus(invoice: InvoiceRow, paid: number) {
  if (paid <= 0) return "unpaid";
  if (paid + 0.001 >= Number(invoice.total_amount)) return "paid";
  return "part_paid";
}

export const STATUS_LABEL: Record<string, string> = {
  unpaid: "Unpaid",
  part_paid: "Part paid",
  paid: "Paid",
};

/** Inclusive calendar bounds without timezone shifts on the last day. */
export function monthBounds(month: string) {
  const year = Number(month.slice(0,4));
  const number = Number(month.slice(5,7));
  const last = new Date(Date.UTC(year,number,0)).getUTCDate();
  return { from: `${month.slice(0,7)}-01`, to: `${month.slice(0,7)}-${String(last).padStart(2,"0")}` };
}

/** Head name used when a late-payment fine is added to a bill. */
export const LATE_FEE_HEAD = "Late fee";

/**
 * Fine still to be added to a bill: days past the due date × fine per day,
 * minus any fine already added. Nothing is owed once the bill is fully paid.
 */
export function lateFeeDue(args: {
  dueDate: string | null;
  ratePerDay: number;
  outstanding: number;
  alreadyCharged: number;
  asOf: string;
}) {
  const { dueDate, ratePerDay, outstanding, alreadyCharged, asOf } = args;
  if (!dueDate || !(ratePerDay > 0) || outstanding <= 0.001) return 0;
  const days = Math.floor((Date.parse(asOf.slice(0, 10)) - Date.parse(dueDate.slice(0, 10))) / 86400000);
  if (!(days > 0)) return 0;
  return Math.max(days * ratePerDay - alreadyCharged, 0);
}

export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
