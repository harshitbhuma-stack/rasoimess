import { NextRequest, NextResponse } from "next/server";
import { requireCustomer } from "@/lib/auth";
import { setDailyBooking, type Meal } from "@/lib/booking";
import { istDateKey } from "@/lib/ist";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { bookingWindowStatus } from "@/lib/windows";

export async function GET() {
  const auth = await requireCustomer();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const dateKey = istDateKey();
  const settings = await getSettings();
  const lunch = bookingWindowStatus("MORNING", settings.booking);
  const dinner = bookingWindowStatus("EVENING", settings.booking);
  const bookings = await prisma.dailyBooking.findMany({
    where: { customerId: auth.customer.id },
    orderBy: [{ serviceDate: "desc" }, { meal: "asc" }],
    take: 60,
  });
  const today = bookings.filter((b) => b.serviceDate === dateKey);
  return NextResponse.json({
    dateKey,
    morningClosed: !lunch.open,
    eveningClosed: !dinner.open,
    lunch,
    dinner,
    today,
    history: bookings,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireCustomer();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const meal = body.meal as Meal;
  if (meal !== "MORNING" && meal !== "EVENING") {
    return NextResponse.json({ error: "Invalid meal" }, { status: 400 });
  }
  const result = await setDailyBooking({
    customerId: auth.customer.id,
    meal,
    wantsTiffin: Boolean(body.wantsTiffin),
    deliverySlot: body.deliverySlot,
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error, code: "code" in result ? result.code : undefined }, { status: 400 });
  }
  return NextResponse.json({
    ok: true,
    booking: result.booking,
    message: body.wantsTiffin
      ? "Tiffin confirmed. One meal has been counted from your allowance."
      : "Marked as not needed. No tiffin deducted.",
  });
}
