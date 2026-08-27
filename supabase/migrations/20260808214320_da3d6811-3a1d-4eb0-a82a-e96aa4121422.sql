ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS telegram_chat_id text,
  ADD COLUMN IF NOT EXISTS telegram_link_code text;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_telegram_link_code_key
  ON public.profiles (telegram_link_code)
  WHERE telegram_link_code IS NOT NULL;