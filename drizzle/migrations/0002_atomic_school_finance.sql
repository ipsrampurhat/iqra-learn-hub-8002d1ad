ALTER TABLE public.staff_overtime ADD COLUMN unit text NOT NULL DEFAULT 'hours';
CREATE UNIQUE INDEX expenses_salary_once ON public.expenses(salary_payment_id) WHERE salary_payment_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.sync_invoice_charge() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE target uuid; extras numeric;
BEGIN
 IF TG_OP='DELETE' THEN target:=OLD.invoice_id; ELSE target:=NEW.invoice_id; END IF;
 PERFORM 1 FROM public.fee_invoices WHERE id=target FOR UPDATE;
 SELECT COALESCE(sum(amount),0) INTO extras FROM public.invoice_extra_charges WHERE invoice_id=target;
 UPDATE public.fee_invoices SET extra_charges=extras,
 total_amount=GREATEST(guide_fee+extra_guide_fee+drawing_fee+abacus_fee+karate_fee+special_coaching_fee+traveling_fee+hostel_fee+other_fee+extras-discount,0),
 status=CASE WHEN COALESCE((SELECT sum(amount) FROM public.fee_payments WHERE invoice_id=target AND NOT is_cancelled),0)<=0 THEN 'unpaid' WHEN COALESCE((SELECT sum(amount) FROM public.fee_payments WHERE invoice_id=target AND NOT is_cancelled),0)>=GREATEST(guide_fee+extra_guide_fee+drawing_fee+abacus_fee+karate_fee+special_coaching_fee+traveling_fee+hostel_fee+other_fee+extras-discount,0) THEN 'paid' ELSE 'part_paid' END
 WHERE id=target;
 RETURN NULL;
END $$;
CREATE TRIGGER invoice_charge_sync AFTER INSERT OR UPDATE OR DELETE ON public.invoice_extra_charges FOR EACH ROW EXECUTE FUNCTION public.sync_invoice_charge();
ALTER TABLE public.invoice_extra_charges ADD CONSTRAINT charge_positive CHECK(amount>0);
ALTER TABLE public.book_list_items ADD CONSTRAINT book_price_positive CHECK(price>=0);
ALTER TABLE public.expenses ADD CONSTRAINT expense_positive CHECK(amount>=0);
CREATE OR REPLACE FUNCTION public.validate_overtime() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.hours<=0 OR NEW.rate<0 OR NEW.unit NOT IN ('hours','days') THEN RAISE EXCEPTION 'Enter positive extra duty units and a nonnegative rate'; END IF;
 IF EXISTS(SELECT 1 FROM public.salary_payments WHERE teacher_id=NEW.teacher_id AND period_month=date_trunc('month',NEW.work_date)::date) THEN RAISE EXCEPTION 'Salary for this month is already paid'; END IF;
 NEW.amount:=round(NEW.hours*NEW.rate,2); RETURN NEW;
END $$;
CREATE TRIGGER overtime_validate BEFORE INSERT OR UPDATE ON public.staff_overtime FOR EACH ROW EXECUTE FUNCTION public.validate_overtime();
CREATE OR REPLACE FUNCTION public.salary_prepare() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.base_amount<0 OR NEW.deductions<0 THEN RAISE EXCEPTION 'Salary and deductions cannot be negative'; END IF;
 NEW.period_month:=date_trunc('month',NEW.period_month)::date;
 SELECT COALESCE(sum(amount),0) INTO NEW.overtime_amount FROM public.staff_overtime WHERE teacher_id=NEW.teacher_id AND date_trunc('month',work_date)::date=NEW.period_month;
 NEW.net_amount:=round(NEW.base_amount+NEW.overtime_amount-NEW.deductions,2);
 IF NEW.net_amount<0 THEN RAISE EXCEPTION 'Deductions exceed salary'; END IF;
 IF NEW.slip_no='' THEN NEW.slip_no:=public.generate_salary_slip_no(extract(year from NEW.paid_on)::integer); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER salary_prepare BEFORE INSERT ON public.salary_payments FOR EACH ROW EXECUTE FUNCTION public.salary_prepare();
CREATE OR REPLACE FUNCTION public.salary_expense_sync() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE cat uuid; staff_name text;
BEGIN
 SELECT id INTO cat FROM public.expense_categories WHERE name='Salary';
 SELECT full_name INTO staff_name FROM public.teachers WHERE id=NEW.teacher_id;
 IF cat IS NULL THEN RAISE EXCEPTION 'Salary expense category is missing'; END IF;
 INSERT INTO public.expenses(category_id,amount,spent_on,paid_to,mode,note,salary_payment_id,created_by,created_by_name)
 VALUES(cat,NEW.net_amount,NEW.paid_on,staff_name,NEW.mode,NEW.slip_no,NEW.id,NEW.paid_by,NEW.paid_by_name);
 RETURN NEW;
END $$;
CREATE TRIGGER salary_expense AFTER INSERT ON public.salary_payments FOR EACH ROW EXECUTE FUNCTION public.salary_expense_sync();
REVOKE ALL ON FUNCTION public.sync_invoice_charge(),public.validate_overtime(),public.salary_prepare(),public.salary_expense_sync() FROM PUBLIC,anon;
