ALTER TABLE public.exam_subjects ADD COLUMN is_active boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION public.import_students(_rows jsonb) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE r jsonb; student_id uuid; school_class uuid; school_section uuid; session uuid; admission date; count integer:=0;
BEGIN
 IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Only office administrators can admit students'; END IF;
 IF jsonb_typeof(_rows)<>'array' OR jsonb_array_length(_rows)<1 OR jsonb_array_length(_rows)>500 THEN RAISE EXCEPTION 'Upload between 1 and 500 students at a time'; END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP
  IF COALESCE(trim(r->>'full_name'),'')='' THEN RAISE EXCEPTION 'Student name is required'; END IF;
  school_class:=(r->>'class_id')::uuid; school_section:=(r->>'section_id')::uuid; session:=(r->>'session_id')::uuid; admission:=COALESCE((r->>'admission_date')::date,current_date);
  IF NOT EXISTS(SELECT 1 FROM public.classes WHERE id=school_class AND is_active) THEN RAISE EXCEPTION 'Choose an active class'; END IF;
  IF school_section IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.sections WHERE id=school_section AND class_id=school_class) THEN RAISE EXCEPTION 'Section does not belong to the class'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each_text(r) WHERE key IN ('monthly_guide_fee','extra_guide_fee','drawing_fee','abacus_fee','karate_fee','special_coaching_fee','hostel_fee','discount') AND value::numeric<0) THEN RAISE EXCEPTION 'Fees cannot be negative'; END IF;
  INSERT INTO public.students(student_code,full_name,class_id,section_id,session_id,admission_date,dob,gender,roll_no,father_name,mother_name,guardian_name,guardian_relation,guardian_mobile,whatsapp_number,govt_school_name,village,post_office,police_station,district,pin_code,full_address,monthly_guide_fee,extra_guide_fee,drawing_fee,abacus_fee,karate_fee,special_coaching_fee,hostel_fee,discount,created_by)
  VALUES(public.generate_student_code(extract(year from admission)::integer),trim(r->>'full_name'),school_class,school_section,session,admission,(r->>'dob')::date,r->>'gender',r->>'roll_no',r->>'father_name',r->>'mother_name',r->>'guardian_name',r->>'guardian_relation',r->>'guardian_mobile',r->>'whatsapp_number',r->>'govt_school_name',r->>'village',r->>'post_office',r->>'police_station',r->>'district',r->>'pin_code',r->>'full_address',COALESCE((r->>'monthly_guide_fee')::numeric,0),COALESCE((r->>'extra_guide_fee')::numeric,0),COALESCE((r->>'drawing_fee')::numeric,0),COALESCE((r->>'abacus_fee')::numeric,0),COALESCE((r->>'karate_fee')::numeric,0),COALESCE((r->>'special_coaching_fee')::numeric,0),COALESCE((r->>'hostel_fee')::numeric,0),COALESCE((r->>'discount')::numeric,0),auth.uid()) RETURNING id INTO student_id;
  INSERT INTO public.student_class_history(student_id,class_id,session_id,roll_no,event,effective_date,created_by) VALUES(student_id,school_class,session,r->>'roll_no','admission',admission,auth.uid());
  count:=count+1;
 END LOOP;
 RETURN count;
END $$;
REVOKE EXECUTE ON FUNCTION public.import_students(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.import_students(jsonb) TO authenticated;
