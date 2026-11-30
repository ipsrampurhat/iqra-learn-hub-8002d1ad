import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookMarked, Loader2 } from "lucide-react";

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
import { booksQuery, type InvoiceRow } from "@/lib/queries";
import { ONE_TIME_HEADS, monthLabel } from "@/lib/fees";
import { inr } from "@/lib/format";
import { logActivity } from "@/lib/activity";

/** Adds a one-time charge (admission, exam, book bill…) to a student's monthly bill. */
export function AddChargeDialog({
  open,
  onOpenChange,
  invoice,
  student,
  defaultHead = "Admission fee",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: InvoiceRow | null;
  student: { id: string; full_name: string; class_id: string | null } | null;
  defaultHead?: string;
}) {
  const queryClient = useQueryClient();
  const books = useQuery(booksQuery());
  const [head, setHead] = useState(defaultHead);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setHead(defaultHead);
      setAmount("");
      setNote("");
    }
  }, [open, defaultHead]);

  const classBooks = (books.data ?? []).filter((b) => b.class_id === student?.class_id);
  const bookTotal = classBooks.reduce((s, b) => s + Number(b.price), 0);

  const save = useMutation({
    mutationFn: async () => {
      if (!invoice || !student) throw new Error("Create this month's bill first");
      const value = Number(amount);
      if (!value || value <= 0) throw new Error("Enter an amount above zero");
      const { error } = await supabase.from("invoice_extra_charges").insert({
        invoice_id: invoice.id,
        head,
        amount: value,
        note: note.trim() || null,
      });
      if (error) throw error;
      const { error: upErr } = await supabase
        .from("fee_invoices")
        .update({
          extra_charges: Number(invoice.extra_charges ?? 0) + value,
          total_amount: Number(invoice.total_amount) + value,
        })
        .eq("id", invoice.id);
      if (upErr) throw upErr;
      await logActivity({
        action: "fee_charge_added",
        entityType: "fee_invoice",
        entityId: invoice.id,
        entityLabel: `${head} ${inr(value)} for ${student.full_name}`,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["fee_invoices"] });
      void queryClient.invalidateQueries({ queryKey: ["fee_invoices_student"] });
      void queryClient.invalidateQueries({ queryKey: ["invoice_extra_charges"] });
      toast.success(`${head} added to the bill`);
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a charge</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {student?.full_name} · bill for {invoice ? monthLabel(invoice.period_month) : "—"}
        </p>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Charge</Label>
            <Select value={head} onValueChange={setHead}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ONE_TIME_HEADS.map((h) => (
                  <SelectItem key={h} value={h}>
                    {h}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {head === "Book bill" && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted px-3 py-2 text-sm">
              <span className="min-w-0">
                {classBooks.length > 0
                  ? `${classBooks.length} books on this class's list · ${inr(bookTotal)}`
                  : "No book list for this class yet"}
              </span>
              {classBooks.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAmount(String(bookTotal));
                    setNote(classBooks.map((b) => b.title).join(", "));
                  }}
                >
                  <BookMarked className="mr-2 size-4" /> Use list
                </Button>
              )}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="charge_amount">Amount</Label>
            <Input
              id="charge_amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="charge_note">Note (optional)</Label>
            <Input id="charge_note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            Add to bill
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
