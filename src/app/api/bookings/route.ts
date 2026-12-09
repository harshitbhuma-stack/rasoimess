import { NextRequest, NextResponse } from "next/server";
import { requireCustomer } from "@/lib/auth";
import { type Meal } from "@/lib/booking";
import { MEAL_DINNER, MEAL_LUNCH, restoreCustomerMeal, skipCustomerMeals } from "@/lib/daily-meals";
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
  const service = meal === "EVENING" ? MEAL_DINNER : MEAL_LUNCH;
  const result = body.wantsTiffin
    ? await restoreCustomerMeal(auth.customer.id, service)
    : await skipCustomerMeals(auth.customer.id, service);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true, message: result.message });
}
