"use client";
import { useEffect, useState } from "react";
import { taka } from "@/lib/supabase";
export default function Confirmed() {
  const [o, setO] = useState<any>(null);
  useEffect(() => { try { setO(JSON.parse(sessionStorage.getItem("tbd-last") || "null")); } catch {} }, []);
  if (!o) return <main className="p-10 text-center">Order received. We will call you to confirm.</main>;
  return (<main className="max-w-xl mx-auto p-6"><h1 className="font-serif text-3xl">Thank you!</h1>
    <p className="mt-2">Order <b>{o.no}</b> is placed · Status: Pending · Payment: Cash on Delivery (Unpaid)</p>
    <div className="mt-5 bg-white p-4 border border-ink/10 text-sm">
      {o.items.map((i: any) => <p key={i.id} className="flex justify-between"><span>{i.qty} × {i.name}</span><span>{taka(i.qty * i.price)}</span></p>)}
      <hr className="my-2" /><p className="flex justify-between">Subtotal<span>{taka(o.subtotal)}</span></p>
      {typeof o.distanceKm === "number" && <p className="flex justify-between">Delivery distance<span>{o.distanceKm.toFixed(2)} KM</span></p>}
      <p className="flex justify-between">Delivery<span>{taka(o.fee)}</span></p>
      <p className="flex justify-between font-bold">Total<span>{taka(o.total)}</span></p></div></main>);
}
