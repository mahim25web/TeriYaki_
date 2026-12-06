"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, Clock3, MapPin, Menu as MenuIcon, Phone, ShoppingBag, Star, UserRound, ClipboardList } from "lucide-react";
import { supabase, taka } from "@/lib/supabase";
import { useCart } from "@/lib/cart";
import CustomerAuthDialog from "@/components/CustomerAuthDialog";

type MenuItem = {
  id: string;
  name: string;
  price: number;
  description: string | null;
  category_id: string;
  image_url: string | null;
  is_popular: boolean;
};

type Category = { id: string; name: string };

const HERO_IMAGE = "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=1600&q=85";
const DISH_IMAGES = [
  "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1559314809-0d155014e29e?auto=format&fit=crop&w=900&q=80",
];

export default function HomePage({
  items,
  categories,
  loadError,
}: {
  items: MenuItem[];
  categories: Category[];
  loadError: string;
}) {
  const [category, setCategory] = useState("all");
  const [customerVerified, setCustomerVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [authRedirectPath, setAuthRedirectPath] = useState("/?auth=success");
  const { add, count, subtotal } = useCart();
  const router = useRouter();

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) console.error("Could not read customer session:", error.message);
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

  const featuredByKeyword = ["teriyaki", "ramen", "maki", "beef", "gyoza", "noodle"]
    .reduce<MenuItem[]>((featured, keyword) => {
      const match = items.find(item =>
        item.name.toLowerCase().includes(keyword) && !featured.some(existing => existing.id === item.id),
      );
      return match ? [...featured, match] : featured;
    }, []);
  const firstInEachCategory = categories
    .map(itemCategory => items.find(item => item.category_id === itemCategory.id))
    .filter((item): item is MenuItem => !!item && !featuredByKeyword.some(featured => featured.id === item.id));
  const featuredItems = category === "all"
    ? [...featuredByKeyword, ...firstInEachCategory, ...items].slice(0, 6)
    : items.filter(item => item.category_id === category);

  function addToCart(item: MenuItem) {
    if (!authReady) return;
    if (customerVerified) {
      add({ id: item.id, name: item.name, price: Number(item.price) });
      return;
    }
    localStorage.setItem("tbd-pending-cart-item", JSON.stringify({
      id: item.id,
      name: item.name,
      price: Number(item.price),
    }));
    setAuthRedirectPath("/?auth=success");
    setAuthDialogOpen(true);
  }

  function checkout() {
    if (!count) {
      document.getElementById("order-menu")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (customerVerified) {
      router.push("/checkout");
      return;
    }
    setAuthRedirectPath("/checkout?auth=success");
    setAuthDialogOpen(true);
  }

  return (
    <div id="top" className="min-h-screen bg-white text-[#1f2933]">
      <CustomerAuthDialog
        open={authDialogOpen}
        redirectPath={authRedirectPath}
        onClose={() => {
          setAuthDialogOpen(false);
          localStorage.removeItem("tbd-pending-cart-item");
        }}
      />

      <header className="sticky top-0 z-30 border-b border-[#e2dbd3] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 md:px-8">
          <Link href="/" className="flex items-center gap-2 shrink-0" aria-label="TeriYaki BD home">
            <img src="/image.png" alt="" className="size-11 rounded-lg object-cover" />
            <span className="leading-tight"><span className="block font-sans text-base font-bold tracking-wide">TeriYaki BD</span><span className="block text-[9px] tracking-[.13em] text-[#525c66]">PAN-ASIAN KITCHEN</span></span>
          </Link>
          <nav className="hidden items-center gap-8 text-sm font-bold md:flex">
            <a href="#order-menu" className="hover:text-[#ea4349]">Menu</a>
            <a href="#location" className="hover:text-[#ea4349]">Location &amp; Hours</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/my-orders" aria-label="My orders" title="My orders" className="grid size-9 place-items-center rounded-full border border-[#e2dbd3] hover:bg-[#f4efea]"><ClipboardList size={17} /></Link>
            <Link href="/profile" aria-label="Customer profile" title="Customer profile" className="grid size-9 place-items-center rounded-full border border-[#e2dbd3] hover:bg-[#f4efea]"><UserRound size={17} /></Link>
            <a href="#order-menu" className="hidden rounded-full bg-[#f4efea] px-4 py-2 text-sm font-bold hover:bg-[#eae3dc] sm:inline-flex">Menu</a>
            <button type="button" onClick={checkout} className="inline-flex items-center gap-2 rounded-full bg-[#b91c2e] px-4 py-2 text-xs font-bold text-white hover:bg-[#7e292c] sm:text-sm">
              <ShoppingBag size={15} /> <span className="hidden sm:inline">Order Online</span>{count > 0 && <span className="rounded-full bg-white px-1.5 text-[#b91c2e]">{count}</span>}
            </button>
          </div>
        </div>
      </header>

      <section
        className="relative overflow-hidden bg-[#1f2933] bg-cover bg-center text-white"
        style={{ backgroundImage: `linear-gradient(90deg, rgba(17,25,32,.92) 0%, rgba(17,25,32,.72) 52%, rgba(17,25,32,.62) 100%), url("${HERO_IMAGE}")` }}
      >
        <div className="mx-auto flex min-h-[300px] max-w-7xl items-center px-5 py-8 md:min-h-[380px] md:px-8 md:py-16">
          <div className="max-w-2xl">
            <p className="mb-3 inline-flex rounded-full bg-[#b91c2e] px-3 py-1 text-[10px] font-bold tracking-[.15em]">3RD FLOOR · SATMASJID ROAD · DHAKA</p>
            <h1 className="max-w-[640px] font-sans text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">Charcoal Teriyaki &amp;<br />Pan-Asian Kitchen</h1>
            <p className="mt-4 max-w-xl text-sm leading-6 text-white/85 md:text-base">Gently grilled, slow-simmered teriyaki, ramen, and hand-rolled maki prepared fresh on Satmasjid Road and delivered hot to your door.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a href="#order-menu" className="inline-flex items-center gap-2 rounded-full bg-[#b91c2e] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#7e292c]">Order Online <ArrowRight size={16} /></a>
              <a href="#order-menu" className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/10 px-5 py-2.5 text-sm font-bold text-white backdrop-blur hover:bg-white/20"><MenuIcon size={16} /> View Menu</a>
            </div>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-xs text-white/85">
              <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs"><Star size={14} className="fill-amber-300 text-amber-300" />4.2 · 868 Google reviews</span>
              <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs"><Clock3 size={14} />Open daily 12:00 PM – 11:00 PM</span>
              <span className="hidden items-center gap-1.5 text-xs sm:inline-flex"><MapPin size={14} />Dhanmondi, Dhaka</span>
            </div>
          </div>
        </div>
        <a href="#order-menu" className="absolute bottom-4 right-6 hidden items-center gap-1 text-xs text-white/75 md:flex">Explore menu <ArrowDown size={14} /></a>
      </section>

      <section id="order-menu" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-8 md:px-8 md:py-12">
        <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[10px] font-bold tracking-[.18em] text-[#b91c2e]">FRESH FROM OUR KITCHEN</p>
            <h2 className="mt-1 font-sans text-2xl font-bold md:text-3xl">Order Signature Dishes</h2>
            <p className="mt-1 text-sm text-[#525c66]">Explore guest favorites and build your order in seconds.</p>
          </div>
          <div className="inline-flex w-fit items-center gap-1 rounded-full border border-[#e2dbd3] bg-[#f4efea] p-1 text-xs font-bold">
            <span className="rounded-full bg-[#b91c2e] px-3 py-1.5 text-white">Delivery</span><span className="rounded-full px-3 py-1.5 text-[#525c66]">Pickup</span>
          </div>
        </div>

        <div className="home-category-scroll mb-5 flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
          {[{ id: "all", name: "All Favorites" }, ...categories.slice(0, 5)].map((item) => (
            <button
              key={item.id}
              onClick={() => setCategory(item.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${category === item.id ? "bg-[#b91c2e] text-white" : "bg-[#f4efea] text-[#1f2933] hover:bg-[#eae3dc]"}`}
            >
              {item.name}
            </button>
          ))}
        </div>

        {loadError && <p className="mb-4 rounded-lg border border-[#e2dbd3] bg-[#faf8f6] p-3 text-sm text-[#7e292c]">{loadError}</p>}
        {featuredItems.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredItems.map((item, index) => (
              <article key={item.id} className="flex flex-col overflow-hidden rounded-xl border border-[#e2dbd3] bg-[#faf8f6] transition hover:-translate-y-0.5 hover:shadow-lg">
                <img
                  src={item.image_url || DISH_IMAGES[index % DISH_IMAGES.length]}
                  alt={item.name}
                  loading={index > 2 ? "lazy" : "eager"}
                  className="h-48 w-full object-cover md:h-52"
                />
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-sans text-base font-bold leading-tight">{item.name}</h3>
                    <span className="shrink-0 font-mono text-sm font-bold text-[#b91c2e]">{taka(item.price)}</span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-5 text-[#525c66]">{item.description || "Prepared fresh to order with our signature Asian-inspired flavors."}</p>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                    <span className="text-[10px] font-medium text-[#525c66]">15–25 MIN</span>
                    <button
                      type="button"
                      disabled={!authReady}
                      onClick={() => addToCart(item)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#b91c2e] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#7e292c] disabled:opacity-60"
                    >
                      <ShoppingBag size={13} /> Add to Order
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-[#e2dbd3] bg-[#faf8f6] p-8 text-center text-sm text-[#525c66]">No dishes are available in this category right now.</p>
        )}

        <div className="mt-6 flex flex-col gap-4 rounded-xl border border-[#e2dbd3] bg-[#f4efea] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FFEDEB] text-[#b91c2e]"><ShoppingBag size={18} /></span>
            <div><p className="text-sm font-bold">{count ? `${count} item${count === 1 ? "" : "s"} in your order` : "Your order is ready to start"}</p><p className="text-xs text-[#525c66]">Delivery across Dhanmondi, Lalmatia &amp; Mohammadpur.</p></div>
          </div>
          <div className="flex items-center justify-between gap-4 sm:justify-end">
            <span className="font-mono text-sm font-bold">{taka(subtotal)}</span>
            <button onClick={checkout} className="inline-flex items-center gap-2 rounded-full bg-[#b91c2e] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#7e292c]">Checkout Order <ArrowRight size={14} /></button>
          </div>
        </div>
      </section>

      <section id="location" className="scroll-mt-20 border-t border-[#e2dbd3] bg-[#faf8f6] py-9 md:py-12">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 md:grid-cols-12 md:items-center md:px-8">
          <div className="md:col-span-7">
            <p className="text-[10px] font-bold tracking-[.18em] text-[#b91c2e]">COME SAY HELLO</p>
            <h2 className="mt-1 font-sans text-2xl font-bold md:text-3xl">Visit Us on Satmasjid Road</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#525c66]">3rd Floor, House-42, Road-2, Satmasjid Road, Dhaka 1209. Stop by for hot charcoal teriyaki or order direct for fast Dhanmondi delivery.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#e2dbd3] bg-white p-4">
                <p className="text-[10px] font-bold tracking-widest text-[#b91c2e]">OPENING HOURS</p>
                <p className="mt-1 text-sm font-bold">Daily · 12:00 PM – 11:00 PM</p>
                <p className="mt-1 text-xs text-[#525c66]">Lunch, dinner &amp; late-evening takeout</p>
              </div>
              <div className="rounded-xl border border-[#e2dbd3] bg-white p-4">
                <p className="text-[10px] font-bold tracking-widest text-[#b91c2e]">DELIVERY ZONES</p>
                <p className="mt-1 text-sm font-bold">Dhanmondi &amp; Nearby</p>
                <p className="mt-1 text-xs text-[#525c66]">Lalmatia, Mohammadpur &amp; Kalabagan</p>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-[#e2dbd3] bg-white p-5 md:col-span-5">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-[#FFEDEB] text-[#b91c2e]"><MapPin size={19} /></span>
              <div><h3 className="text-sm font-bold">TeriYaki BD — Dhanmondi</h3><p className="text-xs text-[#525c66]">Pan-Asian Kitchen</p></div>
            </div>
            <p className="mt-4 text-xs leading-5 text-[#525c66]">3rd Floor, House-42, Road-2, Satmasjid Road, Dhaka 1209</p>
            <a href="tel:01875558555" className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-[#b91c2e]"><Phone size={15} />01875-558555</a>
            <a href="https://maps.google.com/?q=House+42+Road+2+Satmasjid+Road+Dhaka" target="_blank" rel="noreferrer" className="mt-4 block rounded-full bg-[#b91c2e] px-4 py-2.5 text-center text-xs font-bold text-white hover:bg-[#7e292c]">Get Directions</a>
          </div>
        </div>
      </section>

      <footer className="bg-[#1f2933] text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-4 text-xs sm:flex-row sm:items-center sm:justify-between md:px-8">
          <Link href="/" className="font-sans font-bold tracking-wide">TeriYaki BD <span className="text-[#ffb3b1]">·</span> Pan-Asian Kitchen</Link>
          <nav className="flex gap-4 text-white/80"><a href="#order-menu">Menu</a><a href="#location">Our Location</a><a href="tel:01875558555">Contact</a></nav>
        </div>
      </footer>
    </div>
  );
}
