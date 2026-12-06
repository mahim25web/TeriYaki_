"use client";
import { createContext, useContext, useEffect, useState } from "react";
export type Line = { id: string; name: string; price: number; qty: number };
const Ctx = createContext<any>(null);
export const useCart = () => useContext(Ctx);
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, set] = useState<Line[]>([]);
  useEffect(() => { try { set(JSON.parse(localStorage.getItem("tbd-cart") || "[]")); } catch {} }, []);
  useEffect(() => { localStorage.setItem("tbd-cart", JSON.stringify(items)); }, [items]);
  const add = (i: Omit<Line, "qty">, q = 1) => set(p => p.some(x => x.id === i.id) ? p.map(x => x.id === i.id ? { ...x, qty: x.qty + q } : x) : [...p, { ...i, qty: q }]);
  const setQty = (id: string, q: number) => set(p => q < 1 ? p.filter(x => x.id !== id) : p.map(x => x.id === id ? { ...x, qty: Math.min(q, 50) } : x));
  const clear = () => set([]);
  const count = items.reduce((s, i) => s + i.qty, 0), subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  return <Ctx.Provider value={{ items, add, setQty, clear, count, subtotal }}>{children}</Ctx.Provider>;
}
