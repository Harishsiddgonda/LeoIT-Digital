-- Safe additive migration: Super-Admin Provisioning, Admin Audit Logging, and Security Hardening
-- 1. Creates public.admin_audit_logs with strict RLS (read-only for super_admin, write via service_role/migration)
-- 2. Revokes public/anon/authenticated EXECUTE on trigger function public.create_customer_profile()
-- 3. Adds covering indexes on foreign key columns (enquiries.catalog_slug, profiles.primary_interest_slug)
-- 4. Safely provisions the verified owner account (harishsiddgonda@gmail.com) as super_admin once

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  target_email text,
  action text NOT NULL CHECK (action IN ('super_admin_provisioned', 'role_updated')),
  previous_role text CHECK (previous_role IS NULL OR previous_role IN ('customer', 'super_admin')),
  new_role text NOT NULL CHECK (new_role IN ('customer', 'super_admin')),
  source text NOT NULL DEFAULT 'migration',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_audit_logs_target_created_idx
  ON public.admin_audit_logs (target_user_id, created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_audit_logs_super_admin_read ON public.admin_audit_logs;
CREATE POLICY admin_audit_logs_super_admin_read ON public.admin_audit_logs
  FOR SELECT TO authenticated
  USING (public.is_super_admin());

GRANT SELECT ON public.admin_audit_logs TO authenticated;
GRANT ALL ON public.admin_audit_logs TO service_role;

REVOKE ALL ON FUNCTION public.create_customer_profile() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS enquiries_catalog_slug_idx
  ON public.enquiries (catalog_slug);

CREATE INDEX IF NOT EXISTS profiles_primary_interest_slug_idx
  ON public.profiles (primary_interest_slug);

DO $$
DECLARE
  v_user_id uuid;
  v_email text := 'harishsiddgonda@gmail.com';
  v_prev_role text;
BEGIN
  SELECT u.id, p.role
  INTO v_user_id, v_prev_role
  FROM auth.users u
  JOIN public.profiles p ON p.id = u.id
  WHERE lower(u.email) = lower(v_email)
  LIMIT 1;

  IF v_user_id IS NOT NULL THEN
    IF v_prev_role IS DISTINCT FROM 'super_admin' THEN
      UPDATE public.profiles
      SET role = 'super_admin'
      WHERE id = v_user_id;

      INSERT INTO public.admin_audit_logs (
        actor_user_id,
        target_user_id,
        target_email,
        action,
        previous_role,
        new_role,
        source,
        details
      ) VALUES (
        v_user_id,
        v_user_id,
        v_email,
        'super_admin_provisioned',
        v_prev_role,
        'super_admin',
        'sql_migration_20261228',
        jsonb_build_object('reason', 'Authorized initial owner super-admin provisioning')
      );
    END IF;

    UPDATE auth.users
    SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'super_admin')
    WHERE id = v_user_id
      AND COALESCE(raw_app_meta_data ->> 'role', '') <> 'super_admin';
  END IF;
END;
$$;
