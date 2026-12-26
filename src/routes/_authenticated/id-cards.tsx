import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Printer, Search } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { IdCardFace, staffCard, studentCard, type IdCardData } from "@/components/print/IdCards";
import { IdCardPrintDialog } from "@/components/print/IdCardPrintDialog";
import { classesQuery, sectionsQuery, studentsQuery, teachersQuery } from "@/lib/queries";
import { useAuth } from "@/lib/auth";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/id-cards")({
  head: () => pageHead("ID cards", "Print student and staff ID cards for IQRA Public Mission."),
  component: IdCardsPage,
});

function IdCardsPage() {
  const { can } = useAuth();
  const canStaff = can("teachers.view");
  const [who, setWho] = useState<"students" | "staff">("students");
  const [classId, setClassId] = useState("all");
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [printOpen, setPrintOpen] = useState(false);

  const students = useQuery(studentsQuery());
  const teachers = useQuery({ ...teachersQuery(), enabled: canStaff });
  const classes = useQuery(classesQuery());
  const sections = useQuery(sectionsQuery());

  const cards = useMemo<IdCardData[]>(() => {
    const q = term.trim().toLowerCase();
    const match = (c: IdCardData) =>
      !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
    if (who === "staff") {
      return (teachers.data ?? [])
        .filter((t) => t.status === "active")
        .map((t) => staffCard(t))
        .filter(match);
    }
    return (students.data ?? [])
      .filter((s) => s.status === "active" && (classId === "all" || s.class_id === classId))
      .map((s) =>
        studentCard(
          s,
          classes.data?.find((c) => c.id === s.class_id)?.name ?? "Unassigned",
          sections.data?.find((x) => x.id === s.section_id)?.name ?? null,
        ),
      )
      .filter(match);
  }, [who, term, classId, students.data, teachers.data, classes.data, sections.data]);

  const chosen = cards.filter((c) => picked.has(c.key));
  const allPicked = cards.length > 0 && chosen.length === cards.length;
  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <AppShell>
      <PageHeader
        eyebrow="People"
        title="ID cards"
        description="Tick the people you want and print their cards together on one sheet."
        actions={
          <Button onClick={() => setPrintOpen(true)} disabled={chosen.length === 0}>
            <Printer className="mr-2 size-4" /> Print {chosen.length} {chosen.length === 1 ? "card" : "cards"}
          </Button>
        }
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-[10rem_12rem_minmax(0,1fr)_auto]">
        <Select
          value={who}
          onValueChange={(v) => {
            setWho(v as "students" | "staff");
            setPicked(new Set());
          }}
        >
          <SelectTrigger aria-label="Card type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="students">Students</SelectItem>
            {canStaff && <SelectItem value="staff">Staff</SelectItem>}
          </SelectContent>
        </Select>
        {who === "students" ? (
          <Select value={classId} onValueChange={setClassId}>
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
        ) : (
          <span />
        )}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search name or ID"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </div>
        <Button
          variant="outline"
          disabled={cards.length === 0}
          onClick={() => setPicked(allPicked ? new Set() : new Set(cards.map((c) => c.key)))}
        >
          {allPicked ? "Clear all" : "Select all"}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => (
          <label
            key={c.key}
            className={`block cursor-pointer rounded-lg border bg-card p-3 transition ${
              picked.has(c.key) ? "border-primary ring-2 ring-primary/30" : "border-border"
            }`}
          >
            <span className="mb-2 flex items-center gap-2 text-sm font-medium">
              <Checkbox
                checked={picked.has(c.key)}
                onCheckedChange={() => toggle(c.key)}
                aria-label={`Select ${c.name}`}
              />
              <span className="min-w-0 truncate">{c.name}</span>
              <span className="num ml-auto shrink-0 text-xs text-muted-foreground">{c.code}</span>
            </span>
            <span className="id-card-face block overflow-hidden rounded-md border border-border">
              <IdCardFace card={c} />
            </span>
          </label>
        ))}
        {cards.length === 0 && (
          <p className="rounded-lg border border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground sm:col-span-2 xl:col-span-3">
            {students.isPending ? "Loading…" : "Nobody matches this view."}
          </p>
        )}
      </div>

      <IdCardPrintDialog open={printOpen} onOpenChange={setPrintOpen} cards={chosen} />
    </AppShell>
  );
}
