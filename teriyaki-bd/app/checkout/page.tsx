"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart";
import { supabase, taka } from "@/lib/supabase";
import CustomerAuthDialog from "@/components/CustomerAuthDialog";

type DeliveryConfiguration = {
  restaurant: { id: string; name: string; address: string; phone: string };
  settings: { pricePerKm: number; minimumFee: number; maximumDistanceKm: number; isActive: boolean };
  flatDeliveryFee: number;
  minimumOrder: number;
};
type DeliveryQuote = {
  success: true;
  available: boolean;
  reason?: string;
  message?: string;
  distanceKm: number | null;
  deliveryFee: number;
  currency: "BDT";
  estimatedDuration: number | null;
  distanceBased: boolean;
};

export default function Checkout() {
  const { items, setQty, clear, subtotal } = useCart(), router = useRouter();
  const [configuration, setConfiguration] = useState<DeliveryConfiguration | null>(null);
  const [configurationLoading, setConfigurationLoading] = useState(true);
  const [configurationError, setConfigurationError] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [quote, setQuote] = useState<DeliveryQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [locationLoading, setLocationLoading] = useState(false);
  const [retryQuote, setRetryQuote] = useState(0);
  const [authReady, setAuthReady] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error("Could not read customer session:", error.message);
      }
      const session = data.session;
      setAccessToken(session?.user.email_confirmed_at ? session.access_token : null);
      setCustomerName(String(session?.user.user_metadata?.full_name || session?.user.user_metadata?.name || ""));
      setCustomerPhone(String(session?.user.user_metadata?.phone || ""));
      setAuthReady(true);
      if (!session?.user.email_confirmed_at) setAuthDialogOpen(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccessToken(session?.user.email_confirmed_at ? session.access_token : null);
      setCustomerName(String(session?.user.user_metadata?.full_name || session?.user.user_metadata?.name || ""));
      setCustomerPhone(String(session?.user.user_metadata?.phone || ""));
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/delivery/config", { cache: "no-store" })
      .then(async response => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Could not load delivery settings.");
        if (active) setConfiguration(result);
      })
      .catch(error => {
        if (active) setConfigurationError(error instanceof Error ? error.message : "Could not load delivery settings.");
      })
      .finally(() => { if (active) setConfigurationLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!configuration) return;
    if (!configuration.settings.isActive) {
      setQuote({
        success: true,
        available: true,
        distanceKm: null,
        deliveryFee: configuration.flatDeliveryFee,
        currency: "BDT",
        estimatedDuration: null,
        distanceBased: false,
      });
      setQuoteError("");
      setQuoteLoading(false);
      return;
    }

    if (!latitude.trim() || !longitude.trim()) {
      setQuote(null);
      setQuoteError("");
      setQuoteLoading(false);
      return;
    }
    const customerLatitude = Number(latitude), customerLongitude = Number(longitude);
    if (
      !Number.isFinite(customerLatitude) || !Number.isFinite(customerLongitude) ||
      customerLatitude < -90 || customerLatitude > 90 ||
      customerLongitude < -180 || customerLongitude > 180
    ) {
      setQuote(null);
      setQuoteError("Enter valid latitude and longitude.");
      setQuoteLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setQuote(null);
      setQuoteError("");
      setQuoteLoading(true);
      try {
        const response = await fetch("/api/delivery/calculate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            restaurantId: configuration.restaurant.id,
            customerLatitude,
            customerLongitude,
          }),
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Could not calculate delivery.");
        setQuote(result);
      } catch (error) {
        if (!controller.signal.aborted) {
          setQuoteError(error instanceof Error ? error.message : "Could not calculate delivery.");
        }
      } finally {
        if (!controller.signal.aborted) setQuoteLoading(false);
      }
    }, 500);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [configuration, latitude, longitude, retryQuote]);

  function useCurrentLocation() {
    setQuoteError("");
    setQuote(null);
    if (!navigator.geolocation) {
      setQuoteError("Location is not supported by this browser. Enter coordinates manually.");
      return;
    }
    setLocationLoading(true);
    navigator.geolocation.getCurrentPosition(
      position => {
        setLatitude(position.coords.latitude.toFixed(6));
        setLongitude(position.coords.longitude.toFixed(6));
        setLocationLoading(false);
      },
      error => {
        setLocationLoading(false);
        setQuoteError(error.code === error.PERMISSION_DENIED
          ? "Location permission was denied. Allow location access or enter coordinates manually."
          : "Could not get your location. Please retry or enter coordinates manually.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function addressChanged() {
    if (!configuration?.settings.isActive) return;
    setLatitude("");
    setLongitude("");
    setQuote(null);
    setQuoteError(configuration?.settings.isActive ? "Address changed. Confirm the delivery location again." : "");
  }

  const fee = quote?.deliveryFee ?? 0;
  const total = subtotal + fee;
  const distanceBased = !!configuration?.settings.isActive;
  const distancePricingReady = !!configuration && (!distanceBased || quote?.available === true);
  const feeLabel = configurationLoading
    ? "Loading…"
    : !configuration
      ? "Unavailable"
      : distanceBased && !quote
        ? "Enter location"
        : quote?.available === false
          ? "Unavailable"
          : quote ? taka(fee) : "Loading…";
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr("");
    if (!accessToken) {
      setBusy(false);
      setAuthDialogOpen(true);
      setErr("Sign in with a verified account before placing your order.");
      return;
    }
    const f = new FormData(e.currentTarget);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          name: String(f.get("name") || ""),
          phone: String(f.get("phone") || ""),
          address: String(f.get("address") || ""),
          area: String(f.get("area") || ""),
          notes: String(f.get("notes") || ""),
          restaurantId: configuration?.restaurant.id,
          customerLatitude: latitude ? Number(latitude) : null,
          customerLongitude: longitude ? Number(longitude) : null,
          items: items.map((item: any) => ({ id: item.id, qty: item.qty })),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Could not place your order.");
      sessionStorage.setItem("tbd-last", JSON.stringify({
        no: result.orderNumber,
        items: result.items,
        subtotal: result.subtotal,
        fee: result.deliveryFee,
        distanceKm: result.deliveryDistanceKm,
        total: result.total,
      }));
      clear();
      router.push(`/order/${result.orderNumber}`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not place your order. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  if (!items.length) return <main className="p-10 text-center">Your cart is empty. <a className="text-red underline" href="/menu">Browse the menu</a></main>;
  const minimumOrder = configuration?.minimumOrder ?? 0;
  return (<main className="max-w-4xl mx-auto p-5 grid md:grid-cols-2 gap-8">
    <CustomerAuthDialog
      open={authDialogOpen}
      redirectPath="/checkout?auth=success"
      onClose={() => setAuthDialogOpen(false)}
    />
    {authReady && !accessToken && <p className="md:col-span-2 -mb-5 text-sm text-red">
      A verified account is required to place an order. <button type="button" className="underline" onClick={() => setAuthDialogOpen(true)}>Sign up or sign in</button>
    </p>}
    <section><h1 className="font-serif text-2xl mb-4">Your Order</h1>
      {items.map((i: any) => (<div key={i.id} className="flex justify-between items-center py-2 border-b border-ink/10 text-sm">
        <span className="flex-1">{i.name}<br /><span className="text-olive">{taka(i.price)}</span></span>
        <span className="flex gap-2 items-center"><button onClick={() => setQty(i.id, i.qty - 1)}>−</button>{i.qty}<button onClick={() => setQty(i.id, i.qty + 1)}>+</button></span>
        <span className="w-20 text-right">{taka(i.price * i.qty)}</span></div>))}
      <p className="flex justify-between mt-3">Subtotal <b>{taka(subtotal)}</b></p>
      {configuration && <p className="text-sm text-olive mt-2">Restaurant: {configuration.restaurant.name}</p>}
      {distanceBased && quote?.distanceKm !== null && quote?.distanceKm !== undefined &&
        <p className="flex justify-between">Delivery Distance <b>{quote.distanceKm.toFixed(2)} KM</b></p>}
      <p className="flex justify-between">Delivery Fee <b>{feeLabel}</b></p>
      {distanceBased && quote?.estimatedDuration !== null && quote?.estimatedDuration !== undefined &&
        <p className="flex justify-between text-sm">Estimated driving time <b>{Math.ceil(quote.estimatedDuration / 60)} min</b></p>}
      <p className="flex justify-between text-lg mt-1">Grand Total <b className="text-red">{distancePricingReady ? taka(total) : "Unavailable"}</b></p></section>
    <form onSubmit={submit} className="flex flex-col gap-3"><h2 className="font-serif text-2xl">Delivery Details</h2>
      <input name="name" required minLength={2} placeholder="Full Name" className="inp" value={customerName} onChange={event => setCustomerName(event.target.value)} />
      <input name="phone" required pattern="^(\+?88)?01[3-9][0-9]{8}$" placeholder="Phone (01XXXXXXXXX)" className="inp" value={customerPhone} onChange={event => setCustomerPhone(event.target.value)} />
      <textarea name="address" required minLength={5} placeholder="Delivery Address" className="inp" onChange={addressChanged} />
      <input name="area" required placeholder="Area / Location" className="inp" onChange={addressChanged} />
      {distanceBased && <section className="bg-white border border-ink/10 p-3 flex flex-col gap-2">
        <h3 className="font-semibold">Delivery location</h3>
        <p className="text-sm text-olive">Use your current location or enter the delivery coordinates. The distance is measured by road from {configuration?.restaurant.name}.</p>
        <p className="text-xs text-olive">Changing the address clears the location; confirm the coordinates again before ordering.</p>
        <button type="button" className="btn" onClick={useCurrentLocation} disabled={locationLoading}>
          {locationLoading ? "Getting location…" : "Use my current location"}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm">Latitude
            <input className="inp" type="number" step="any" min="-90" max="90" value={latitude} onChange={e => {
              setLatitude(e.target.value); setQuote(null); setQuoteError("");
            }} />
          </label>
          <label className="text-sm">Longitude
            <input className="inp" type="number" step="any" min="-180" max="180" value={longitude} onChange={e => {
              setLongitude(e.target.value); setQuote(null); setQuoteError("");
            }} />
          </label>
        </div>
        {quoteLoading && <p className="text-sm">Calculating road distance and delivery fee…</p>}
        {quoteError && <p className="text-red text-sm">{quoteError}</p>}
        {quote && !quote.available && <p className="text-red text-sm">{quote.message}</p>}
        {quote?.available && quote.distanceBased && <p className="text-sm text-olive">
          {quote.distanceKm?.toFixed(2)} KM · {taka(quote.deliveryFee)}
          {quote.estimatedDuration !== null && ` · About ${Math.ceil(quote.estimatedDuration / 60)} min driving time`}
        </p>}
        {quoteError && latitude && longitude && <button type="button" className="underline text-left text-sm" onClick={() => setRetryQuote(value => value + 1)}>Retry calculation</button>}
      </section>}
      <textarea name="notes" placeholder="Order notes (optional)" className="inp" />
      <div className="bg-white border border-ink/10 p-3 text-sm"><b>Payment Method: Cash on Delivery</b><br />Pay with cash when your order arrives.</div>
      {configurationError && <p className="text-red text-sm">{configurationError}</p>}
      {configurationLoading && <p className="text-sm">Loading delivery settings…</p>}
      {configuration && subtotal < minimumOrder && <p className="text-red text-sm">Minimum order is {taka(minimumOrder)}.</p>}
      {err && <p className="text-red text-sm">{err}</p>}
      <button disabled={
        busy || !authReady || !accessToken || configurationLoading || !configuration || !!configurationError ||
        subtotal < minimumOrder || quoteLoading || !quote?.available ||
        !!quoteError
      } className="btn disabled:opacity-50">{busy ? "Placing…" : "Place Order"}</button></form>
  </main>);
}
