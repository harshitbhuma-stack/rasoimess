import { prisma } from "../src/lib/prisma";
import { parseMenuConfig } from "../src/lib/plan-config";

async function main() {
  const plans = await prisma.subscriptionPlan.findMany({
    where: { slug: { in: ["basic-veg-two", "standard-veg-two", "deluxe-veg-two", "royal-premium-veg-two"] } },
    orderBy: { sortOrder: "asc" },
  });
  for (const plan of plans) {
    const menu = parseMenuConfig(plan.menuConfig);
    console.log(plan.name, plan.pricePaise, plan.packaging, plan.dietMode);
    console.log(" L", menu.lunch.map((i) => `${i.category}:${i.name}x${i.quantity}`).join(" | "));
    console.log(" D", menu.dinner.map((i) => `${i.category}:${i.name}x${i.quantity}`).join(" | "));
    console.log(" S", menu.specialDays.map((d) => `${d.day}:${d.meal}:${d.enabled}`).join(", "), menu.sundaySpecial);
  }
}

main().finally(() => prisma.$disconnect());
