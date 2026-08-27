ALTER TABLE public.audio_guides ADD COLUMN IF NOT EXISTS template_version text;
ALTER TABLE public.scheme_results ADD COLUMN IF NOT EXISTS template_version text;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS template_version text;