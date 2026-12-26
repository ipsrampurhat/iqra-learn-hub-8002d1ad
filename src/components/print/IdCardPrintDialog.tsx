import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { IdCardFace, type IdCardData } from "@/components/print/IdCards";
import {
  CARD_PRESETS,
  DEFAULT_ID_PRINT,
  PAPERS,
  baseCardWidth,
  printSheets,
  sheetLayout,
  type IdPrintOptions,
} from "@/lib/print";

const STORE_KEY = "iqra-id-card-print";
const PX_PER_MM = 96 / 25.4;

type Layout = ReturnType<typeof sheetLayout>;

function ScaledCard({ card, layout, upright, cutMarks }: {
  card: IdCardData;
  layout: Layout;
  upright: boolean;
  cutMarks: boolean;
}) {
  const base = baseCardWidth(upright);
  const k = layout.card.w / base;
  return (
    <div
      style={{
        width: `${layout.card.w}mm`,
        height: `${layout.card.h}mm`,
        overflow: "hidden",
        outline: cutMarks ? "0.2mm dashed #9ca3af" : "none",
      }}
    >
      <div
        style={{
          width: `${base}mm`,
          height: `${layout.card.h / k}mm`,
          transform: `scale(${k})`,
          transformOrigin: "top left",
        }}
      >
        <IdCardFace card={card} upright={upright} />
      </div>
    </div>
  );
}

function SheetPage({ cards, layout, options }: {
  cards: IdCardData[];
  layout: Layout;
  options: IdPrintOptions;
}) {
  return (
    <div
      className="id-sheet-page"
      style={{
        position: "relative",
        width: `${layout.pageW}mm`,
        // A hair short of the paper so rounding never spills onto a blank page.
        height: `${layout.pageH - 0.4}mm`,
        overflow: "hidden",
        background: "#fff",
      }}
    >
      {cards.map((card, i) => (
        <div
          key={`${card.key}-${i}`}
          style={{
            position: "absolute",
            left: `${layout.left + (i % layout.cols) * (layout.card.w + layout.gap)}mm`,
            top: `${layout.top + Math.floor(i / layout.cols) * (layout.card.h + layout.gap)}mm`,
          }}
        >
          <ScaledCard
            card={card}
            layout={layout}
            upright={options.upright}
            cutMarks={options.cutMarks && options.paper !== "card"}
          />
        </div>
      ))}
    </div>
  );
}

function NumberField({ id, label, value, onChange, min, max, step = 1 }: {
  id: string;
  label: string;
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  step?: number;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.target.value === "" ? Number.NaN : Number(e.target.value))}
      />
    </div>
  );
}

