# Fixes from the four screenshots

## What I found

1. **Bills and fines (screenshot 1).** Monthly bills are only created when someone presses "Create bills for December 2026". Nobody pressed it, so all six active students show "No bill". The whole school has only one bill so far (November, already paid). The fine is worked out from a bill's due date, so with no bill there is nothing to fine. Settings are fine: due day 5, late fee Rs 20 per day.
2. **Due list (screenshot 2).** The due list is built from unpaid bills. Since no bills exist, it correctly finds nothing and shows "No dues". It is the same root problem as number 1.
3. **ID card (screenshot 3).** The card is sent to the printer as a tiny card-sized page. The Epson L360 only accepts normal paper sizes, so it places the small card in the top corner of an A4 sheet, with no way to change size, position or number of cards.
4. **Exams and results (screenshot 4).** There is one combined "Exams & Results" page. Marks entry, publishing and report cards are all squeezed into the exam's own page, and there is no place to simply look at results.

## Part 1: Automatic monthly bills with fine

- Bills get created on their own. Whenever the Dashboard, Fees or Due List page is opened, the app fills in any missing bill for every active student, from the student's admission month up to the current month. Each bill is created only once per student per month.
- Each bill uses the student's own fee amounts and the due day from Settings.
- The fine (days late x "Late fee per day") appears automatically on every overdue bill, in the Fees page, the Due List, the student's profile and the family portal, and is recorded on the bill and receipt when payment is collected.
- The "Create bills" button stays, renamed "Create bills now", for creating a month's bills by hand (for example a past month).
- Fees page gets a visible "Fine" column so the fine is not hidden inside "Due".
- A student who has no monthly fee amount set gets a clear warning badge ("No fee set") instead of a Rs 0 bill.

## Part 2: Due list

- With bills now created automatically, the due list fills itself: December bills for the six current students appear straight away, with the fine after the 5th.
- Add a "Bill not created" note at the top if any active student still has no bill for the chosen month, with a one-click fix.
- Keep search, class and month filters, Download and Print as they are.

## Part 3: Flexible ID card printing

Pressing "Print ID card" (student and staff) opens a print setup box with a live preview:

- **Paper:** A4 sheet, Letter sheet, or card-sized page (for PVC card printers).
- **Card size:** PVC 3.63 x 2.37 in (default), standard 85.6 x 54 mm, or custom width and height.
- **Direction:** sideways or upright.
- **Scale:** shrink or enlarge in percent.
- **Position on the sheet:** top/left margin in mm, so the card lands exactly on a PVC tray or pre-cut sheet.
- **Copies per sheet:** 1 up to as many as fit, with cut marks on or off.
- The chosen setup is remembered for next time.

Also add an **ID Cards** page in the menu: pick a class (or all staff), tick the people wanted, and print all their cards together on A4 sheets using the same setup.

## Part 4: Separate Exams and Results pages

**Exams page** (menu: Exams)
- Create, edit and archive exams: name, type, class, date.
- Subjects with full marks and pass marks.
- Exam timetable: date and time per subject, printable as an exam routine.
- Marks entry sheet per exam, with absent marking and save progress.
- Printable blank marks sheet for teachers.

**Results page** (menu: Results)
- Choose session, class and exam.
- Result table: each student's marks per subject, total, percentage, grade, pass/fail and rank in class.
- Summary: appeared, passed, failed, pass percentage, topper, class average.
- Publish / unpublish results (families only see published results).
- Print a single report card, all report cards for the class, or the class result sheet (tabulation sheet).
- Download results as a spreadsheet file.

The existing exams and marks are kept as they are; old links to an exam keep working.

## Technical details

- New database function `ensure_monthly_bills()` (invoker, finance-role check, single transaction): inserts into `fee_invoices` for each active student and each month from `date_trunc('month', admission_date)` to the current month, `ON CONFLICT (student_id, period_month) DO NOTHING` (the unique index already exists). Called through a mutation on mount of dashboard, fees index and dues routes, then invalidates `fee_invoices` queries. No scheduled job, so no extra running cost.
- Fine logic stays in `lateFeeDue` (src/lib/fees.ts); add the Fine column and reuse it in the student profile and portal. Extend tests: bill created once per month, none before admission month, fine = days x rate.
- ID card: replace `printIdCard()` with a setup dialog component; `src/lib/print.ts` builds the `@page` rule and CSS variables (`--id-card-w/h`, scale, offsets, grid) from the chosen options, stored in localStorage (device print preference only). `ID_CARD_SIZE` stays the default. New route `_authenticated/id-cards.tsx` renders many cards into `#print-surface` using the existing card components (extract the student and staff card faces into `components/print/`).
- Exams: add nullable `exam_date`, `start_time`, `end_time` columns to `exam_subjects` for the timetable. New route `_authenticated/results/index.tsx` (search params: exam, class) and move report-card printing and publishing there; `exams/$examId.tsx` keeps subjects, timetable and marks entry. Ranking and pass/fail go in `src/lib/exams.ts` with tests. Nav: split "Exams & Results" into "Exams" and "Results" with the existing permissions.

## Optional ideas

- A daily automatic run for bills even when nobody opens the app (about 1 run per day).
- WhatsApp reminder text for each student on the due list.
