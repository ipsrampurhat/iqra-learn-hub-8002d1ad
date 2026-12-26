import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Eye, EyeOff, FileText, Printer, Table2 } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/layout/StatCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Letterhead } from "@/components/print/Letterhead";
import { ReportCard } from "@/components/print/ReportCard";
import { AuthorisedSignature } from "@/components/print/AuthorisedSignature";
import { supabase } from "@/integrations/supabase/client";
import {
  classesQuery,
  examMarksQuery,
  examSubjectsQuery,
  examsQuery,
  sessionsQuery,
  studentsQuery,
} from "@/lib/queries";
import { EXAM_TYPES, buildResults, gridFromMarks, resultSummary } from "@/lib/exams";
import { downloadFile, shortDate, toCsv } from "@/lib/format";
import { logActivity } from "@/lib/activity";
import { useAuth } from "@/lib/auth";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/results/")({
  validateSearch: (search: Record<string, unknown>): { exam?: string } =>
    typeof search["exam"] === "string" ? { exam: search["exam"] } : {},
  head: () =>
    pageHead("Results", "Exam results, ranks and report cards for IQRA Public Mission."),
  component: ResultsPage,
});

function ResultsPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const exams = useQuery(examsQuery());
  const classes = useQuery(classesQuery());
  const sessions = useQuery(sessionsQuery());
  const students = useQuery(studentsQuery());

  const [sessionId, setSessionId] = useState("all");
  const [classId, setClassId] = useState("all");
  const [print, setPrint] = useState<null | "sheet" | "cards" | { studentId: string }>(null);

  const examList = useMemo(
    () =>
      (exams.data ?? []).filter(
        (e) =>
          (sessionId === "all" || e.session_id === sessionId) &&
          (classId === "all" || e.class_id === classId),
      ),
    [exams.data, sessionId, classId],
  );
  const exam =
    (exams.data ?? []).find((e) => e.id === search.exam) ??
    examList.find((e) => !e.is_archived) ??
    examList[0] ??
    null;
  const examId = exam?.id ?? "";

  const subjects = useQuery({ ...examSubjectsQuery(examId), enabled: !!exam });
  const marks = useQuery({ ...examMarksQuery(examId), enabled: !!exam });

  const subs = useMemo(() => subjects.data ?? [], [subjects.data]);
  const grid = useMemo(() => gridFromMarks(marks.data ?? []), [marks.data]);

  const roster = useMemo(() => {
    const marked = new Set((marks.data ?? []).map((m) => m.student_id));
    return (students.data ?? []).filter(
      (s) => marked.has(s.id) || (s.status === "active" && s.class_id === exam?.class_id),
    );
  }, [students.data, marks.data, exam?.class_id]);

  const rows = useMemo(() => {
    const byId = new Map(roster.map((s) => [s.id, s]));
    return buildResults(
      roster.map((s) => s.id),
      subs,
      grid,
    )
      .flatMap((r) => {
        const student = byId.get(r.studentId);
        return student ? [{ ...r, student }] : [];
      })
      .sort(
        (a, b) =>
          (a.rank ?? 1e9) - (b.rank ?? 1e9) || a.student.full_name.localeCompare(b.student.full_name),
      );
  }, [roster, subs, grid]);
  const summary = useMemo(() => resultSummary(rows), [rows]);
  const topper = rows.find((r) => r.rank === 1) ?? null;

  const className = (id: string | null | undefined) =>
    classes.data?.find((c) => c.id === id)?.name ?? "—";

  const togglePublish = useMutation({
    mutationFn: async (next: boolean) => {
      if (!exam) return;
      const { error } = await supabase.from("exams").update({ is_published: next }).eq("id", exam.id);
      if (error) throw error;
      await logActivity({
        action: next ? "results_published" : "results_unpublished",
        entityType: "exam",
        entityId: exam.id,
        entityLabel: exam.name,
      });
    },
    onSuccess: (_d, next) => {
      void queryClient.invalidateQueries({ queryKey: ["exams"] });
      void queryClient.invalidateQueries({ queryKey: ["exam"] });
      toast.success(next ? "Results are now visible to families" : "Results hidden from families");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const markText = (studentId: string, subjectId: string) => {
    const raw = (grid[`${studentId}:${subjectId}`] ?? "").trim();
    return raw === "" ? "—" : raw.toUpperCase() === "A" ? "Ab" : raw;
  };
  const verdict = (r: { appeared: boolean; passed: boolean }) =>
    !r.appeared ? "Not appeared" : r.passed ? "Pass" : "Fail";

  const exportCsv = () => {
    if (!exam) return;
    downloadFile(
      `results-${exam.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.csv`,
      toCsv(
        rows.map((r) => ({
          rank: r.rank ?? "",
          student_code: r.student.student_code,
          roll: r.student.roll_no ?? "",
          name: r.student.full_name,
          ...Object.fromEntries(subs.map((s) => [`s_${s.id}`, markText(r.studentId, s.id)])),
          total: r.obtained,
          max: r.max,
          percent: r.percent,
          grade: r.grade,
          result: verdict(r),
        })),
        [
          { key: "rank", label: "Position" },
          { key: "student_code", label: "Student ID" },
          { key: "roll", label: "Roll" },
          { key: "name", label: "Name" },
          ...subs.map((s) => ({ key: `s_${s.id}`, label: `${s.name} (${s.max_marks})` })),
          { key: "total", label: "Total" },
          { key: "max", label: "Full marks" },
          { key: "percent", label: "Percent" },
          { key: "grade", label: "Grade" },
          { key: "result", label: "Result" },
        ],
      ),
    );
  };

  const printRows =
    print && typeof print === "object" ? rows.filter((r) => r.studentId === print.studentId) : rows;

  return (
    <AppShell>
      <PageHeader
        eyebrow="Operations"
        title="Results"
        description="Marks, percentage, grade, pass or fail and class position for each exam."
        actions={
          exam && (
            <>
              <Button variant="outline" onClick={exportCsv} disabled={rows.length === 0}>
                <Download className="mr-2 size-4" /> Download
              </Button>
              <Button variant="outline" onClick={() => setPrint("sheet")} disabled={rows.length === 0}>
                <Table2 className="mr-2 size-4" /> Result sheet
              </Button>
              <Button variant="outline" onClick={() => setPrint("cards")} disabled={rows.length === 0}>
                <Printer className="mr-2 size-4" /> All report cards
              </Button>
              {can("exams.manage") && (
                <Button
                  onClick={() => togglePublish.mutate(!exam.is_published)}
                  disabled={togglePublish.isPending}
                >
                  {exam.is_published ? (
                    <EyeOff className="mr-2 size-4" />
                  ) : (
                    <Eye className="mr-2 size-4" />
                  )}
                  {exam.is_published ? "Unpublish" : "Publish results"}
                </Button>
              )}
            </>
          )
        }
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-[12rem_12rem_minmax(0,1fr)]">
        <Select
          value={sessionId}
          onValueChange={(v) => {
            setSessionId(v);
            void navigate({ to: ".", search: {} });
          }}
        >
          <SelectTrigger aria-label="Session">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All sessions</SelectItem>
            {(sessions.data ?? []).map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={classId}
          onValueChange={(v) => {
            setClassId(v);
            void navigate({ to: ".", search: {} });
          }}
        >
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
        <Select
          value={examId}
          onValueChange={(v) => void navigate({ to: ".", search: { exam: v } })}
          disabled={examList.length === 0 && !exam}
        >
          <SelectTrigger aria-label="Exam">
            <SelectValue placeholder="No exam found" />
          </SelectTrigger>
          <SelectContent>
            {(exam && !examList.some((e) => e.id === exam.id) ? [exam, ...examList] : examList).map(
              (e) => (
                <SelectItem key={e.id} value={e.id}>
                  {e.name} — {className(e.class_id)}
                  {e.is_archived ? " (archived)" : ""}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>
      </div>

      {!exam ? (
        <p className="rounded-lg border border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
          {exams.isPending ? "Loading…" : "No exam found. Create one on the Exams page first."}
        </p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <Badge variant="secondary">{className(exam.class_id)}</Badge>
            <Badge variant="outline">
              {EXAM_TYPES.find((t) => t.value === exam.exam_type)?.label ?? exam.exam_type} ·{" "}
              {shortDate(exam.start_date)}
            </Badge>
            {exam.is_published ? (
              <Badge className="bg-success text-success-foreground">Published to families</Badge>
            ) : (
              <Badge variant="outline">Not published — families cannot see it</Badge>
            )}
            <Link
              to="/exams/$examId"
              params={{ examId: exam.id }}
              className="ml-auto text-primary hover:underline"
            >
              Enter or correct marks
            </Link>
          </div>

          <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label="Appeared" value={String(summary.appeared)} hint={`of ${rows.length} students`} />
            <StatCard label="Passed" value={String(summary.passed)} tone="success" />
            <StatCard label="Failed" value={String(summary.failed)} tone="warning" />
            <StatCard label="Pass percentage" value={`${summary.passPercent}%`} hint={`Class average ${summary.average}%`} />
            <StatCard
              label="Topper"
              value={<span className="text-base">{topper?.student.full_name ?? "—"}</span>}
              hint={topper ? `${topper.obtained} / ${topper.max}` : "No marks yet"}
              tone="gold"
            />
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full min-w-[46rem] text-sm">
              <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Pos.</th>
                  <th className="px-3 py-2.5 font-medium">Student</th>
                  {subs.map((s) => (
                    <th key={s.id} className="px-2 py-2.5 text-center font-medium">
                      {s.name}
                      <span className="block text-[0.65rem] normal-case">of {s.max_marks}</span>
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-center font-medium">Total</th>
                  <th className="px-3 py-2.5 text-center font-medium">%</th>
                  <th className="px-3 py-2.5 text-center font-medium">Grade</th>
                  <th className="px-3 py-2.5 font-medium">Result</th>
                  <th className="px-3 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.studentId}>
                    <td className="num px-3 py-2 font-semibold">{r.rank ?? "—"}</td>
                    <td className="px-3 py-2">
                      <p className="font-medium">{r.student.full_name}</p>
                      <p className="num text-xs text-muted-foreground">
                        {r.student.student_code}
                        {r.student.roll_no ? ` · Roll ${r.student.roll_no}` : ""}
                      </p>
                    </td>
                    {subs.map((s) => (
                      <td
                        key={s.id}
                        className={`num px-2 py-2 text-center ${
                          r.failedSubjects.includes(s.name) ? "font-medium text-destructive" : ""
                        }`}
                      >
                        {markText(r.studentId, s.id)}
                      </td>
                    ))}
                    <td className="num px-3 py-2 text-center">
                      {r.obtained} / {r.max}
                    </td>
                    <td className="num px-3 py-2 text-center">{r.appeared ? r.percent : "—"}</td>
                    <td className="px-3 py-2 text-center text-xs font-medium">{r.grade}</td>
                    <td className="px-3 py-2">
                      {!r.appeared ? (
                        <Badge variant="secondary">Not appeared</Badge>
                      ) : r.passed ? (
                        <Badge className="bg-success text-success-foreground">Pass</Badge>
                      ) : (
                        <Badge variant="destructive">Fail</Badge>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Report card for ${r.student.full_name}`}
                        onClick={() => setPrint({ studentId: r.studentId })}
                      >
                        <FileText className="mr-1 size-4" /> Report card
                      </Button>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={subs.length + 7} className="px-4 py-12 text-center text-muted-foreground">
                      {marks.isPending || subjects.isPending
                        ? "Loading…"
                        : "No students in this class yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {subs.length === 0 && !subjects.isPending && (
            <p className="mt-3 text-sm text-muted-foreground">
              This exam has no subjects yet. Add subjects and marks on the Exams page.
            </p>
          )}

          <Dialog open={print !== null} onOpenChange={(v) => !v && setPrint(null)}>
            <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {print === "sheet" ? "Class result sheet" : "Report cards"} — {exam.name}
                </DialogTitle>
              </DialogHeader>
              <div id="print-surface" className="space-y-6">
                {print === "sheet" ? (
                  <div className="rounded-lg border border-border bg-card p-4">
                    <Letterhead title={`Result sheet — ${exam.name}`} />
                    <p className="py-2 text-center text-sm">
                      Class {className(exam.class_id)} · Appeared {summary.appeared} · Passed{" "}
                      {summary.passed} · Failed {summary.failed} · Pass {summary.passPercent}%
                    </p>
                    <table className="w-full border border-border text-xs">
                      <thead>
                        <tr className="bg-muted text-left">
                          <th className="border border-border px-1.5 py-1">Pos.</th>
                          <th className="border border-border px-1.5 py-1">Roll</th>
                          <th className="border border-border px-1.5 py-1">Student</th>
                          {subs.map((s) => (
                            <th key={s.id} className="border border-border px-1.5 py-1 text-center">
                              {s.name}
                              <span className="block font-normal">({s.max_marks})</span>
                            </th>
                          ))}
                          <th className="border border-border px-1.5 py-1 text-center">Total</th>
                          <th className="border border-border px-1.5 py-1 text-center">%</th>
                          <th className="border border-border px-1.5 py-1 text-center">Grade</th>
                          <th className="border border-border px-1.5 py-1">Result</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.studentId}>
                            <td className="num border border-border px-1.5 py-1">{r.rank ?? "—"}</td>
                            <td className="num border border-border px-1.5 py-1">
                              {r.student.roll_no ?? ""}
                            </td>
                            <td className="border border-border px-1.5 py-1">{r.student.full_name}</td>
                            {subs.map((s) => (
                              <td key={s.id} className="num border border-border px-1.5 py-1 text-center">
                                {markText(r.studentId, s.id)}
                              </td>
                            ))}
                            <td className="num border border-border px-1.5 py-1 text-center">
                              {r.obtained}/{r.max}
                            </td>
                            <td className="num border border-border px-1.5 py-1 text-center">
                              {r.appeared ? r.percent : "—"}
                            </td>
                            <td className="border border-border px-1.5 py-1 text-center">{r.grade}</td>
                            <td className="border border-border px-1.5 py-1">{verdict(r)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="mt-10 flex items-end justify-between text-xs text-muted-foreground">
                      <p className="border-t border-foreground/60 pt-0.5">Class teacher signature</p>
                      <AuthorisedSignature label="Principal / Authorised" />
                    </div>
                  </div>
                ) : (
                  printRows.map((r) => (
                    <ReportCard
                      key={r.studentId}
                      student={r.student}
                      subjects={subs}
                      grid={grid}
                      result={r}
                      examName={exam.name}
                      className={className(exam.class_id)}
                    />
                  ))
                )}
              </div>
              <DialogFooter>
                <Button onClick={() => window.print()}>
                  <Printer className="mr-2 size-4" /> Print
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </AppShell>
  );
}
