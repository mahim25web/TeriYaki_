import { NextResponse } from "next/server";
import { calculateDeliveryQuoteForConfiguration, DeliveryError, getDeliveryConfiguration } from "@/lib/server/delivery";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { isValidCoordinates } from "@/lib/delivery-pricing";

export const dynamic = "force-dynamic";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const phonePattern = /^(\+?88)?01[3-9][0-9]{8}$/;

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return NextResponse.json(
      { success: false, code: "AUTH_REQUIRED", message: "Sign in with a verified account before placing an order." },
      { status: 401 }
    );
  }

  let supabase;
  let customerId: string;
  try {
    supabase = createSupabaseAdminClient();
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    if (error || !user) {
      return NextResponse.json(
        { success: false, code: "AUTH_REQUIRED", message: "Your session is invalid or has expired. Please sign in again." },
        { status: 401 }
      );
    }
    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { success: false, code: "EMAIL_NOT_VERIFIED", message: "Verify your email before placing an order." },
        { status: 403 }
      );
    }
    customerId = user.id;
  } catch (error) {
    console.error("Could not verify order customer:", error);
    return NextResponse.json(
      { success: false, code: "AUTH_UNAVAILABLE", message: "Sign-in verification is temporarily unavailable. Please try again." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, message: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ success: false, message: "Order details are required." }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const address = typeof input.address === "string" ? input.address.trim() : "";
  const area = typeof input.area === "string" ? input.area.trim() : "";
  const notes = typeof input.notes === "string" ? input.notes.trim() : "";
  if (
    typeof input.name !== "string" || typeof input.phone !== "string" ||
    typeof input.address !== "string" || typeof input.area !== "string" ||
    (input.notes !== undefined && input.notes !== null && typeof input.notes !== "string") ||
    name.length < 2 || name.length > 100 || !phonePattern.test(phone) ||
    address.length < 5 || address.length > 400 || !area || notes.length > 1000
  ) {
    return NextResponse.json({ success: false, message: "Check the name, phone, address, area, and order notes." }, { status: 400 });
  }
  if (typeof input.restaurantId !== "string" || !uuidPattern.test(input.restaurantId)) {
    return NextResponse.json({ success: false, message: "Select a valid restaurant." }, { status: 400 });
  }
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 100) {
    return NextResponse.json({ success: false, message: "Your cart is empty or contains too many items." }, { status: 400 });
  }
  const itemIds = new Set<string>();
  const items: Array<{ id: string; qty: number }> = [];
  for (const rawItem of input.items) {
    if (!rawItem || typeof rawItem !== "object") {
      return NextResponse.json({ success: false, message: "The cart contains an invalid item." }, { status: 400 });
    }
    const item = rawItem as Record<string, unknown>;
    if (typeof item.id !== "string" || !uuidPattern.test(item.id) || !Number.isInteger(item.qty) || Number(item.qty) < 1 || Number(item.qty) > 50 || itemIds.has(item.id)) {
      return NextResponse.json({ success: false, message: "The cart contains an invalid or duplicate item." }, { status: 400 });
    }
    itemIds.add(item.id);
    items.push({ id: item.id, qty: Number(item.qty) });
  }

  if (
    (input.customerLatitude !== undefined && input.customerLatitude !== null && typeof input.customerLatitude !== "number") ||
    (input.customerLongitude !== undefined && input.customerLongitude !== null && typeof input.customerLongitude !== "number")
  ) {
    return NextResponse.json({ success: false, message: "Enter valid delivery coordinates." }, { status: 400 });
  }
  const latitude: number | undefined = typeof input.customerLatitude === "number" ? input.customerLatitude : undefined;
  const longitude: number | undefined = typeof input.customerLongitude === "number" ? input.customerLongitude : undefined;
  if (
    (latitude === undefined) !== (longitude === undefined) ||
    (latitude !== undefined && longitude !== undefined && !isValidCoordinates(latitude, longitude))
  ) {
    return NextResponse.json({ success: false, message: "Enter valid delivery coordinates." }, { status: 400 });
  }

  try {
    const configuration = await getDeliveryConfiguration(input.restaurantId);
    const quote = await calculateDeliveryQuoteForConfiguration(configuration, latitude, longitude);
    if (!quote.available) {
      return NextResponse.json(
        { success: false, code: quote.reason, message: quote.message, distanceKm: quote.distanceKm },
        { status: 422 }
      );
    }
    const { data, error } = await supabase.rpc("place_order_for_customer", {
      p_customer_id: customerId,
      p_restaurant_id: input.restaurantId,
      p_name: name,
      p_phone: phone,
      p_address: address,
      p_area: area,
      p_notes: notes,
      p_items: items,
      p_delivery_latitude: quote.distanceBased ? latitude : null,
      p_delivery_longitude: quote.distanceBased ? longitude : null,
      p_delivery_distance_km: quote.distanceKm,
      p_delivery_fee: quote.deliveryFee,
    });
    if (error) {
      console.error("Order RPC failed:", error.code, error.message);
      if (error.message.includes("Minimum order amount")) {
        return NextResponse.json({ success: false, message: "Minimum order amount not met." }, { status: 400 });
      }
      if (error.message.includes("outside the delivery range")) {
        return NextResponse.json({ success: false, code: "OUT_OF_DELIVERY_RANGE", message: "Sorry, this restaurant does not deliver to your location." }, { status: 422 });
      }
      if (error.message.includes("Delivery fee changed")) {
        return NextResponse.json({ success: false, message: "Delivery pricing changed. Please recalculate and try again." }, { status: 409 });
      }
      return NextResponse.json({ success: false, message: "Could not place your order. Please try again." }, { status: 500 });
    }
    if (!data || typeof data !== "object" || typeof data.orderNumber !== "string") {
      console.error("Order RPC returned an invalid success response.");
      return NextResponse.json({ success: false, message: "Could not confirm your order. Please contact the restaurant before retrying." }, { status: 502 });
    }
    return NextResponse.json({ success: true, ...data, restaurantName: configuration.restaurant.name });
  } catch (error) {
    if (error instanceof DeliveryError) {
      return NextResponse.json({ success: false, code: error.code, message: error.message }, { status: error.status });
    }
    console.error("Order placement failed:", error);
    return NextResponse.json(
      { success: false, message: "Could not place your order. Please try again." },
      { status: 503 }
    );
  }
}
