# Phase 4: Uncle's requested changes

These are the 16 requests from the WhatsApp chat, grouped into 5 parts and built in this order.

## Part A: Quick fixes
1. **Add Class IX and Class X** to the class list, after Class VIII.
2. **Upload school logo** in Settings. The new logo replaces the built-in one in the sidebar and on ID cards, receipts and letters.
3. **Trust details** in Settings: "Run by" (The Iqra Mission Educational and Welfare Trust), Govt. Reg. No (IV-030400052/2026) and PIN code. These print in the header of every document.
4. **Edit exams**: change an exam's name, type, class and date, and edit or remove its subjects (name, full marks, pass marks).

## Part B: Students
5. **Bulk upload from Excel**: download a ready-made template, fill it in and upload it. Before anything is saved, you see a preview of every row with errors highlighted. Each student gets an ID automatically.
6. **Student enquiry form**: record enquiries (child, guardian, mobile, class wanted, follow-up date, status). An enquiry can be turned into an admission with one click, and a blank form can be printed.
7. **Guardian Consent & Undertaking letter**: a printable copy of the sample, with the guardian name, student name, address, official school and student ID filled in from the student's record. It needs an "Official school" field; the existing government school name field covers this. It has a box for the guardian's photo.

## Part C: Fees
8. **New monthly fee heads** on each student: Drawing guide, Abacus guide, Karate guide and Special coaching. They are added to the monthly bill and shown on receipts.
9. **One-time charges**: Admission, Re-admission, Exam, Cultural and Book bill. Staff add them to a student's bill whenever they're needed, with an amount and a note.
10. **Book list**: list the books for each class with prices, print the list, and turn it into a student's Book bill in one click.
11. **Due list**: a page listing every student with unpaid fees, showing name, class, guardian, mobile and amount due. It can be filtered by class and month, printed or downloaded.

## Part D: Staff
12. **Salary payments**: record a monthly salary payment for each teacher (amount, extra duty, deductions, how it was paid). Each payment gets a printable salary slip, and paid and pending salaries are shown together.
13. **Extra duty**: log each teacher's extra hours or days with a rate. The total is added to that month's salary.
14. **Staff joining letter**: a printable letter on the school letterhead, filled in from the teacher's record.
15. **Staff ID card**: this already exists. It will get the new logo, trust details and a cleaner layout.

## Part E: Expenses
16. **Expenses**: record spending under Salary, Driver, Electric bill, Room rent, Hostel daily bazar and Maintenance, plus any heads you add. Filter by month and type and see monthly totals. Paid salaries are added automatically. Reports gain a simple income vs expenses view.

## Technical details
- Migration: insert Class IX (sort 12) and Class X (sort 13). Add `run_by`, `reg_no` and `pin_code` to org_settings. Add `drawing_fee`, `abacus_fee`, `karate_fee` and `special_coaching_fee` (numeric, default 0) to students and fee_invoices. Add an `invoice_extra_charges` table (invoice_id, head, amount, note).
- New tables: `enquiries`, `book_list_items` (class_id, title, price), `salary_payments` (teacher_id, period_month, base, overtime, deductions, net, mode, slip_no via next_code 'salary'), `staff_overtime` (teacher_id, work_date, hours, rate, amount), `expense_categories` and `expenses` (category_id, amount, spent_on, note, salary_payment_id).
- Security: staff can read; finance roles (super admin, office admin, accountant) can write fee, salary and expense tables; admins can manage enquiries. Every table gets grants and RLS.
- Excel parsing in the browser with the `xlsx` package. Rows are validated against the class and section lists, then inserted in batches.
- Logo stored in the private org-assets bucket and read with a signed link. A shared `<Letterhead>` component is used by the ID cards, receipts, consent letter, joining letter and salary slips.
- New pages: /students/import, /enquiries, /fees/dues, /fees/books, /salaries, /expenses. They are added to the menu with permissions.

## Open questions (sensible defaults used if unanswered)
- Karate fee: "Careta" is taken to mean Karate.
- Extra duty is paid at a rate set per teacher.
