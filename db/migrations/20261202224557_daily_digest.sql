-- Separate the saved daily edition from the legacy, ad hoc RSS explorer.
CREATE TABLE IF NOT EXISTS public.daily_digest_editions (
  edition_date date PRIMARY KEY,
  generated_at timestamptz NOT NULL,
  published_at timestamptz,
  edition jsonb NOT NULL CHECK (jsonb_typeof(edition) = 'object'),
  source_checks jsonb NOT NULL CHECK (jsonb_typeof(source_checks) = 'array'),
  discovery_leads jsonb NOT NULL CHECK (jsonb_typeof(discovery_leads) = 'array')
);

CREATE INDEX IF NOT EXISTS daily_digest_published_date
  ON public.daily_digest_editions (edition_date DESC) WHERE published_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.daily_digest_audits (
  audit_week date PRIMARY KEY,
  audited_at timestamptz NOT NULL,
  report jsonb NOT NULL CHECK (jsonb_typeof(report) = 'object')
);

ALTER TABLE public.daily_digest_editions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_digest_audits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.daily_digest_editions, public.daily_digest_audits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.daily_digest_editions, public.daily_digest_audits TO service_role;
