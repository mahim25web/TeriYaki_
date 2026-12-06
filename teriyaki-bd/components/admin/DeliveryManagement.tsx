"use client";
import { useEffect, useState } from "react";
import { calculateDeliveryFee } from "@/lib/delivery-pricing";
import { supabase, taka } from "@/lib/supabase";

type Settings = {
  id: number;
  price_per_km: number;
  minimum_fee: number;
  maximum_distance_km: number;
  is_active: boolean;
};
type Restaurant = {
  id: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
};

export default function DeliveryManagement() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [coordinates, setCoordinates] = useState<Record<string, { latitude: string; longitude: string }>>({});
  const [sampleDistance, setSampleDistance] = useState("5");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.from("delivery_settings").select("*").eq("id", 1).single(),
      supabase.from("restaurants").select("id,name,address,latitude,longitude").order("created_at"),
    ]).then(([settingsResult, restaurantsResult]) => {
      if (!active) return;
      const errors = [
        settingsResult.error && `Delivery settings: ${settingsResult.error.message}`,
        restaurantsResult.error && `Restaurants: ${restaurantsResult.error.message}`,
      ].filter(Boolean);
      if (errors.length) setMessage(errors.join(" · "));
      if (settingsResult.data) setSettings(settingsResult.data);
      if (restaurantsResult.data) {
        setRestaurants(restaurantsResult.data);
        setCoordinates(Object.fromEntries(restaurantsResult.data.map(restaurant => [
          restaurant.id,
          {
            latitude: restaurant.latitude === null ? "" : String(restaurant.latitude),
            longitude: restaurant.longitude === null ? "" : String(restaurant.longitude),
          },
        ])));
      }
    }).catch(error => {
      if (active) setMessage(error instanceof Error ? error.message : "Could not load delivery settings.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function saveSettings() {
    if (!settings) return;
    if (settings.is_active && restaurants.some(restaurant => restaurant.latitude === null || restaurant.longitude === null)) {
      setMessage("Save valid coordinates for every restaurant before enabling distance-based delivery.");
      return;
    }
    setSaving(true);
    setMessage("");
    const { error } = await supabase.from("delivery_settings").update({
      price_per_km: Number(settings.price_per_km),
      minimum_fee: Number(settings.minimum_fee),
      maximum_distance_km: Number(settings.maximum_distance_km),
      is_active: settings.is_active,
    }).eq("id", settings.id);
    setSaving(false);
    setMessage(error ? `Could not save delivery settings: ${error.message}` : "Delivery pricing saved.");
  }

  async function saveCoordinates(restaurant: Restaurant) {
    const values = coordinates[restaurant.id];
    if (!values) return;
    const latitude = values.latitude.trim() ? Number(values.latitude) : null;
    const longitude = values.longitude.trim() ? Number(values.longitude) : null;
    if (
      (latitude === null) !== (longitude === null) ||
      (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
      (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180))
    ) {
      setMessage("Enter both valid coordinates, or clear both fields.");
      return;
    }
    setSaving(true);
    setMessage("");
    const { error } = await supabase.from("restaurants").update({ latitude, longitude }).eq("id", restaurant.id);
    setSaving(false);
    if (error) {
      setMessage(`Could not save restaurant coordinates: ${error.message}`);
      return;
    }
    setRestaurants(current => current.map(item => item.id === restaurant.id ? { ...item, latitude, longitude } : item));
    setMessage(`${restaurant.name} coordinates saved.`);
  }

  const testKm = Number(sampleDistance);
  const validPricing = settings &&
    Number.isFinite(Number(settings.price_per_km)) && Number(settings.price_per_km) >= 0 &&
    Number.isFinite(Number(settings.minimum_fee)) && Number(settings.minimum_fee) >= 0 &&
    Number.isFinite(Number(settings.maximum_distance_km)) && Number(settings.maximum_distance_km) > 0;
  let testFee: number | null = null;
  let testFeeError = false;
  if (validPricing && Number.isFinite(testKm) && testKm >= 0) {
    try {
      testFee = calculateDeliveryFee(testKm, {
        pricePerKm: Number(settings.price_per_km),
        minimumFee: Number(settings.minimum_fee),
        maximumDistanceKm: Number(settings.maximum_distance_km),
      });
    } catch {
      testFeeError = true;
    }
  }

  if (loading) return <p className="py-6">Loading delivery settings…</p>;
  if (!settings) return <p className="py-6 text-red">{message || "Delivery settings are unavailable."}</p>;

  return <section className="max-w-3xl space-y-6">
    <div className="bg-white border border-ink/10 p-4 space-y-3">
      <h2 className="font-serif text-2xl">Delivery Management</h2>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={settings.is_active} onChange={event => setSettings({ ...settings, is_active: event.target.checked })} />
        Enable distance-based delivery fees
      </label>
      <div className="grid sm:grid-cols-3 gap-3">
        <label className="text-sm">Price per KM (৳)
          <input className="inp" type="number" min="0" step="0.01" value={settings.price_per_km}
            onChange={event => setSettings({ ...settings, price_per_km: Number(event.target.value) })} />
        </label>
        <label className="text-sm">Minimum fee (৳)
          <input className="inp" type="number" min="0" step="0.01" value={settings.minimum_fee}
            onChange={event => setSettings({ ...settings, minimum_fee: Number(event.target.value) })} />
        </label>
        <label className="text-sm">Maximum distance (KM)
          <input className="inp" type="number" min="0.1" step="0.1" value={settings.maximum_distance_km}
            onChange={event => setSettings({ ...settings, maximum_distance_km: Number(event.target.value) })} />
        </label>
      </div>
      <button className="btn disabled:opacity-50" onClick={saveSettings} disabled={saving}>
        {saving ? "Saving…" : "Save delivery pricing"}
      </button>
    </div>

    <div className="bg-white border border-ink/10 p-4 space-y-3">
      <h3 className="font-serif text-xl">Restaurant locations</h3>
      {restaurants.map(restaurant => {
        const values = coordinates[restaurant.id] || { latitude: "", longitude: "" };
        return <div key={restaurant.id} className="border-t border-ink/10 pt-3 space-y-2">
          <div><b>{restaurant.name}</b><p className="text-sm text-olive">{restaurant.address}</p></div>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-sm">Latitude
              <input className="inp" type="number" min="-90" max="90" step="any" value={values.latitude}
                onChange={event => setCoordinates(current => ({ ...current, [restaurant.id]: { ...values, latitude: event.target.value } }))} />
            </label>
            <label className="text-sm">Longitude
              <input className="inp" type="number" min="-180" max="180" step="any" value={values.longitude}
                onChange={event => setCoordinates(current => ({ ...current, [restaurant.id]: { ...values, longitude: event.target.value } }))} />
            </label>
          </div>
          <button className="underline disabled:opacity-50" onClick={() => saveCoordinates(restaurant)} disabled={saving}>
            Save restaurant coordinates
          </button>
        </div>;
      })}
    </div>

    <div className="bg-white border border-ink/10 p-4 space-y-3">
      <h3 className="font-serif text-xl">Test delivery fee</h3>
      <label className="text-sm">Sample road distance (KM)
        <input className="inp max-w-xs" type="number" min="0" step="0.01" value={sampleDistance}
          onChange={event => setSampleDistance(event.target.value)} />
      </label>
      <p className="text-sm">
        {!validPricing
          ? "Enter valid pricing settings before testing."
          : testFeeError
          ? "Pricing values exceed the supported calculation range."
          : testFee === null
          ? "This distance is outside the configured delivery range."
          : `Estimated fee: ${taka(testFee)}`}
      </p>
    </div>
    {message && <p className="text-sm text-red">{message}</p>}
  </section>;
}
