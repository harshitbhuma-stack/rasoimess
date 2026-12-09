import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { ensureCanonicalPlans } from "@/lib/ensure-plans";
import {
  cleanDishes,
  cleanLines,
  cleanSpecialDays,
  legacyFields,
  type PlanMenuConfig,
} from "@/lib/plan-config";

function slugify(value: string) {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return base || "plan";
}

function readConfig(body: Record<string, unknown>) {
  const lunchEnabled = Boolean(body.lunchEnabled);
  const dinnerEnabled = Boolean(body.dinnerEnabled);
  const flags = {
    lunchEnabled,
    dinnerEnabled,
    lunchVeg: lunchEnabled && Boolean(body.lunchVeg),
    lunchNonVeg: lunchEnabled && Boolean(body.lunchNonVeg),
    dinnerVeg: dinnerEnabled && Boolean(body.dinnerVeg),
    dinnerNonVeg: dinnerEnabled && Boolean(body.dinnerNonVeg),
  };
  const name = String(body.name || "").trim();
  const priceRupees = Number(body.priceRupees);
  const tiffinAllowance = Number(body.tiffinAllowance);
  const packaging = body.packaging === "SILVER_FOIL" ? "SILVER_FOIL" : "NORMAL";
  const menu: PlanMenuConfig = {
    lunch: cleanLines(body.lunch),
    dinner: cleanLines(body.dinner),
    sundaySpecial: String(body.sundaySpecial || "").trim().slice(0, 300),
    specialDays: cleanSpecialDays(body.specialDays),
  };
  const dishes = cleanDishes(body.dishes);
  const description = String(body.description || "").trim().slice(0, 500);
  const sortOrder = Number(body.sortOrder);
  if (name.length < 2) return { error: "Plan name is required." };
  if (!Number.isFinite(priceRupees) || priceRupees <= 0) return { error: "Enter a valid monthly price." };
  if (!Number.isInteger(tiffinAllowance) || tiffinAllowance < 1 || tiffinAllowance > 200) {
    return { error: "Monthly tiffins must be between 1 and 200." };
  }
  if (!lunchEnabled && !dinnerEnabled) return { error: "Enable lunch, dinner, or both." };
  const offered =
    flags.lunchVeg || flags.lunchNonVeg || flags.dinnerVeg || flags.dinnerNonVeg;
  if (!offered) return { error: "Choose veg, non-veg, or both for each enabled meal." };
  if (lunchEnabled && !flags.lunchVeg && !flags.lunchNonVeg) return { error: "Choose a lunch food preference." };
  if (dinnerEnabled && !flags.dinnerVeg && !flags.dinnerNonVeg) return { error: "Choose a dinner food preference." };
  if (lunchEnabled && menu.lunch.length === 0) return { error: "Add at least one lunch menu item." };
  if (dinnerEnabled && menu.dinner.length === 0) return { error: "Add at least one dinner menu item." };
  return {
    flags,
    name,
    priceRupees,
    tiffinAllowance,
    packaging,
    menu,
    dishes,
    description,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 50,
    isActive: body.isActive !== false,
  };
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await ensureCanonicalPlans();
  const plans = await prisma.subscriptionPlan.findMany({
    orderBy: { sortOrder: "asc" },
    include: { nonVegDishes: { orderBy: [{ meal: "asc" }, { sortOrder: "asc" }] } },
  });
  return NextResponse.json({ plans });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = readConfig(await req.json());
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const legacy = legacyFields(parsed.flags);
  let slug = slugify(parsed.name);
  const taken = await prisma.subscriptionPlan.findUnique({ where: { slug } });
  if (taken) slug = `${slug}-${Date.now().toString().slice(-4)}`;

  const plan = await prisma.$transaction(async (tx) => {
    const created = await tx.subscriptionPlan.create({
      data: {
        name: parsed.name,
        slug,
        foodPreference: legacy.foodPreference,
        mealTiming: legacy.mealTiming,
        dietMode: legacy.dietMode,
        tiffinAllowance: parsed.tiffinAllowance,
        pricePaise: Math.round(parsed.priceRupees * 100),
        packaging: parsed.packaging,
        lunchEnabled: parsed.flags.lunchEnabled,
        dinnerEnabled: parsed.flags.dinnerEnabled,
        lunchVeg: parsed.flags.lunchVeg,
        lunchNonVeg: parsed.flags.lunchNonVeg,
        dinnerVeg: parsed.flags.dinnerVeg,
        dinnerNonVeg: parsed.flags.dinnerNonVeg,
        isActive: parsed.isActive,
        description: parsed.description,
        sortOrder: parsed.sortOrder,
        menuConfig: JSON.stringify(parsed.menu),
      },
    });
    if (parsed.dishes.length) {
      await tx.planNonVegDish.createMany({
        data: parsed.dishes.map((dish, index) => ({
          planId: created.id,
          meal: dish.meal,
          dayOfWeek: dish.dayOfWeek,
          name: dish.name,
          quantity: dish.quantity,
          servesAs: dish.servesAs,
          sortOrder: index,
        })),
      });
    }
    return created;
  });

  await writeAudit({ adminId: auth.admin.id, action: "PLAN_CREATE", entity: "SubscriptionPlan", entityId: plan.id });
  return NextResponse.json({ ok: true, plan });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const parsed = readConfig(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (!body.id) return NextResponse.json({ error: "Missing plan." }, { status: 400 });
  const legacy = legacyFields(parsed.flags);

  const plan = await prisma.$transaction(async (tx) => {
    const updated = await tx.subscriptionPlan.update({
      where: { id: String(body.id) },
      data: {
        name: parsed.name,
        foodPreference: legacy.foodPreference,
        mealTiming: legacy.mealTiming,
        dietMode: legacy.dietMode,
        tiffinAllowance: parsed.tiffinAllowance,
        pricePaise: Math.round(parsed.priceRupees * 100),
        packaging: parsed.packaging,
        lunchEnabled: parsed.flags.lunchEnabled,
        dinnerEnabled: parsed.flags.dinnerEnabled,
        lunchVeg: parsed.flags.lunchVeg,
        lunchNonVeg: parsed.flags.lunchNonVeg,
        dinnerVeg: parsed.flags.dinnerVeg,
        dinnerNonVeg: parsed.flags.dinnerNonVeg,
        isActive: parsed.isActive,
        description: parsed.description,
        sortOrder: parsed.sortOrder,
        menuConfig: JSON.stringify(parsed.menu),
      },
    });
    await tx.planNonVegDish.deleteMany({ where: { planId: updated.id } });
    if (parsed.dishes.length) {
      await tx.planNonVegDish.createMany({
        data: parsed.dishes.map((dish, index) => ({
          planId: updated.id,
          meal: dish.meal,
          dayOfWeek: dish.dayOfWeek,
          name: dish.name,
          quantity: dish.quantity,
          servesAs: dish.servesAs,
          sortOrder: index,
        })),
      });
    }
    return updated;
  });

  await writeAudit({ adminId: auth.admin.id, action: "PLAN_UPDATE", entity: "SubscriptionPlan", entityId: plan.id });
  return NextResponse.json({ ok: true, plan });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing plan." }, { status: 400 });
  const inUse = await prisma.subscription.count({ where: { planId: id } });
  if (inUse > 0) {
    return NextResponse.json(
      { error: "This plan has customer subscriptions. Disable it instead of deleting it." },
      { status: 409 },
    );
  }
  await prisma.planChangeRequest.deleteMany({ where: { targetPlanId: id } });
  await prisma.subscriptionPlan.delete({ where: { id } });
  await writeAudit({ adminId: auth.admin.id, action: "PLAN_DELETE", entity: "SubscriptionPlan", entityId: id });
  return NextResponse.json({ ok: true });
}
