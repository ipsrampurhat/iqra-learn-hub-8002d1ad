import { AuthorisedSignature } from "@/components/print/AuthorisedSignature";
import { Letterhead } from "@/components/print/Letterhead";
import type { ExamSubjectRow } from "@/lib/queries";
import type { ResultRow } from "@/lib/exams";

/** One student's printable report card for one exam. */
export function ReportCard({
  student,
  subjects,
  grid,
  result,
  examName,
  className,
}: {
  student: { id: string; full_name: string; student_code: string; roll_no: string | null };
  subjects: ExamSubjectRow[];
  grid: Record<string, string>;
  result: ResultRow;
  examName: string;
  className: string;
}) {
  return (
    <article className="break-inside-avoid break-after-page rounded-lg border border-border bg-card p-4 last:break-after-auto">
      <Letterhead title={`Report card — ${examName}`} />
      <div className="grid gap-x-6 gap-y-1 py-3 text-sm sm:grid-cols-2 print:grid-cols-2">
        <p>
          <span className="text-muted-foreground">Student: </span>
          {student.full_name}
        </p>
        <p className="num">
          <span className="text-muted-foreground">ID: </span>
          {student.student_code}
        </p>
        <p>
          <span className="text-muted-foreground">Class: </span>
          {className}
        </p>
        <p>
          <span className="text-muted-foreground">Roll: </span>
          {student.roll_no ?? "—"}
        </p>
      </div>
      <table className="w-full border-t border-border text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
            <th className="py-1.5 font-medium">Subject</th>
            <th className="py-1.5 text-right font-medium">Full</th>
            <th className="py-1.5 text-right font-medium">Pass</th>
            <th className="py-1.5 text-right font-medium">Obtained</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {subjects.map((sub) => {
            const raw = (grid[`${student.id}:${sub.id}`] ?? "").trim();
            return (
              <tr key={sub.id}>
                <td className="py-1.5">{sub.name}</td>
                <td className="num py-1.5 text-right">{sub.max_marks}</td>
                <td className="num py-1.5 text-right">{sub.pass_marks}</td>
                <td className="num py-1.5 text-right">
                  {raw === "" ? "—" : raw.toUpperCase() === "A" ? "Absent" : raw}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-border font-semibold">
            <td className="py-1.5">Total</td>
            <td className="num py-1.5 text-right">{result.max}</td>
            <td />
            <td className="num py-1.5 text-right">{result.obtained}</td>
          </tr>
        </tfoot>
      </table>
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-2 text-sm sm:grid-cols-4 print:grid-cols-4">
        <p>
          <span className="text-muted-foreground">Percentage: </span>
          <span className="num font-semibold">{result.percent}%</span>
        </p>
        <p>
          <span className="text-muted-foreground">Grade: </span>
          <span className="font-semibold">{result.grade}</span>
        </p>
        <p>
          <span className="text-muted-foreground">Result: </span>
          <span className="font-semibold">
            {!result.appeared ? "Not appeared" : result.passed ? "Pass" : "Fail"}
          </span>
        </p>
        <p>
          <span className="text-muted-foreground">Position: </span>
          <span className="num font-semibold">{result.rank ?? "—"}</span>
        </p>
      </div>
      <div className="mt-8 flex items-end justify-between gap-3 text-xs text-muted-foreground">
        <p className="border-t border-foreground/60 pt-0.5">Class teacher signature</p>
        <p className="border-t border-foreground/60 pt-0.5">Guardian signature</p>
        <AuthorisedSignature label="Principal / Authorised" />
      </div>
    </article>
  );
}
