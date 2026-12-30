-- Safe additive migration: Extend public.catalog_items for complete Product & Service Management
-- Adds created_at, short_description, features (jsonb array), and image_url columns without altering existing rows.

ALTER TABLE public.catalog_items
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS short_description text,
  ADD COLUMN IF NOT EXISTS features jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS image_url text;

ALTER TABLE public.catalog_items
  DROP CONSTRAINT IF EXISTS catalog_items_features_array_check;
ALTER TABLE public.catalog_items
  ADD CONSTRAINT catalog_items_features_array_check
  CHECK (jsonb_typeof(features) = 'array');

CREATE INDEX IF NOT EXISTS catalog_items_kind_created_idx
  ON public.catalog_items (kind, created_at DESC);
