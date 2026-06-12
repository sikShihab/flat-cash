import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Users,
  Utensils,
  ShoppingCart,
  Wallet,
  BarChart3,
  Settings as SettingsIcon,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Download,
  Upload,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import {
  calcSummary,
  dateKey,
  daysInMonth,
  exportJSON,
  fmtMoney,
  getMonth,
  importJSON,
  monthKey,
  monthLabel,
  setFlatMeta,
  setMonth,
  uid,
  useStore,
} from "@/lib/ledger";
import { InstallHint } from "@/components/ledger/InstallHint";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Flat Ledger — Mess & Money Manager" },
      { name: "description", content: "Track meals, shopping and deposits for your flat. Auto-calculated meal rate and per-member balances." },
      { property: "og:title", content: "Flat Ledger — Mess & Money Manager" },
      { property: "og:description", content: "Track meals, shopping and deposits for your flat. Auto-calculated meal rate and per-member balances." },
    ],
  }),
  component: App,
});

function App() {
  const store = useStore();
  const [key, setKey] = useState(() => monthKey(new Date()));
  const month = useMemo(() => getMonth(store, key), [store, key]);
  const summary = useMemo(() => calcSummary(month), [month]);
  const currency = store.currency;

  const shiftMonth = (delta: number) => {
    const [y, m] = key.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setKey(monthKey(d));
  };

  return (
    <div className="min-h-screen pb-24">
      <Toaster richColors position="top-center" />
      <header className="sticky top-0 z-30 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--gradient-primary)] shadow-[var(--shadow-glow)]">
              <Sparkles className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">{store.flatName}</h1>
              <p className="text-xs text-muted-foreground">Flat Ledger</p>
            </div>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-border bg-card/60 px-1">
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => shiftMonth(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-32 text-center text-sm font-medium">{monthLabel(key)}</span>
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => shiftMonth(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6">
        <InstallHint />
        <Overview summary={summary} currency={currency} />

        <Tabs defaultValue="meals" className="mt-6">
          <TabsList className="grid w-full grid-cols-3 rounded-2xl bg-card/60 p-1 sm:grid-cols-6">
            <TabsTrigger value="meals" className="gap-1.5 rounded-xl"><Utensils className="h-4 w-4" />Meals</TabsTrigger>
            <TabsTrigger value="shopping" className="gap-1.5 rounded-xl"><ShoppingCart className="h-4 w-4" />Shop</TabsTrigger>
            <TabsTrigger value="deposits" className="gap-1.5 rounded-xl"><Wallet className="h-4 w-4" />Deposits</TabsTrigger>
            <TabsTrigger value="summary" className="gap-1.5 rounded-xl"><BarChart3 className="h-4 w-4" />Summary</TabsTrigger>
            <TabsTrigger value="members" className="gap-1.5 rounded-xl"><Users className="h-4 w-4" />Members</TabsTrigger>
            <TabsTrigger value="settings" className="gap-1.5 rounded-xl"><SettingsIcon className="h-4 w-4" />More</TabsTrigger>
          </TabsList>

          <TabsContent value="meals" className="mt-4"><MealsPanel monthKey={key} /></TabsContent>
          <TabsContent value="shopping" className="mt-4"><ShoppingPanel monthKey={key} currency={currency} /></TabsContent>
          <TabsContent value="deposits" className="mt-4"><DepositsPanel monthKey={key} currency={currency} /></TabsContent>
          <TabsContent value="summary" className="mt-4"><SummaryPanel monthKey={key} currency={currency} /></TabsContent>
          <TabsContent value="members" className="mt-4"><MembersPanel monthKey={key} /></TabsContent>
          <TabsContent value="settings" className="mt-4"><SettingsPanel /></TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function Overview({ summary, currency }: { summary: ReturnType<typeof calcSummary>; currency: string }) {
  const cards = [
    { label: "Total Expense", value: fmtMoney(summary.totalExpense, currency), accent: "from-primary/30 to-primary/0" },
    { label: "Total Meals", value: summary.totalMeals.toString(), accent: "from-accent/30 to-accent/0" },
    { label: "Meal Rate", value: fmtMoney(summary.mealRate, currency), accent: "from-chart-3/30 to-chart-3/0" },
    { label: "Members", value: summary.perMember.length.toString(), accent: "from-chart-5/30 to-chart-5/0" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className={`glass-card relative overflow-hidden rounded-2xl p-4`}>
          <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${c.accent}`} />
          <div className="relative">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{c.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{c.value}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyMembers() {
  return (
    <Card className="glass-card rounded-2xl border-dashed p-8 text-center">
      <Users className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">Add members in the <span className="font-semibold text-foreground">Members</span> tab to start tracking.</p>
    </Card>
  );
}

function MembersPanel({ monthKey: key }: { monthKey: string }) {
  const store = useStore();
  const m = getMonth(store, key);
  const [name, setName] = useState("");

  const add = () => {
    const n = name.trim();
    if (!n) return;
    setMonth(key, (prev) => ({ ...prev, members: [...prev.members, { id: uid(), name: n }] }));
    setName("");
    toast.success(`${n} added`);
  };

  const remove = (id: string) => {
    setMonth(key, (prev) => ({
      ...prev,
      members: prev.members.filter((x) => x.id !== id),
    }));
  };

  return (
    <Card className="glass-card rounded-2xl p-5">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Input
          placeholder="Member name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <Button onClick={add} className="gap-1.5"><Plus className="h-4 w-4" />Add</Button>
      </div>
      {m.members.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No members yet for {monthLabel(key)}.</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {m.members.map((mem, i) => (
            <li key={mem.id} className="flex items-center justify-between py-3">
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-secondary text-sm font-semibold">{i + 1}</span>
                <span className="font-medium">{mem.name}</span>
              </div>
              <Button size="icon" variant="ghost" onClick={() => remove(mem.id)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        Tip: members are per-month. Use “Copy from previous month” in More.
      </p>
    </Card>
  );
}

function MealsPanel({ monthKey: key }: { monthKey: string }) {
  const store = useStore();
  const m = getMonth(store, key);
  const days = daysInMonth(key);
  if (m.members.length === 0) return <EmptyMembers />;

  const toggle = (date: string, memId: string, current: number) => {
    const next = current > 0 ? 0 : 1;
    setMonth(key, (prev) => {
      const day = { ...(prev.meals[date] ?? {}) };
      day[memId] = next;
      return { ...prev, meals: { ...prev.meals, [date]: day } };
    });
  };

  const setVal = (date: string, memId: string, v: string) => {
    const n = Math.max(0, Math.min(9, Number(v) || 0));
    setMonth(key, (prev) => {
      const day = { ...(prev.meals[date] ?? {}) };
      day[memId] = n;
      return { ...prev, meals: { ...prev.meals, [date]: day } };
    });
  };

  return (
    <Card className="glass-card overflow-hidden rounded-2xl p-0">
      <div className="border-b border-border/60 px-5 py-4">
        <h2 className="text-base font-semibold">Daily Meal Register</h2>
        <p className="text-xs text-muted-foreground">Tap a cell to mark 1 meal, or type a number (0–9).</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="sticky left-0 z-10 bg-secondary/80 px-3 py-2 text-left">Date</th>
              {m.members.map((mem) => (
                <th key={mem.id} className="px-2 py-2 text-center">{mem.name}</th>
              ))}
              <th className="px-2 py-2 text-center">Σ</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
              const dk = dateKey(key, d);
              const day = m.meals[dk] ?? {};
              const sum = m.members.reduce((a, mem) => a + (Number(day[mem.id]) || 0), 0);
              return (
                <tr key={dk} className="border-t border-border/40">
                  <td className="sticky left-0 z-10 bg-card/80 px-3 py-1.5 text-left text-muted-foreground">{d}</td>
                  {m.members.map((mem) => {
                    const v = Number(day[mem.id]) || 0;
                    return (
                      <td key={mem.id} className="px-1 py-1 text-center">
                        <button
                          onClick={() => toggle(dk, mem.id, v)}
                          onDoubleClick={(e) => {
                            const nv = prompt("Meals (0-9)?", String(v));
                            if (nv != null) setVal(dk, mem.id, nv);
                            e.preventDefault();
                          }}
                          className={`h-8 w-9 rounded-md text-xs font-semibold transition ${
                            v > 0
                              ? "bg-primary/90 text-primary-foreground shadow"
                              : "bg-secondary/60 text-muted-foreground hover:bg-secondary"
                          }`}
                        >
                          {v > 0 ? v : ""}
                        </button>
                      </td>
                    );
                  })}
                  <td className="px-2 py-1 text-center text-xs font-semibold text-accent">{sum || ""}</td>
                </tr>
              );
            })}
            <tr className="border-t border-border bg-secondary/30 font-semibold">
              <td className="sticky left-0 bg-secondary/60 px-3 py-2 text-left">Total</td>
              {m.members.map((mem) => {
                let t = 0;
                for (const day of Object.values(m.meals)) t += Number(day[mem.id]) || 0;
                return <td key={mem.id} className="px-2 py-2 text-center text-primary">{t}</td>;
              })}
              <td className="px-2 py-2 text-center text-accent">
                {Object.values(m.meals).reduce((a, d) => a + Object.values(d).reduce((b, v) => b + (Number(v) || 0), 0), 0)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function ShoppingPanel({ monthKey: key, currency }: { monthKey: string; currency: string }) {
  const store = useStore();
  const m = getMonth(store, key);
  const [form, setForm] = useState({ date: new Date().toISOString().slice(0, 10), description: "", amount: "", paidBy: "" });

  const add = () => {
    const amt = Number(form.amount);
    if (!form.description.trim() || !amt) return toast.error("Enter description and amount");
    setMonth(key, (prev) => ({
      ...prev,
      shopping: [...prev.shopping, { id: uid(), date: form.date, description: form.description.trim(), amount: amt, paidBy: form.paidBy || undefined }],
    }));
    setForm({ ...form, description: "", amount: "" });
    toast.success("Expense added");
  };

  const remove = (id: string) => setMonth(key, (p) => ({ ...p, shopping: p.shopping.filter((s) => s.id !== id) }));

  const total = m.shopping.reduce((a, s) => a + s.amount, 0);

  return (
    <div className="space-y-4">
      <Card className="glass-card rounded-2xl p-5">
        <h2 className="mb-3 text-base font-semibold">Add Shopping Expense</h2>
        <div className="grid gap-2 sm:grid-cols-[140px_1fr_120px_auto]">
          <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <Input placeholder="What did you buy?" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Input type="number" inputMode="decimal" placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <Button onClick={add} className="gap-1.5"><Plus className="h-4 w-4" />Add</Button>
        </div>
        {m.members.length > 0 && (
          <select
            className="mt-2 w-full rounded-md border border-input bg-input px-3 py-2 text-sm"
            value={form.paidBy}
            onChange={(e) => setForm({ ...form, paidBy: e.target.value })}
          >
            <option value="">Paid by (optional)</option>
            {m.members.map((mem) => <option key={mem.id} value={mem.id}>{mem.name}</option>)}
          </select>
        )}
      </Card>

      <Card className="glass-card overflow-hidden rounded-2xl p-0">
        <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
          <h2 className="text-base font-semibold">Shopping Register</h2>
          <span className="text-sm font-semibold text-accent">{fmtMoney(total, currency)}</span>
        </div>
        {m.shopping.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">No expenses logged this month.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {[...m.shopping].sort((a, b) => a.date.localeCompare(b.date)).map((s) => {
              const paidName = m.members.find((x) => x.id === s.paidBy)?.name;
              return (
                <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary">
                    <ShoppingCart className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{s.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(s.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                      {paidName && ` · paid by ${paidName}`}
                    </p>
                  </div>
                  <span className="font-semibold">{fmtMoney(s.amount, currency)}</span>
                  <Button size="icon" variant="ghost" onClick={() => remove(s.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function DepositsPanel({ monthKey: key, currency }: { monthKey: string; currency: string }) {
  const store = useStore();
  const m = getMonth(store, key);
  const [form, setForm] = useState({ date: new Date().toISOString().slice(0, 10), memId: "", amount: "" });

  if (m.members.length === 0) return <EmptyMembers />;

  const add = () => {
    const amt = Number(form.amount);
    if (!form.memId || !amt) return toast.error("Pick a member and enter amount");
    setMonth(key, (prev) => {
      const day = { ...(prev.deposits[form.date] ?? {}) };
      day[form.memId] = (Number(day[form.memId]) || 0) + amt;
      return { ...prev, deposits: { ...prev.deposits, [form.date]: day } };
    });
    setForm({ ...form, amount: "" });
    toast.success("Deposit added");
  };

  const totals = m.members.map((mem) => {
    let t = 0;
    for (const day of Object.values(m.deposits)) t += Number(day[mem.id]) || 0;
    return { mem, t };
  });

  const flat = Object.entries(m.deposits)
    .flatMap(([date, day]) =>
      Object.entries(day)
        .filter(([, v]) => Number(v) > 0)
        .map(([memId, v]) => ({ date, memId, amount: Number(v) })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-4">
      <Card className="glass-card rounded-2xl p-5">
        <h2 className="mb-3 text-base font-semibold">Record Deposit</h2>
        <div className="grid gap-2 sm:grid-cols-[140px_1fr_120px_auto]">
          <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <select
            className="rounded-md border border-input bg-input px-3 py-2 text-sm"
            value={form.memId}
            onChange={(e) => setForm({ ...form, memId: e.target.value })}
          >
            <option value="">Select member</option>
            {m.members.map((mem) => <option key={mem.id} value={mem.id}>{mem.name}</option>)}
          </select>
          <Input type="number" inputMode="decimal" placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <Button onClick={add} className="gap-1.5"><Plus className="h-4 w-4" />Add</Button>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        {totals.map(({ mem, t }) => (
          <div key={mem.id} className="glass-card flex items-center justify-between rounded-2xl px-4 py-3">
            <span className="font-medium">{mem.name}</span>
            <span className="font-semibold text-primary">{fmtMoney(t, currency)}</span>
          </div>
        ))}
      </div>

      <Card className="glass-card overflow-hidden rounded-2xl p-0">
        <div className="border-b border-border/60 px-5 py-4"><h2 className="text-base font-semibold">Recent Deposits</h2></div>
        {flat.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">No deposits yet.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {flat.slice().reverse().map((d, i) => {
              const name = m.members.find((x) => x.id === d.memId)?.name ?? "—";
              return (
                <li key={i} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="font-medium">{name}</p>
                    <p className="text-xs text-muted-foreground">{new Date(d.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</p>
                  </div>
                  <span className="font-semibold text-primary">{fmtMoney(d.amount, currency)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function SummaryPanel({ monthKey: key, currency }: { monthKey: string; currency: string }) {
  const store = useStore();
  const m = getMonth(store, key);
  const s = calcSummary(m);
  if (m.members.length === 0) return <EmptyMembers />;

  return (
    <div className="space-y-4">
      <Card className="glass-card rounded-2xl p-5">
        <h2 className="mb-4 text-base font-semibold">Month at a glance — {monthLabel(key)}</h2>
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Stat label="Shopping" v={fmtMoney(s.totalShopping, currency)} />
          <Stat label="Other" v={fmtMoney(s.totalExtras, currency)} />
          <Stat label="Total Expense" v={fmtMoney(s.totalExpense, currency)} />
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
                <th className="px-2 py-2 text-right">Deposit</th>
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
          Positive balance = the flat owes them. Negative = they owe the flat.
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

function SettingsPanel() {
  const store = useStore();
  const [flatName, setName] = useState(store.flatName);
  const [currency, setCur] = useState(store.currency);

  const copyFromPrev = () => {
    const keys = Object.keys(store.months).sort();
    if (keys.length < 1) return toast.error("No previous month found");
    const thisKey = monthKey(new Date());
    const prevKey = keys.filter((k) => k < thisKey).pop();
    if (!prevKey) return toast.error("Nothing to copy");
    const prev = store.months[prevKey];
    setMonth(thisKey, (cur) => ({ ...cur, members: cur.members.length ? cur.members : prev.members }));
    toast.success(`Copied members from ${monthLabel(prevKey)}`);
  };

  const reset = () => {
    if (!confirm("Erase ALL data? This cannot be undone.")) return;
    localStorage.removeItem("flat-ledger-v1");
    window.dispatchEvent(new Event("ledger:update"));
    toast.success("All data cleared");
  };

  return (
    <div className="space-y-4">
      <Card className="glass-card rounded-2xl p-5">
        <h2 className="mb-3 text-base font-semibold">Flat Details</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_140px_auto]">
          <div>
            <Label className="text-xs">Flat Name</Label>
            <Input value={flatName} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">Currency</Label>
            <Input value={currency} onChange={(e) => setCur(e.target.value)} />
          </div>
          <Button className="self-end" onClick={() => { setFlatMeta({ flatName, currency }); toast.success("Saved"); }}>
            Save
          </Button>
        </div>
      </Card>

      <Card className="glass-card rounded-2xl p-5">
        <h2 className="mb-3 text-base font-semibold">Data</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" className="gap-1.5" onClick={copyFromPrev}>
            Copy members from previous month
          </Button>
          <Button variant="secondary" className="gap-1.5" onClick={exportJSON}>
            <Download className="h-4 w-4" />Export backup
          </Button>
          <label className="inline-flex">
            <input
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importJSON(f).then(() => toast.success("Imported")).catch(() => toast.error("Invalid file"));
              }}
            />
            <span className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-secondary px-3 text-sm font-medium hover:bg-secondary/80">
              <Upload className="h-4 w-4" />Import backup
            </span>
          </label>
          <Button variant="destructive" className="gap-1.5" onClick={reset}>
            <Trash2 className="h-4 w-4" />Reset everything
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Data is stored locally on this device. Export a backup to move between devices.
        </p>
      </Card>

      <Card className="glass-card rounded-2xl p-5">
        <h2 className="mb-2 text-base font-semibold">Notes</h2>
        <NoteEditor />
      </Card>
    </div>
  );
}

function NoteEditor() {
  const store = useStore();
  const key = monthKey(new Date());
  const m = getMonth(store, key);
  return (
    <Textarea
      placeholder="Anything to remember for this month…"
      value={m.notes}
      onChange={(e) => setMonth(key, (p) => ({ ...p, notes: e.target.value }))}
      rows={4}
    />
  );
}
    </div>
  );
}
