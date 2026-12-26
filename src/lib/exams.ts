import type { ExamSubjectRow } from "@/lib/queries";

export type Totals = { obtained: number; max: number };

/** Sum marks a student scored across the exam subjects. Blank entries are skipped, "A" counts as 0. */
export function resultTotals(
  studentId: string,
  subjects: ExamSubjectRow[],
  grid: Record<string, string>,
): Totals {
  let obtained = 0;
  let max = 0;
  for (const sub of subjects) {
    const raw = (grid[`${studentId}:${sub.id}`] ?? "").trim();
    if (raw === "") continue;
    max += Number(sub.max_marks) || 0;
    if (raw.toUpperCase() === "A") continue;
    const n = Number(raw);
    if (!Number.isNaN(n)) obtained += n;
  }
  return { obtained, max };
}

export function percentOf(t: Totals): number {
  if (!t.max) return 0;
  return Math.round((t.obtained / t.max) * 1000) / 10;
}

export function grade(percent: number): string {
  if (percent >= 90) return "A+";
  if (percent >= 80) return "A";
  if (percent >= 70) return "B+";
  if (percent >= 60) return "B";
  if (percent >= 50) return "C";
  if (percent >= 33) return "D";
  return "Needs support";
}

export const EXAM_TYPES = [
  { value: "unit_test", label: "Unit test" },
  { value: "half_yearly", label: "Half yearly" },
  { value: "annual", label: "Annual exam" },
  { value: "monthly", label: "Monthly test" },
] as const;

export type MarkLike = {
  student_id: string;
  exam_subject_id: string;
  marks_obtained: number | null;
  is_absent: boolean;
};

/** Marks keyed "student:subject" — "A" for absent, the number as text otherwise. */
export function gridFromMarks(marks: MarkLike[]): Record<string, string> {
  const grid: Record<string, string> = {};
  for (const m of marks) {
    grid[`${m.student_id}:${m.exam_subject_id}`] = m.is_absent
      ? "A"
      : m.marks_obtained === null
        ? ""
        : String(m.marks_obtained);
  }
  return grid;
}

export type ResultRow = {
  studentId: string;
  obtained: number;
  max: number;
  percent: number;
  grade: string;
  /** Sat at least one paper. */
  appeared: boolean;
  /** Appeared and reached the pass marks in every subject entered; absent in a subject fails it. */
  passed: boolean;
  failedSubjects: string[];
  /** Position by total marks among those who appeared; equal totals share a position. */
  rank: number | null;
};

export function buildResults(
  studentIds: string[],
  subjects: ExamSubjectRow[],
  grid: Record<string, string>,
): ResultRow[] {
  const rows = studentIds.map((studentId): ResultRow => {
    const t = resultTotals(studentId, subjects, grid);
    let appeared = false;
    const failedSubjects: string[] = [];
    for (const sub of subjects) {
      const raw = (grid[`${studentId}:${sub.id}`] ?? "").trim();
      if (raw === "") continue;
      if (raw.toUpperCase() === "A") {
        failedSubjects.push(sub.name);
        continue;
      }
      const n = Number(raw);
      if (Number.isNaN(n)) continue;
      appeared = true;
      if (n < Number(sub.pass_marks)) failedSubjects.push(sub.name);
    }
    const percent = percentOf(t);
    return {
      studentId,
      obtained: t.obtained,
      max: t.max,
      percent,
      grade: appeared ? grade(percent) : "—",
      appeared,
      passed: appeared && failedSubjects.length === 0,
      failedSubjects,
      rank: null,
    };
  });
  const sorted = rows.filter((r) => r.appeared).sort((a, b) => b.obtained - a.obtained);
  sorted.forEach((r, i) => {
    const prev = sorted[i - 1];
    r.rank = prev && prev.obtained === r.obtained ? prev.rank : i + 1;
  });
  return rows;
}

export function resultSummary(rows: ResultRow[]) {
  const appeared = rows.filter((r) => r.appeared);
  const passed = appeared.filter((r) => r.passed).length;
  const average = appeared.length
    ? Math.round((appeared.reduce((s, r) => s + r.percent, 0) / appeared.length) * 10) / 10
    : 0;
  return {
    appeared: appeared.length,
    passed,
    failed: appeared.length - passed,
    passPercent: appeared.length ? Math.round((passed / appeared.length) * 1000) / 10 : 0,
    average,
    topper: appeared.find((r) => r.rank === 1) ?? null,
  };
}
