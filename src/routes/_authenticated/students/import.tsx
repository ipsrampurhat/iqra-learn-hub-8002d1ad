import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Download, FileUp, Loader2, XCircle } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { classesQuery, sectionsQuery, sessionsQuery } from "@/lib/queries";
import { IMPORT_COLUMNS, parseImportRows, type ParsedRow } from "@/lib/student-import";
import { logActivity } from "@/lib/activity";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/students/import")({
  component: ImportPage,
});

function ImportPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const classes = useQuery(classesQuery());
  const sections = useQuery(sectionsQuery());
  const sessions = useQuery(sessionsQuery());
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [done, setDone] = useState<number | null>(null);

  const good = rows.filter((r) => r.payload);
  const bad = rows.filter((r) => !r.payload);

  async function downloadTemplate() {
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.aoa_to_sheet([
      IMPORT_COLUMNS.map((c) => c.label),
      ["Rahim Sk", "Class V", "", "12", "2016-04-15", "Male", "", "Karim Sk", "Amina Bibi", "Karim Sk", "Father", "9876543210", "9876543210", "Rampurhat High School", "Sanghata Para", "Rampurhat", "Rampurhat", "Birbhum", "731224", "", "", "0", "0", "0", "0", "0", "0", "0"],
    ]);
    ws["!cols"] = IMPORT_COLUMNS.map((c) => ({ wch: Math.max(12, c.label.length + 2) }));
    const classSheet = XLSX.utils.aoa_to_sheet([["Classes you can use"], ...(classes.data ?? []).map((c) => [c.name])]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Students");
    XLSX.utils.book_append_sheet(wb, classSheet, "Classes");
    XLSX.writeFile(wb, "iqra-student-upload-template.xlsx");
  }

  async function onFile(file: File) {
    setDone(null);
    setFileName(file.name);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const sheet = wb.Sheets[wb.SheetNames[0] ?? ""];
      if (!sheet) throw new Error("The file has no sheets");
      const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: true });
      const current = sessions.data?.find((s) => s.is_current)?.id ?? null;
      const parsed = parseImportRows(data, classes.data ?? [], sections.data ?? [], current);
      if (parsed.length === 0) throw new Error("No student rows found under the header row");
      setRows(parsed);
    } catch (e) {
      setRows([]);
      toast.error(e instanceof Error ? e.message : "Could not read this file");
    }
  }

  const importAll = useMutation({
    mutationFn: async () => {
      let count = 0;
      for (const r of good) {
        const p = r.payload!;
        const year = new Date(String(p["admission_date"])).getFullYear() || new Date().getFullYear();
        const { data: code, error: codeErr } = await supabase.rpc("generate_student_code", { _year: year });
        if (codeErr) throw codeErr;
        const { data, error } = await supabase
          .from("students")
          .insert({ ...p, student_code: code as string } as never)
          .select("id")
          .single();
        if (error) throw new Error(`Row ${r.line} (${r.name}): ${error.message}`);
        await supabase.from("student_class_history").insert({
          student_id: data.id,
          class_id: (p["class_id"] as string) ?? null,
          session_id: (p["session_id"] as string) ?? null,
          roll_no: (p["roll_no"] as string) ?? null,
          event: "admission",
          effective_date: String(p["admission_date"]),
        });
        count++;
      }
      await logActivity({
        action: "students_imported",
        entityType: "student",
        entityLabel: `${count} students from ${fileName}`,
      });
      return count;
    },
    onSuccess: (count) => {
      void queryClient.invalidateQueries({ queryKey: ["students"] });
      setDone(count);
      setRows([]);
      toast.success(`${count} students admitted`);
    },
    onError: (e: Error) => {
      void queryClient.invalidateQueries({ queryKey: ["students"] });
      toast.error(e.message);
    },
  });

  if (!can("students.manage")) {
    return (
      <AppShell>
        <PageHeader title="Bulk upload" description="You do not have permission to admit students." />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Admissions"
        title="Bulk upload from Excel"
        description="Download the template, fill one student per row, then upload it. Nothing is saved until you confirm."
        actions={
          <Button asChild variant="ghost">
            <Link to="/students">
              <ArrowLeft className="mr-2 size-4" /> All students
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-5">
          <p className="label-caps">Step 1</p>
          <h2 className="mt-1 font-semibold">Get the template</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Name and class are required. Class must match a class name (e.g. “Class V”, “LKG”).
            Leave the guide fee empty to use the class's standard fee.
          </p>
          <Button className="mt-3" variant="outline" onClick={() => void downloadTemplate()}>
            <Download className="mr-2 size-4" /> Download template
          </Button>
        </div>
        <div className="rounded-lg border border-border bg-card p-5">
          <p className="label-caps">Step 2</p>
          <h2 className="mt-1 font-semibold">Upload the filled sheet</h2>
          <p className="mt-1 text-sm text-muted-foreground">Excel (.xlsx, .xls) or CSV files.</p>
          <Button asChild className="mt-3">
            <label className="cursor-pointer">
              <FileUp className="mr-2 size-4" /> Choose file
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onFile(f);
                  e.target.value = "";
                }}
              />
            </label>
          </Button>
          {fileName && <p className="mt-2 truncate text-xs text-muted-foreground">{fileName}</p>}
        </div>
      </div>

      {done !== null && (
        <div className="mt-5 rounded-lg border border-success/40 bg-success-soft px-4 py-3 text-sm">
          {done} students were admitted with new student IDs.{" "}
          <Link to="/students" className="font-medium underline">
            View students
          </Link>
        </div>
      )}

      {rows.length > 0 && (
        <section className="mt-5">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge className="bg-success text-success-foreground">{good.length} ready</Badge>
            {bad.length > 0 && <Badge variant="destructive">{bad.length} need fixing</Badge>}
            <div className="ml-auto">
              <Button onClick={() => importAll.mutate()} disabled={good.length === 0 || importAll.isPending}>
                {importAll.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                Admit {good.length} students
              </Button>
            </div>
          </div>
          {bad.length > 0 && (
            <p className="mb-2 text-xs text-muted-foreground">
              Rows with problems are skipped. Fix them in the sheet and upload again later.
            </p>
          )}
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Row</th>
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-4 py-2.5 font-medium">Class</th>
                  <th className="px-4 py-2.5 font-medium">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.line} className={r.payload ? "" : "bg-destructive/5"}>
                    <td className="num px-4 py-2 text-muted-foreground">{r.line}</td>
                    <td className="px-4 py-2 font-medium">{r.name || "—"}</td>
                    <td className="px-4 py-2">{r.className || "—"}</td>
                    <td className="px-4 py-2">
                      {r.payload ? (
                        <span className="inline-flex items-center gap-1 text-success">
                          <CheckCircle2 className="size-4" /> Ready
                        </span>
                      ) : (
                        <span className="inline-flex items-start gap-1 text-destructive">
                          <XCircle className="mt-0.5 size-4 shrink-0" /> {r.errors.join("; ")}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </AppShell>
  );
}
