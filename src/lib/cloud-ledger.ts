import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type FlatRow = { id: string; owner_id: string; name: string; currency: string };
export type MemberRow = { id: string; flat_id: string; user_id: string | null; display_name: string; role: "manager" | "member" };
export type MealRow = { id: string; flat_id: string; member_id: string; date: string; count: number; lunch: boolean; dinner: boolean };
export type ShopRow = { id: string; flat_id: string; date: string; description: string; amount: number; paid_by_member_id: string | null };
export type DepositRow = { id: string; flat_id: string; member_id: string; date: string; amount: number; note: string | null };
export type ExtraRow = { id: string; flat_id: string; month: string; category: string; description: string; amount: number };
export type ProfileRow = { id: string; full_name: string | null; phone: string | null; avatar_url: string | null; currency: string };

export function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export function monthRange(key: string) {
  const [y, m] = key.split("-").map(Number);
  const start = `${key}-01`;
  const end = new Date(y, m, 0);
  const endStr = `${key}-${String(end.getDate()).padStart(2, "0")}`;
  return { start, end: endStr };
}
export function monthLabel(key: string) {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
export function daysInMonth(key: string) {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}
export function dateKey(key: string, day: number) {
  return `${key}-${String(day).padStart(2, "0")}`;
}
export function fmtMoney(n: number, currency = "৳") {
  const v = Number.isFinite(n) ? n : 0;
  return `${currency}${v.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}
export function uid(len = 6) {
  return Math.random().toString(36).slice(2, 2 + len).toUpperCase();
}

/** Returns the current user's flat (member of, or owner of). Auto-creates one if user has none. */
export function useMyFlat() {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ["my-flat"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData.user;
      if (!user) return null;

      // 1) Flats I own
      const { data: owned } = await supabase.from("flats").select("*").eq("owner_id", user.id).maybeSingle();
      if (owned) {
        // ensure manager flat_member row exists
        const { data: mgr } = await supabase
          .from("flat_members")
          .select("id")
          .eq("flat_id", owned.id)
          .eq("user_id", user.id)
          .maybeSingle();
        if (!mgr) {
          await supabase.from("flat_members").insert({
            flat_id: owned.id,
            user_id: user.id,
            display_name: user.user_metadata?.full_name ?? user.email ?? "Manager",
            role: "manager",
          });
        }
        return { flat: owned as FlatRow, role: "manager" as const };
      }

      // 2) Flats I'm a member of
      const { data: memberRow } = await supabase
        .from("flat_members")
        .select("flat_id, role, flats(*)")
        .eq("user_id", user.id)
        .maybeSingle();
      if (memberRow?.flats) {
        return { flat: memberRow.flats as FlatRow, role: (memberRow.role ?? "member") as "manager" | "member" };
      }

      // 3) Auto-create flat for new manager
      const name = (user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "My") + "'s Flat";
      const { data: created, error } = await supabase
        .from("flats")
        .insert({ owner_id: user.id, name })
        .select()
        .single();
      if (error) throw error;
      await supabase.from("flat_members").insert({
        flat_id: created.id,
        user_id: user.id,
        display_name: user.user_metadata?.full_name ?? user.email ?? "Manager",
        role: "manager",
      });
      qc.invalidateQueries({ queryKey: ["members"] });
      return { flat: created as FlatRow, role: "manager" as const };
    },
    staleTime: 30_000,
  });
}

export function useProfile() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return null;
      const { data } = await supabase.from("profiles").select("*").eq("id", userData.user.id).maybeSingle();
      return (data as ProfileRow) ?? null;
    },
  });
}

export function useMembers(flatId: string | undefined) {
  return useQuery({
    queryKey: ["members", flatId],
    enabled: !!flatId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("flat_members")
        .select("*")
        .eq("flat_id", flatId!)
        .order("created_at");
      if (error) throw error;
      return data as MemberRow[];
    },
  });
}

export function useMeals(flatId: string | undefined, month: string) {
  return useQuery({
    queryKey: ["meals", flatId, month],
    enabled: !!flatId,
    queryFn: async () => {
      const { start, end } = monthRange(month);
      const { data, error } = await supabase
        .from("meal_entries")
        .select("*")
        .eq("flat_id", flatId!)
        .gte("date", start)
        .lte("date", end);
      if (error) throw error;
      return data as MealRow[];
    },
  });
}

export function useShopping(flatId: string | undefined, month: string) {
  return useQuery({
    queryKey: ["shopping", flatId, month],
    enabled: !!flatId,
    queryFn: async () => {
      const { start, end } = monthRange(month);
      const { data, error } = await supabase
        .from("shopping_expenses")
        .select("*")
        .eq("flat_id", flatId!)
        .gte("date", start)
        .lte("date", end)
        .order("date");
      if (error) throw error;
      return data as ShopRow[];
    },
  });
}

export function useDeposits(flatId: string | undefined, month: string) {
  return useQuery({
    queryKey: ["deposits", flatId, month],
    enabled: !!flatId,
    queryFn: async () => {
      const { start, end } = monthRange(month);
      const { data, error } = await supabase
        .from("deposits")
        .select("*")
        .eq("flat_id", flatId!)
        .gte("date", start)
        .lte("date", end)
        .order("date");
      if (error) throw error;
      return data as DepositRow[];
    },
  });
}

export function useExtras(flatId: string | undefined, month: string) {
  return useQuery({
    queryKey: ["extras", flatId, month],
    enabled: !!flatId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("extra_expenses")
        .select("*")
        .eq("flat_id", flatId!)
        .eq("month", month)
        .order("created_at");
      if (error) throw error;
      return data as ExtraRow[];
    },
  });
}

export function useInvalidateAll() {
  const qc = useQueryClient();
  return (flatId?: string) => {
    qc.invalidateQueries({ queryKey: ["members", flatId] });
    qc.invalidateQueries({ queryKey: ["meals", flatId] });
    qc.invalidateQueries({ queryKey: ["shopping", flatId] });
    qc.invalidateQueries({ queryKey: ["deposits", flatId] });
    qc.invalidateQueries({ queryKey: ["extras", flatId] });
    qc.invalidateQueries({ queryKey: ["my-flat"] });
  };
}

/** Compute meal-rate + per-member balance summary from raw rows. */
export function summarize({
  members,
  meals,
  shopping,
  deposits,
  extras,
}: {
  members: MemberRow[];
  meals: MealRow[];
  shopping: ShopRow[];
  deposits: DepositRow[];
  extras: ExtraRow[];
}) {
  const totalShopping = shopping.reduce((a, r) => a + Number(r.amount || 0), 0);
  const totalExtras = extras.reduce((a, r) => a + Number(r.amount || 0), 0);
  const totalDeposits = deposits.reduce((a, r) => a + Number(r.amount || 0), 0);
  const totalExpense = totalShopping + totalExtras;
  const totalMeals = meals.reduce((a, r) => a + Number(r.count || 0), 0);
  const mealRate = totalMeals > 0 ? totalExpense / totalMeals : 0;
  const balance = totalDeposits - totalExpense;

  const perMember = members.map((m) => {
    const memMeals = meals.filter((x) => x.member_id === m.id).reduce((a, r) => a + Number(r.count || 0), 0);
    const memDeposits = deposits.filter((x) => x.member_id === m.id).reduce((a, r) => a + Number(r.amount || 0), 0);
    const cost = memMeals * mealRate;
    return { id: m.id, name: m.display_name, role: m.role, meals: memMeals, cost, deposit: memDeposits, balance: memDeposits - cost };
  });

  return { totalShopping, totalExtras, totalDeposits, totalExpense, totalMeals, mealRate, balance, perMember };
}