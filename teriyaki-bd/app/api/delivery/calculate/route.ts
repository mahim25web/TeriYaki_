import { NextResponse } from "next/server";
import { isValidCoordinates } from "@/lib/delivery-pricing";
import { calculateDeliveryQuote, DeliveryError } from "@/lib/server/delivery";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, code: "INVALID_REQUEST", message: "Request body must be valid JSON." },
      { status: 400 }
    );
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { success: false, code: "INVALID_REQUEST", message: "Delivery details are required." },
      { status: 400 }
    );
  }
  const input = body as Record<string, unknown>;
  if (typeof input.restaurantId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.restaurantId)) {
    return NextResponse.json(
      { success: false, code: "INVALID_RESTAURANT", message: "Select a valid restaurant." },
      { status: 400 }
    );
  }
  const hasLatitude = input.customerLatitude !== undefined && input.customerLatitude !== null;
  const hasLongitude = input.customerLongitude !== undefined && input.customerLongitude !== null;
  if (hasLatitude !== hasLongitude) {
    return NextResponse.json(
      { success: false, code: "INVALID_COORDINATES", message: "Provide both latitude and longitude." },
      { status: 400 }
    );
  }
  let latitude: number | undefined;
  let longitude: number | undefined;
  if (hasLatitude && hasLongitude) {
    if (typeof input.customerLatitude !== "number" || typeof input.customerLongitude !== "number") {
      return NextResponse.json(
        { success: false, code: "INVALID_COORDINATES", message: "Enter valid latitude and longitude." },
        { status: 400 }
      );
    }
    latitude = input.customerLatitude;
    longitude = input.customerLongitude;
    if (!isValidCoordinates(latitude, longitude)) {
      return NextResponse.json(
        { success: false, code: "INVALID_COORDINATES", message: "Enter valid latitude and longitude." },
        { status: 400 }
      );
    }
  }

  try {
    const quote = await calculateDeliveryQuote(input.restaurantId, latitude, longitude);
    return NextResponse.json(quote);
  } catch (error) {
    if (error instanceof DeliveryError) {
      return NextResponse.json({ success: false, code: error.code, message: error.message }, { status: error.status });
    }
    console.error("Delivery quote failed:", error);
    return NextResponse.json(
      { success: false, code: "DELIVERY_CALCULATION_FAILED", message: "Could not calculate delivery. Please try again." },
      { status: 503 }
    );
  }
}
