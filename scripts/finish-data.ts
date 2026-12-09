import { prisma } from "../src/lib/prisma";
import { getSettings, saveSettings } from "../src/lib/settings";

const LEGACY = [
  "standard-nonveg-two",
  "deluxe-nonveg-two",
  "royal-vip-nonveg-two",
  "basic-veg-one",
  "standard-veg-one",
  "standard-nonveg-one",
];

async function main() {
  const beforeCustomers = await prisma.customer.count();
  const beforeSubs = await prisma.subscription.count();
  const settings = await getSettings();
  await saveSettings(settings);

  const legacy = await prisma.subscriptionPlan.findMany({
    where: { slug: { in: LEGACY } },
    include: { _count: { select: { subscriptions: true } } },
  });
  const blocked = legacy.filter((plan) => plan._count.subscriptions > 0).map((plan) => plan.slug);
  if (blocked.length) {
    throw new Error(`Refusing to hide plans that still have subscriptions: ${blocked.join(", ")}`);
  }
  const hidden = await prisma.subscriptionPlan.updateMany({
    where: { slug: { in: LEGACY }, isActive: true },
    data: { isActive: false },
  });

  const active = await prisma.subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    select: { name: true, pricePaise: true, slug: true },
  });
  const stored = await prisma.websiteSettings.findUnique({ where: { id: "default" } });
  const parsed = stored ? JSON.parse(stored.data) : {};
  console.log(
    JSON.stringify(
      {
        beforeCustomers,
        afterCustomers: await prisma.customer.count(),
        beforeSubs,
        afterSubs: await prisma.subscription.count(),
        hidden: hidden.count,
        active,
        windows: parsed.booking,
        demoPricePaise: parsed.demo?.pricePaise,
      },
      null,
      2,
    ),
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
