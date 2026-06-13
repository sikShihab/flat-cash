import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Utensils, ShoppingCart, Wallet, BarChart3, Users, Settings as Cog,
  Plus, Trash2, ChevronLeft, ChevronRight, Sparkles, Loader2, LogOut,
  Droplet, Receipt, Copy, UserPlus, Minus, Pencil, Check, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  dateKey, daysInMonth, fmtMoney, monthKey, monthLabel, summarize, uid,
  useDeposits, useExtras, useInvalidateAll, useMeals, useMembers, useMyFlat, useProfile, useShopping,
} from "@/lib/cloud-ledger";
import { InstallHint } from "@/components/ledger/InstallHint";

export const Route = createFileRoute("/_authenticated/")({
  component: Dashboard,
});

function Dashboard() {
  const navigate = useNavigate();
  const flatQ = useMyFlat();
  const profileQ = useProfile();
  const [key, setKey] = useState(() => monthKey(new Date()));
  const invalidate = useInvalidateAll();

  const flat = flatQ.data?.flat;
  const role = flatQ.data?.role ?? "member";
  const currency = flat?.currency ?? "৳";
  const isManager = role === "manager";

  // realtime: invalidate on any change to flat-scoped tables
  useEffect(() => {
    if (!flat) return;
    const ch = supabase
      .channel(`flat-${flat.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "meal_entries", filter: `flat_id=eq.${flat.id}` }, () => invalidate(flat.id))
      .on("postgres_changes", { event: "*", schema: "public", table: "shopping_expenses", filter: `flat_id=eq.${flat.id}` }, () => invalidate(flat.id))
      .on("postgres_changes", { event: "*", schema: "public", table: "deposits", filter: `flat_id=eq.${flat.id}` }, () => invalidate(flat.id))
      .on("postgres_changes", { event: "*", schema: "public", table: "extra_expenses", filter: `flat_id=eq.${flat.id}` }, () => invalidate(flat.id))
      .on("postgres_changes", { event: "*", schema: "public", table: "flat_members", filter: `flat_id=eq.${flat.id}` }, () => invalidate(flat.id))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [flat?.id, invalidate]);

  // Accept invite if ?join=CODE
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const code = sp.get("join");
    if (!code) return;
    (async () => {
      const name = profileQ.data?.full_name ?? "";
      const { error } = await supabase.rpc("redeem_flat_invite", { _code: code, _display_name: name });
      if (error) toast.error(error.message);
      else { toast.success("Joined the flat!"); invalidate(); }
      window.history.replaceState({}, "", "/");
    })();
  }, [profileQ.data?.full_name, invalidate]);

  const shift = (d: number) => {
    const [y, m] = key.split("-").map(Number);
    setKey(monthKey(new Date(y, m - 1 + d, 1)));
  };

  if (flatQ.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-24">
      <Toaster richColors position="top-center" />
      <header className="sticky top-0 z-30 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-3">
          <div className="flex items-center justify-between gap-2 sm:justify-start sm:gap-3">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--gradient-primary)] shadow-[var(--shadow-glow)] sm:h-10 sm:w-10">
                <Sparkles className="h-4 w-4 text-primary-foreground sm:h-5 sm:w-5" />
              </div>
              <FlatNameEditor
                flatId={flat?.id}
                name={flat?.name ?? "Flat Ledger"}
                role={role}
                canEdit={isManager}
              />
            </div>
            <div className="sm:hidden">
              <UserMenu profile={profileQ.data} onSignOut={async () => {
                await supabase.auth.signOut();
                navigate({ to: "/auth" });
              }} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex flex-1 items-center justify-between rounded-xl border border-border bg-card/60 px-1 sm:flex-none">
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => shift(-1)}><ChevronLeft className="h-4 w-4" /></Button>
              <span className="min-w-28 text-center text-sm font-medium">{monthLabel(key)}</span>
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => shift(1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
            <div className="hidden sm:block">
              <UserMenu profile={profileQ.data} onSignOut={async () => {
                await supabase.auth.signOut();
                navigate({ to: "/auth" });
              }} />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 pt-4 sm:px-4 sm:pt-6">
        <InstallHint />

        {flat && <DashboardBody flatId={flat.id} currency={currency} month={key} isManager={isManager} />}
      </main>
    </div>
  );
}

function FlatNameEditor({
  flatId, name, role, canEdit,
}: { flatId?: string; name: string; role: "manager" | "member"; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const invalidate = useInvalidateAll();

  useEffect(() => { setValue(name); }, [name]);

  const save = async () => {
    const v = value.trim();
    if (!flatId || !v || v === name) { setEditing(false); return; }
    setBusy(true);
    const { error } = await supabase.from("flats").update({ name: v }).eq("id", flatId);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Renamed");
    setEditing(false);
    invalidate(flatId);
  };

  if (editing) {
    return (
      <div className="flex min-w-0 items-center gap-1.5">
        <Input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") { setEditing(false); setValue(name); } }}
          className="h-8 w-44 text-sm sm:w-56"
          maxLength={60}
        />
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={save} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4 text-primary" />}
        </Button>
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => { setEditing(false); setValue(name); }}>
          <X className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => canEdit && setEditing(true)}
      className="group min-w-0 text-left"
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <h1 className="truncate text-sm font-semibold tracking-tight sm:text-base">{name}</h1>
        {canEdit && <Pencil className="h-3 w-3 shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100" />}
      </div>
      <p className="text-[11px] text-muted-foreground sm:text-xs">
        {role === "manager" ? "Manager" : "Member"} · synced
      </p>
    </button>
  );
}

function UserMenu({ profile, onSignOut }: { profile: { full_name: string | null; avatar_url: string | null } | null | undefined; onSignOut: () => void }) {
  const initials = (profile?.full_name ?? "U").split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full">
          <Avatar className="h-9 w-9">
            {profile?.avatar_url && <AvatarImage src={profile.avatar_url} />}
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel className="truncate">{profile?.full_name ?? "Account"}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onSignOut}><LogOut className="mr-2 h-4 w-4" />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DashboardBody({ flatId, currency, month, isManager }: { flatId: string; currency: string; month: string; isManager: boolean }) {
  const members = useMembers(flatId);
  const meals = useMeals(flatId, month);
  const shopping = useShopping(flatId, month);
  const deposits = useDeposits(flatId, month);
  const extras = useExtras(flatId, month);

  const ready = members.data && meals.data && shopping.data && deposits.data && extras.data;
  const s = useMemo(() => {
    if (!ready) return null;
    return summarize({
      members: members.data!, meals: meals.data!, shopping: shopping.data!, deposits: deposits.data!, extras: extras.data!,
    });
  }, [ready, members.data, meals.data, shopping.data, deposits.data, extras.data]);

  if (!ready || !s) return <div className="py-12 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <>
      <Overview s={s} currency={currency} />
      <Tabs defaultValue="meals" className="mt-6">
        <TabsList className="grid w-full grid-cols-3 rounded-2xl bg-card/60 p-1 sm:grid-cols-6">
          <TabsTrigger value="meals" className="gap-1.5 rounded-xl"><Utensils className="h-4 w-4" />Meals</TabsTrigger>
          <TabsTrigger value="shopping" className="gap-1.5 rounded-xl"><ShoppingCart className="h-4 w-4" />Shop</TabsTrigger>
          <TabsTrigger value="extras" className="gap-1.5 rounded-xl"><Droplet className="h-4 w-4" />Bills</TabsTrigger>
          <TabsTrigger value="deposits" className="gap-1.5 rounded-xl"><Wallet className="h-4 w-4" />Paid</TabsTrigger>
          <TabsTrigger value="summary" className="gap-1.5 rounded-xl"><BarChart3 className="h-4 w-4" />Summary</TabsTrigger>
          <TabsTrigger value="people" className="gap-1.5 rounded-xl"><Users className="h-4 w-4" />People</TabsTrigger>
        </TabsList>
        <TabsContent value="meals" className="mt-4"><MealsPanel flatId={flatId} month={month} members={members.data!} meals={meals.data!} isManager={isManager} /></TabsContent>
        <TabsContent value="shopping" className="mt-4"><ShoppingPanel flatId={flatId} currency={currency} members={members.data!} rows={shopping.data!} isManager={isManager} /></TabsContent>
        <TabsContent value="extras" className="mt-4"><ExtrasPanel flatId={flatId} month={month} currency={currency} rows={extras.data!} isManager={isManager} /></TabsContent>
        <TabsContent value="deposits" className="mt-4"><DepositsPanel flatId={flatId} currency={currency} members={members.data!} rows={deposits.data!} isManager={isManager} /></TabsContent>
        <TabsContent value="summary" className="mt-4"><SummaryPanel s={s} currency={currency} month={month} /></TabsContent>
        <TabsContent value="people" className="mt-4"><PeoplePanel flatId={flatId} members={members.data!} isManager={isManager} /></TabsContent>
      </Tabs>
    </>
  );
}

/* ---------------- Overview ---------------- */
function Overview({ s, currency }: { s: ReturnType<typeof summarize>; currency: string }) {
  const cards = [
    { label: "Money In", value: fmtMoney(s.totalDeposits, currency), accent: "from-primary/30 to-primary/0" },
    { label: "Money Out", value: fmtMoney(s.totalExpense, currency), accent: "from-chart-4/30 to-chart-4/0" },
    { label: "Balance", value: fmtMoney(s.balance, currency), accent: "from-accent/30 to-accent/0", strong: true, color: s.balance >= 0 ? "text-primary" : "text-destructive" },
    { label: "Meal Rate", value: fmtMoney(s.mealRate, currency), accent: "from-chart-3/30 to-chart-3/0" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className="glass-card relative overflow-hidden rounded-2xl p-4">
          <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${c.accent}`} />
          <div className="relative">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{c.label}</p>
            <p className={`mt-1 text-2xl font-semibold tracking-tight ${c.color ?? ""}`}>{c.value}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Meals ---------------- */
function nick(name: string) {
  return (name ?? "").trim().split(/\s+/)[0] || name;
}

function MealsPanel({ flatId, month, members, meals, isManager }: { flatId: string; month: string; members: any[]; meals: any[]; isManager: boolean }) {
  const days = daysInMonth(month);
  const invalidate = useInvalidateAll();

  const mealMap = useMemo(() => {
    const m: Record<string, Record<string, number>> = {};
    meals.forEach((r) => { (m[r.date] ??= {})[r.member_id] = Number(r.count) || 0; });
    return m;
  }, [meals]);

  const setCount = async (date: string, memberId: string, count: number) => {
    if (!isManager) return;
    const c = Math.max(0, Math.min(20, Math.round(count)));
    if (c <= 0) {
      await supabase.from("meal_entries").delete().eq("flat_id", flatId).eq("date", date).eq("member_id", memberId);
    } else {
      await supabase.from("meal_entries").upsert(
        { flat_id: flatId, date, member_id: memberId, count: c },
        { onConflict: "flat_id,member_id,date" },
      );
    }
    invalidate(flatId);
  };

  if (members.length === 0) return <EmptyHint text="Add members in the People tab first." />;

  return (
    <Card className="glass-card overflow-hidden rounded-2xl p-0">
      <div className="border-b border-border/60 px-4 py-3 sm:px-5 sm:py-4">
        <h2 className="text-base font-semibold">Daily Meals</h2>
        <p className="text-xs text-muted-foreground">
          {isManager ? "Tap + / − to set meals (lunch, dinner, snacks — any count)." : "View-only"}
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs sm:text-sm">
          <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="sticky left-0 z-10 bg-secondary/80 px-2 py-2 text-left sm:px-3">Day</th>
              {members.map((m) => (
                <th key={m.id} className="px-1.5 py-2 text-center font-semibold sm:px-2" title={m.display_name}>
                  {nick(m.display_name)}
                </th>
              ))}
              <th className="px-2 py-2 text-center">Σ</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
              const dk = dateKey(month, d);
              const day = mealMap[dk] ?? {};
              const sum = members.reduce((a, m) => a + (day[m.id] || 0), 0);
              return (
                <tr key={dk} className="border-t border-border/40">
                  <td className="sticky left-0 z-10 bg-card/80 px-2 py-1.5 text-left text-muted-foreground sm:px-3">{d}</td>
                  {members.map((m) => {
                    const v = day[m.id] || 0;
                    return (
                      <td key={m.id} className="px-1 py-1 text-center">
                        <MealStepper
                          value={v}
                          disabled={!isManager}
                          onChange={(nv) => setCount(dk, m.id, nv)}
                        />
                      </td>
                    );
                  })}
                  <td className="px-2 py-1 text-center text-xs font-semibold text-accent">{sum || ""}</td>
                </tr>
              );
            })}
            <tr className="border-t border-border bg-secondary/30 font-semibold">
              <td className="sticky left-0 bg-secondary/60 px-2 py-2 text-left sm:px-3">Total</td>
              {members.map((m) => {
                const t = meals.filter((r) => r.member_id === m.id).reduce((a, r) => a + Number(r.count || 0), 0);
                return <td key={m.id} className="px-2 py-2 text-center text-primary">{t || ""}</td>;
              })}
              <td className="px-2 py-2 text-center text-accent">
                {meals.reduce((a, r) => a + Number(r.count || 0), 0) || ""}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function MealStepper({
  value, disabled, onChange,
}: { value: number; disabled?: boolean; onChange: (n: number) => void }) {
  if (disabled) {
    return (
      <span className={`inline-flex h-8 w-9 items-center justify-center rounded-md text-xs font-semibold ${
        value > 0 ? "bg-primary/90 text-primary-foreground" : "bg-secondary/40 text-muted-foreground"
      }`}>
        {value || ""}
      </span>
    );
  }
  return (
    <div className={`inline-flex items-center rounded-full border border-border/60 ${
      value > 0 ? "bg-primary/15" : "bg-secondary/40"
    }`}>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onChange(value - 1); }}
        className="grid h-7 w-6 place-items-center rounded-l-full text-muted-foreground transition hover:bg-secondary disabled:opacity-30"
        disabled={value <= 0}
        aria-label="Decrease"
      >
        <Minus className="h-3 w-3" />
      </button>
      <span className={`min-w-5 select-none text-center text-xs font-semibold ${value > 0 ? "text-primary" : "text-muted-foreground"}`}>
        {value}
      </span>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onChange(value + 1); }}
        className="grid h-7 w-6 place-items-center rounded-r-full text-primary transition hover:bg-primary/20"
        aria-label="Increase"
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  );
}

