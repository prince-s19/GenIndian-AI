ALTER TABLE public.schemes
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN IF NOT EXISTS last_verified timestamp with time zone,
  ADD COLUMN IF NOT EXISTS government_level text,
  ADD COLUMN IF NOT EXISTS is_seed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS enrichment_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS enrichment_error text;

CREATE INDEX IF NOT EXISTS schemes_verification_status_idx ON public.schemes (verification_status);

CREATE OR REPLACE FUNCTION public.match_schemes(query_embedding vector, match_count integer DEFAULT 8, filter_state text DEFAULT NULL::text, filter_category text DEFAULT NULL::text)
 RETURNS TABLE(scheme_id uuid, content text, similarity double precision)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT e.scheme_id,
         e.content,
         1 - (e.embedding::halfvec(3072) <=> query_embedding::halfvec(3072)) AS similarity
  FROM public.scheme_embeddings e
  JOIN public.schemes s ON s.id = e.scheme_id
  WHERE s.is_verified = true
    AND (filter_state IS NULL OR cardinality(s.states) = 0 OR filter_state = ANY (s.states))
    AND (filter_category IS NULL OR s.category = filter_category)
  ORDER BY e.embedding::halfvec(3072) <=> query_embedding::halfvec(3072)
  LIMIT match_count;
$function$;

REVOKE EXECUTE ON FUNCTION public.match_schemes(vector, integer, text, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_schemes(vector, integer, text, text) TO service_role;