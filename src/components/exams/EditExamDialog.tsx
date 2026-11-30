import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { supabase } from "@/integrations/supabase/client";
import { classesQuery, type ExamSubjectRow } from "@/lib/queries";
import { EXAM_TYPES } from "@/lib/exams";
import { logActivity } from "@/lib/activity";

type ExamLike = {
  id: string;
  name: string;
  exam_type: string;
  class_id: string | null;
  start_date: string | null;
};

type SubjectDraft = {
  id: string;
  name: string;
  max_marks: string;
  pass_marks: string;
  remove: boolean;
};

export function EditExamDialog({
  open,
  onOpenChange,
  exam,
  subjects,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exam: ExamLike;
  subjects: ExamSubjectRow[];
}) {
  const queryClient = useQueryClient();
  const classes = useQuery(classesQuery());
  const [form, setForm] = useState({ name: "", exam_type: "", class_id: "", start_date: "" });
  const [subs, setSubs] = useState<SubjectDraft[]>([]);

  useEffect(() => {
    if (!open) return;
    setForm({
      name: exam.name,
      exam_type: exam.exam_type,
      class_id: exam.class_id ?? "",
      start_date: exam.start_date ?? "",
    });
    setSubs(
      subjects.map((s) => ({
        id: s.id,
        name: s.name,
        max_marks: String(s.max_marks),
        pass_marks: String(s.pass_marks),
        remove: false,
      })),
    );
  }, [open, exam, subjects]);

  const save = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error("Enter the exam name");
      for (const s of subs.filter((x) => !x.remove)) {
        if (
          !s.name.trim() ||
          !Number.isFinite(Number(s.max_marks)) ||
          Number(s.max_marks) <= 0 ||
          !Number.isFinite(Number(s.pass_marks)) ||
          Number(s.pass_marks) < 0 ||
          Number(s.pass_marks) > Number(s.max_marks)
        )
          throw new Error("Check subject names, full marks and pass marks");
      }
      const { error } = await supabase
        .from("exams")
        .update({
          name: form.name.trim(),
          exam_type: form.exam_type,
          class_id: form.class_id || null,
          start_date: form.start_date || null,
        })
        .eq("id", exam.id);
      if (error) throw error;

      for (const s of subs) {
        if (s.remove) {
          const d = await supabase
            .from("exam_subjects")
            .update({ is_active: false })
            .eq("id", s.id);
          if (d.error) throw d.error;
          continue;
        }
        if (!s.name.trim()) throw new Error("Every subject needs a name");
        const u = await supabase
          .from("exam_subjects")
          .update({
            name: s.name.trim(),
            max_marks: Number(s.max_marks) || 100,
            pass_marks: Number(s.pass_marks) || 0,
          })
          .eq("id", s.id);
        if (u.error) throw u.error;
      }
      await logActivity({
        action: "exam_updated",
        entityType: "exam",
        entityId: exam.id,
        entityLabel: form.name.trim(),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["exam", exam.id] });
      void queryClient.invalidateQueries({ queryKey: ["exams"] });
      void queryClient.invalidateQueries({ queryKey: ["exam_subjects"] });
      void queryClient.invalidateQueries({ queryKey: ["exam_marks", exam.id] });
      toast.success("Exam updated");
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const patch = (id: string, change: Partial<SubjectDraft>) =>
    setSubs((prev) => prev.map((s) => (s.id === id ? { ...s, ...change } : s)));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit exam</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="edit_exam_name">Exam name</Label>
            <Input
              id="edit_exam_name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select
              value={form.exam_type}
              onValueChange={(v) => setForm({ ...form, exam_type: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXAM_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Class</Label>
            <Select value={form.class_id} onValueChange={(v) => setForm({ ...form, class_id: v })}>
              <SelectTrigger>
                <SelectValue placeholder="Choose class" />
              </SelectTrigger>
              <SelectContent>
                {(classes.data ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit_exam_date">Start date</Label>
            <Input
              id="edit_exam_date"
              type="date"
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
            />
          </div>
        </div>

        <div className="mt-2 space-y-2">
          <p className="text-sm font-semibold">Subjects</p>
          {subs.length === 0 && (
            <p className="text-sm text-muted-foreground">No subjects yet. Use “Add subject”.</p>
          )}
          {subs.map((s) => (
            <div
              key={s.id}
              className={`grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_auto] items-end gap-2 ${s.remove ? "opacity-40" : ""}`}
            >
              <div className="space-y-1">
                <Label className="text-xs">Name</Label>
                <Input
                  value={s.name}
                  disabled={s.remove}
                  onChange={(e) => patch(s.id, { name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Full</Label>
                <Input
                  inputMode="decimal"
                  value={s.max_marks}
                  disabled={s.remove}
                  onChange={(e) => patch(s.id, { max_marks: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Pass</Label>
                <Input
                  inputMode="decimal"
                  value={s.pass_marks}
                  disabled={s.remove}
                  onChange={(e) => patch(s.id, { pass_marks: e.target.value })}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={s.remove ? `Keep ${s.name}` : `Remove ${s.name}`}
                onClick={() => patch(s.id, { remove: !s.remove })}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          {subs.some((s) => s.remove) && (
            <p className="text-xs text-destructive">
              Removed subjects and their marks remain stored in history.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