/* ---------------- Shopping ---------------- */
function ShoppingPanel({ flatId, currency, members, rows, isManager }: { flatId: string; currency: string; members: any[]; rows: any[]; isManager: boolean }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const invalidate = useInvalidateAll();
  const total = rows.reduce((a, r) => a + Number(r.amount || 0), 0);

  const add = async () => {
    const amt = Number(amount);
    if (!desc.trim() || !amt) return toast.error("Enter description and amount");
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("shopping_expenses").insert({
      flat_id: flatId, date, description: desc.trim(), amount: amt,
      paid_by_member_id: paidBy || null, created_by: u.user!.id,
    });
    if (error) return toast.error(error.message);
    setDesc(""); setAmount("");
    invalidate(flatId);
  };

  const remove = async (id: string) => {
    await supabase.from("shopping_expenses").delete().eq("id", id);
    invalidate(flatId);
  };

  return (
    <div className="space-y-4">
      {isManager && (
        <Card className="glass-card rounded-2xl p-5">
          <h2 className="mb-3 text-base font-semibold">Add Shopping</h2>
          <div className="grid gap-2 sm:grid-cols-[140px_1fr_120px_auto]">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Input placeholder="Description (groceries, rice…)" value={desc} onChange={(e) => setDesc(e.target.value)} />
            <Input type="number" inputMode="decimal" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Button onClick={add} className="gap-1.5"><Plus className="h-4 w-4" />Add</Button>
          </div>
          {members.length > 0 && (
            <select className="mt-2 w-full rounded-md border border-input bg-input px-3 py-2 text-sm" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              <option value="">Paid by (optional)</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
            </select>
          )}
        </Card>
      )}
      <Card className="glass-card overflow-hidden rounded-2xl p-0">
        <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
          <h2 className="text-base font-semibold">Shopping This Month</h2>
          <span className="text-sm font-semibold text-accent">{fmtMoney(total, currency)}</span>
        </div>
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">No shopping logged yet.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {rows.map((r) => {
              const paidName = members.find((m) => m.id === r.paid_by_member_id)?.display_name;
              return (
                <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary"><ShoppingCart className="h-4 w-4" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{r.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(r.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                      {paidName && ` · paid by ${paidName}`}
                    </p>
                  </div>
                  <span className="font-semibold">{fmtMoney(Number(r.amount), currency)}</span>
                  {isManager && <Button size="icon" variant="ghost" onClick={() => remove(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ---------------- Extras (water, misc) ---------------- */
function ExtrasPanel({ flatId, month, currency, rows, isManager }: { flatId: string; month: string; currency: string; rows: any[]; isManager: boolean }) {
  const [category, setCategory] = useState("water");
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const invalidate = useInvalidateAll();
  const total = rows.reduce((a, r) => a + Number(r.amount || 0), 0);
  const byCat = (cat: string) => rows.filter((r) => r.category === cat).reduce((a, r) => a + Number(r.amount || 0), 0);

  const add = async () => {
    const amt = Number(amount);
    if (!desc.trim() || !amt) return toast.error("Enter description and amount");
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("extra_expenses").insert({
      flat_id: flatId, month, category, description: desc.trim(), amount: amt, created_by: u.user!.id,
    });
    if (error) return toast.error(error.message);
    setDesc(""); setAmount("");
    invalidate(flatId);
  };

  const remove = async (id: string) => {
    await supabase.from("extra_expenses").delete().eq("id", id);
    invalidate(flatId);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <CatCard icon={<Droplet className="h-4 w-4" />} label="Water" v={fmtMoney(byCat("water"), currency)} />
        <CatCard icon={<Receipt className="h-4 w-4" />} label="Misc" v={fmtMoney(byCat("misc"), currency)} />
        <CatCard icon={<Sparkles className="h-4 w-4" />} label="Total" v={fmtMoney(total, currency)} accent />
      </div>
      {isManager && (
        <Card className="glass-card rounded-2xl p-5">
          <h2 className="mb-3 text-base font-semibold">Add Bill / Misc</h2>
          <div className="grid gap-2 sm:grid-cols-[140px_1fr_120px_auto]">
            <select className="rounded-md border border-input bg-input px-3 py-2 text-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="water">Water</option>
              <option value="misc">Misc</option>
            </select>
            <Input placeholder="Description" value={desc} onChange={(e) => setDesc(e.target.value)} />
            <Input type="number" inputMode="decimal" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Button onClick={add} className="gap-1.5"><Plus className="h-4 w-4" />Add</Button>
          </div>
        </Card>
      )}
      <Card className="glass-card overflow-hidden rounded-2xl p-0">
        <div className="border-b border-border/60 px-5 py-4"><h2 className="text-base font-semibold">Entries</h2></div>
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">Nothing yet this month.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-accent/20 text-accent">
                  {r.category === "water" ? <Droplet className="h-4 w-4" /> : <Receipt className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.description}</p>
                  <p className="text-xs capitalize text-muted-foreground">{r.category}</p>
                </div>
                <span className="font-semibold">{fmtMoney(Number(r.amount), currency)}</span>
                {isManager && <Button size="icon" variant="ghost" onClick={() => remove(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function CatCard({ icon, label, v, accent }: { icon: React.ReactNode; label: string; v: string; accent?: boolean }) {
  return (
    <div className={`glass-card rounded-2xl p-3 ${accent ? "bg-[var(--gradient-primary)] text-primary-foreground" : ""}`}>
      <div className="flex items-center gap-1.5 text-xs uppercase tracking-wide opacity-80">{icon}{label}</div>
      <p className="mt-1 text-lg font-semibold">{v}</p>
    </div>
  );
}

/* ---------------- Deposits ---------------- */
function DepositsPanel({ flatId, currency, members, rows, isManager }: { flatId: string; currency: string; members: any[]; rows: any[]; isManager: boolean }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [memId, setMemId] = useState("");
  const [amount, setAmount] = useState("");
  const invalidate = useInvalidateAll();

  const totals = members.map((m) => ({
    mem: m, t: rows.filter((r) => r.member_id === m.id).reduce((a, r) => a + Number(r.amount || 0), 0),
  }));

  const add = async () => {
    const amt = Number(amount);
    if (!memId || !amt) return toast.error("Pick member + amount");
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("deposits").insert({
      flat_id: flatId, member_id: memId, date, amount: amt, created_by: u.user!.id,
    });
    if (error) return toast.error(error.message);
    setAmount("");
    invalidate(flatId);
  };

  const remove = async (id: string) => {
    await supabase.from("deposits").delete().eq("id", id);
    invalidate(flatId);
  };

  if (members.length === 0) return <EmptyHint text="Add members in the People tab first." />;

  return (
    <div className="space-y-4">
      {isManager && (
        <Card className="glass-card rounded-2xl p-5">
          <h2 className="mb-3 text-base font-semibold">Record Deposit</h2>
          <div className="grid gap-2 sm:grid-cols-[140px_1fr_120px_auto]">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <select className="rounded-md border border-input bg-input px-3 py-2 text-sm" value={memId} onChange={(e) => setMemId(e.target.value)}>
              <option value="">Member</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.display_name}</option>)}
            </select>
            <Input type="number" inputMode="decimal" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Button onClick={add} className="gap-1.5"><Plus className="h-4 w-4" />Add</Button>
          </div>
        </Card>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {totals.map(({ mem, t }) => (
          <div key={mem.id} className="glass-card flex items-center justify-between rounded-2xl px-4 py-3">
            <span className="font-medium">{mem.display_name}</span>
            <span className="font-semibold text-primary">{fmtMoney(t, currency)}</span>
          </div>
        ))}
      </div>
      <Card className="glass-card overflow-hidden rounded-2xl p-0">
        <div className="border-b border-border/60 px-5 py-4"><h2 className="text-base font-semibold">All Deposits</h2></div>
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">No deposits yet.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {rows.slice().reverse().map((r) => {
              const name = members.find((m) => m.id === r.member_id)?.display_name ?? "—";
              return (
                <li key={r.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="font-medium">{name}</p>
                    <p className="text-xs text-muted-foreground">{new Date(r.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-primary">{fmtMoney(Number(r.amount), currency)}</span>
                    {isManager && <Button size="icon" variant="ghost" onClick={() => remove(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ---------------- Summary ---------------- */
function SummaryPanel({ s, currency, month }: { s: ReturnType<typeof summarize>; currency: string; month: string }) {
  if (s.perMember.length === 0) return <EmptyHint text="Add members to see balances." />;
  return (
    <div className="space-y-4">
      <Card className="glass-card rounded-2xl p-5">
        <h2 className="mb-4 text-base font-semibold">{monthLabel(month)} — Summary</h2>
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Stat label="Shopping" v={fmtMoney(s.totalShopping, currency)} />
          <Stat label="Bills" v={fmtMoney(s.totalExtras, currency)} />
          <Stat label="Money In" v={fmtMoney(s.totalDeposits, currency)} />
          <Stat label="Meals" v={String(s.totalMeals)} />
        </div>
        <div className="mt-4 rounded-xl bg-[var(--gradient-primary)] p-4 text-primary-foreground shadow-[var(--shadow-glow)]">
          <p className="text-xs uppercase tracking-wide opacity-80">Meal Rate</p>
          <p className="text-3xl font-bold">{fmtMoney(s.mealRate, currency)}<span className="ml-1 text-sm font-normal opacity-80">/ meal</span></p>
        </div>
      </Card>
      <Card className="glass-card overflow-hidden rounded-2xl p-0">
        <div className="border-b border-border/60 px-5 py-4"><h2 className="text-base font-semibold">Per-Member Balance</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left">Member</th>
                <th className="px-2 py-2 text-right">Meals</th>
                <th className="px-2 py-2 text-right">Cost</th>
                <th className="px-2 py-2 text-right">Paid</th>
                <th className="px-4 py-2 text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {s.perMember.map((p) => (
                <tr key={p.id} className="border-t border-border/40">
                  <td className="px-4 py-2 font-medium">{p.name}</td>
                  <td className="px-2 py-2 text-right">{p.meals}</td>
                  <td className="px-2 py-2 text-right">{fmtMoney(p.cost, currency)}</td>
                  <td className="px-2 py-2 text-right">{fmtMoney(p.deposit, currency)}</td>
                  <td className={`px-4 py-2 text-right font-semibold ${p.balance >= 0 ? "text-primary" : "text-destructive"}`}>
                    {p.balance >= 0 ? "+" : ""}{fmtMoney(p.balance, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-border/60 px-5 py-3 text-xs text-muted-foreground">
          Positive = flat owes them. Negative = they owe the flat.
        </p>
      </Card>
    </div>
  );
}

function Stat({ label, v }: { label: string; v: string }) {
  return (
    <div className="rounded-xl bg-secondary/40 p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-lg font-semibold">{v}</p>
    </div>
  );
}

/* ---------------- People ---------------- */
function PeoplePanel({ flatId, members, isManager }: { flatId: string; members: any[]; isManager: boolean }) {
  const [name, setName] = useState("");
  const invalidate = useInvalidateAll();
  const [inviteOpen, setInviteOpen] = useState<{ id: string; name: string } | null>(null);

  const add = async () => {
    const n = name.trim();
    if (!n) return;
    const { error } = await supabase.from("flat_members").insert({ flat_id: flatId, display_name: n, role: "member" });
    if (error) return toast.error(error.message);
    setName(""); invalidate(flatId);
  };
  const remove = async (id: string) => {
    await supabase.from("flat_members").delete().eq("id", id);
    invalidate(flatId);
  };

  return (
    <Card className="glass-card rounded-2xl p-5">
      {isManager && (
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <Input placeholder="Add member by name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
          <Button onClick={add} className="gap-1.5"><Plus className="h-4 w-4" />Add</Button>
        </div>
      )}
      {members.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No members yet.</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {members.map((m, i) => (
            <li key={m.id} className="flex items-center justify-between py-3">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-sm font-semibold">{i + 1}</span>
                <div>
                  <p className="font-medium">{m.display_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {m.role === "manager" ? "Manager" : m.user_id ? "Joined" : "Not signed in"}
                  </p>
                </div>
              </div>
              {isManager && (
                <div className="flex items-center gap-1">
                  {!m.user_id && m.role !== "manager" && (
                    <Button size="sm" variant="secondary" className="gap-1.5" onClick={() => setInviteOpen({ id: m.id, name: m.display_name })}>
                      <UserPlus className="h-3.5 w-3.5" />Invite
                    </Button>
                  )}
                  {m.role !== "manager" && (
                    <Button size="icon" variant="ghost" onClick={() => remove(m.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <InviteDialog flatId={flatId} open={inviteOpen} onClose={() => setInviteOpen(null)} />
      <p className="mt-4 text-xs text-muted-foreground">
        {isManager ? "Send the invite link so they can sign in and view this flat on their device." : "Only the manager can add or remove members."}
      </p>
    </Card>
  );
}

function InviteDialog({ flatId, open, onClose }: { flatId: string; open: { id: string; name: string } | null; onClose: () => void }) {
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) { setLink(null); return; }
    setBusy(true);
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const code = uid(8);
      const { error } = await supabase.from("flat_invites").insert({
        flat_id: flatId, member_id: open.id, code, created_by: u.user!.id,
      });
      setBusy(false);
      if (error) return toast.error(error.message);
      setLink(`${window.location.origin}/?join=${code}`);
    })();
  }, [open, flatId]);

  return (
    <Dialog open={!!open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Invite {open?.name}</DialogTitle></DialogHeader>
        {busy ? <Loader2 className="mx-auto my-6 h-5 w-5 animate-spin" /> : link ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Share this link. After they sign in, they'll be linked to {open?.name}.</p>
            <div className="flex gap-2">
              <Input value={link} readOnly />
              <Button variant="secondary" onClick={() => { navigator.clipboard.writeText(link); toast.success("Copied"); }}><Copy className="h-4 w-4" /></Button>
            </div>
            <p className="text-xs text-muted-foreground">Link expires in 30 days.</p>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EmptyHint({ text }: { text: string }) {
  return <Card className="glass-card rounded-2xl border-dashed p-8 text-center text-sm text-muted-foreground">{text}</Card>;
}