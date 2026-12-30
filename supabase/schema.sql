CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL,
  subject text,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.catalog_items (
  slug text PRIMARY KEY,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('product', 'service')),
  category text NOT NULL,
  short_description text,
  description text NOT NULL,
  features jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(features) = 'array'),
  image_url text,
  price_amount numeric(12, 2) CHECK (price_amount IS NULL OR price_amount >= 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR', 'USD', 'EUR', 'GBP')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.catalog_items (slug, name, kind, category, description) VALUES
  ('edunovae', 'Edunovae', 'product', 'Education', 'Educational app combining learning tools and LMS features.'),
  ('learning-management-system', 'Learning Management System (LMS)', 'product', 'Education', 'Learning management platform for organizing courses, learning materials, and learner activity.'),
  ('school-management', 'School Management', 'product', 'Education', 'Student information, fees, attendance, exams, and reports in one school administration system.'),
  ('hospital-and-clinic-management', 'Hospital & Clinic Management', 'product', 'Healthcare', 'Management software for hospital and clinic workflows.'),
  ('know-your-provider-kyp', 'Know Your Provider (KYP)', 'product', 'HealthTech', 'Healthcare provider discovery and appointment-booking experience.'),
  ('pharmacovigilance', 'Pharmacovigilance', 'product', 'HealthTech', 'Drug-safety and adverse-event management software.'),
  ('blockchain-based-medical-records', 'Blockchain-Based Medical Records', 'product', 'HealthTech', 'Secure medical-records concept using cloud and blockchain technology.'),
  ('lapro-laptop-sales-and-service', 'Lapro — Laptop Sales & Service', 'product', 'Retail & Service', 'Application for laptop sales and service workflows.'),
  ('laundry-management', 'Laundry Management', 'product', 'Service Operations', 'Management system for laundry and dry-cleaning services.'),
  ('pg-and-hostel-management', 'PG & Hostel Management', 'product', 'Accommodation', 'Accommodation management covering resident stays and billing.'),
  ('salon-and-spa-management', 'Salon & Spa Management', 'product', 'Appointments', 'Bookings, services, and billing tools for salon and spa businesses.'),
  ('gym-and-fitness-center-management', 'Gym & Fitness Center Management', 'product', 'Fitness', 'Membership, plans, and attendance management for gyms and fitness centers.'),
  ('restaurant-billing-and-order-management', 'Restaurant Billing & Orders', 'product', 'Food Service', 'Billing and order management for restaurants and cafes.'),
  ('flower-and-gifting-app', 'Flower & Gifting App', 'product', 'E-commerce', 'Mobile app for flower and gift discovery, pre-orders, and e-commerce.'),
  ('buildwise', 'Buildwise', 'product', 'Real Estate & Construction', 'Real-estate and BOQ project management.'),
  ('real-estate-property-listing-and-sales', 'Property Listing & Sales Management', 'product', 'Real Estate', 'Property listings, leads, and sales management.'),
  ('mutual-fund-advisory', 'Mutual Fund Advisory & Investment Tracking', 'product', 'Finance', 'Mutual-fund advisory and investment-tracking tools.'),
  ('construction-and-boq', 'Construction & BOQ', 'product', 'Construction', 'Construction estimation, costing, BOQ, and quotation workflows.'),
  ('interior-design-management', 'Interior Design Management', 'product', 'Design & Build', 'Planning and quotation management for modular home and office interiors.'),
  ('building-materials-erp', 'Building Materials ERP', 'product', 'ERP', 'CRM, sales, inventory, and e-commerce platform for building-material suppliers.'),
  ('ca-practice-management', 'CA Practice Management', 'product', 'Finance & Compliance', 'Client, compliance, GST, TDS, and report workflows for CA practices.'),
  ('expense-tracker', 'Expense Tracker', 'product', 'Personal Finance', 'Mobile expense tracking with receipt capture and Google Drive support.'),
  ('fleet-and-tracking', 'Fleet & Tracking', 'product', 'Fleet Operations', 'Vehicle and fleet tracking workflows for transport businesses.'),
  ('safexpress-logistics', 'SafeXpress Logistics', 'product', 'Logistics', 'Logistics and fleet-operations management for transportation activity.'),
  ('corporate-website-and-service-portal', 'Corporate Website & Service Portal', 'product', 'Web', 'Corporate web presence and service portal for introducing an organization and its services.'),
  ('social-media-app', 'Social Media App', 'product', 'Social', 'Social-networking mobile application built with Expo and React Native.'),
  ('naukri-clone-job-portal', 'Naukri Clone Job Portal', 'product', 'Recruitment', 'Job portal for employers and job seekers with job application workflows.'),
  ('contract-lifecycle-platform', 'Contract Lifecycle Platform (CLP)', 'product', 'Legal Operations', 'Paperless contract and legal-process management with approval workflows.'),
  ('api-integration-health', 'API Integration Health', 'product', 'Integration', 'API and integration monitoring with uptime, response-time, and alerting capabilities.'),
  ('qa-assistant', 'QA Assistant', 'product', 'Generative AI', 'Generative-AI document and test assistant using LLM, RAG, and vector-database approaches.'),
  ('deepfake-detection', 'Deepfake Detection', 'product', 'AI & Media', 'AI-based fake-media detection system for images and videos.'),
  ('facial-expression-detection', 'Facial Expression Detection', 'product', 'AI & Vision', 'Facial-expression and emotion-insight project using OpenCV and machine learning.'),
  ('water-quality-monitoring', 'Water Quality Monitoring', 'product', 'IoT & Analytics', 'IoT, cloud, and AI-enabled water-quality monitoring system.'),
  ('trivector-pcb-design', 'TriVector PCB Design', 'product', 'Engineering & AI', 'AI-assisted PCB design, redesign, and manufacturing support using LLM, ML, and Python.'),
  ('custom-business-solutions', 'Custom Business Solutions', 'product', 'Custom Software', 'Custom applications for specific business needs.'),
  ('web-design-development', 'Web design & development', 'service', 'Digital Services', 'Responsive, accessible websites designed for people and business goals.'),
  ('seo', 'SEO', 'service', 'Digital Services', 'Search-friendly foundations, useful content, and steady optimization.'),
  ('brand-identity', 'Brand identity', 'service', 'Digital Services', 'Distinctive visual identity and a consistent brand voice.'),
  ('digital-marketing', 'Digital marketing', 'service', 'Digital Services', 'Focused digital campaigns and messaging that connect with the right audience.'),
  ('cloud-solutions', 'Cloud solutions', 'service', 'Digital Services', 'Cloud tools and integrations to support dependable business operations.'),
  ('analytics', 'Analytics', 'service', 'Digital Services', 'Clear reporting and insights to help teams make informed decisions.')
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  kind = EXCLUDED.kind,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  is_active = true;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text NOT NULL,
  company text NOT NULL,
  address_line1 text NOT NULL,
  address_line2 text,
  city text NOT NULL,
  state text NOT NULL,
  postal_code text NOT NULL,
  country text NOT NULL,
  primary_interest_slug text NOT NULL REFERENCES public.catalog_items(slug) ON UPDATE CASCADE ON DELETE RESTRICT,
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'super_admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  catalog_slug text NOT NULL REFERENCES public.catalog_items(slug) ON UPDATE CASCADE ON DELETE RESTRICT,
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 3000),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'responded', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS enquiries_customer_created_idx
  ON public.enquiries (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS enquiries_created_at_idx
  ON public.enquiries (created_at DESC);

CREATE INDEX IF NOT EXISTS catalog_items_active_kind_idx
  ON public.catalog_items (is_active, kind, category, name);

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'super_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.create_customer_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    full_name,
    phone,
    company,
    address_line1,
    address_line2,
    city,
    state,
    postal_code,
    country,
    primary_interest_slug,
    role
  ) VALUES (
    NEW.id,
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'phone',
    NEW.raw_user_meta_data ->> 'company',
    NEW.raw_user_meta_data ->> 'address_line1',
    NULLIF(NEW.raw_user_meta_data ->> 'address_line2', ''),
    NEW.raw_user_meta_data ->> 'city',
    NEW.raw_user_meta_data ->> 'state',
    NEW.raw_user_meta_data ->> 'postal_code',
    NEW.raw_user_meta_data ->> 'country',
    NEW.raw_user_meta_data ->> 'primary_interest_slug',
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_customer_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_customer_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.create_customer_profile();

ALTER TABLE public.catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS catalog_items_read_active ON public.catalog_items;
CREATE POLICY catalog_items_read_active ON public.catalog_items
  FOR SELECT TO anon, authenticated
  USING (is_active);

DROP POLICY IF EXISTS catalog_items_admin_manage ON public.catalog_items;
CREATE POLICY catalog_items_admin_manage ON public.catalog_items
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS profiles_read_own_or_admin ON public.profiles;
CREATE POLICY profiles_read_own_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR public.is_super_admin());

