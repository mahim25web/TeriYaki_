"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, Bike, ClipboardList, LogOut, PackageCheck, Search, ShoppingBag, Trash2, Printer, UtensilsCrossed } from "lucide-react";
import { supabase, taka } from "@/lib/supabase";
import DeliveryManagement from "@/components/admin/DeliveryManagement";

const OS = ["Pending", "Confirmed", "Preparing", "Ready", "Out for Delivery", "Delivered", "Cancelled"];

export default function Admin() {
  const [ok, setOk] = useState<boolean | null>(null);
  const [tab, setTab] = useState("orders");
  const [orders, setOrders] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [printOrder, setPrintOrder] = useState<any | null>(null);

  const load = async () => {
    const o = await supabase.from("orders").select("*, order_items(*)").order("created_at", { ascending: false });
    const m = await supabase.from("menu_items").select("*").order("name");
    const errors = [o.error && `Orders: ${o.error.message}`, m.error && `Menu: ${m.error.message}`].filter(Boolean);
    setMsg(errors.join(" · "));
    if (!o.error) setOrders(o.data ?? []);
    if (!m.error) setItems(m.data ?? []);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setOk(!!data.session);
      if (data.session) load();
    });
  }, []);

  useEffect(() => {
    if (!printOrder) return;
    const timer = window.setTimeout(() => window.print(), 50);
    const finish = () => setPrintOrder(null);
    window.addEventListener("afterprint", finish, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", finish);
    };
  }, [printOrder]);

  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const { error } = await supabase.auth.signInWithPassword({
      email: String(f.get("email")),
      password: String(f.get("password")),
    });
    if (error) return setMsg(error.message);
    setOk(true);
    load();
  }

  const upd = async (table: string, id: string, patch: any) => {
    const { data, error } = await supabase.from(table).update(patch).eq("id", id).select("id").maybeSingle();
    if (error) return setMsg(`Update failed: ${error.message}`);
    if (!data) return setMsg("Update failed: no row changed. Check your admin access and try again.");
    await load();
    setMsg("Saved.");
  };

  const updateOrderStatus = async (orderId: string, orderStatus: string) => {
    setSavingOrderId(orderId);
    setMsg("");
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw new Error(sessionError.message);
      if (!session) throw new Error("Your session has expired. Sign in again.");

      const response = await fetch("/api/admin/orders/status", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ orderId, status: orderStatus }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Could not save the order status.");

      setOrders(current => current.map(order => order.id === orderId
        ? { ...order, order_status: result.order.order_status }
        : order));
      setMsg(`Order status saved as ${result.order.order_status}.`);
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Could not save the order status. Please try again.");
    } finally {
      setSavingOrderId(null);
    }
  };

  const removeOrder = async (id: string, orderNumber: string) => {
    if (!window.confirm(`Permanently delete order ${orderNumber} and its items?`)) return;
    const { error } = await supabase.from("orders").delete().eq("id", id);
    if (error) return setMsg(`Delete failed: ${error.message}`);
    await load();
    setMsg(`Order ${orderNumber} deleted.`);
  };

  async function upload(id: string, file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5e6) {
      return setMsg("Use JPG/PNG/WebP under 5 MB");
    }
    const path = `items/${id}-${Date.now()}.${file.name.split(".").pop()}`;
    const { error } = await supabase.storage.from("menu-images").upload(path, file);
    if (error) return setMsg(error.message);
    upd("menu_items", id, { image_url: supabase.storage.from("menu-images").getPublicUrl(path).data.publicUrl });
  }

  if (ok === null) return null;
  if (!ok) return (
    <main className="admin-shell min-h-screen grid place-items-center px-5">
      <form onSubmit={login} className="admin-card w-full max-w-md p-8 flex flex-col gap-4 shadow-[0_18px_50px_rgba(31,41,51,.10)]">
        <Link href="/" className="flex items-center justify-center gap-3" aria-label="TeriYaki BD home">
          <img src="/image.png" alt="" className="size-12 rounded-xl object-cover" />
          <span className="font-serif text-2xl tracking-[.12em]">TERIYAKI <span className="text-[#ea4349]">BD</span></span>
        </Link>
        <div className="text-center mb-2"><p className="text-xs tracking-[.22em] text-[#ea4349] font-bold">ADMIN PORTAL</p><h1 className="font-serif text-3xl mt-1">Welcome back</h1></div>
        <label className="text-sm font-bold">Email<input name="email" type="email" required className="inp mt-2" placeholder="admin@example.com" /></label>
        <label className="text-sm font-bold">Password<input name="password" type="password" required className="inp mt-2" placeholder="••••••••" /></label>
        <button className="btn mt-1">Sign in</button>
        <p className="text-[#C83D32] text-sm min-h-5">{msg}</p>
      </form>
    </main>
  );

  const today = new Date().toDateString();
  const sales = orders.filter(o => o.order_status !== "Cancelled").reduce((sum, o) => sum + Number(o.total), 0);
  const shown = orders.filter(o => (o.order_number + o.phone).toLowerCase().includes(q.toLowerCase()));

  const nav = [
    { id: "orders", label: "Orders", icon: ShoppingBag },
    { id: "menu", label: "Menu & Photos", icon: UtensilsCrossed },
    { id: "delivery", label: "Delivery", icon: Bike },
  ];

  return (
    <main className="admin-shell min-h-screen">
      <header className="sticky top-0 z-30 border-b border-[#e2dbd3] bg-white">
        <div className="mx-auto max-w-7xl px-5 lg:px-8 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 shrink-0" aria-label="TeriYaki BD home">
            <img src="/image.png" alt="" className="size-9 rounded-lg object-cover" />
            <span className="font-serif text-xl tracking-[.10em]">TERIYAKI <span className="text-[#ea4349]">BD</span></span>
          </Link>
          <div className="hidden md:flex items-center gap-2 text-sm text-[#525c66]"><span className="size-2 rounded-full bg-emerald-500"></span>Administrator</div>
          <button onClick={() => supabase.auth.signOut().then(() => setOk(false))} className="inline-flex items-center gap-2 rounded-full border border-[#e2dbd3] px-4 py-2 text-sm font-bold hover:bg-[#f4efea]">
            <LogOut size={16} /> <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 lg:px-8 py-8">
        <div className="flex flex-col gap-1 mb-6">
          <p className="text-xs font-bold tracking-[.18em] text-[#ea4349]">ADMIN DASHBOARD</p>
          <h1 className="font-serif text-3xl md:text-4xl">Restaurant overview</h1>
        </div>

        <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
          {[
            ["Total orders", orders.length, <ClipboardList key="1" size={18} />],
            ["Today", orders.filter(o => new Date(o.created_at).toDateString() === today).length, <BarChart3 key="2" size={18} />],
            ["Pending", orders.filter(o => o.order_status === "Pending").length, <PackageCheck key="3" size={18} />],
            ["Delivered", orders.filter(o => o.order_status === "Delivered").length, <Bike key="4" size={18} />],
            ["Sales", taka(sales), <ShoppingBag key="5" size={18} />],
          ].map(([label, value, icon]) => (
            <div key={String(label)} className="admin-card p-4 flex items-center justify-between">
              <div><p className="text-xs text-[#525c66]">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>
              <div className="grid size-9 place-items-center rounded-full bg-[#FFEDEB] text-[#ea4349]">{icon}</div>
            </div>
          ))}
        </section>

        <nav className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[#e2dbd3] bg-[#f4efea] p-1.5 mb-6">
          {nav.map(item => {
            const Icon = item.icon;
            return (
              <button key={item.id} onClick={() => setTab(item.id)} className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition ${tab === item.id ? "bg-[#ea4349] text-white" : "text-[#525c66] hover:bg-white"}`}>
                <Icon size={17} />{item.label}
              </button>
            );
          })}
        </nav>

        {msg && <p className="mb-4 min-h-5 rounded-lg bg-white px-4 py-2 text-sm text-[#525c66] border border-[#e2dbd3]">{msg}</p>}

        {tab === "orders" ? (
          <>
            <label className="relative block max-w-md mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#525c66]" size={17} />
              <input className="inp pl-10" placeholder="Search order no. or phone" value={q} onChange={e => setQ(e.target.value)} />
            </label>
            <div className="space-y-3">
              {shown.map(o => (
                <article key={o.id} className="admin-card p-4 grid gap-4 md:grid-cols-[1.2fr_1fr_220px]">
                  <div className="text-sm">
                    <p className="font-bold text-[#ea4349]">{o.order_number}</p>
                    <p className="mt-1 font-bold">{o.customer_name} <span className="font-normal text-[#525c66]">· {o.phone}</span></p>
                    <p className="mt-1 text-[#525c66]">{o.delivery_address}, {o.area}</p>
                    {o.order_notes && <p className="mt-2 rounded-lg bg-[#faf8f6] px-3 py-2 text-[#525c66]">{o.order_notes}</p>}
                  </div>
                  <div className="text-sm">
                    {o.order_items.map((i: any) => <p key={i.id} className="text-[#525c66]">{i.quantity} × {i.item_name}</p>)}
                    <p className="mt-2 text-lg font-bold">{taka(o.total)}</p>
                  </div>
                  <div className="grid gap-2">
                    <select className="inp" value={o.order_status} disabled={savingOrderId === o.id} onChange={e => updateOrderStatus(o.id, e.target.value)}>{OS.map(s => <option key={s}>{s}</option>)}</select>
                    <select className="inp" value={o.payment_status} onChange={e => upd("orders", o.id, { payment_status: e.target.value })}><option>Unpaid</option><option>Paid</option></select>
                    <div className="flex justify-between pt-1">
                      <button type="button" className="inline-flex items-center gap-1 text-sm font-bold" onClick={() => setPrintOrder(o)}><Printer size={15} />Print</button>
                      <button type="button" className="inline-flex items-center gap-1 text-sm font-bold text-[#C83D32]" onClick={() => removeOrder(o.id, o.order_number)}><Trash2 size={15} />Delete</button>
                    </div>
                  </div>
                </article>
              ))}
              {shown.length === 0 && <div className="admin-card p-10 text-center text-[#525c66]">No matching orders.</div>}
            </div>
          </>
        ) : tab === "menu" ? (
          <div className="grid gap-3">
            {items.map(i => (
              <article key={i.id} className="admin-card p-4 flex flex-wrap gap-4 items-center text-sm">
                {i.image_url ? <img src={i.image_url} className="w-16 h-16 object-cover rounded-xl" alt="" /> : <div className="w-16 h-16 rounded-xl bg-[#f4efea] grid place-items-center text-[10px] text-[#525c66]">No photo</div>}
                <span className="flex-1 min-w-40 font-bold">{i.name}</span>
                <label className="text-xs text-[#525c66]">Price
                  <input type="number" defaultValue={i.price} className="inp !w-28 mt-1" onBlur={e => Number(e.target.value) !== Number(i.price) && upd("menu_items", i.id, { price: Number(e.target.value) })} />
                </label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={i.is_available} onChange={e => upd("menu_items", i.id, { is_available: e.target.checked })} />Available</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={i.is_popular} onChange={e => upd("menu_items", i.id, { is_popular: e.target.checked })} />Popular</label>
                <input type="file" accept="image/*" onChange={e => upload(i.id, e.target.files?.[0])} className="text-xs max-w-48" />
                {i.image_url && <button className="text-[#C83D32] font-bold" onClick={() => upd("menu_items", i.id, { image_url: null })}>Remove</button>}
              </article>
            ))}
          </div>
        ) : (
          <DeliveryManagement />
        )}
      </div>

      {printOrder && (
        <section id="order-print" className="hidden">
          <header className="text-center border-b border-black pb-4 mb-4">
            <img src="/image.png" alt="TeriYaki BD" className="mx-auto mb-2 size-16 rounded-xl object-cover" />
            <h1 className="font-serif text-3xl tracking-widest">TERIYAKI <span className="text-[#C83D32]">BD</span></h1>
            <p>3rd Floor, House-42, Road-2, Satmasjid Road, Dhaka 1209</p><p>01875-558555</p><h2 className="font-semibold mt-3">Order Receipt</h2>
          </header>
          <div className="grid grid-cols-2 gap-2 mb-4">
            <p><b>Order:</b> {printOrder.order_number}</p><p><b>Date:</b> {new Date(printOrder.created_at).toLocaleString()}</p>
            <p><b>Customer:</b> {printOrder.customer_name}</p><p><b>Phone:</b> {printOrder.phone}</p>
            <p className="col-span-2"><b>Delivery address:</b> {printOrder.delivery_address}, {printOrder.area}</p>
            {printOrder.delivery_distance_km !== null && <p><b>Delivery distance:</b> {Number(printOrder.delivery_distance_km).toFixed(2)} KM</p>}
            {printOrder.order_notes && <p className="col-span-2"><b>Notes:</b> {printOrder.order_notes}</p>}
          </div>
          <table className="w-full border-collapse text-sm">
            <thead><tr className="border-y border-black text-left"><th className="py-2">Qty</th><th>Item</th><th className="text-right">Unit price</th><th className="text-right">Total</th></tr></thead>
            <tbody>{printOrder.order_items.map((i: any) => <tr key={i.id} className="border-b border-black/20"><td className="py-2">{i.quantity}</td><td>{i.item_name}</td><td className="text-right">{taka(i.unit_price)}</td><td className="text-right">{taka(i.line_total)}</td></tr>)}</tbody>
          </table>
          <div className="ml-auto mt-4 w-64 space-y-1 text-right">
            <p>Subtotal: {taka(printOrder.subtotal)}</p><p>Delivery: {taka(printOrder.delivery_fee ?? printOrder.delivery_charge)}</p>
            <p className="border-t border-black pt-2 font-bold text-lg">Total: {taka(printOrder.total)}</p><p>Payment: {printOrder.payment_method} · {printOrder.payment_status}</p>
          </div>
        </section>
      )}
    </main>
  );
}
