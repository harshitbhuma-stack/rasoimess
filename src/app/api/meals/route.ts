import { NextRequest, NextResponse } from "next/server";
import { requireCustomer } from "@/lib/auth";
import {
  customerMealBoard,
  MEAL_DINNER,
  MEAL_LUNCH,
  restoreCustomerMeal,
  skipCustomerMeals,
} from "@/lib/daily-meals";

export async function GET() {
  const auth = await requireCustomer();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const board = await customerMealBoard(auth.customer.id);
  return NextResponse.json(board);
}

export async function POST(req: NextRequest) {
  const auth = await requireCustomer();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (auth.customer.status !== "ACTIVE") {
    return NextResponse.json({ error: "Your account is not active yet." }, { status: 400 });
  }
  const body = await req.json();
  const action = body.action === "restore" ? "restore" : body.action === "skip" ? "skip" : "";
  const meal = body.meal === MEAL_DINNER ? MEAL_DINNER : body.meal === MEAL_LUNCH ? MEAL_LUNCH : body.meal === "Both" ? "Both" : "";
  if (!action || !meal) return NextResponse.json({ error: "Choose a meal and an action." }, { status: 400 });
  if (action === "restore") {
    if (meal === "Both") return NextResponse.json({ error: "Restore lunch and dinner separately." }, { status: 400 });
    const result = await restoreCustomerMeal(auth.customer.id, meal);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, message: result.message });
  }
  const result = await skipCustomerMeals(auth.customer.id, meal);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true, message: result.message });
}
