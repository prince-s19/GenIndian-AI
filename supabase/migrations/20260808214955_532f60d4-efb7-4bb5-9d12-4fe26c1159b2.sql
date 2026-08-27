CREATE TABLE public.telegram_otps (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  token text not null unique,
  code text not null,
  chat_id text,
  delivered boolean not null default false,
  attempts integer not null default 0,
  consumed boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
GRANT ALL ON public.telegram_otps TO service_role;
ALTER TABLE public.telegram_otps ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_telegram_otps_phone ON public.telegram_otps (phone, created_at DESC);