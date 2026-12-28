-- Safe additive migration: allow server-side service_role to read contact messages
-- in addition to inserting them (used by the super-admin dashboard).
GRANT SELECT, INSERT ON public.messages TO service_role;
