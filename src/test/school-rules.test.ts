import { describe, it } from "node:test";
import assert from "node:assert/strict";
const expect = (actual: unknown) => ({
  toBe: (expected: unknown) => assert.equal(actual, expected),
  toEqual: (expected: unknown) => assert.deepEqual(actual, expected),
});
import { buildDueList } from "../lib/dues";
import { invoiceFromStudent, lateFeeDue, monthBounds } from "../lib/fees";
import { overtimeAmount, salaryNet } from "../lib/payroll";
import { parseImportRows, toIsoDate } from "../lib/student-import";
import { can } from "../lib/roles";
import { buildResults, resultSummary } from "../lib/exams";
import { DEFAULT_ID_PRINT, cardSizeMm, sheetLayout } from "../lib/print";

describe("school rules", () => {
  const fine = (o: Partial<Parameters<typeof lateFeeDue>[0]>) =>
    lateFeeDue({ dueDate: "2026-11-10", ratePerDay: 5, outstanding: 1000, alreadyCharged: 0, asOf: "2026-11-15", ...o });
  it("charges no fine on or before the due date", () => expect(fine({ asOf: "2026-11-10" })).toBe(0));
  it("charges days late times fine per day", () => expect(fine({})).toBe(25));
  it("subtracts fine already added to the bill", () => expect(fine({ alreadyCharged: 20 })).toBe(5));
  it("charges no fine once the bill is paid", () => expect(fine({ outstanding: 0 })).toBe(0));
  it("includes the last calendar day in monthly expenses", () => expect(monthBounds("2026-11-01").to).toBe("2026-11-30"));
  it("includes the four new monthly guide fees", () => {
    const bill = invoiceFromStudent(
      {
        id: "s",
        session_id: null,
        class_id: "c",
        monthly_guide_fee: 1000,
        extra_guide_fee: 100,
        drawing_fee: 200,
        abacus_fee: 300,
        karate_fee: 400,
        special_coaching_fee: 500,
        traveling_fee: 0,
        hostel_fee: 0,
        other_fee: 0,
        discount: 50,
      } as never,
      "2026-11-01",
      10,
    );
    expect(bill.total_amount).toBe(2450);
  });
  it("subtracts partial payments from dues", () => {
    expect(
      buildDueList(
        [{ id: "i", student_id: "s", period_month: "2026-11-01", total_amount: 1000 }],
        [{ invoice_id: "i", amount: 300 }],
        null,
      ),
    ).toEqual([{ studentId: "s", due: 700, months: ["2026-11-01"] }]);
  });
  it("calculates extra duty", () => expect(overtimeAmount(2.5, 120)).toBe(300));
  it("adds extra duty and subtracts salary deductions", () =>
    expect(salaryNet(10000, 300, 500)).toBe(9800));
  it("accepts Class IX", () =>
    expect(
      parseImportRows(
        [
          ["Full name *", "Class *"],
          ["Rahim", "Class IX"],
        ],
        [{ id: "9", name: "Class IX", monthly_guide_fee: 1500 }],
        [],
        null,
      )[0]?.payload?.["class_id"],
    ).toBe("9"));
  it("accepts Class X", () =>
    expect(
      parseImportRows(
        [
          ["Full name *", "Class *"],
          ["Rahim", "Class X"],
        ],
        [{ id: "10", name: "Class X", monthly_guide_fee: 1600 }],
        [],
        null,
      )[0]?.payload?.["class_id"],
    ).toBe("10"));
  it("rejects invalid calendar dates", () => expect(toIsoDate("2026-02-30")).toBe("invalid"));
  it("rejects negative extra duty", () => assert.throws(() => overtimeAmount(-1, 120)));
  it("rejects excessive deductions", () => assert.throws(() => salaryNet(1000, 0, 1001)));
  it("restricts salaries to finance roles", () => {
    expect(can(["teacher"], "salaries.manage")).toBe(false);
    expect(can(["accountant"], "salaries.manage")).toBe(true);
  });
  const subjects = [
    { id: "m", exam_id: "e", name: "Maths", max_marks: 100, pass_marks: 33, sort_order: 0, exam_date: null, start_time: null, end_time: null },
    { id: "b", exam_id: "e", name: "Bengali", max_marks: 100, pass_marks: 33, sort_order: 1, exam_date: null, start_time: null, end_time: null },
  ];
  const results = buildResults(["a", "b", "c", "d"], subjects, {
    "a:m": "80", "a:b": "70",
    "b:m": "90", "b:b": "60",
    "c:m": "20", "c:b": "95",
    "d:m": "A", "d:b": "A",
  });
  const of = (id: string) => results.find((r) => r.studentId === id)!;
  it("gives equal totals the same position", () => {
    expect(of("a").rank).toBe(1);
    expect(of("b").rank).toBe(1);
    expect(of("c").rank).toBe(3);
  });
  it("fails a student below pass marks in any subject", () => {
    expect(of("c").passed).toBe(false);
    expect(of("c").failedSubjects).toEqual(["Maths"]);
    expect(of("a").passed).toBe(true);
  });
  it("gives no position to a student absent in every paper", () => {
    expect(of("d").appeared).toBe(false);
    expect(of("d").rank).toBe(null);
  });
  it("counts pass percentage among students who appeared", () => {
    const sum = resultSummary(results);
    expect(sum.appeared).toBe(3);
    expect(sum.passed).toBe(2);
    expect(sum.passPercent).toBe(66.7);
  });
  it("prints the PVC card at 92.2 by 60.2 mm by default", () =>
    expect(cardSizeMm(DEFAULT_ID_PRINT)).toEqual({ w: 92.2, h: 60.2 }));
  it("fits two columns and four rows of PVC cards on A4", () => {
    const l = sheetLayout(DEFAULT_ID_PRINT);
    expect(l.cols).toBe(2);
    expect(l.rows).toBe(4);
  });
  it("turns the card upright and scales it", () =>
    expect(cardSizeMm({ ...DEFAULT_ID_PRINT, size: "cr80", upright: true, scale: 50 })).toEqual({ w: 27, h: 42.8 }));
  it("uses a card-sized page with one card for card printers", () => {
    const l = sheetLayout({ ...DEFAULT_ID_PRINT, paper: "card" });
    expect(l.perPage).toBe(1);
    expect(l.pageW).toBe(92.2);
  });
  it("never makes a bill due before the admission date", () => {
    const base = { id: "s", session_id: null, class_id: "c", monthly_guide_fee: 500, discount: 0 };
    const late = invoiceFromStudent({ ...base, admission_date: "2026-12-12" } as never, "2026-12-01", 5);
    const early = invoiceFromStudent({ ...base, admission_date: "2026-11-02" } as never, "2026-12-01", 5);
    expect(late.due_date).toBe("2026-12-12");
    expect(early.due_date).toBe("2026-12-05");
  });
});
