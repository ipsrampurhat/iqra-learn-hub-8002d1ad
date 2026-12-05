import { useOrgSignature } from "@/lib/branding";
import { cn } from "@/lib/utils";

/** Uploaded authorised signature over a signing line; blank line when none is set. */
export function AuthorisedSignature({
  label = "Authorised signature",
  size = "md",
  align = "right",
  className,
}: {
  label?: string;
  size?: "sm" | "md";
  align?: "left" | "right" | "center";
  className?: string;
}) {
  const sig = useOrgSignature();
  const sm = size === "sm";
  return (
    <div
      className={cn(
        "flex flex-col",
        align === "right" && "items-end text-right",
        align === "center" && "items-center text-center",
        align === "left" && "items-start text-left",
        className,
      )}
    >
      {sig.url ? (
        <img src={sig.url} alt="Authorised signature" className={cn("object-contain", sm ? "h-4 max-w-16" : "h-12 max-w-40")} />
      ) : (
        <div className={sm ? "h-3" : "h-10"} />
      )}
      <div className={cn("border-t border-foreground/60 pt-0.5", sm ? "text-[0.5rem]" : "text-xs")}>
        {!sm && sig.name && <p className="font-medium text-foreground">{sig.name}</p>}
        <p className="text-muted-foreground">
          {!sm && sig.designation ? `${sig.designation} · ` : ""}
          {label}
        </p>
      </div>
    </div>
  );
}
