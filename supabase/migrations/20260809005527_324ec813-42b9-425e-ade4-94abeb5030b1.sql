ALTER TABLE public.delivery_logs
  ADD COLUMN IF NOT EXISTS delivery_key text,
  ADD COLUMN IF NOT EXISTS parts_sent text[] NOT NULL DEFAULT '{}'::text[];

CREATE UNIQUE INDEX IF NOT EXISTS delivery_logs_unique_key
  ON public.delivery_logs (user_id, channel, delivery_key)
  WHERE delivery_key IS NOT NULL;