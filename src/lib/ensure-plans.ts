import { prisma } from "./prisma";
import { CANONICAL_PLANS, legacyFields } from "./plan-config";

/** Creates the four monthly plans when missing. Never overwrites a stored price. */
export async function ensureCanonicalPlans() {
  for (const plan of CANONICAL_PLANS) {
    const existing = await prisma.subscriptionPlan.findUnique({ where: { slug: plan.slug } });
    const legacy = legacyFields(plan);
    if (!existing) {
      await prisma.subscriptionPlan.create({
        data: {
          name: plan.name,
          slug: plan.slug,
          foodPreference: legacy.foodPreference,
          mealTiming: legacy.mealTiming,
          dietMode: legacy.dietMode,
          tiffinAllowance: plan.tiffinAllowance,
          pricePaise: plan.pricePaise,
          packaging: plan.packaging,
          lunchEnabled: plan.lunchEnabled,
          dinnerEnabled: plan.dinnerEnabled,
          lunchVeg: plan.lunchVeg,
          lunchNonVeg: plan.lunchNonVeg,
          dinnerVeg: plan.dinnerVeg,
          dinnerNonVeg: plan.dinnerNonVeg,
          description: plan.description,
          sortOrder: plan.sortOrder,
          isActive: true,
          menuConfig: JSON.stringify(plan.menu),
        },
      });
      continue;
    }

    const data: {
      name?: string;
      menuConfig?: string;
      packaging?: string;
      description?: string;
      dietMode?: string;
      foodPreference?: string;
      lunchEnabled?: boolean;
      dinnerEnabled?: boolean;
      lunchVeg?: boolean;
      lunchNonVeg?: boolean;
      dinnerVeg?: boolean;
      dinnerNonVeg?: boolean;
    } = {};

    if (plan.legacyNames.includes(existing.name) && existing.name !== plan.name) {
      data.name = plan.name;
    }

    if (!existing.menuConfig) {
      data.menuConfig = JSON.stringify(plan.menu);
      data.packaging = plan.packaging;
      data.description = plan.description;
      data.dietMode = legacy.dietMode;
      data.foodPreference = legacy.foodPreference;
      data.lunchEnabled = plan.lunchEnabled;
      data.dinnerEnabled = plan.dinnerEnabled;
      data.lunchVeg = plan.lunchVeg;
      data.lunchNonVeg = plan.lunchNonVeg;
      data.dinnerVeg = plan.dinnerVeg;
      data.dinnerNonVeg = plan.dinnerNonVeg;
    }

    if (Object.keys(data).length) {
      await prisma.subscriptionPlan.update({ where: { id: existing.id }, data });
    }
  }
}