DROP POLICY IF EXISTS profiles_customer_update_own ON public.profiles;
CREATE POLICY profiles_customer_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) AND role = 'customer')
  WITH CHECK (id = (SELECT auth.uid()) AND role = 'customer');

DROP POLICY IF EXISTS profiles_admin_manage ON public.profiles;
CREATE POLICY profiles_admin_manage ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS enquiries_read_own_or_admin ON public.enquiries;
CREATE POLICY enquiries_read_own_or_admin ON public.enquiries
  FOR SELECT TO authenticated
  USING (customer_id = (SELECT auth.uid()) OR public.is_super_admin());

DROP POLICY IF EXISTS enquiries_customer_create_own ON public.enquiries;
CREATE POLICY enquiries_customer_create_own ON public.enquiries
  FOR INSERT TO authenticated
  WITH CHECK (customer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS enquiries_customer_delete_own_new ON public.enquiries;
CREATE POLICY enquiries_customer_delete_own_new ON public.enquiries
  FOR DELETE TO authenticated
  USING (customer_id = (SELECT auth.uid()) AND status = 'new');

DROP POLICY IF EXISTS enquiries_admin_manage ON public.enquiries;
CREATE POLICY enquiries_admin_manage ON public.enquiries
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

GRANT SELECT ON public.catalog_items TO anon, authenticated;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.enquiries TO authenticated;
GRANT ALL ON public.catalog_items, public.profiles, public.enquiries TO service_role;
GRANT SELECT, INSERT, DELETE ON public.messages TO service_role;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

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

REVOKE ALL ON FUNCTION public.create_customer_profile() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS enquiries_catalog_slug_idx
  ON public.enquiries (catalog_slug);

CREATE INDEX IF NOT EXISTS profiles_primary_interest_slug_idx
  ON public.profiles (primary_interest_slug);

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

-- Promote only a known, verified customer account via scripts/provision-admin.js or SQL editor:
-- UPDATE public.profiles AS p
-- SET role = 'super_admin'
-- FROM auth.users AS u
-- WHERE u.id = p.id AND lower(u.email) = lower('admin@example.com');
