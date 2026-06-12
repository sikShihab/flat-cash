
-- Recreate helpers in a private schema not exposed to the API.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;

-- Drop public versions (policies will be recreated to point at private.* below)
DROP POLICY IF EXISTS "flats_read_if_member" ON public.flats;
DROP POLICY IF EXISTS "flat_members_read" ON public.flat_members;
DROP POLICY IF EXISTS "flat_members_manager_write" ON public.flat_members;
DROP POLICY IF EXISTS "flat_members_manager_update" ON public.flat_members;
DROP POLICY IF EXISTS "flat_members_manager_delete" ON public.flat_members;
DROP POLICY IF EXISTS "meals_read" ON public.meal_entries;
DROP POLICY IF EXISTS "meals_manager_write" ON public.meal_entries;
DROP POLICY IF EXISTS "meals_manager_update" ON public.meal_entries;
DROP POLICY IF EXISTS "meals_manager_delete" ON public.meal_entries;
DROP POLICY IF EXISTS "shop_read" ON public.shopping_expenses;
DROP POLICY IF EXISTS "shop_manager_ins" ON public.shopping_expenses;
DROP POLICY IF EXISTS "shop_manager_upd" ON public.shopping_expenses;
DROP POLICY IF EXISTS "shop_manager_del" ON public.shopping_expenses;
DROP POLICY IF EXISTS "dep_read" ON public.deposits;
DROP POLICY IF EXISTS "dep_manager_ins" ON public.deposits;
DROP POLICY IF EXISTS "dep_manager_upd" ON public.deposits;
DROP POLICY IF EXISTS "dep_manager_del" ON public.deposits;
DROP POLICY IF EXISTS "ext_read" ON public.extra_expenses;
DROP POLICY IF EXISTS "ext_manager_ins" ON public.extra_expenses;
DROP POLICY IF EXISTS "ext_manager_upd" ON public.extra_expenses;
DROP POLICY IF EXISTS "ext_manager_del" ON public.extra_expenses;
DROP POLICY IF EXISTS "invites_manager_write" ON public.flat_invites;
DROP POLICY IF EXISTS "invites_manager_delete" ON public.flat_invites;

DROP TRIGGER IF EXISTS profiles_touch ON public.profiles;
DROP TRIGGER IF EXISTS flats_touch ON public.flats;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

DROP FUNCTION IF EXISTS public.is_flat_manager(UUID, UUID);
DROP FUNCTION IF EXISTS public.is_flat_member(UUID, UUID);
DROP FUNCTION IF EXISTS public.touch_updated_at();
DROP FUNCTION IF EXISTS public.handle_new_user();

-- Recreate in private
CREATE OR REPLACE FUNCTION private.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email,'@',1)),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION private.is_flat_manager(_flat_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.flats WHERE id = _flat_id AND owner_id = _user_id)
$$;

CREATE OR REPLACE FUNCTION private.is_flat_member(_flat_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.flats WHERE id = _flat_id AND owner_id = _user_id)
      OR EXISTS (SELECT 1 FROM public.flat_members WHERE flat_id = _flat_id AND user_id = _user_id)
$$;

-- Re-attach triggers
CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER flats_touch BEFORE UPDATE ON public.flats
FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- Recreate policies referencing private helpers
CREATE POLICY "flats_read_if_member" ON public.flats FOR SELECT
  USING (private.is_flat_member(id, auth.uid()));
CREATE POLICY "flat_members_read" ON public.flat_members FOR SELECT
  USING (private.is_flat_member(flat_id, auth.uid()));
