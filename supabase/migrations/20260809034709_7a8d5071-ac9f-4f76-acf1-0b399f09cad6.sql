REVOKE ALL ON public.phone_otps FROM anon, authenticated;
REVOKE ALL ON public.telegram_otps FROM anon, authenticated;
GRANT ALL ON public.phone_otps TO service_role;
GRANT ALL ON public.telegram_otps TO service_role;

ALTER TABLE public.phone_otps FORCE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_otps FORCE ROW LEVEL SECURITY;

REVOKE INSERT, UPDATE, DELETE ON public.scheme_ingestion_runs FROM anon, authenticated;
REVOKE ALL ON public.scheme_ingestion_runs FROM anon;
GRANT SELECT ON public.scheme_ingestion_runs TO authenticated;
GRANT ALL ON public.scheme_ingestion_runs TO service_role;