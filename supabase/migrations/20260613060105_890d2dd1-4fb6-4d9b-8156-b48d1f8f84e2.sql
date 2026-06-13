DROP POLICY IF EXISTS "flats_read_if_member" ON public.flats;
CREATE POLICY "flats_read_if_member_or_owner"
ON public.flats FOR SELECT
USING (owner_id = auth.uid() OR private.is_flat_member(id, auth.uid()));