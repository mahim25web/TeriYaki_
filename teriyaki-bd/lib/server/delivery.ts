import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { calculateDeliveryFee, isValidCoordinates } from "@/lib/delivery-pricing";
import { requestOsrmRoute, RoutingError } from "@/lib/osrm-routing";

const routeCache = new Map<string, { expiresAt: number; result: Promise<RouteResult> }>();
const ROUTE_CACHE_TTL_MS = 5 * 60 * 1000;
const OSRM_BASE_URL = process.env.OSRM_BASE_URL || "https://router.project-osrm.org";

export class DeliveryError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "DeliveryError";
  }
}

type RouteResult = { distanceMeters: number; durationSeconds: number };
export type DeliveryConfiguration = {
  restaurant: {
    id: string;
    name: string;
    address: string;
    phone: string;
    latitude: number | null;
    longitude: number | null;
  };
  settings: {
    pricePerKm: number;
    minimumFee: number;
    maximumDistanceKm: number;
    isActive: boolean;
  };
  flatDeliveryFee: number;
  minimumOrder: number;
};
export type DeliveryQuote = {
  success: true;
  available: boolean;
  reason?: "OUT_OF_DELIVERY_RANGE";
  message?: string;
  distanceKm: number | null;
  deliveryFee: number;
  currency: "BDT";
  estimatedDuration: number | null;
  distanceBased: boolean;
};

function configError(): DeliveryError {
  return new DeliveryError(
    "DELIVERY_CONFIGURATION_UNAVAILABLE",
    503,
    "Delivery settings are unavailable. Please try again shortly."
  );
}

export async function getDeliveryConfiguration(restaurantId?: string): Promise<DeliveryConfiguration> {
  let supabase;
  try {
    supabase = createSupabaseAdminClient();
  } catch (error) {
    console.error("Delivery service configuration error:", error);
    throw configError();
  }

  const restaurantQuery = supabase
    .from("restaurants")
    .select("id,name,address,phone,latitude,longitude")
    .order("created_at", { ascending: true });
  const selectedRestaurantQuery = restaurantId
    ? restaurantQuery.eq("id", restaurantId).maybeSingle()
    : restaurantQuery.limit(1).maybeSingle();
  const [restaurantResult, settingsResult, legacySettingsResult] = await Promise.all([
    selectedRestaurantQuery,
    supabase.from("delivery_settings").select("price_per_km,minimum_fee,maximum_distance_km,is_active").eq("id", 1).maybeSingle(),
    supabase.from("restaurant_settings").select("delivery_charge,min_order").eq("id", 1).maybeSingle(),
  ]);
  if (restaurantResult.error || settingsResult.error || legacySettingsResult.error) {
    console.error("Failed to load delivery configuration:", {
      restaurant: restaurantResult.error?.message,
      deliverySettings: settingsResult.error?.message,
      restaurantSettings: legacySettingsResult.error?.message,
    });
    throw configError();
  }
  const restaurant = restaurantResult.data;
  if (!restaurant) {
    throw new DeliveryError("RESTAURANT_NOT_FOUND", 404, "The selected restaurant is unavailable.");
  }
  if (!settingsResult.data || !legacySettingsResult.data) {
    throw configError();
  }

  return {
    restaurant: {
      ...restaurant,
      latitude: restaurant.latitude === null ? null : Number(restaurant.latitude),
      longitude: restaurant.longitude === null ? null : Number(restaurant.longitude),
    },
    settings: {
      pricePerKm: Number(settingsResult.data.price_per_km),
      minimumFee: Number(settingsResult.data.minimum_fee),
      maximumDistanceKm: Number(settingsResult.data.maximum_distance_km),
      isActive: settingsResult.data.is_active,
    },
    flatDeliveryFee: Number(legacySettingsResult.data.delivery_charge),
    minimumOrder: Number(legacySettingsResult.data.min_order),
  };
}

async function getRoadRoute(origin: { latitude: number; longitude: number }, destination: { latitude: number; longitude: number }): Promise<RouteResult> {
  const key = [origin, destination]
    .map(point => `${point.longitude.toFixed(6)},${point.latitude.toFixed(6)}`)
    .join(";");
  const cached = routeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.result;

  const result = requestOsrmRoute(origin, destination, OSRM_BASE_URL)
    .catch(error => {
      if (error instanceof RoutingError) throw new DeliveryError(error.code, error.status, error.message);
      console.error("OSRM request failed:", error);
      throw new DeliveryError("OSRM_UNAVAILABLE", 503, "Route service is temporarily unavailable. Please try again.");
    })

  if (routeCache.size >= 200) {
    const oldestKey = routeCache.keys().next().value;
    if (oldestKey) routeCache.delete(oldestKey);
  }
  routeCache.set(key, { expiresAt: Date.now() + ROUTE_CACHE_TTL_MS, result });
  try {
    return await result;
  } catch (error) {
    routeCache.delete(key);
    throw error;
  }
}

export async function calculateDeliveryQuoteForConfiguration(
  configuration: DeliveryConfiguration,
  customerLatitude?: number,
  customerLongitude?: number
): Promise<DeliveryQuote> {
  const { restaurant, settings } = configuration;
  if (!settings.isActive) {
    return {
      success: true,
      available: true,
      distanceKm: null,
      deliveryFee: configuration.flatDeliveryFee,
      currency: "BDT",
      estimatedDuration: null,
      distanceBased: false,
    };
  }

  if (
    customerLatitude === undefined || customerLongitude === undefined ||
    !isValidCoordinates(customerLatitude, customerLongitude)
  ) {
    throw new DeliveryError("INVALID_COORDINATES", 400, "Enter valid delivery coordinates.");
  }
  if (
    restaurant.latitude === null || restaurant.longitude === null ||
    !isValidCoordinates(restaurant.latitude, restaurant.longitude)
  ) {
    throw new DeliveryError(
      "RESTAURANT_COORDINATES_MISSING",
      503,
      "Delivery location is not configured for this restaurant yet."
    );
  }

  const route = await getRoadRoute(
    { latitude: restaurant.latitude, longitude: restaurant.longitude },
    { latitude: customerLatitude, longitude: customerLongitude }
  );
  const distanceKm = Math.round((route.distanceMeters / 1000) * 1000000) / 1000000;
  const deliveryFee = calculateDeliveryFee(distanceKm, settings);
  if (deliveryFee === null) {
    return {
      success: true,
      available: false,
      reason: "OUT_OF_DELIVERY_RANGE",
      message: "Sorry, this restaurant does not deliver to your location.",
      distanceKm,
      deliveryFee: 0,
      currency: "BDT",
      estimatedDuration: route.durationSeconds,
      distanceBased: true,
    };
  }

  return {
    success: true,
    available: true,
    distanceKm,
    deliveryFee,
    currency: "BDT",
    estimatedDuration: route.durationSeconds,
    distanceBased: true,
  };
}

export async function calculateDeliveryQuote(
  restaurantId: string,
  customerLatitude?: number,
  customerLongitude?: number
): Promise<DeliveryQuote> {
  const configuration = await getDeliveryConfiguration(restaurantId);
  return calculateDeliveryQuoteForConfiguration(configuration, customerLatitude, customerLongitude);
}
