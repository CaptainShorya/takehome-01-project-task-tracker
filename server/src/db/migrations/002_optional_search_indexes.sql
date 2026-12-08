-- Trigram indexes that speed up ILIKE '%text%' search over task titles and descriptions.
--
-- They only make search faster: results are the same with or without them. Some machines
-- block PostgreSQL extension DLLs (e.g. Windows Smart App Control), so this migration creates
-- them where pg_trgm can load (Supabase, Linux) and otherwise skips them with a notice, instead
-- of failing. Without them, search scans the tasks table, which is fine at this app's size.
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE INDEX IF NOT EXISTS tasks_title_trgm_idx ON tasks USING gin (title gin_trgm_ops);
  CREATE INDEX IF NOT EXISTS tasks_desc_trgm_idx  ON tasks USING gin (description gin_trgm_ops);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_trgm unavailable (%); search will work without trigram indexes', SQLERRM;
END $$;
