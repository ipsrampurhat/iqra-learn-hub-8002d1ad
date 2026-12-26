import { AuthorisedSignature } from "@/components/print/AuthorisedSignature";
import { pageHead } from "@/lib/seo";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarClock,
  Loader2,
  Plus,
  Printer,
  Save,
  Pencil,
  Trophy,
} from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Letterhead } from "@/components/print/Letterhead";
import { EditExamDialog } from "@/components/exams/EditExamDialog";
import { supabase } from "@/integrations/supabase/client";
import {
  classesQuery,
  examMarksQuery,
  examQuery,
  examSubjectsQuery,
  studentsQuery,
} from "@/lib/queries";
import { logActivity } from "@/lib/activity";
import { shortDate, timeLabel } from "@/lib/format";
import { EXAM_TYPES, grade, percentOf, resultTotals } from "@/lib/exams";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/exams/$examId")({
  head: () => pageHead("Exam marks and routine", "Exam marks entry and routine for IQRA Public Mission academic support centre."),
  component: ExamDetailPage,
});

function ExamDetailPage() {
  const { examId } = useParams({ from: "/_authenticated/exams/$examId" });
  const { can } = useAuth();
  const queryClient = useQueryClient();

  const exam = useQuery(examQuery(examId));
  const subjects = useQuery(examSubjectsQuery(examId));
  const marks = useQuery(examMarksQuery(examId));
  const students = useQuery(studentsQuery());
  const classes = useQuery(classesQuery());

  const [grid, setGrid] = useState<Record<string, string>>({});
  const [subjectOpen, setSubjectOpen] = useState(false);
  const [subjectForm, setSubjectForm] = useState({ name: "", max_marks: "100", pass_marks: "33" });
  const [printMode, setPrintMode] = useState<"routine" | "blank" | null>(null);
  const [timetable, setTimetable] = useState<
    Record<string, { exam_date: string; start_time: string; end_time: string }>
  >({});
  const [editOpen, setEditOpen] = useState(false);

  const roster = useMemo(
    () =>
      (students.data ?? []).filter(
        (s) => s.status === "active" && s.class_id === exam.data?.class_id,
      ),
    [students.data, exam.data?.class_id],
  );

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const m of marks.data ?? []) {
      next[`${m.student_id}:${m.exam_subject_id}`] = m.is_absent
        ? "A"
        : m.marks_obtained === null
          ? ""
          : String(m.marks_obtained);
    }
    setGrid(next);
  }, [marks.data]);

  useEffect(() => {
    const next: typeof timetable = {};
    for (const sub of subjects.data ?? []) {
      next[sub.id] = {
        exam_date: sub.exam_date ?? "",
        start_time: (sub.start_time ?? "").slice(0, 5),
        end_time: (sub.end_time ?? "").slice(0, 5),
      };
    }
    setTimetable(next);
  }, [subjects.data]);

  const saveTimetable = useMutation({
    mutationFn: async () => {
      for (const sub of subjects.data ?? []) {
        const t = timetable[sub.id];
        if (!t) continue;
        if (t.start_time && t.end_time && t.end_time <= t.start_time)
          throw new Error(`${sub.name}: the end time must be after the start time`);
        const { error } = await supabase
          .from("exam_subjects")
          .update({
            exam_date: t.exam_date || null,
            start_time: t.start_time || null,
            end_time: t.end_time || null,
          })
          .eq("id", sub.id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["exam_subjects"] });
      toast.success("Exam routine saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addSubject = useMutation({
    mutationFn: async () => {
      if (!subjectForm.name.trim()) throw new Error("Enter the subject name");
      const { error } = await supabase.from("exam_subjects").insert({
        exam_id: examId,
        name: subjectForm.name.trim(),
        max_marks: Number(subjectForm.max_marks) || 100,
        pass_marks: Number(subjectForm.pass_marks) || 33,
        sort_order: (subjects.data ?? []).length,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["exam_subjects", examId] });
      setSubjectOpen(false);
      setSubjectForm({ name: "", max_marks: "100", pass_marks: "33" });
      toast.success("Subject added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveMarks = useMutation({
    mutationFn: async () => {
      const rows: {
        exam_id: string;
        exam_subject_id: string;
        student_id: string;
        marks_obtained: number | null;
        is_absent: boolean;
      }[] = [];
      for (const s of roster) {
        for (const sub of subjects.data ?? []) {
          const raw = (grid[`${s.id}:${sub.id}`] ?? "").trim();
          if (raw === "") continue;
          const absent = raw.toUpperCase() === "A";
          rows.push({
            exam_id: examId,
            exam_subject_id: sub.id,
            student_id: s.id,
            marks_obtained: absent ? null : Number(raw),
            is_absent: absent,
          });
        }
      }
      if (rows.length === 0) throw new Error("Enter some marks first");
      const { error } = await supabase
        .from("exam_marks")
        .upsert(rows, { onConflict: "exam_subject_id,student_id" });
      if (error) throw error;
      await logActivity({
        action: "marks_saved",
        entityType: "exam",
        entityId: examId,
        entityLabel: `${rows.length} marks for ${exam.data?.name ?? "exam"}`,
      });
      return rows.length;
    },
    onSuccess: (count) => {
      void queryClient.invalidateQueries({ queryKey: ["exam_marks", examId] });
      toast.success(`${count} marks saved`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleArchive = useMutation({
    mutationFn: async (next: boolean) => {
      const { error } = await supabase.from("exams").update({ is_archived: next }).eq("id", examId);
      if (error) throw error;
      await logActivity({
        action: next ? "exam_archived" : "exam_restored",
        entityType: "exam",
        entityId: examId,
        entityLabel: exam.data?.name ?? null,
      });
    },
    onSuccess: (_d, next) => {
      void queryClient.invalidateQueries({ queryKey: ["exam", examId] });
      void queryClient.invalidateQueries({ queryKey: ["exams"] });
      toast.success(next ? "Exam archived — marks are kept" : "Exam restored");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (exam.isPending) {
    return (
      <AppShell>
        <Skeleton className="h-40" />
      </AppShell>
    );
  }

  const e = exam.data;
  if (!e) {
    return (
      <AppShell>
        <PageHeader title="Exam not found" />
        <Button asChild variant="outline">
          <Link to="/exams">Back to exams</Link>
        </Button>
      </AppShell>
    );
  }

  const subs = subjects.data ?? [];
  const className = classes.data?.find((c) => c.id === e.class_id)?.name ?? "—";
  const editable = can("exams.manage");

  const markFor = (studentId: string, subjectId: string) => grid[`${studentId}:${subjectId}`] ?? "";

  return (
    <AppShell>
      <PageHeader
        eyebrow={`${className} · ${shortDate(e.start_date)}`}
        title={e.name}
        description="Set the routine and enter marks subject by subject. Type A when a child was absent. Results are on the Results page."
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/results" search={{ exam: e.id }}>
                <Trophy className="mr-2 size-4" /> View results
              </Link>
            </Button>
            <Button variant="outline" onClick={() => setPrintMode("blank")}>
              <Printer className="mr-2 size-4" /> Blank marks sheet
            </Button>
            {editable && (
              <>
                <Button variant="outline" onClick={() => setEditOpen(true)}>
                  <Pencil className="mr-2 size-4" /> Edit exam
                </Button>
                <Button variant="outline" onClick={() => setSubjectOpen(true)}>
                  <Plus className="mr-2 size-4" /> Add subject
                </Button>
                <Button
                  variant="outline"
                  onClick={() => toggleArchive.mutate(!e.is_archived)}
                  disabled={toggleArchive.isPending}
                >
                  {e.is_archived ? (
                    <ArchiveRestore className="mr-2 size-4" />
                  ) : (
                    <Archive className="mr-2 size-4" />
                  )}
                  {e.is_archived ? "Restore exam" : "Archive exam"}
                </Button>
                <Button onClick={() => saveMarks.mutate()} disabled={saveMarks.isPending}>
                  {saveMarks.isPending ? (
                    <Loader2 className="mr-2 size-4 animate-spin" />
                  ) : (
                    <Save className="mr-2 size-4" />
                  )}
                  Save marks
                </Button>
              </>
            )}
            <Button asChild variant="ghost">
              <Link to="/exams">
                <ArrowLeft className="mr-2 size-4" /> Back
              </Link>
            </Button>
          </>
        }
      />
      {editable && (
        <EditExamDialog open={editOpen} onOpenChange={setEditOpen} exam={e} subjects={subs} />
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {e.is_published ? (
          <Badge className="bg-success text-success-foreground">Results published</Badge>
        ) : (
          <Badge variant="outline">Draft — families cannot see marks yet</Badge>
        )}
        {e.is_archived && <Badge variant="secondary">Archived</Badge>}
        {subs.map((s) => (
          <Badge key={s.id} variant="secondary">
            {s.name} · {s.max_marks}
          </Badge>
        ))}
      </div>

      {subs.length > 0 && (
        <section className="mb-5 rounded-lg border border-border bg-card">
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CalendarClock className="size-4" /> Exam routine
            </h2>
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setPrintMode("routine")}>
                <Printer className="mr-2 size-4" /> Print routine
              </Button>
              {editable && (
                <Button
                  size="sm"
                  onClick={() => saveTimetable.mutate()}
                  disabled={saveTimetable.isPending}
                >
                  Save routine
                </Button>
              )}
            </div>
          </div>
          <div className="divide-y divide-border">
            {subs.map((sub) => {
              const t = timetable[sub.id] ?? { exam_date: "", start_time: "", end_time: "" };
              const change = (c: Partial<typeof t>) =>
                setTimetable((prev) => ({ ...prev, [sub.id]: { ...t, ...c } }));
              return (
                <div
                  key={sub.id}
                  className="grid items-center gap-2 px-4 py-2 sm:grid-cols-[minmax(0,1fr)_11rem_8rem_8rem]"
                >
                  <p className="min-w-0 truncate text-sm font-medium">
                    {sub.name}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      Full {sub.max_marks} · Pass {sub.pass_marks}
                    </span>
                  </p>
                  <Input
                    type="date"
                    aria-label={`${sub.name} exam date`}
                    value={t.exam_date}
                    disabled={!editable}
                    onChange={(ev) => change({ exam_date: ev.target.value })}
                  />
                  <Input
                    type="time"
                    aria-label={`${sub.name} start time`}
                    value={t.start_time}
                    disabled={!editable}
                    onChange={(ev) => change({ start_time: ev.target.value })}
                  />
                  <Input
                    type="time"
                    aria-label={`${sub.name} end time`}
                    value={t.end_time}
                    disabled={!editable}
                    onChange={(ev) => change({ end_time: ev.target.value })}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {subs.length === 0 ? (
        <p className="rounded-lg border border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
          Add the exam subjects to start entering marks.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Student</th>
                {subs.map((s) => (
                  <th key={s.id} className="px-3 py-2.5 text-center font-medium">
                    {s.name}
                    <span className="block text-[0.65rem] normal-case">of {s.max_marks}</span>
                  </th>
                ))}
                <th className="px-3 py-2.5 text-center font-medium">Total</th>
                <th className="px-3 py-2.5 text-center font-medium">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {roster.map((s) => {
                const t = resultTotals(s.id, subs, grid);
                return (
                  <tr key={s.id}>
                    <td className="px-4 py-2">
                      <p className="truncate text-sm font-medium">{s.full_name}</p>
                      <p className="num text-xs text-muted-foreground">{s.student_code}</p>
                    </td>
                    {subs.map((sub) => (
                      <td key={sub.id} className="px-2 py-2 text-center">
                        <Input
                          className="num h-9 w-16 text-center"
                          value={markFor(s.id, sub.id)}
                          disabled={!editable}
                          onChange={(ev) =>
                            setGrid((prev) => ({
                              ...prev,
                              [`${s.id}:${sub.id}`]: ev.target.value,
                            }))
                          }
                        />
                      </td>
                    ))}
                    <td className="num px-3 py-2 text-center">
                      {t.obtained} / {t.max}
                    </td>
                    <td className="px-3 py-2 text-center text-xs font-medium">
                      {t.max > 0 ? `${percentOf(t)}% · ${grade(percentOf(t))}` : "—"}
                    </td>
                  </tr>
                );
              })}
              {roster.length === 0 && (
                <tr>
                  <td colSpan={subs.length + 3} className="px-4 py-12 text-center text-muted-foreground">
                    No active students in this class.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={subjectOpen} onOpenChange={setSubjectOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Add subject</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="sname">Subject</Label>
              <Input
                id="sname"
                value={subjectForm.name}
                onChange={(ev) => setSubjectForm({ ...subjectForm, name: ev.target.value })}
                placeholder="Mathematics"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="max">Full marks</Label>
                <Input
                  id="max"
                  value={subjectForm.max_marks}
                  onChange={(ev) => setSubjectForm({ ...subjectForm, max_marks: ev.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pass">Pass marks</Label>
                <Input
                  id="pass"
                  value={subjectForm.pass_marks}
                  onChange={(ev) => setSubjectForm({ ...subjectForm, pass_marks: ev.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSubjectOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => addSubject.mutate()} disabled={addSubject.isPending}>
              {addSubject.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={printMode !== null} onOpenChange={(v) => !v && setPrintMode(null)}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {printMode === "routine" ? "Exam routine" : "Blank marks sheet"} — {e.name}
            </DialogTitle>
          </DialogHeader>
          <div id="print-surface" className="rounded-lg border border-border bg-card p-4">
            <Letterhead
              title={`${printMode === "routine" ? "Exam routine" : "Marks sheet"} — ${e.name}`}
            />
            <p className="py-2 text-center text-sm">
              Class {className} · {EXAM_TYPES.find((t) => t.value === e.exam_type)?.label ?? e.exam_type}
            </p>
            {printMode === "routine" ? (
              <table className="w-full border border-border text-sm">
                <thead>
                  <tr className="bg-muted text-left text-xs uppercase tracking-wider">
                    <th className="border border-border px-2 py-1.5">Date</th>
                    <th className="border border-border px-2 py-1.5">Time</th>
                    <th className="border border-border px-2 py-1.5">Subject</th>
                    <th className="border border-border px-2 py-1.5 text-right">Full marks</th>
                  </tr>
                </thead>
                <tbody>
                  {[...subs]
                    .sort((a, b) =>
                      `${timetable[a.id]?.exam_date ?? "9"}${timetable[a.id]?.start_time ?? ""}`.localeCompare(
                        `${timetable[b.id]?.exam_date ?? "9"}${timetable[b.id]?.start_time ?? ""}`,
                      ),
                    )
                    .map((sub) => {
                      const t = timetable[sub.id];
                      return (
                        <tr key={sub.id}>
                          <td className="border border-border px-2 py-1.5">
                            {t?.exam_date ? shortDate(t.exam_date) : "—"}
                          </td>
                          <td className="num border border-border px-2 py-1.5">
                            {t?.start_time
                              ? `${timeLabel(t.start_time)}${t.end_time ? ` – ${timeLabel(t.end_time)}` : ""}`
                              : "—"}
                          </td>
                          <td className="border border-border px-2 py-1.5">{sub.name}</td>
                          <td className="num border border-border px-2 py-1.5 text-right">
                            {sub.max_marks}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            ) : (
              <table className="w-full border border-border text-xs">
                <thead>
                  <tr className="bg-muted text-left">
                    <th className="border border-border px-2 py-1.5">Roll</th>
                    <th className="border border-border px-2 py-1.5">Student</th>
                    {subs.map((sub) => (
                      <th key={sub.id} className="border border-border px-2 py-1.5 text-center">
                        {sub.name}
                        <span className="block font-normal">({sub.max_marks})</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {roster.map((st) => (
                    <tr key={st.id}>
                      <td className="num border border-border px-2 py-2">{st.roll_no ?? ""}</td>
                      <td className="border border-border px-2 py-2">{st.full_name}</td>
                      {subs.map((sub) => (
                        <td key={sub.id} className="border border-border px-2 py-2" />
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="mt-8 flex justify-between text-xs text-muted-foreground">
              <p className="border-t border-foreground/60 pt-0.5">Teacher signature</p>
              <AuthorisedSignature label="Principal / Authorised" />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => window.print()}>
              <Printer className="mr-2 size-4" /> Print
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
