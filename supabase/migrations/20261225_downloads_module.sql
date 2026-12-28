-- Safe additive migration: Downloads Management Module
-- Creates public.downloads metadata table, indexes, RLS policies, grants,
-- and secure download counter RPC. Actual files live in private Supabase Storage bucket 'leoit-downloads'.

CREATE TABLE IF NOT EXISTS public.downloads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 160),
  category text NOT NULL CHECK (category IN (
    'Company Profile',
    'Product Brochures',
    'Service Brochures',
    'Software Downloads',
    'User Manuals',
    'Technical Documentation',
    'Product Guides'
  )),
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 1000),
  storage_path text NOT NULL UNIQUE,
  file_name text NOT NULL,
  file_type text NOT NULL,
  mime_type text NOT NULL,
  file_size bigint NOT NULL CHECK (file_size > 0 AND file_size <= 26214400),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  download_count integer NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  last_downloaded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS downloads_status_category_created_idx
  ON public.downloads (status, category, created_at DESC);

ALTER TABLE public.downloads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS downloads_read_active ON public.downloads;
CREATE POLICY downloads_read_active ON public.downloads
  FOR SELECT TO anon, authenticated
  USING (status = 'active');

DROP POLICY IF EXISTS downloads_admin_read ON public.downloads;
CREATE POLICY downloads_admin_read ON public.downloads
  FOR SELECT TO authenticated
  USING (public.is_super_admin());

DROP POLICY IF EXISTS downloads_admin_insert ON public.downloads;
CREATE POLICY downloads_admin_insert ON public.downloads
  FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS downloads_admin_update ON public.downloads;
CREATE POLICY downloads_admin_update ON public.downloads
  FOR UPDATE TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS downloads_admin_delete ON public.downloads;
CREATE POLICY downloads_admin_delete ON public.downloads
  FOR DELETE TO authenticated
  USING (public.is_super_admin());

GRANT SELECT ON public.downloads TO anon, authenticated;
GRANT ALL ON public.downloads TO service_role;

CREATE OR REPLACE FUNCTION public.increment_download_count(target_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.downloads
  SET download_count = download_count + 1,
      last_downloaded_at = now()
  WHERE id = target_id AND status = 'active';
$$;

REVOKE ALL ON FUNCTION public.increment_download_count(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_download_count(uuid) TO service_role;
