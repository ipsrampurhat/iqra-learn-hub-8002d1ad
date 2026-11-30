INSERT INTO public.classes (name, sort_order, monthly_guide_fee)
SELECT v.name, v.sort, v.fee FROM (VALUES ('Class IX', 12, 1500::numeric), ('Class X', 13, 1600::numeric)) v(name, sort, fee)
WHERE NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.name = v.name);

ALTER TABLE public.org_settings
  ADD COLUMN IF NOT EXISTS run_by text,
  ADD COLUMN IF NOT EXISTS reg_no text,
  ADD COLUMN IF NOT EXISTS pin_code text;

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS drawing_fee numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS abacus_fee numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS karate_fee numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS special_coaching_fee numeric NOT NULL DEFAULT 0;
ALTER TABLE public.fee_invoices
  ADD COLUMN IF NOT EXISTS drawing_fee numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS abacus_fee numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS karate_fee numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS special_coaching_fee numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS extra_charges numeric NOT NULL DEFAULT 0;

CREATE TABLE public.invoice_extra_charges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.fee_invoices(id) ON DELETE CASCADE,
  head text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  note text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoice_extra_charges TO authenticated;
GRANT ALL ON public.invoice_extra_charges TO service_role;
ALTER TABLE public.invoice_extra_charges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "charges read" ON public.invoice_extra_charges FOR SELECT TO authenticated
USING (public.is_staff(auth.uid()) OR EXISTS (SELECT 1 FROM public.fee_invoices i JOIN public.students s ON s.id = i.student_id WHERE i.id = invoice_id AND (s.profile_id = auth.uid() OR public.is_my_child(s.id))));
CREATE POLICY "charges finance write" ON public.invoice_extra_charges FOR ALL TO authenticated
USING (public.is_finance(auth.uid())) WITH CHECK (public.is_finance(auth.uid()));

CREATE TABLE public.enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_name text NOT NULL,
  guardian_name text,
  mobile text,
  class_wanted_id uuid REFERENCES public.classes(id),
  current_school text,
  address text,
  source text,
  follow_up_date date,
  status text NOT NULL DEFAULT 'new',
  notes text,
  student_id uuid REFERENCES public.students(id),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.enquiries TO authenticated;
GRANT ALL ON public.enquiries TO service_role;
ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "enquiries admin" ON public.enquiries FOR ALL TO authenticated
USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE public.book_list_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id),
  title text NOT NULL,
  publisher text,
  price numeric NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.book_list_items TO authenticated;
GRANT ALL ON public.book_list_items TO service_role;
ALTER TABLE public.book_list_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "books read" ON public.book_list_items FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
CREATE POLICY "books write" ON public.book_list_items FOR ALL TO authenticated
USING (public.is_finance(auth.uid())) WITH CHECK (public.is_finance(auth.uid()));

CREATE TABLE public.staff_overtime (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.teachers(id),
  work_date date NOT NULL DEFAULT current_date,
  hours numeric NOT NULL DEFAULT 0,
  rate numeric NOT NULL DEFAULT 0,
  amount numeric NOT NULL DEFAULT 0,
  note text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_overtime TO authenticated;
GRANT ALL ON public.staff_overtime TO service_role;
ALTER TABLE public.staff_overtime ENABLE ROW LEVEL SECURITY;
CREATE POLICY "overtime finance" ON public.staff_overtime FOR ALL TO authenticated
USING (public.is_finance(auth.uid())) WITH CHECK (public.is_finance(auth.uid()));

CREATE TABLE public.salary_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slip_no text NOT NULL UNIQUE,
  teacher_id uuid NOT NULL REFERENCES public.teachers(id),
  period_month date NOT NULL,
  base_amount numeric NOT NULL DEFAULT 0,
  overtime_amount numeric NOT NULL DEFAULT 0,
  deductions numeric NOT NULL DEFAULT 0,
  net_amount numeric NOT NULL DEFAULT 0,
  mode text NOT NULL DEFAULT 'cash',
  reference text,
  paid_on date NOT NULL DEFAULT current_date,
  remarks text,
  paid_by uuid DEFAULT auth.uid(),
  paid_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, period_month)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.salary_payments TO authenticated;
GRANT ALL ON public.salary_payments TO service_role;
ALTER TABLE public.salary_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "salary finance" ON public.salary_payments FOR ALL TO authenticated
USING (public.is_finance(auth.uid())) WITH CHECK (public.is_finance(auth.uid()));

CREATE OR REPLACE FUNCTION public.generate_salary_slip_no(_year integer)
RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT public.next_code('salary', _year::text, 'IQRA-SAL-' || _year::text || '-', 4);
$$;
REVOKE EXECUTE ON FUNCTION public.generate_salary_slip_no(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.generate_salary_slip_no(integer) TO authenticated;

CREATE TABLE public.expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expense_categories TO authenticated;
GRANT ALL ON public.expense_categories TO service_role;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "expense cats finance" ON public.expense_categories FOR ALL TO authenticated
USING (public.is_finance(auth.uid())) WITH CHECK (public.is_finance(auth.uid()));
INSERT INTO public.expense_categories (name, sort_order) VALUES
 ('Salary',1),('Driver',2),('Electric bill',3),('Room rent',4),('Hostel daily bazar',5),('Maintenance',6),('Other',7);

CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.expense_categories(id),
  amount numeric NOT NULL DEFAULT 0,
  spent_on date NOT NULL DEFAULT current_date,
  paid_to text,
  mode text NOT NULL DEFAULT 'cash',
  note text,
  salary_payment_id uuid REFERENCES public.salary_payments(id) ON DELETE CASCADE,
  created_by uuid DEFAULT auth.uid(),
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expenses TO authenticated;
GRANT ALL ON public.expenses TO service_role;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "expenses finance" ON public.expenses FOR ALL TO authenticated
USING (public.is_finance(auth.uid())) WITH CHECK (public.is_finance(auth.uid()));

CREATE INDEX ON public.invoice_extra_charges(invoice_id);
CREATE INDEX ON public.salary_payments(teacher_id);
CREATE INDEX ON public.staff_overtime(teacher_id);
CREATE INDEX ON public.expenses(category_id);
CREATE INDEX ON public.expenses(salary_payment_id);
CREATE INDEX ON public.book_list_items(class_id);

UPDATE public.org_settings SET run_by = COALESCE(run_by, 'The Iqra Mission Educational and Welfare Trust'), reg_no = COALESCE(reg_no, 'IV-030400052/2026'), pin_code = COALESCE(pin_code, '731224');