/** Print setup for ID cards: paper, card size, direction, scale, position and copies. */
export function IdCardPrintDialog({
  open,
  onOpenChange,
  cards,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: IdCardData[];
}) {
  const [o, setO] = useState<IdPrintOptions>(DEFAULT_ID_PRINT);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORE_KEY);
      if (saved) setO({ ...DEFAULT_ID_PRINT, ...(JSON.parse(saved) as Partial<IdPrintOptions>) });
    } catch {
      /* keep defaults */
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(o));
    } catch {
      /* storage unavailable */
    }
  }, [o, loaded]);

  const set = (change: Partial<IdPrintOptions>) => setO((prev) => ({ ...prev, ...change }));
  const layout = useMemo(() => sheetLayout(o), [o]);
  const copies = Math.min(Math.max(Math.round(o.copies) || 1, 1), 100);

  const pages = useMemo(() => {
    const all = cards.flatMap((c) => Array.from({ length: copies }, () => c));
    const out: IdCardData[][] = [];
    for (let i = 0; i < all.length; i += layout.perPage) out.push(all.slice(i, i + layout.perPage));
    return out;
  }, [cards, copies, layout.perPage]);
  const total = cards.length * copies;

  const previewWidth = 300;
  const zoom = Math.min(previewWidth / (layout.pageW * PX_PER_MM), 1.6);
  const firstPage = pages[0] ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Print ID {cards.length === 1 ? "card" : "cards"}</DialogTitle>
          <DialogDescription>
            Choose the paper and card size that suit your printer. Your setup is remembered on this
            device.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="grid content-start gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">Paper</Label>
              <Select value={o.paper} onValueChange={(v) => set({ paper: v as IdPrintOptions["paper"] })}>
                <SelectTrigger aria-label="Paper">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PAPERS).map(([k, p]) => (
                    <SelectItem key={k} value={k}>
                      {p.label}
                    </SelectItem>
                  ))}
                  <SelectItem value="card">Card-sized page (PVC card printer)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Card size</Label>
              <Select value={o.size} onValueChange={(v) => set({ size: v as IdPrintOptions["size"] })}>
                <SelectTrigger aria-label="Card size">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(CARD_PRESETS).map(([k, p]) => (
                    <SelectItem key={k} value={k}>
                      {p.label}
                    </SelectItem>
                  ))}
                  <SelectItem value="custom">Custom size</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {o.size === "custom" && (
              <>
                <NumberField id="idc-w" label="Card length (mm)" value={o.customW} min={30} max={200} step={0.1} onChange={(n) => set({ customW: n })} />
                <NumberField id="idc-h" label="Card width (mm)" value={o.customH} min={20} max={200} step={0.1} onChange={(n) => set({ customH: n })} />
              </>
            )}
            <div className="space-y-1">
              <Label className="text-xs">Direction</Label>
              <Select value={o.upright ? "upright" : "sideways"} onValueChange={(v) => set({ upright: v === "upright" })}>
                <SelectTrigger aria-label="Direction">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sideways">Sideways (landscape)</SelectItem>
                  <SelectItem value="upright">Upright (portrait)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <NumberField id="idc-scale" label="Scale (%)" value={o.scale} min={25} max={300} onChange={(n) => set({ scale: n })} />
            {o.paper !== "card" && (
              <>
                <NumberField id="idc-top" label="Top margin (mm)" value={o.top} min={0} max={100} step={0.5} onChange={(n) => set({ top: n })} />
                <NumberField id="idc-left" label="Left margin (mm)" value={o.left} min={0} max={100} step={0.5} onChange={(n) => set({ left: n })} />
                <NumberField id="idc-gap" label="Space between cards (mm)" value={o.gap} min={0} max={50} step={0.5} onChange={(n) => set({ gap: n })} />
              </>
            )}
            <NumberField
              id="idc-copies"
              label={cards.length === 1 ? "Copies" : "Copies of each card"}
              value={o.copies}
              min={1}
              max={100}
              onChange={(n) => set({ copies: n })}
            />
            {o.paper !== "card" && (
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Checkbox checked={o.cutMarks} onCheckedChange={(v) => set({ cutMarks: v === true })} />
                Show cutting lines around each card
              </label>
            )}
            <p className="text-xs text-muted-foreground sm:col-span-2">
              In the printer window, keep Scale at 100% (or “Actual size”) and Margins at “None” so
              the card comes out at the exact size.
            </p>
          </div>

          <div>
            <p className="label-caps mb-2">Preview — first sheet</p>
            <div
              className="overflow-hidden rounded-md border border-border bg-muted p-2"
              data-testid="id-print-preview"
            >
              <div
                style={{
                  width: `${layout.pageW * PX_PER_MM * zoom}px`,
                  height: `${layout.pageH * PX_PER_MM * zoom}px`,
                  margin: "0 auto",
                  boxShadow: "0 1px 4px rgb(0 0 0 / 0.2)",
                }}
              >
                <div style={{ transform: `scale(${zoom})`, transformOrigin: "top left", width: `${layout.pageW}mm` }}>
                  <SheetPage cards={firstPage} layout={layout} options={o} />
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground" data-testid="id-print-summary">
              Card {layout.card.w} × {layout.card.h} mm · {total} {total === 1 ? "card" : "cards"} on{" "}
              {pages.length} {pages.length === 1 ? "sheet" : "sheets"}
              {o.paper !== "card" && ` · up to ${layout.perPage} per sheet`}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setO(DEFAULT_ID_PRINT)}>
            <RotateCcw className="mr-2 size-4" /> Reset
          </Button>
          <Button onClick={() => printSheets(layout.pageW, layout.pageH)} disabled={total === 0}>
            <Printer className="mr-2 size-4" /> Print
          </Button>
        </DialogFooter>

        {open &&
          typeof document !== "undefined" &&
          createPortal(
            <div id="print-surface" className="id-print-root" aria-hidden>
              {pages.map((page, i) => (
                <SheetPage key={i} cards={page} layout={layout} options={o} />
              ))}
            </div>,
            document.body,
          )}
      </DialogContent>
    </Dialog>
  );
}
