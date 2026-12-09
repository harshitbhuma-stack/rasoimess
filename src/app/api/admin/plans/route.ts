import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const plans = await prisma.subscriptionPlan.findMany({ orderBy: { sortOrder: "asc" } });
  return NextResponse.json({ plans });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const plan = await prisma.subscriptionPlan.create({
    data: {
      name: body.name,
      slug: String(body.slug || body.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-"),
      foodPreference: body.foodPreference,
      mealTiming: body.mealTiming,
      tiffinAllowance: Number(body.tiffinAllowance),
      pricePaise: Math.round(Number(body.priceRupees) * 100),
      isActive: body.isActive !== false,
      isSpecial: Boolean(body.isSpecial),
      description: body.description || "",
      sortOrder: Number(body.sortOrder || 99),
    },
  });
  await writeAudit({
    adminId: auth.admin.id,
    action: "PLAN_CREATE",
    entity: "SubscriptionPlan",
    entityId: plan.id,
  });
  return NextResponse.json({ ok: true, plan });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const plan = await prisma.subscriptionPlan.update({
    where: { id: body.id },
    data: {
      name: body.name,
      foodPreference: body.foodPreference,
      mealTiming: body.mealTiming,
      tiffinAllowance: Number(body.tiffinAllowance),
      pricePaise: Math.round(Number(body.priceRupees) * 100),
      isActive: Boolean(body.isActive),
      isSpecial: Boolean(body.isSpecial),
      description: body.description,
      sortOrder: Number(body.sortOrder || 0),
    },
  });
  await writeAudit({
    adminId: auth.admin.id,
    action: "PLAN_UPDATE",
    entity: "SubscriptionPlan",
    entityId: plan.id,
  });
  return NextResponse.json({ ok: true, plan });
}
