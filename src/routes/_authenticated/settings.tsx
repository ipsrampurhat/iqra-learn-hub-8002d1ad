import { useOrgSignature } from "@/lib/branding";
import { pageHead } from "@/lib/seo";
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Check } from "lucide-react";

import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { sessionsQuery, settingsQuery } from "@/lib/queries";
import { logActivity } from "@/lib/activity";
import { useAuth } from "@/lib/auth";
import { removeStored, uploadTo } from "@/lib/storage";
import { Logo } from "@/components/brand/Logo";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => pageHead("Institution settings", "Institution settings for IQRA Public Mission academic support centre."),
  component: SettingsPage,
});

function SettingsPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const settings = useQuery(settingsQuery());
  const sessions = useQuery(sessionsQuery());
  const sigUrl = useOrgSignature().url;

  const [form, setForm] = useState({
    org_name: "",
    tagline: "",
    address: "",
    mobile: "",
    whatsapp: "",
    email: "",
    fee_due_day: "10",
    late_fee_per_day: "0",
    run_by: "",
    reg_no: "",
    pin_code: "",
    signatory_name: "",
    signatory_designation: "",
  });
  const [newSession, setNewSession] = useState("");

  useEffect(() => {
    const s = settings.data;
    if (!s) return;
    setForm({
      org_name: s.org_name ?? "",
      tagline: s.tagline ?? "",
      address: s.address ?? "",
      mobile: s.mobile ?? "",
      whatsapp: s.whatsapp ?? "",
      email: s.email ?? "",
      fee_due_day: String(s.fee_due_day ?? 10),
      late_fee_per_day: String(s.late_fee_per_day ?? 0),
      run_by: s.run_by ?? "",
      reg_no: s.reg_no ?? "",
      pin_code: s.pin_code ?? "",
      signatory_name: s.signatory_name ?? "",
      signatory_designation: s.signatory_designation ?? "",
    });
  }, [settings.data]);

  const saveSettings = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("org_settings").upsert({
        id: true,
        org_name: form.org_name,
        tagline: form.tagline,
        address: form.address || null,
        mobile: form.mobile || null,
        whatsapp: form.whatsapp || null,
        email: form.email || null,
        fee_due_day: Number(form.fee_due_day) || 10,
        late_fee_per_day: Number(form.late_fee_per_day) || 0,
        run_by: form.run_by || null,
        reg_no: form.reg_no || null,
        pin_code: form.pin_code || null,
        signatory_name: form.signatory_name || null,
        signatory_designation: form.signatory_designation || null,
      });
      if (error) throw error;
      await logActivity({ action: "settings_updated", entityType: "settings" });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["org_settings"] });
      toast.success("Institution details saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const uploadLogo = useMutation({
    mutationFn: async (file: File) => {
      if (!file.type.startsWith("image/")) throw new Error("Choose an image file");
      if (file.size > 3 * 1024 * 1024) throw new Error("The logo must be under 3 MB");
      const previous = settings.data?.logo_url ?? null;
      const ref = await uploadTo("org-assets", file, file.name);
      const { error } = await supabase.from("org_settings").upsert({ id: true, logo_url: ref });
      if (error) throw error;
      if (previous) await removeStored(previous);
      await logActivity({ action: "logo_changed", entityType: "settings" });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["org_settings"] });
      toast.success("Logo updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const uploadSignature = useMutation({
    mutationFn: async (file: File) => {
      if (!file.type.startsWith("image/")) throw new Error("Choose an image file");
      if (file.size > 2 * 1024 * 1024) throw new Error("The signature must be under 2 MB");
      const previous = settings.data?.signature_url ?? null;
      const ref = await uploadTo("org-assets", file, file.name);
      const { error } = await supabase.from("org_settings").upsert({ id: true, signature_url: ref });
      if (error) throw error;
      if (previous) await removeStored(previous);
      await logActivity({ action: "signature_changed", entityType: "settings" });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["org_settings"] });
      toast.success("Signature updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeSignature = useMutation({
    mutationFn: async () => {
      const previous = settings.data?.signature_url ?? null;
      const { error } = await supabase.from("org_settings").upsert({ id: true, signature_url: null });
      if (error) throw error;
      if (previous) await removeStored(previous);
      await logActivity({ action: "signature_removed", entityType: "settings" });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["org_settings"] });
      toast.success("Signature removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resetLogo = useMutation({
    mutationFn: async () => {
      const previous = settings.data?.logo_url ?? null;
      const { error } = await supabase.from("org_settings").upsert({ id: true, logo_url: null });
      if (error) throw error;
      if (previous) await removeStored(previous);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["org_settings"] });
      toast.success("Back to the built-in emblem");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addSession = useMutation({
    mutationFn: async () => {
      const startYear = Number(newSession.slice(0, 4));
      if (!startYear) throw new Error("Use a label like 2026-2027");
      const { error } = await supabase
        .from("academic_sessions")
        .insert({ label: newSession, start_year: startYear });
      if (error) throw error;
      await logActivity({
        action: "session_created",
        entityType: "session",
        entityLabel: newSession,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["academic_sessions"] });
      setNewSession("");
      toast.success("Academic session added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const makeCurrent = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from("academic_sessions").update({ is_current: false }).neq("id", id);
      const { error } = await supabase
        .from("academic_sessions")
        .update({ is_current: true })
        .eq("id", id);
      if (error) throw error;
      await supabase.from("org_settings").upsert({ id: true, current_session_id: id });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["academic_sessions"] });
      void queryClient.invalidateQueries({ queryKey: ["org_settings"] });
      toast.success("Current session updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!can("settings.manage")) {
    return (
      <AppShell>
        <PageHeader title="Settings" description="Only a Super Admin can change these settings." />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Administration"
        title="Institution settings"
        description="These details appear on ID cards, receipts and reports."
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-card">
          <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold">
            Institution profile
          </h2>
          <form
            className="grid gap-4 p-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              saveSettings.mutate();
            }}
          >
            <div className="flex items-center gap-4 rounded-md border border-border p-3 sm:col-span-2">
              <Logo size={56} />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-medium">School logo</p>
                <p className="text-xs text-muted-foreground">
                  Shown in the menu and on ID cards, receipts and letters. Square images work best.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button asChild size="sm" variant="outline" disabled={uploadLogo.isPending}>
                    <label className="cursor-pointer">
                      {uploadLogo.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                      Change logo
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadLogo.mutate(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </Button>
                  {settings.data?.logo_url && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => resetLogo.mutate()}
                      disabled={resetLogo.isPending}
                    >
                      Use built-in emblem
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <div className="space-y-3 rounded-md border border-border p-3 sm:col-span-2">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium">Authorised signature</p>
                  <p className="text-xs text-muted-foreground">
                    Printed on ID cards, receipts, mark sheets, salary slips and letters. A signature on white or transparent background works best.
                  </p>
                </div>
                <div className="grid h-14 w-32 shrink-0 place-items-center rounded border border-dashed border-border bg-white">
                  {sigUrl ? (
                    <img src={sigUrl} alt="Authorised signature" className="max-h-12 max-w-28 object-contain" />
                  ) : (
                    <span className="text-[0.65rem] text-muted-foreground">No signature</span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" variant="outline" disabled={uploadSignature.isPending}>
                  <label className="cursor-pointer">
                    {uploadSignature.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                    {settings.data?.signature_url ? "Change signature" : "Upload signature"}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadSignature.mutate(f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </Button>
                {settings.data?.signature_url && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => removeSignature.mutate()} disabled={removeSignature.isPending}>
                    Remove signature
                  </Button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="signatory_name">Signer's name</Label>
                  <Input id="signatory_name" value={form.signatory_name} onChange={(e) => setForm({ ...form, signatory_name: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="signatory_designation">Designation</Label>
                  <Input id="signatory_designation" placeholder="e.g. Secretary" value={form.signatory_designation} onChange={(e) => setForm({ ...form, signatory_designation: e.target.value })} />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">Save the details below to update the name and designation.</p>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="org_name">Institution name</Label>
              <Input
                id="org_name"
                value={form.org_name}
                onChange={(e) => setForm({ ...form, org_name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="tagline">Tagline</Label>
              <Input
                id="tagline"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="run_by">Run by (trust / society)</Label>
              <Input
                id="run_by"
                value={form.run_by}
                onChange={(e) => setForm({ ...form, run_by: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg_no">Govt. registration number</Label>
              <Input
                id="reg_no"
                value={form.reg_no}
                onChange={(e) => setForm({ ...form, reg_no: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pin_code">PIN code</Label>
              <Input
                id="pin_code"
                inputMode="numeric"
                value={form.pin_code}
                onChange={(e) => setForm({ ...form, pin_code: e.target.value })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="address">Address</Label>
              <Textarea
                id="address"
                rows={2}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mobile">Mobile</Label>
              <Input
                id="mobile"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="whatsapp">WhatsApp</Label>
              <Input
                id="whatsapp"
                value={form.whatsapp}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fee_due_day">Fee due day of month</Label>
              <Input
                id="fee_due_day"
                inputMode="numeric"
                value={form.fee_due_day}
                onChange={(e) => setForm({ ...form, fee_due_day: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="late_fee">Late fee per day</Label>
              <Input
                id="late_fee"
                inputMode="decimal"
                value={form.late_fee_per_day}
                onChange={(e) => setForm({ ...form, late_fee_per_day: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={saveSettings.isPending}>
                {saveSettings.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                Save details
              </Button>
            </div>
          </form>
        </section>

        <section className="rounded-lg border border-border bg-card">
          <h2 className="border-b border-border px-4 py-2.5 text-sm font-semibold">
            Academic sessions
          </h2>
          <div className="space-y-3 p-4">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                addSession.mutate();
              }}
            >
              <Input
                value={newSession}
                onChange={(e) => setNewSession(e.target.value)}
                placeholder="e.g. 2026-2027"
              />
              <Button type="submit" variant="outline" disabled={addSession.isPending}>
                Add
              </Button>
            </form>
            <ul className="divide-y divide-border rounded-md border border-border">
              {(sessions.data ?? []).map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="num flex-1 text-sm">{s.label}</span>
                  {s.is_current ? (
                    <Badge className="bg-success text-success-foreground">
                      <Check className="mr-1 size-3" /> Current
                    </Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => makeCurrent.mutate(s.id)}
                      disabled={makeCurrent.isPending}
                    >
                      Make current
                    </Button>
                  )}
                </li>
              ))}
              {(sessions.data ?? []).length === 0 && (
                <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                  No sessions yet.
                </li>
              )}
            </ul>
            <p className="text-xs text-muted-foreground">
              Past sessions are never removed — student history stays linked to the session it
              belongs to.
            </p>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
