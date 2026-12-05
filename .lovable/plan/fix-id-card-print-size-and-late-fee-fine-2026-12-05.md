# Fix ID card print size and late-fee fine

## 1. ID card prints at real card size
Today "Print ID card" prints the whole card area stretched across an A4 page, with the browser's date/URL header and the "ID card preview" label.

Change:
- Print the card at the standard ID card size: 85.6 mm × 54 mm (same as an ATM/Aadhaar card), landscape.
- Print only the card — no page header/footer, no "ID card preview" label, no outer frame.
- Card placed at the top-left of an A4 sheet with a thin cut line, so it can be cut out and laminated (or printed directly on PVC card printers).
- Colours and the green header print as on screen.
- Same fix for staff ID cards.

## 2. Late fee (fine) is calculated automatically
Today the "Late fee per day" setting is saved but never used anywhere, so no fine is ever added.

Change:
- For any unpaid or partly paid bill past its due date, fine = days late × late fee per day (from Settings).
- Fine shows on the bill list, student fee page, due list and the payment screen, and is added to the amount due.
- When collecting payment, the fine is included and shown on the receipt as "Late fee"; the office can waive or reduce it before saving.
- Fully paid bills stop counting fine from the payment date.

## Technical details
- Print: `@page { size: 85.6mm 54mm; margin: 0 }` scoped via a print-mode class set before `window.print()` on ID card prints; card component given fixed mm dimensions and `print-color-adjust: exact`; preview label marked `print:hidden`.
- Fine: pure helper `lateFee(invoice, paidSoFar, settings, today)` in `src/lib`, with unit tests (0 before due date, days × rate after, stops when paid). Store collected fine in a new `late_fee` column on `fee_payments` so receipts and reports keep the amount actually charged.
