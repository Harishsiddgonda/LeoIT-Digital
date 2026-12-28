-- Safe additive migration: enable service_role DELETE on messages for admin cleanup
-- and allow authenticated customers to delete their own unreviewed ('new') enquiries.

GRANT SELECT, INSERT, DELETE ON public.messages TO service_role;

GRANT DELETE ON public.enquiries TO authenticated;

DROP POLICY IF EXISTS enquiries_customer_delete_own_new ON public.enquiries;
CREATE POLICY enquiries_customer_delete_own_new ON public.enquiries
  FOR DELETE TO authenticated
  USING (customer_id = (SELECT auth.uid()) AND status = 'new');
