-- Privileged routines: only expose what each role genuinely needs.
-- has_role is referenced by RLS policies evaluated as the signed-in user, so
-- `authenticated` must keep EXECUTE; anon never needs it.
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO service_role;

-- match_schemes is only ever called from trusted server code with the service role.
REVOKE ALL ON FUNCTION public.match_schemes(public.vector, integer, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.match_schemes(public.vector, integer, text, text) FROM anon;
REVOKE ALL ON FUNCTION public.match_schemes(public.vector, integer, text, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.match_schemes(public.vector, integer, text, text) TO service_role;

-- handle_new_user only runs as an auth trigger; nobody should call it directly.
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM anon;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM authenticated;

-- Audio guide storage: owners may also replace and remove their own files.
CREATE POLICY "Users update own audio guide files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'audio-guides' AND (auth.uid())::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'audio-guides' AND (auth.uid())::text = (storage.foldername(name))[1]);

CREATE POLICY "Users delete own audio guide files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'audio-guides' AND (auth.uid())::text = (storage.foldername(name))[1]);