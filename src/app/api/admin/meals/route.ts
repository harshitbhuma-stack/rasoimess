import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { adminMealReport, adminRemoveMeal, adminUpsertMeal } from "@/lib/daily-meals";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const report = await adminMealReport({
    date: url.searchParams.get("date") || undefined,
    month: url.searchParams.get("month") || undefined,
    customerId: url.searchParams.get("customerId") || undefined,
    q: url.searchParams.get("q") || undefined,
  });
  return NextResponse.json(report);
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const result = await adminUpsertMeal({ ...body, adminId: auth.admin.id });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true, record: result.record });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") || "";
  const result = await adminRemoveMeal(id, auth.admin.id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
