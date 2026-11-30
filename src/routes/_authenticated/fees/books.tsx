import { pageHead } from "@/lib/seo";
import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Plus, Printer, Trash2 } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Letterhead } from "@/components/print/Letterhead";
import { supabase } from "@/integrations/supabase/client";
import { booksQuery, classesQuery } from "@/lib/queries";
import { inr } from "@/lib/format";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/fees/books")({
  head: () => pageHead("Book list", "Book list for IQRA Public Mission academic support centre."),
  component: BookListPage,
});

function BookListPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const classes = useQuery(classesQuery());
  const books = useQuery(booksQuery());
  const [classId, setClassId] = useState("");
  const [form, setForm] = useState({ title: "", publisher: "", price: "" });

  const activeClass = classId || classes.data?.[0]?.id || "";
  const list = useMemo(
    () => (books.data ?? []).filter((b) => b.class_id === activeClass),
    [books.data, activeClass],
  );
  const total = list.reduce((s, b) => s + Number(b.price), 0);
  const className = classes.data?.find((c) => c.id === activeClass)?.name ?? "";
  const editable = can("fees.manage");

  const add = useMutation({
    mutationFn: async () => {
      if (!activeClass) throw new Error("Choose a class");
      if (!form.title.trim()) throw new Error("Enter the book name");
      const { error } = await supabase.from("book_list_items").insert({
        class_id: activeClass,
        title: form.title.trim(),
        publisher: form.publisher.trim() || null,
        price: Number(form.price) || 0,
        sort_order: list.length,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["book_list_items"] });
      setForm({ title: "", publisher: "", price: "" });
      toast.success("Book added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("book_list_items").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["book_list_items"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <AppShell>
      <PageHeader
        eyebrow="Fees"
        title="Book list"
        description="Books each class needs, with prices. Add the list to a student's bill from Fees → Charge → Book bill."
        actions={
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="mr-2 size-4" /> Print list
          </Button>
        }
      />

      <div className="mb-4 max-w-xs">
        <Select value={activeClass} onValueChange={setClassId}>
          <SelectTrigger aria-label="Class">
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

      {editable && (
        <form
          className="mb-4 grid gap-2 rounded-lg border border-border bg-card p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_8rem_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="book_title">Book</Label>
            <Input
              id="book_title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="book_publisher">Publisher</Label>
            <Input
              id="book_publisher"
              value={form.publisher}
              onChange={(e) => setForm({ ...form, publisher: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="book_price">Price</Label>
            <Input
              id="book_price"
              inputMode="decimal"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
            />
          </div>
          <Button type="submit" disabled={add.isPending}>
            {add.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Plus className="mr-2 size-4" />}
            Add book
          </Button>
        </form>
      )}

      <div id="print-surface" className="rounded-lg border border-border bg-card">
        <div className="hidden p-4 print:block">
          <Letterhead title={`Book list — ${className}`} />
        </div>
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">#</th>
              <th className="px-4 py-2.5 font-medium">Book</th>
              <th className="px-4 py-2.5 font-medium">Publisher</th>
              <th className="px-4 py-2.5 text-right font-medium">Price</th>
              {editable && <th className="px-4 py-2.5 print:hidden" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {list.map((b, i) => (
              <tr key={b.id}>
                <td className="num px-4 py-2 text-muted-foreground">{i + 1}</td>
                <td className="px-4 py-2 font-medium">{b.title}</td>
                <td className="px-4 py-2 text-muted-foreground">{b.publisher ?? "—"}</td>
                <td className="num px-4 py-2 text-right">{inr(b.price)}</td>
                {editable && (
                  <td className="px-4 py-2 text-right print:hidden">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Remove ${b.title}`}
                      onClick={() => remove.mutate(b.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
            {list.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                  No books listed for this class yet.
                </td>
              </tr>
            )}
          </tbody>
          {list.length > 0 && (
            <tfoot>
              <tr className="border-t border-border font-semibold">
                <td colSpan={3} className="px-4 py-2.5">
                  Total book bill
                </td>
                <td className="num px-4 py-2.5 text-right">{inr(total)}</td>
                {editable && <td className="print:hidden" />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </AppShell>
  );
}
