CREATE OR REPLACE FUNCTION public.ensure_monthly_bills(_only_month date DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SET search_path TO 'public'
AS $fn$
DECLARE due_day integer; made integer; this_month date := date_trunc('month', current_date)::date;
BEGIN
  IF NOT public.is_finance(auth.uid()) THEN RAISE EXCEPTION 'Only fee staff can create bills'; END IF;
  SELECT LEAST(GREATEST(COALESCE(fee_due_day, 10), 1), 28) INTO due_day FROM public.org_settings LIMIT 1;
  due_day := COALESCE(due_day, 10);
  INSERT INTO public.fee_invoices(student_id, session_id, class_id, period_month, guide_fee, extra_guide_fee, drawing_fee, abacus_fee, karate_fee, special_coaching_fee, traveling_fee, hostel_fee, other_fee, extra_charges, discount, total_amount, due_date, status, created_by)
  SELECT s.id, s.session_id, s.class_id, m::date,
    s.monthly_guide_fee, s.extra_guide_fee, s.drawing_fee, s.abacus_fee, s.karate_fee, s.special_coaching_fee, s.traveling_fee, s.hostel_fee, s.other_fee, 0, s.discount,
    GREATEST(s.monthly_guide_fee + s.extra_guide_fee + s.drawing_fee + s.abacus_fee + s.karate_fee + s.special_coaching_fee + s.traveling_fee + s.hostel_fee + s.other_fee - s.discount, 0),
    (m::date + (due_day - 1)), 'unpaid', auth.uid()
  FROM public.students s
  CROSS JOIN LATERAL generate_series(
    GREATEST(date_trunc('month', s.admission_date)::date, (this_month - interval '11 months')::date)::timestamp,
    this_month::timestamp, interval '1 month') AS m
  WHERE s.status = 'active'
    AND (_only_month IS NULL OR m::date = date_trunc('month', _only_month)::date)
    AND (s.monthly_guide_fee + s.extra_guide_fee + s.drawing_fee + s.abacus_fee + s.karate_fee + s.special_coaching_fee + s.traveling_fee + s.hostel_fee + s.other_fee) > 0
  ON CONFLICT (student_id, period_month) DO NOTHING;
  GET DIAGNOSTICS made = ROW_COUNT;
  RETURN made;
END $fn$;
REVOKE ALL ON FUNCTION public.ensure_monthly_bills(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_monthly_bills(date) TO authenticated;

ALTER TABLE public.exam_subjects ADD COLUMN IF NOT EXISTS exam_date date, ADD COLUMN IF NOT EXISTS start_time time, ADD COLUMN IF NOT EXISTS end_time time;