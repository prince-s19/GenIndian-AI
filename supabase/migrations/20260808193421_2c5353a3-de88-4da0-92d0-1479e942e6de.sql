-- Inline the admin check so the policy no longer depends on a caller-executable
-- SECURITY DEFINER function. `authenticated` can already read its own role rows.
DROP POLICY IF EXISTS "Admins read ingestion runs" ON public.scheme_ingestion_runs;
CREATE POLICY "Admins read ingestion runs"
  ON public.scheme_ingestion_runs FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'admin'::public.app_role
    )
  );

-- With no policy depending on it, app users no longer need to call has_role.
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM authenticated;