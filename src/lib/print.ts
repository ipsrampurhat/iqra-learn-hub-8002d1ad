/** Default PVC ID card size; keep in sync with --id-card-w/h in src/styles.css. */
export const ID_CARD_SIZE = { width: "3.63in", height: "2.37in" } as const;

/** Card sizes in mm, long side first. */
export const CARD_PRESETS = {
  pvc: { label: "PVC card — 3.63 × 2.37 in", w: 92.2, h: 60.2 },
  cr80: { label: "Standard card — 85.6 × 54 mm", w: 85.6, h: 54 },
} as const;

/** Paper sizes in mm, upright. */
export const PAPERS = {
  a4: { label: "A4 sheet", w: 210, h: 297 },
  letter: { label: "Letter sheet", w: 215.9, h: 279.4 },
} as const;

export type IdPrintOptions = {
  paper: keyof typeof PAPERS | "card";
  size: keyof typeof CARD_PRESETS | "custom";
  /** Custom card size in mm, long side and short side. */
  customW: number;
  customH: number;
  upright: boolean;
  /** Percent, 100 = exact size. */
  scale: number;
  /** Distance of the first card from the top and left edge of the sheet, mm. */
  top: number;
  left: number;
  /** Space between cards, mm. */
  gap: number;
  /** Copies of each card. */
  copies: number;
  cutMarks: boolean;
};

export const DEFAULT_ID_PRINT: IdPrintOptions = {
  paper: "a4",
  size: "pvc",
  customW: 92.2,
  customH: 60.2,
  upright: false,
  scale: 100,
  top: 10,
  left: 10,
  gap: 4,
  copies: 1,
  cutMarks: true,
};

const clamp = (n: number, min: number, max: number) =>
  Number.isFinite(n) ? Math.min(Math.max(n, min), max) : min;

/** Width the card artwork is drawn at before scaling, mm. */
export function baseCardWidth(upright: boolean) {
  return upright ? CARD_PRESETS.pvc.h : CARD_PRESETS.pvc.w;
}

/** Printed card width and height in mm after direction and scale. */
export function cardSizeMm(o: IdPrintOptions) {
  const preset = o.size === "custom" ? null : CARD_PRESETS[o.size];
  const long = clamp(preset ? preset.w : Math.max(o.customW, o.customH), 30, 200);
  const short = clamp(preset ? preset.h : Math.min(o.customW, o.customH), 20, 200);
  const k = clamp(o.scale, 25, 300) / 100;
  const w = (o.upright ? short : long) * k;
  const h = (o.upright ? long : short) * k;
  return { w: Math.round(w * 100) / 100, h: Math.round(h * 100) / 100 };
}

/** How cards are placed on each printed page. */
export function sheetLayout(o: IdPrintOptions) {
  const card = cardSizeMm(o);
  if (o.paper === "card") {
    return { pageW: card.w, pageH: card.h, cols: 1, rows: 1, perPage: 1, card, top: 0, left: 0, gap: 0 };
  }
  const paper = PAPERS[o.paper];
  const top = clamp(o.top, 0, 100);
  const left = clamp(o.left, 0, 100);
  const gap = clamp(o.gap, 0, 50);
  const cols = Math.max(1, Math.floor((paper.w - left + gap) / (card.w + gap)));
  const rows = Math.max(1, Math.floor((paper.h - top + gap) / (card.h + gap)));
  return { pageW: paper.w, pageH: paper.h, cols, rows, perPage: cols * rows, card, top, left, gap };
}

/** Prints the body-level #print-surface on pages of the given size with no printer margin. */
export function printSheets(pageW: number, pageH: number) {
  const style = document.createElement("style");
  style.textContent = `@page { size: ${pageW}mm ${pageH}mm; margin: 0; }`;
  document.head.appendChild(style);
  document.documentElement.classList.add("print-id-sheet");
  const cleanup = () => {
    style.remove();
    document.documentElement.classList.remove("print-id-sheet");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
}
