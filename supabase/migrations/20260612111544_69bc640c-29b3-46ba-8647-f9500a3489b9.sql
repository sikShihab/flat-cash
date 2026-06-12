
-- ENUMS
CREATE TYPE public.flat_role AS ENUM ('manager', 'member');

-- PROFILES
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  avatar_url TEXT,
  currency TEXT NOT NULL DEFAULT '৳',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_self_read" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_self_upsert" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_self_update" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- updated_at trigger fn
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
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

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- FLATS (one per manager owner)
CREATE TABLE public.flats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'My Flat',
  currency TEXT NOT NULL DEFAULT '৳',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX flats_one_per_owner ON public.flats(owner_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.flats TO authenticated;
GRANT ALL ON public.flats TO service_role;
ALTER TABLE public.flats ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER flats_touch BEFORE UPDATE ON public.flats
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- FLAT MEMBERS
CREATE TABLE public.flat_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flat_id UUID NOT NULL REFERENCES public.flats(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  role public.flat_role NOT NULL DEFAULT 'member',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX flat_members_flat ON public.flat_members(flat_id);
CREATE UNIQUE INDEX flat_members_user_per_flat ON public.flat_members(flat_id, user_id) WHERE user_id IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.flat_members TO authenticated;
GRANT ALL ON public.flat_members TO service_role;
ALTER TABLE public.flat_members ENABLE ROW LEVEL SECURITY;

-- Security-definer helpers (avoid RLS recursion)
CREATE OR REPLACE FUNCTION public.is_flat_manager(_flat_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.flats WHERE id = _flat_id AND owner_id = _user_id)
$$;

CREATE OR REPLACE FUNCTION public.is_flat_member(_flat_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.flats WHERE id = _flat_id AND owner_id = _user_id)
      OR EXISTS (SELECT 1 FROM public.flat_members WHERE flat_id = _flat_id AND user_id = _user_id)
$$;

-- Policies on flats
CREATE POLICY "flats_read_if_member" ON public.flats FOR SELECT
  USING (public.is_flat_member(id, auth.uid()));
CREATE POLICY "flats_owner_insert" ON public.flats FOR INSERT
  WITH CHECK (owner_id = auth.uid());
CREATE POLICY "flats_owner_update" ON public.flats FOR UPDATE
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "flats_owner_delete" ON public.flats FOR DELETE
  USING (owner_id = auth.uid());

-- Policies on flat_members
CREATE POLICY "flat_members_read" ON public.flat_members FOR SELECT
  USING (public.is_flat_member(flat_id, auth.uid()));
CREATE POLICY "flat_members_manager_write" ON public.flat_members FOR INSERT
  WITH CHECK (public.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "flat_members_manager_update" ON public.flat_members FOR UPDATE
  USING (public.is_flat_manager(flat_id, auth.uid()))
  WITH CHECK (public.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "flat_members_self_link" ON public.flat_members FOR UPDATE
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "flat_members_manager_delete" ON public.flat_members FOR DELETE
  USING (public.is_flat_manager(flat_id, auth.uid()));

-- MEAL ENTRIES
CREATE TABLE public.meal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flat_id UUID NOT NULL REFERENCES public.flats(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.flat_members(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  count NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX meal_entries_unique ON public.meal_entries(flat_id, member_id, date);
CREATE INDEX meal_entries_flat_date ON public.meal_entries(flat_id, date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meal_entries TO authenticated;
GRANT ALL ON public.meal_entries TO service_role;
ALTER TABLE public.meal_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "meals_read" ON public.meal_entries FOR SELECT
  USING (public.is_flat_member(flat_id, auth.uid()));
CREATE POLICY "meals_manager_write" ON public.meal_entries FOR INSERT
  WITH CHECK (public.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "meals_manager_update" ON public.meal_entries FOR UPDATE
  USING (public.is_flat_manager(flat_id, auth.uid()))
  WITH CHECK (public.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "meals_manager_delete" ON public.meal_entries FOR DELETE
  USING (public.is_flat_manager(flat_id, auth.uid()));

-- SHOPPING EXPENSES
CREATE TABLE public.shopping_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flat_id UUID NOT NULL REFERENCES public.flats(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  paid_by_member_id UUID REFERENCES public.flat_members(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET DEFAULT DEFAULT '00000000-0000-0000-0000-000000000000',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX shopping_flat_date ON public.shopping_expenses(flat_id, date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.shopping_expenses TO authenticated;
GRANT ALL ON public.shopping_expenses TO service_role;
ALTER TABLE public.shopping_expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "shop_read" ON public.shopping_expenses FOR SELECT
  USING (public.is_flat_member(flat_id, auth.uid()));
CREATE POLICY "shop_manager_ins" ON public.shopping_expenses FOR INSERT
  WITH CHECK (public.is_flat_manager(flat_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "shop_manager_upd" ON public.shopping_expenses FOR UPDATE
  USING (public.is_flat_manager(flat_id, auth.uid()))
  WITH CHECK (public.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "shop_manager_del" ON public.shopping_expenses FOR DELETE
  USING (public.is_flat_manager(flat_id, auth.uid()));

-- DEPOSITS
CREATE TABLE public.deposits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flat_id UUID NOT NULL REFERENCES public.flats(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.flat_members(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  note TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET DEFAULT DEFAULT '00000000-0000-0000-0000-000000000000',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX deposits_flat_date ON public.deposits(flat_id, date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.deposits TO authenticated;
GRANT ALL ON public.deposits TO service_role;
ALTER TABLE public.deposits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dep_read" ON public.deposits FOR SELECT
  USING (public.is_flat_member(flat_id, auth.uid()));
CREATE POLICY "dep_manager_ins" ON public.deposits FOR INSERT
  WITH CHECK (public.is_flat_manager(flat_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "dep_manager_upd" ON public.deposits FOR UPDATE
  USING (public.is_flat_manager(flat_id, auth.uid()))
  WITH CHECK (public.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "dep_manager_del" ON public.deposits FOR DELETE
  USING (public.is_flat_manager(flat_id, auth.uid()));

-- EXTRA EXPENSES (water, misc) — monthly buckets
CREATE TABLE public.extra_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flat_id UUID NOT NULL REFERENCES public.flats(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'misc',
  description TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET DEFAULT DEFAULT '00000000-0000-0000-0000-000000000000',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX extras_flat_month ON public.extra_expenses(flat_id, month);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.extra_expenses TO authenticated;
GRANT ALL ON public.extra_expenses TO service_role;
ALTER TABLE public.extra_expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ext_read" ON public.extra_expenses FOR SELECT
  USING (public.is_flat_member(flat_id, auth.uid()));
CREATE POLICY "ext_manager_ins" ON public.extra_expenses FOR INSERT
  WITH CHECK (public.is_flat_manager(flat_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "ext_manager_upd" ON public.extra_expenses FOR UPDATE
  USING (public.is_flat_manager(flat_id, auth.uid()))
  WITH CHECK (public.is_flat_manager(flat_id, auth.uid()));
CREATE POLICY "ext_manager_del" ON public.extra_expenses FOR DELETE
  USING (public.is_flat_manager(flat_id, auth.uid()));

-- INVITES (short codes to join a flat)
CREATE TABLE public.flat_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flat_id UUID NOT NULL REFERENCES public.flats(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  member_id UUID REFERENCES public.flat_members(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 days'),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET DEFAULT DEFAULT '00000000-0000-0000-0000-000000000000',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX flat_invites_code ON public.flat_invites(code);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.flat_invites TO authenticated;
GRANT SELECT ON public.flat_invites TO anon;
GRANT ALL ON public.flat_invites TO service_role;
ALTER TABLE public.flat_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "invites_read_any" ON public.flat_invites FOR SELECT USING (true);
CREATE POLICY "invites_manager_write" ON public.flat_invites FOR INSERT
  WITH CHECK (public.is_flat_manager(flat_id, auth.uid()) AND created_by = auth.uid());
CREATE POLICY "invites_manager_delete" ON public.flat_invites FOR DELETE
  USING (public.is_flat_manager(flat_id, auth.uid()));

-- Redeem an invite: link auth.uid() to the prepared flat_member, or create a new member row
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

GRANT EXECUTE ON FUNCTION public.redeem_flat_invite(TEXT, TEXT) TO authenticated;
