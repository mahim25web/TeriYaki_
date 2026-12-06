"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import CustomerAuthDialog from "@/components/CustomerAuthDialog";
import { supabase, taka } from "@/lib/supabase";

type CustomerOrder = {
  id: string;
  order_number: string;
  created_at: string;
  order_status: string;
  payment_status: string;
  payment_method: string;
  subtotal: number;
  delivery_fee: number;
  delivery_charge: number;
  total: number;
  order_items: Array<{
    id: string;
    item_name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
};

const statusColor: Record<string, string> = {
  Pending: "bg-amber-100 text-amber-900",
  Confirmed: "bg-blue-100 text-blue-900",
  Preparing: "bg-violet-100 text-violet-900",
  Ready: "bg-emerald-100 text-emerald-900",
  "Out for Delivery": "bg-orange-100 text-orange-900",
  Delivered: "bg-green-100 text-green-900",
  Cancelled: "bg-red-100 text-red-900",
};

export default function MyOrders() {
  const [authReady, setAuthReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase
      .from("orders")
      .select("id, order_number, created_at, order_status, payment_status, payment_method, subtotal, delivery_fee, delivery_charge, total, order_items(id, item_name, unit_price, quantity, line_total)")
      .order("created_at", { ascending: false });
    setLoading(false);
    if (queryError) {
      setError(`Could not load your orders: ${queryError.message}`);
      return;
    }
    setOrders((data ?? []) as CustomerOrder[]);
  }, []);

  useEffect(() => {
    let active = true;
    const applySession = (userId?: string) => {
      if (!active) return;
      const hasUser = !!userId;
      setSignedIn(hasUser);
      setAuthReady(true);
      setAuthDialogOpen(!hasUser);
      if (!hasUser) setOrders([]);
    };

    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError(sessionError.message);
      applySession(data.session?.user.id);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session?.user.id);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadOrders]);

  useEffect(() => {
    if (signedIn) void loadOrders();
  }, [loadOrders, signedIn]);

  return (
    <main className="mx-auto max-w-4xl p-5 md:py-10">
      <CustomerAuthDialog
        open={authDialogOpen}
        redirectPath="/my-orders"
        onClose={() => setAuthDialogOpen(false)}
      />
      <p className="text-sm text-olive"><Link href="/" className="underline">Home</Link> / My orders</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl">My Orders</h1>
        {signedIn && <button className="border border-ink/20 px-4 py-2 text-sm" onClick={() => void loadOrders()} disabled={loading}>{loading ? "Refreshing…" : "Refresh status"}</button>}
      </div>
      {!authReady ? <p className="mt-6">Checking your account…</p> : !signedIn ? (
        <p className="mt-6 text-sm text-olive">Sign in to see order history and delivery status.</p>
      ) : loading && orders.length === 0 ? (
        <p className="mt-6">Loading your orders…</p>
      ) : error ? (
        <p className="mt-6 text-sm text-red" role="alert">{error}</p>
      ) : orders.length === 0 ? (
        <section className="mt-6 border border-ink/10 bg-white p-8 text-center">
          <p>You have not placed any orders yet.</p>
          <Link href="/menu" className="mt-4 inline-block text-red underline">Browse the menu</Link>
        </section>
      ) : (
        <div className="mt-6 space-y-4">
          {orders.map(order => (
            <article key={order.id} className="border border-ink/10 bg-white p-4 md:p-5">
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 pb-3">
                <div>
                  <p className="font-bold">{order.order_number}</p>
                  <p className="mt-1 text-xs text-olive">{new Date(order.created_at).toLocaleString()}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-sm font-semibold ${statusColor[order.order_status] || "bg-cream text-ink"}`}>
                  {order.order_status}
                </span>
              </header>
              <div className="py-3 text-sm">
                {(order.order_items ?? []).map(item => (
                  <p key={item.id} className="flex justify-between gap-3 py-1">
                    <span>{item.quantity} × {item.item_name}</span>
                    <span>{taka(Number(item.line_total))}</span>
                  </p>
                ))}
              </div>
              <div className="space-y-1 border-t border-ink/10 pt-3 text-sm">
                <p className="flex justify-between"><span>Subtotal</span><span>{taka(Number(order.subtotal))}</span></p>
                <p className="flex justify-between"><span>Delivery</span><span>{taka(Number(order.delivery_fee ?? order.delivery_charge))}</span></p>
                <p className="flex justify-between font-bold"><span>Total</span><span>{taka(Number(order.total))}</span></p>
                <p className="pt-1 text-xs text-olive">Payment: {order.payment_method} · {order.payment_status}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
