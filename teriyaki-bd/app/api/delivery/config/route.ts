import { NextResponse } from "next/server";
import { getDeliveryConfiguration, DeliveryError } from "@/lib/server/delivery";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const configuration = await getDeliveryConfiguration();
    return NextResponse.json({
      success: true,
      restaurant: {
        id: configuration.restaurant.id,
        name: configuration.restaurant.name,
        address: configuration.restaurant.address,
        phone: configuration.restaurant.phone,
      },
      settings: configuration.settings,
      flatDeliveryFee: configuration.flatDeliveryFee,
      minimumOrder: configuration.minimumOrder,
    });
  } catch (error) {
    if (error instanceof DeliveryError) {
      return NextResponse.json({ success: false, code: error.code, message: error.message }, { status: error.status });
    }
    console.error("Could not load delivery configuration:", error);
    return NextResponse.json(
      { success: false, code: "DELIVERY_CONFIGURATION_UNAVAILABLE", message: "Delivery settings are unavailable. Please try again shortly." },
      { status: 503 }
    );
  }
}
