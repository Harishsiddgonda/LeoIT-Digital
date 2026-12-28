-- Safe additive migration: add optional subject column to messages, ensure
-- service_role can read contact messages, restrict is_super_admin(), and add indexes.

ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS subject text;

GRANT SELECT, INSERT ON public.messages TO service_role;

REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

DROP POLICY IF EXISTS catalog_items_read_active ON public.catalog_items;
CREATE POLICY catalog_items_read_active ON public.catalog_items
  FOR SELECT TO anon, authenticated
  USING (is_active);

CREATE INDEX IF NOT EXISTS enquiries_created_at_idx
  ON public.enquiries (created_at DESC);

CREATE INDEX IF NOT EXISTS catalog_items_active_kind_idx
  ON public.catalog_items (is_active, kind, category, name);
