# PVC ID cards at 3.63 × 2.37 inch

Change every ID card (student and staff) to the requested PVC size: 3.63 × 2.37 inch (about 92.2 × 60.2 mm), horizontal (landscape).

## What changes
- "Print ID card" prints one card per page at exactly 3.63 × 2.37 inch, with no margins, for both student and staff cards.
- The on-screen card preview uses the same shape, so what you see is what prints.
- The card's contents (logo, name, ID, photo, QR code, details, authorised signature) are spaced to fill the larger card without being cut off.
- PDFs saved from the print dialog come out at the same card size, ready for a PVC card printer.

## Technical details
- Add one shared card-size constant (`3.63in × 2.37in`) used by `src/lib/print.ts` (@page size) and the print CSS in `src/styles.css` (replaces the 85.6mm × 54mm values).
- Give `.id-card-face` a fixed `aspect-ratio: 363 / 237` on screen so the preview matches.
- Check both cards in the browser's print preview/PDF and confirm each prints on a single page.
- Update the AGENTS.md rule: ID cards use the 3.63 × 2.37 in PVC size from the one shared constant.
