"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ShoppingBag } from "lucide-react";
import { useCart } from "@/lib/cart";
import { supabase, taka } from "@/lib/supabase";
import CustomerAuthDialog from "@/components/CustomerAuthDialog";

export default function MenuClient({ cats, items }: { cats: any[]; items: any[] }) {
  const [cat, setCat] = useState("all"), [q, setQ] = useState("");
  const { add, count, subtotal } = useCart(), router = useRouter();
  const [customerVerified, setCustomerVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [authRedirectPath, setAuthRedirectPath] = useState("/menu?auth=success");
  const list = items.filter(i => (cat === "all" || i.category_id === cat) && i.name.toLowerCase().includes(q.toLowerCase()));

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error("Could not read customer session:", error.message);
        setAuthReady(true);
        return;
      }
      setCustomerVerified(!!data.session?.user.email_confirmed_at);
      setAuthReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setCustomerVerified(!!session?.user.email_confirmed_at);
      setAuthReady(true);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("auth") !== "success") return;
    const pending = localStorage.getItem("tbd-pending-cart-item");
    let restoredPendingItem = false;
    if (pending) {
      try {
        const item = JSON.parse(pending);
        if (typeof item.id === "string" && typeof item.name === "string" && Number.isFinite(item.price)) {
          add({ id: item.id, name: item.name, price: item.price });
          restoredPendingItem = true;
        }
      } catch (error) {
        console.error("Could not restore pending cart item:", error);
      }
      localStorage.removeItem("tbd-pending-cart-item");
    }
    window.history.replaceState({}, "", window.location.pathname);
    if (restoredPendingItem) router.replace("/checkout");
  }, [add, router]);

  function addToCart(item: { id: string; name: string; price: number }) {
    if (!authReady) return;
    if (customerVerified) {
      add(item);
      return;
    }
    localStorage.setItem("tbd-pending-cart-item", JSON.stringify(item));
    setAuthRedirectPath("/menu?auth=success");
    setAuthDialogOpen(true);
  }

  function continueToCheckout() {
    if (!authReady) return;
    if (customerVerified) {
      router.push("/checkout");
      return;
    }
    setAuthRedirectPath("/checkout?auth=success");
    setAuthDialogOpen(true);
  }

  return (<main className="max-w-6xl mx-auto px-4 pb-28">
    <CustomerAuthDialog
      open={authDialogOpen}
      redirectPath={authRedirectPath}
      onClose={() => {
        setAuthDialogOpen(false);
        localStorage.removeItem("tbd-pending-cart-item");
      }}
    />
    <h1 className="font-serif text-3xl mt-8">Our Menu</h1>
    <input className="inp mt-4" placeholder="Search dishes…" value={q} onChange={e => setQ(e.target.value)} />
    <div className="flex gap-2 overflow-x-auto py-4 sticky top-0 bg-cream z-10">
      {[{ id: "all", name: "All" }, ...cats].map(c => (
        <button key={c.id} onClick={() => setCat(c.id)} className={`whitespace-nowrap px-4 py-2 border ${cat === c.id ? "bg-ink text-cream" : "bg-white"}`}>{c.name}</button>))}
    </div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {list.map(i => (<article key={i.id} className="bg-white border border-ink/10 flex flex-col">
        {i.image_url ? <img src={i.image_url} alt={i.name} loading="lazy" className="aspect-square object-cover" />
          : <div className="aspect-square bg-cream flex flex-col items-center justify-center text-olive gap-1"><Camera size={28} /><span className="text-xs">Photo Coming Soon</span></div>}
        <div className="p-3 flex flex-col gap-2 flex-1">
          <h3 className="font-semibold text-sm leading-tight">{i.name}</h3>
          <p className="text-red font-semibold mt-auto">{taka(i.price)}</p>
          <button className="btn text-sm" disabled={!authReady} onClick={() => addToCart({ id: i.id, name: i.name, price: Number(i.price) })}>Add to Cart</button>
        </div></article>))}
    </div>
    {items.length === 0 && <p className="py-10 text-center text-olive">No menu items are available yet.</p>}
    {count > 0 && <button type="button" disabled={!authReady} onClick={continueToCheckout} className="fixed bottom-0 inset-x-0 bg-ink text-cream p-4 flex justify-between z-20 disabled:opacity-70">
      <span className="flex gap-2"><ShoppingBag /> {count} items</span><span>{taka(subtotal)} · View Cart →</span></button>}
  </main>);
}