CREATE POLICY "flat_members_manager_write" ON public.flat_members FOR INSERT
  WITH CHECK (private.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "flat_members_manager_update" ON public.flat_members FOR UPDATE
  USING (private.is_flat_manager(flat_id, auth.uid()))
  WITH CHECK (private.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "flat_members_manager_delete" ON public.flat_members FOR DELETE
  USING (private.is_flat_manager(flat_id, auth.uid()));

CREATE POLICY "meals_read" ON public.meal_entries FOR SELECT
  USING (private.is_flat_member(flat_id, auth.uid()));
CREATE POLICY "meals_manager_write" ON public.meal_entries FOR INSERT
  WITH CHECK (private.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "meals_manager_update" ON public.meal_entries FOR UPDATE
  USING (private.is_flat_manager(flat_id, auth.uid()))
  WITH CHECK (private.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "meals_manager_delete" ON public.meal_entries FOR DELETE
  USING (private.is_flat_manager(flat_id, auth.uid()));

CREATE POLICY "shop_read" ON public.shopping_expenses FOR SELECT
  USING (private.is_flat_member(flat_id, auth.uid()));
CREATE POLICY "shop_manager_ins" ON public.shopping_expenses FOR INSERT
  WITH CHECK (private.is_flat_manager(flat_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "shop_manager_upd" ON public.shopping_expenses FOR UPDATE
  USING (private.is_flat_manager(flat_id, auth.uid()))
  WITH CHECK (private.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "shop_manager_del" ON public.shopping_expenses FOR DELETE
  USING (private.is_flat_manager(flat_id, auth.uid()));

CREATE POLICY "dep_read" ON public.deposits FOR SELECT
  USING (private.is_flat_member(flat_id, auth.uid()));
CREATE POLICY "dep_manager_ins" ON public.deposits FOR INSERT
  WITH CHECK (private.is_flat_manager(flat_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "dep_manager_upd" ON public.deposits FOR UPDATE
  USING (private.is_flat_manager(flat_id, auth.uid()))
  WITH CHECK (private.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "dep_manager_del" ON public.deposits FOR DELETE
  USING (private.is_flat_manager(flat_id, auth.uid()));

CREATE POLICY "ext_read" ON public.extra_expenses FOR SELECT
  USING (private.is_flat_member(flat_id, auth.uid()));
CREATE POLICY "ext_manager_ins" ON public.extra_expenses FOR INSERT
  WITH CHECK (private.is_flat_manager(flat_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "ext_manager_upd" ON public.extra_expenses FOR UPDATE
  USING (private.is_flat_manager(flat_id, auth.uid()))
  WITH CHECK (private.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "ext_manager_del" ON public.extra_expenses FOR DELETE
  USING (private.is_flat_manager(flat_id, auth.uid()));

CREATE POLICY "invites_manager_write" ON public.flat_invites FOR INSERT
  WITH CHECK (private.is_flat_manager(flat_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "invites_manager_delete" ON public.flat_invites FOR DELETE
  USING (private.is_flat_manager(flat_id, auth.uid()));

-- redeem_flat_invite: keep in public (must be callable by clients via RPC) but use private helpers
CREATE OR REPLACE FUNCTION public.redeem_flat_invite(_code TEXT, _display_name TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  inv RECORD;
  mem_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'must be signed in'; END IF;
  SELECT * INTO inv FROM public.flat_invites WHERE code = _code;
  IF inv IS NULL THEN RAISE EXCEPTION 'invalid code'; END IF;
  IF inv.expires_at < now() THEN RAISE EXCEPTION 'code expired'; END IF;

  IF inv.member_id IS NOT NULL THEN
    UPDATE public.flat_members
      SET user_id = auth.uid(),
          display_name = COALESCE(NULLIF(_display_name,''), display_name)
      WHERE id = inv.member_id AND (user_id IS NULL OR user_id = auth.uid())
      RETURNING id INTO mem_id;
  END IF;

  IF mem_id IS NULL THEN
    INSERT INTO public.flat_members (flat_id, user_id, display_name, role)
    VALUES (inv.flat_id, auth.uid(), COALESCE(NULLIF(_display_name,''), 'Member'), 'member')
    ON CONFLICT (flat_id, user_id) WHERE user_id IS NOT NULL DO UPDATE SET display_name = EXCLUDED.display_name
    RETURNING id INTO mem_id;
  END IF;

  RETURN inv.flat_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.redeem_flat_invite(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_flat_invite(TEXT, TEXT) TO authenticated;
