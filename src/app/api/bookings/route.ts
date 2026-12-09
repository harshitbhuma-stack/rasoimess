import { NextRequest, NextResponse } from "next/server";
import { requireCustomer } from "@/lib/auth";
import { deadlineFor, isDeadlinePassed, setDailyBooking, type Meal } from "@/lib/booking";
import { istDateKey } from "@/lib/ist";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireCustomer();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const dateKey = istDateKey();
  const bookings = await prisma.dailyBooking.findMany({
    where: { customerId: auth.customer.id },
    orderBy: [{ serviceDate: "desc" }, { meal: "asc" }],
    take: 60,
  });
  const today = bookings.filter((b) => b.serviceDate === dateKey);
  return NextResponse.json({
    dateKey,
    morningClosed: await isDeadlinePassed("MORNING", dateKey),
    eveningClosed: await isDeadlinePassed("EVENING", dateKey),
    morningDeadline: (await deadlineFor("MORNING", dateKey)).toISOString(),
    eveningDeadline: (await deadlineFor("EVENING", dateKey)).toISOString(),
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
