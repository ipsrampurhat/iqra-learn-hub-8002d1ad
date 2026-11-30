CREATE OR REPLACE FUNCTION public.has_any_role(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id);
$$;
REVOKE EXECUTE ON FUNCTION public.has_any_role(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_any_role(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_see_class(_class_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_staff(auth.uid()) OR EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.class_id = _class_id
      AND (s.profile_id = auth.uid() OR public.is_my_child(s.id))
  );
$$;
REVOKE EXECUTE ON FUNCTION public.can_see_class(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_see_class(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_read_file(_bucket text, _name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_staff(auth.uid())
    OR (_bucket = 'org-assets' AND public.has_any_role(auth.uid()))
    OR (_bucket = 'student-photos' AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.photo_url = _bucket || '/' || _name
        AND (s.profile_id = auth.uid() OR public.is_my_child(s.id))))
    OR (_bucket = 'student-documents' AND EXISTS (
      SELECT 1 FROM public.student_documents d JOIN public.students s ON s.id = d.student_id
      WHERE d.file_path IN (_name, _bucket || '/' || _name)
        AND (s.profile_id = auth.uid() OR public.is_my_child(s.id))));
$$;
REVOKE EXECUTE ON FUNCTION public.can_read_file(text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_read_file(text, text) TO authenticated;

DROP POLICY IF EXISTS "sessions readable" ON public.academic_sessions;
CREATE POLICY "sessions readable" ON public.academic_sessions FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
DROP POLICY IF EXISTS "classes readable" ON public.classes;
CREATE POLICY "classes readable" ON public.classes FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
DROP POLICY IF EXISTS "sections readable" ON public.sections;
CREATE POLICY "sections readable" ON public.sections FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
DROP POLICY IF EXISTS "routes readable" ON public.transport_routes;
CREATE POLICY "routes readable" ON public.transport_routes FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
DROP POLICY IF EXISTS "stops readable" ON public.transport_stops;
CREATE POLICY "stops readable" ON public.transport_stops FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
DROP POLICY IF EXISTS "settings readable" ON public.org_settings;
CREATE POLICY "settings readable" ON public.org_settings FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
DROP POLICY IF EXISTS "exam subjects readable" ON public.exam_subjects;
CREATE POLICY "exam subjects readable" ON public.exam_subjects FOR SELECT TO authenticated USING (public.has_any_role(auth.uid()));
DROP POLICY IF EXISTS "homework readable" ON public.homework;
CREATE POLICY "homework readable" ON public.homework FOR SELECT TO authenticated USING (public.can_see_class(class_id));

DROP POLICY IF EXISTS "staff read media" ON storage.objects;
CREATE POLICY "staff read media" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id IN ('student-photos','teacher-photos','org-assets','student-documents') AND public.can_read_file(bucket_id, name));