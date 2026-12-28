# LeoIT Digital

Static pages and Node.js Vercel serverless API functions for the **LeoIT Digital** website, connected to Supabase Auth and PostgreSQL.

## Local development in VS Code

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables:
   - Copy `.env.example` to `.env.local` (ignored by git) and set your real Supabase Project API values:
     - `SUPABASE_URL`: Your Project API URL (`https://<project-ref>.supabase.co`, **not** the `supabase.com/dashboard/...` URL).
     - `SUPABASE_ANON_KEY`: Your Supabase publishable / anon key.
     - `SUPABASE_SECRET_KEY`: Your server-only Supabase secret / service-role key.
   - Optionally set `BUSINESS_PHONE`, `BUSINESS_WHATSAPP`, `BUSINESS_EMAIL`, `BUSINESS_HOURS`, `BUSINESS_LINKEDIN_URL`, `BUSINESS_INSTAGRAM_URL`, `BUSINESS_FACEBOOK_URL` in `.env.local` (or update defaults in [`public/site-config.js`](./public/site-config.js)).
3. Run the application locally (serves both `public/` static pages and `/api/*` serverless handlers):
   ```bash
   npm run dev
   ```
   Or using Vercel CLI:
   ```bash
   npx vercel dev
   ```
   > Note: Do not use VS Code Live Server alone—it only serves static HTML files and cannot execute the `/api/*` serverless endpoints.
4. Open `http://localhost:3000`.
5. Run automated tests:
   ```bash
   npm test
   ```

## Supabase setup

1. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor. It creates `messages`, `catalog_items`, `profiles`, `enquiries`, triggers, RLS policies, grants, indexes, and initial product/service records.
2. If upgrading an existing database created before contact-message reading was enabled for `service_role`, run [`supabase/migrations/20261224_security_and_indexes.sql`](./supabase/migrations/20261224_security_and_indexes.sql) in the Supabase SQL Editor.
3. Configure Supabase Auth email confirmation and allowed redirect/site URLs for local and deployed origins.
4. Deploy to **Render** (using [`render.yaml`](./render.yaml) Blueprint or a Node Web Service with `npm install` / `npm start` and health check `/api/config`) or **Vercel**, with `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SECRET_KEY` configured in the host environment. Keep `SUPABASE_SECRET_KEY` strictly server-side.

## Super-admin access

Customer registration (`/register.html`) always creates a `customer` role; the registration endpoint ignores client-supplied role fields. After creating and confirming the intended admin account, promote it using the trusted server-side script (requires `SUPABASE_SECRET_KEY` in `.env.local` or host environment):

```bash
node scripts/provision-admin.js <existing-user-email>
```

Or run the migration [`supabase/migrations/20261228_super_admin_provisioning.sql`](./supabase/migrations/20261228_super_admin_provisioning.sql) in the Supabase SQL Editor. Role provisioning and changes are recorded in `public.admin_audit_logs`.

Authorized super-admins sign in at `/admin-login.html` (or `/login.html`) to open `/admin.html` and manage catalog products, services, downloads, public pricing, customer accounts, enquiry statuses, and contact messages. Customers register at `/register.html`, sign in at `/login.html`, and view their profile and enquiries at `/portal.html`.
