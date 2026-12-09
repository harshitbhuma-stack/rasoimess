import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureCanonicalPlans } from "@/lib/ensure-plans";
import { parseMenuConfig } from "@/lib/plan-config";

export async function GET() {
  await ensureCanonicalPlans();
  const plans = await prisma.subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: { nonVegDishes: { orderBy: [{ meal: "asc" }, { sortOrder: "asc" }] } },
  });
  return NextResponse.json({
    plans: plans.map((plan) => ({
      ...plan,
      menu: parseMenuConfig(plan.menuConfig),
    })),
  });
}
