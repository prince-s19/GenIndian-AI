
CREATE EXTENSION IF NOT EXISTS vector;

-- updated_at helper
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- ROLES ---------------------------------------------------------------
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

-- PROFILES ------------------------------------------------------------
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  full_name text,
  age integer,
  gender text,
  occupation text,
  annual_income numeric,
  state text,
  district text,
  social_category text,
  land_size_acres numeric,
  education_level text,
  family_size integer,
  preferred_language text NOT NULL DEFAULT 'hi-IN',
  whatsapp_number text,
  extra jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own profile" ON public.profiles
  FOR ALL TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, whatsapp_number)
  VALUES (NEW.id, NEW.phone)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- SCHEMES -------------------------------------------------------------
CREATE TABLE public.schemes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  source_url text NOT NULL,
  name text NOT NULL,
  name_local jsonb NOT NULL DEFAULT '{}'::jsonb,
  description text,
  benefits text,
  eligibility_text text,
  age_min integer,
  age_max integer,
  income_max numeric,
  occupations text[] NOT NULL DEFAULT '{}',
  states text[] NOT NULL DEFAULT '{}',
  social_categories text[] NOT NULL DEFAULT '{}',
  gender text,
  documents text[] NOT NULL DEFAULT '{}',
  application_process text,
  application_url text,
  ministry text,
  category text,
  tags text[] NOT NULL DEFAULT '{}',
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  content_hash text,
  source text NOT NULL DEFAULT 'myscheme',
  is_verified boolean NOT NULL DEFAULT false,
  retrieved_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.schemes TO anon, authenticated;
GRANT ALL ON public.schemes TO service_role;
ALTER TABLE public.schemes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Schemes are public read" ON public.schemes FOR SELECT USING (true);
CREATE TRIGGER schemes_updated_at BEFORE UPDATE ON public.schemes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX schemes_category_idx ON public.schemes (category);
CREATE INDEX schemes_states_idx ON public.schemes USING gin (states);

CREATE TABLE public.scheme_embeddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scheme_id uuid NOT NULL REFERENCES public.schemes(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL DEFAULT 0,
  content text NOT NULL,
  embedding vector(3072) NOT NULL,
  model_version text NOT NULL DEFAULT 'google/gemini-embedding-2',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scheme_id, chunk_index)
);
GRANT SELECT ON public.scheme_embeddings TO anon, authenticated;
GRANT ALL ON public.scheme_embeddings TO service_role;
ALTER TABLE public.scheme_embeddings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Scheme embeddings are public read" ON public.scheme_embeddings FOR SELECT USING (true);
CREATE INDEX scheme_embeddings_hnsw_idx ON public.scheme_embeddings
  USING hnsw ((embedding::halfvec(3072)) halfvec_cosine_ops);

CREATE OR REPLACE FUNCTION public.match_schemes(
  query_embedding vector(3072),
  match_count integer DEFAULT 8,
  filter_state text DEFAULT NULL,
  filter_category text DEFAULT NULL
)
RETURNS TABLE (
  scheme_id uuid,
  content text,
  similarity double precision
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT e.scheme_id,
         e.content,
         1 - (e.embedding::halfvec(3072) <=> query_embedding::halfvec(3072)) AS similarity
  FROM public.scheme_embeddings e
  JOIN public.schemes s ON s.id = e.scheme_id
  WHERE (filter_state IS NULL OR cardinality(s.states) = 0 OR filter_state = ANY (s.states))
    AND (filter_category IS NULL OR s.category = filter_category)
  ORDER BY e.embedding::halfvec(3072) <=> query_embedding::halfvec(3072)
  LIMIT match_count;
$$;
GRANT EXECUTE ON FUNCTION public.match_schemes(vector, integer, text, text) TO anon, authenticated, service_role;

CREATE TABLE public.scheme_ingestion_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL DEFAULT 'apify:myscheme',
  status text NOT NULL DEFAULT 'running',
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  fetched_count integer NOT NULL DEFAULT 0,
  inserted_count integer NOT NULL DEFAULT 0,
  updated_count integer NOT NULL DEFAULT 0,
  skipped_count integer NOT NULL DEFAULT 0,
  embedded_count integer NOT NULL DEFAULT 0,
  error text,
  triggered_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.scheme_ingestion_runs TO authenticated;
GRANT ALL ON public.scheme_ingestion_runs TO service_role;
ALTER TABLE public.scheme_ingestion_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read ingestion runs" ON public.scheme_ingestion_runs
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- CONVERSATIONS -------------------------------------------------------
CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  language text NOT NULL DEFAULT 'hi-IN',
  status text NOT NULL DEFAULT 'active',
  title text,
  graph_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own conversations" ON public.conversations
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER conversations_updated_at BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL,
  content text NOT NULL,
  language text,
  audio_path text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own messages" ON public.messages
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX messages_conversation_idx ON public.messages (conversation_id, created_at);

CREATE TABLE public.scheme_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  scheme_id uuid REFERENCES public.schemes(id) ON DELETE SET NULL,
  scheme_slug text,
  eligibility_status text NOT NULL DEFAULT 'unknown',
  matched_criteria jsonb NOT NULL DEFAULT '[]'::jsonb,
  unmet_criteria jsonb NOT NULL DEFAULT '[]'::jsonb,
  unknown_criteria jsonb NOT NULL DEFAULT '[]'::jsonb,
  explanation text,
  rank integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scheme_results TO authenticated;
GRANT ALL ON public.scheme_results TO service_role;
ALTER TABLE public.scheme_results ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own scheme results" ON public.scheme_results
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.audio_guides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  scheme_id uuid REFERENCES public.schemes(id) ON DELETE SET NULL,
  scheme_name text,
  language text NOT NULL,
  script text NOT NULL,
  script_hash text NOT NULL,
  storage_path text,
  duration_seconds integer,
  status text NOT NULL DEFAULT 'ready',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.audio_guides TO authenticated;
GRANT ALL ON public.audio_guides TO service_role;
ALTER TABLE public.audio_guides ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own audio guides" ON public.audio_guides
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER audio_guides_updated_at BEFORE UPDATE ON public.audio_guides
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.service_centres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id text UNIQUE,
  name text NOT NULL,
  address text,
  latitude double precision,
  longitude double precision,
  centre_type text,
  google_maps_uri text,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.service_centres TO anon, authenticated;
GRANT ALL ON public.service_centres TO service_role;
ALTER TABLE public.service_centres ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service centres are public read" ON public.service_centres FOR SELECT USING (true);

CREATE TABLE public.delivery_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  channel text NOT NULL DEFAULT 'whatsapp',
  audio_guide_id uuid REFERENCES public.audio_guides(id) ON DELETE SET NULL,
  destination text,
  status text NOT NULL DEFAULT 'queued',
  provider_message_id text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.delivery_logs TO authenticated;
GRANT ALL ON public.delivery_logs TO service_role;
ALTER TABLE public.delivery_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own delivery logs" ON public.delivery_logs
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER delivery_logs_updated_at BEFORE UPDATE ON public.delivery_logs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- STORAGE -------------------------------------------------------------
CREATE POLICY "Users read own audio guide files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'audio-guides' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users write own audio guide files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'audio-guides' AND auth.uid()::text = (storage.foldername(name))[1]);
