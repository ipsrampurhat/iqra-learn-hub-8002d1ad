import { useQuery } from "@tanstack/react-query";
import { Logo } from "@/components/brand/Logo";
import { settingsQuery } from "@/lib/queries";

/** School letterhead used at the top of every printed document. */
export function Letterhead({ title, aside }: { title?: string; aside?: React.ReactNode }) {
  const { data: org } = useQuery(settingsQuery());
  const addressLine = [org?.address, org?.pin_code ? `PIN ${org.pin_code}` : null]
    .filter(Boolean)
    .join(", ");
  const contact = [org?.mobile, org?.email].filter(Boolean).join(" · ");
  return (
    <header className="border-b-2 border-foreground/80 pb-3">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-4 print:grid-cols-[auto_minmax(0,1fr)_auto]">
        <Logo size={72} />
        <div className="min-w-0 text-center">
          <h2 className="font-display text-lg sm:text-2xl print:text-2xl font-bold uppercase leading-tight">
            {org?.org_name ?? "IQRA Public Mission"}
          </h2>
          {org?.tagline && <p className="text-sm font-medium">({org.tagline})</p>}
          {org?.run_by && <p className="mt-1 text-sm font-semibold">Run by: {org.run_by}</p>}
          {org?.reg_no && <p className="text-xs">Govt. Reg. No: {org.reg_no}</p>}
          {addressLine && <p className="text-xs">{addressLine}</p>}
          {contact && <p className="text-xs text-muted-foreground">{contact}</p>}
        </div>
        <div className="col-span-2 mx-auto sm:col-span-1 sm:min-w-[72px] print:col-span-1">
          {aside}
        </div>
      </div>
      {title && (
        <p className="mx-auto mt-3 w-fit border-2 border-foreground px-4 py-1 text-center text-base font-bold uppercase tracking-wide">
          {title}
        </p>
      )}
    </header>
  );
}

/** A labelled line that prints a value, or a blank line to fill by hand. */
export function FillLine({
  label,
  value,
  className,
}: {
  label: string;
  value?: string | null | undefined;
  className?: string;
}) {
  return (
    <p className={`flex items-end gap-2 text-sm ${className ?? ""}`}>
      <span className="shrink-0 font-semibold">{label}</span>
      <span className="min-w-0 flex-1 border-b border-dotted border-foreground/60 pb-0.5">
        {value || "\u00a0"}
      </span>
    </p>
  );
}
