import { useEffect, useState } from "react";

export type Member = { id: string; name: string };
export type Shopping = { id: string; date: string; description: string; amount: number; paidBy?: string };
// meals[date][memberId] = count (number of meals that day)
// deposits[date][memberId] = amount
export type MonthData = {
  members: Member[];
  meals: Record<string, Record<string, number>>;
  deposits: Record<string, Record<string, number>>;
  shopping: Shopping[];
  extraExpenses: { id: string; description: string; amount: number }[];
  notes: string;
};

const KEY = "flat-ledger-v1";

type Store = {
  flatName: string;
  currency: string;
  months: Record<string, MonthData>; // key = "YYYY-MM"
};

const empty: Store = {
  flatName: "Our Flat",
  currency: "৳",
  months: {},
};

function emptyMonth(): MonthData {
  return { members: [], meals: {}, deposits: {}, shopping: [], extraExpenses: [], notes: "" };
}

function read(): Store {
  if (typeof window === "undefined") return empty;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Store;
    return { ...empty, ...parsed, months: parsed.months ?? {} };
  } catch {
    return empty;
  }
}

function write(s: Store) {
  localStorage.setItem(KEY, JSON.stringify(s));
  window.dispatchEvent(new Event("ledger:update"));
}

export function useStore() {
  const [store, setStore] = useState<Store>(() => read());
  useEffect(() => {
    const h = () => setStore(read());
    window.addEventListener("ledger:update", h);
    window.addEventListener("storage", h);
    return () => {
      window.removeEventListener("ledger:update", h);
      window.removeEventListener("storage", h);
    };
  }, []);
  return store;
}

export function updateStore(updater: (s: Store) => Store) {
  write(updater(read()));
}

export function getMonth(store: Store, key: string): MonthData {
  return store.months[key] ?? emptyMonth();
}

export function setMonth(key: string, updater: (m: MonthData) => MonthData) {
  updateStore((s) => {
    const current = s.months[key] ?? emptyMonth();
    return { ...s, months: { ...s.months, [key]: updater(current) } };
  });
}

export function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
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

export type Summary = {
  totalShopping: number;
  totalExtras: number;
  totalExpense: number;
  totalMeals: number;
  mealRate: number;
  perMember: {
    id: string;
    name: string;
    meals: number;
    cost: number;
    deposit: number;
    balance: number;
  }[];
};

export function calcSummary(m: MonthData): Summary {
  const totalShopping = m.shopping.reduce((a, s) => a + (Number(s.amount) || 0), 0);
  const totalExtras = m.extraExpenses.reduce((a, e) => a + (Number(e.amount) || 0), 0);
  const totalExpense = totalShopping + totalExtras;
  let totalMeals = 0;
  for (const day of Object.values(m.meals)) {
    for (const v of Object.values(day)) totalMeals += Number(v) || 0;
  }
  const mealRate = totalMeals > 0 ? totalExpense / totalMeals : 0;
  const perMember = m.members.map((mem) => {
    let meals = 0;
    for (const day of Object.values(m.meals)) meals += Number(day[mem.id]) || 0;
    let deposit = 0;
    for (const day of Object.values(m.deposits)) deposit += Number(day[mem.id]) || 0;
    const cost = meals * mealRate;
    return { id: mem.id, name: mem.name, meals, cost, deposit, balance: deposit - cost };
  });
  return { totalShopping, totalExtras, totalExpense, totalMeals, mealRate, perMember };
}

export function fmtMoney(n: number, currency = "৳") {
  const v = Number.isFinite(n) ? n : 0;
  return `${currency}${v.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function exportJSON() {
  const blob = new Blob([JSON.stringify(read(), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `flat-ledger-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function importJSON(file: File) {
  return file.text().then((t) => {
    const data = JSON.parse(t) as Store;
    write({ ...empty, ...data, months: data.months ?? {} });
  });
}

export function setFlatMeta(patch: Partial<Pick<Store, "flatName" | "currency">>) {
  updateStore((s) => ({ ...s, ...patch }));
}