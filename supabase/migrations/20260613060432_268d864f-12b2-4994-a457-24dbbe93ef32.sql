
-- 1) Restrict invite reads to flat managers only
DROP POLICY IF EXISTS "invites_read_any" ON public.flat_invites;
CREATE POLICY "invites_read_manager"
  ON public.flat_invites FOR SELECT
  TO authenticated
  USING (private.is_flat_manager(flat_id, auth.uid()));

-- 2) Lock down redeem_flat_invite EXECUTE: only signed-in users
REVOKE EXECUTE ON FUNCTION public.redeem_flat_invite(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.redeem_flat_invite(text, text) FROM anon;
GRANT  EXECUTE ON FUNCTION public.redeem_flat_invite(text, text) TO authenticated;

-- 3) Meal tracking: add lunch / dinner booleans, auto-derive count
ALTER TABLE public.meal_entries
  ADD COLUMN IF NOT EXISTS lunch  BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS dinner BOOLEAN NOT NULL DEFAULT false;

-- Backfill: if older rows have count > 0 but both booleans false, assume lunch first
UPDATE public.meal_entries
   SET lunch = true
 WHERE count >= 1 AND lunch = false AND dinner = false;
UPDATE public.meal_entries
   SET dinner = true
 WHERE count >= 2 AND dinner = false;

CREATE OR REPLACE FUNCTION private.meal_entries_sync_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.count := (CASE WHEN NEW.lunch THEN 1 ELSE 0 END)
             + (CASE WHEN NEW.dinner THEN 1 ELSE 0 END);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS meal_entries_sync_count ON public.meal_entries;
CREATE TRIGGER meal_entries_sync_count
  BEFORE INSERT OR UPDATE ON public.meal_entries
  FOR EACH ROW EXECUTE FUNCTION private.meal_entries_sync_count();
