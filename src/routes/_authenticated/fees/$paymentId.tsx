import { AuthorisedSignature } from "@/components/print/AuthorisedSignature";
import { pageHead } from "@/lib/seo";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Ban, Printer } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Letterhead } from "@/components/print/Letterhead";
import { supabase } from "@/integrations/supabase/client";
import {
  classesQuery,
  paymentQuery,
  studentInvoicesQuery,
  studentQuery,
  invoiceChargesQuery,
} from "@/lib/queries";
import { inr, shortDate } from "@/lib/format";
import { MONTHLY_HEADS, modeLabel, monthLabel } from "@/lib/fees";
import { logActivity } from "@/lib/activity";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/fees/$paymentId")({
  head: () => pageHead("Fee receipt", "Fee receipt for IQRA Public Mission academic support centre."),
  component: ReceiptPage,
});

function ReceiptPage() {
  const { paymentId } = useParams({ from: "/_authenticated/fees/$paymentId" });
  const { can } = useAuth();
  const queryClient = useQueryClient();

  const payment = useQuery(paymentQuery(paymentId));
  const classes = useQuery(classesQuery());
  const student = useQuery({
    ...studentQuery(payment.data?.student_id ?? ""),
    enabled: !!payment.data?.student_id,
  });
  const invoices = useQuery({
    ...studentInvoicesQuery(payment.data?.student_id ?? ""),
    enabled: !!payment.data?.student_id,
  });
  const invoice = invoices.data?.find((i) => i.id === payment.data?.invoice_id) ?? null;
  const invoiceMonth = invoice?.period_month ?? null;
  const charges = useQuery(invoiceChargesQuery(invoice ? [invoice.id] : []));
  const billLines: [string, number][] = invoice
    ? [
        ...MONTHLY_HEADS.map(
          (h) => [h.label, Number(invoice[h.invoiceKey as keyof typeof invoice] ?? 0)] as [string, number],
        ).filter(([, v]) => v > 0),
        ...(charges.data ?? []).map((c) => [c.head, Number(c.amount)] as [string, number]),
      ]
    : [];


  const cancel = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("fee_payments")
        .update({ is_cancelled: true })
        .eq("id", paymentId);
      if (error) throw error;
      await logActivity({
        action: "receipt_cancelled",
        entityType: "payment",
        entityId: paymentId,
        entityLabel: payment.data?.receipt_no ?? null,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["fee_payment", paymentId] });
      void queryClient.invalidateQueries({ queryKey: ["fee_payments"] });
      toast.success("Receipt marked cancelled — the record is kept for history");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (payment.isPending) {
    return (
      <AppShell>
        <Skeleton className="h-64" />
      </AppShell>
    );
  }

  const p = payment.data;
  if (!p) {
    return (
      <AppShell>
        <PageHeader title="Receipt not found" />
        <Button asChild variant="outline">
          <Link to="/fees">Back to fees</Link>
        </Button>
      </AppShell>
    );
  }

  const s = student.data;
  const className = classes.data?.find((c) => c.id === s?.class_id)?.name ?? "—";

  return (
    <AppShell>
      <PageHeader
        eyebrow="Fee receipt"
        title={p.receipt_no}
        description={`${inr(p.amount)} received on ${shortDate(p.paid_on)} by ${modeLabel(p.mode)}`}
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="mr-2 size-4" /> Print receipt
            </Button>
            {can("fees.manage") && !p.is_cancelled && (
              <Button variant="outline" onClick={() => cancel.mutate()} disabled={cancel.isPending}>
                <Ban className="mr-2 size-4" /> Cancel receipt
              </Button>
            )}
            <Button asChild variant="ghost">
              <Link to="/fees">
                <ArrowLeft className="mr-2 size-4" /> Back
              </Link>
            </Button>
          </>
        }
      />

      {p.is_cancelled && (
        <div className="mb-5 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          This receipt is cancelled. It stays on record so the history remains complete.
        </div>
      )}

      <div id="print-surface" className="mx-auto max-w-2xl rounded-lg border border-border bg-card p-6">
        <Letterhead title="Fee receipt" />
        <div className="flex items-center justify-between pt-3 text-sm">
          <p className="num font-semibold text-primary">{p.receipt_no}</p>
          <p className="num text-muted-foreground">{shortDate(p.paid_on)}</p>
        </div>

        <dl className="grid gap-x-6 gap-y-2 py-4 text-sm sm:grid-cols-2">
          <Row label="Student" value={s?.full_name ?? "—"} />
          <Row label="Student ID" value={s?.student_code ?? "—"} />
          <Row label="Class" value={className} />
          <Row label="Roll number" value={s?.roll_no ?? "—"} />
          <Row label="Guardian" value={s?.guardian_name ?? s?.father_name ?? "—"} />
          <Row label="Mobile" value={s?.guardian_mobile ?? "—"} />
        </dl>

        <table className="w-full border-t border-border text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
              <th className="py-2 font-medium">Particulars</th>
              <th className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {billLines.length === 0 ? (
              <tr>
                <td className="py-2">
                  Monthly fee{invoiceMonth ? ` — ${monthLabel(invoiceMonth)}` : ""}
                </td>
                <td className="num py-2 text-right">{inr(p.amount)}</td>
              </tr>
            ) : (
              <>
                {billLines.map(([label, value], i) => (
                  <tr key={`${label}-${i}`}>
                    <td className="py-1.5">{label}</td>
                    <td className="num py-1.5 text-right">{inr(value)}</td>
                  </tr>
                ))}
                {invoice && Number(invoice.discount) > 0 && (
                  <tr>
                    <td className="py-1.5">Discount / concession</td>
                    <td className="num py-1.5 text-right">− {inr(invoice.discount)}</td>
                  </tr>
                )}
                <tr className="font-medium">
                  <td className="py-1.5">
                    Bill total{invoiceMonth ? ` — ${monthLabel(invoiceMonth)}` : ""}
                  </td>
                  <td className="num py-1.5 text-right">{inr(invoice?.total_amount ?? 0)}</td>
                </tr>
              </>
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-border font-semibold">
              <td className="py-2">Total received</td>
              <td className="num py-2 text-right">{inr(p.amount)}</td>
            </tr>
          </tfoot>
        </table>

        <div className="mt-4 space-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
          <p>Payment mode: {modeLabel(p.mode)}{p.reference ? ` · Ref ${p.reference}` : ""}</p>
          {p.remarks && <p>Remarks: {p.remarks}</p>}
          <p>Received by: {p.collected_by_name ?? "Office"}</p>
        </div>

        <div className="mt-8 flex items-end justify-between text-xs text-muted-foreground">
          <p>Computer generated receipt.</p>
          <AuthorisedSignature />
        </div>
      </div>
    </AppShell>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <dt className="w-28 shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 break-words">{value}</dd>
    </div>
  );
}
