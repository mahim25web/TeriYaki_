import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";

export const dynamic = "force-dynamic";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const orderStatuses = ["Pending", "Confirmed", "Preparing", "Ready", "Out for Delivery", "Delivered", "Cancelled"];

export async function PATCH(request: Request) {
  const accessToken = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return NextResponse.json({ success: false, message: "Sign in to update order status." }, { status: 401 });
  }

  let supabase;
  try {
    supabase = createSupabaseAdminClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !user) {
      return NextResponse.json({ success: false, message: "Your session is invalid or has expired. Sign in again." }, { status: 401 });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) {
      console.error("Could not verify order-status administrator:", profileError.message);
      return NextResponse.json({ success: false, message: "Could not verify administrator permissions." }, { status: 503 });
    }
    if (!profile || !["admin", "staff"].includes(profile.role)) {
      return NextResponse.json({ success: false, message: "You do not have permission to update order status." }, { status: 403 });
    }
  } catch (error) {
    console.error("Order-status authentication failed:", error);
    return NextResponse.json({ success: false, message: "Could not verify administrator permissions." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, message: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ success: false, message: "Order status details are required." }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  if (typeof input.orderId !== "string" || !uuidPattern.test(input.orderId)) {
    return NextResponse.json({ success: false, message: "Select a valid order." }, { status: 400 });
  }
  if (typeof input.status !== "string" || !orderStatuses.includes(input.status)) {
    return NextResponse.json({ success: false, message: "Select a valid order status." }, { status: 400 });
  }

  try {
    const { data, error } = await supabase
      .from("orders")
      .update({ order_status: input.status })
      .eq("id", input.orderId)
      .select("id, order_status")
      .maybeSingle();
    if (error) {
      console.error("Could not update order status:", error.message);
      return NextResponse.json({ success: false, message: "Could not save the order status. Please try again." }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ success: false, message: "Order not found; no status was changed." }, { status: 404 });
    }
    return NextResponse.json({ success: true, order: data });
  } catch (error) {
    console.error("Order-status update failed:", error);
    return NextResponse.json({ success: false, message: "Could not save the order status. Please try again." }, { status: 503 });
  }
}
