import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";

import { Logo } from "@/components/brand/Logo";
import { AuthorisedSignature } from "@/components/print/AuthorisedSignature";
import { settingsQuery } from "@/lib/queries";
import { signedUrl } from "@/lib/storage";

export type IdCardData = {
  key: string;
  title: "Student Identity Card" | "Staff Identity Card";
  name: string;
  code: string;
  /** Stored "bucket/path" reference of the photo. */
  photoRef: string | null;
  rows: [string, string][];
};

export function studentCard(
  s: {
    id: string;
    full_name: string;
    student_code: string;
    photo_url: string | null;
    father_name: string | null;
    guardian_mobile: string | null;
    bus_number: string | null;
  },
  className: string,
  sectionName?: string | null,
): IdCardData {
  const rows: [string, string][] = [
    ["Class", `${className}${sectionName ? ` · ${sectionName}` : ""}`],
    ["Father", s.father_name ?? "—"],
    ["Contact", s.guardian_mobile ?? "—"],
  ];
  if (s.bus_number) rows.push(["Bus", s.bus_number]);
  return {
    key: s.id,
    title: "Student Identity Card",
    name: s.full_name,
    code: s.student_code,
    photoRef: s.photo_url,
    rows,
  };
}

export function staffCard(t: {
  id: string;
  full_name: string;
  teacher_code: string;
  photo_url: string | null;
  designation: string | null;
  subject: string | null;
  mobile: string | null;
}): IdCardData {
  return {
    key: t.id,
    title: "Staff Identity Card",
    name: t.full_name,
    code: t.teacher_code,
    photoRef: t.photo_url,
    rows: [
      ["Role", t.designation ?? "Teacher"],
      ["Subject", t.subject ?? "—"],
      ["Contact", t.mobile ?? "—"],
    ],
  };
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex gap-1.5 text-[0.6rem] leading-snug">
      <span className="w-12 shrink-0 uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate">{value}</span>
    </p>
  );
}

/** The ID card artwork. Fills its parent; sideways by default, upright on request. */
export function IdCardFace({ card, upright = false }: { card: IdCardData; upright?: boolean }) {
  const org = useQuery(settingsQuery()).data;
  const photo = useQuery({
    queryKey: ["signed-photo", card.photoRef],
    queryFn: () => signedUrl(card.photoRef),
    enabled: !!card.photoRef,
    staleTime: 45 * 60 * 1000,
  });
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    void QRCode.toDataURL(card.code, { margin: 0, width: 200 }).then(setQr);
  }, [card.code]);

  const orgName = org?.org_name ?? "IQRA Public Mission";
  const regLine = org?.reg_no ? `Govt. Reg. No ${org.reg_no}` : null;
  const photoBox = (cls: string) => (
    <div className={`${cls} shrink-0 overflow-hidden rounded border border-border bg-muted`}>
      {photo.data ? (
        <img src={photo.data} alt={card.name} loading="eager" className="size-full object-cover" />
      ) : (
        <div className="grid size-full place-items-center text-[0.55rem] text-muted-foreground">
          No photo
        </div>
      )}
    </div>
  );
  const footer = (
    <p className="min-w-0 truncate text-[0.55rem] text-muted-foreground">
      {org?.run_by && <span className="block truncate">{org.run_by}</span>}
      {org?.address ?? "Address not set"} {org?.mobile ? `· ${org.mobile}` : ""}
    </p>
  );

  if (upright) {
    return (
      <div className="flex size-full flex-col overflow-hidden bg-card text-foreground">
        <div className="flex shrink-0 flex-col items-center gap-0.5 bg-primary-deep px-2 py-1.5 text-center text-primary-foreground">
          <Logo size={26} eager />
          <p className="font-display text-[0.75rem] font-semibold leading-tight">{orgName}</p>
          <p className="text-[0.5rem] uppercase tracking-[0.12em] text-primary-foreground/70">
            {card.title}
          </p>
          {regLine && <p className="text-[0.45rem] text-primary-foreground/70">{regLine}</p>}
        </div>
        <div className="flex min-h-0 flex-1 flex-col items-center gap-1 px-3 py-1.5">
          {photoBox("size-20")}
          <p className="w-full shrink-0 truncate text-center text-sm font-semibold leading-tight">
            {card.name}
          </p>
          <p className="num shrink-0 text-[0.65rem] leading-none text-primary">{card.code}</p>
          <div className="w-full shrink-0 space-y-0.5">
            {card.rows.map(([l, v]) => (
              <Row key={l} label={l} value={v} />
            ))}
          </div>
          <div className="mt-auto flex w-full shrink-0 items-end justify-between gap-2">
            {qr ? <img src={qr} alt="" className="size-10 shrink-0" /> : <span />}
            <AuthorisedSignature size="sm" label="Authorised sign" className="shrink-0" />
          </div>
        </div>
        <div className="shrink-0 border-t border-border bg-muted px-2 py-1 text-center">{footer}</div>
      </div>
    );
  }

  return (
    <div className="flex size-full flex-col overflow-hidden bg-card text-foreground">
      <div className="flex items-center gap-2 bg-primary-deep px-3 py-2 text-primary-foreground">
        <Logo size={28} eager />
        <div className="min-w-0">
          <p className="truncate font-display text-[0.8rem] font-semibold leading-tight">
            {orgName}
          </p>
          <p className="truncate text-[0.55rem] uppercase tracking-[0.12em] text-primary-foreground/70">
            {card.title}
          </p>
          {regLine && (
            <p className="truncate text-[0.5rem] text-primary-foreground/70">{regLine}</p>
          )}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 gap-3 p-3">
        {photoBox("size-20")}
        <div className="min-w-0 flex-1 space-y-1">
          <p className="truncate text-sm font-semibold leading-tight">{card.name}</p>
          <p className="num text-[0.65rem] text-primary">{card.code}</p>
          {card.rows.map(([l, v]) => (
            <Row key={l} label={l} value={v} />
          ))}
        </div>
        {qr && <img src={qr} alt="" className="size-14 shrink-0 self-end" />}
      </div>
      <div className="flex items-end justify-between gap-2 border-t border-border bg-muted px-3 py-1.5">
        {footer}
        <AuthorisedSignature size="sm" label="Authorised sign" className="shrink-0" />
      </div>
    </div>
  );
}

/** On-screen preview of a card at the default PVC shape. */
export function IdCardPreview({ card }: { card: IdCardData }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="id-card-face overflow-hidden rounded-md border border-border">
        <IdCardFace card={card} />
      </div>
    </div>
  );
}
