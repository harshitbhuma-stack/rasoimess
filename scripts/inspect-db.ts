import { prisma } from "../src/lib/prisma";

async function main() {
  const tables = await prisma.$queryRawUnsafe<Array<{ TABLE_NAME: string }>>(
    `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('demo_bookings','plan_nonveg_dishes','subscription_plans','customers','daily_bookings')`,
  );
  const cols = await prisma.$queryRawUnsafe<Array<{ COLUMN_NAME: string }>>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subscription_plans' ORDER BY ORDINAL_POSITION`,
  );
  const bookingCols = await prisma.$queryRawUnsafe<Array<{ COLUMN_NAME: string }>>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'daily_bookings' AND COLUMN_NAME = 'deliverySlot'`,
  );
  let plans: unknown = [];
  let customers = 0;
  try {
    plans = await prisma.subscriptionPlan.findMany({
      select: {
        name: true,
        slug: true,
        pricePaise: true,
        tiffinAllowance: true,
        isActive: true,
        dietMode: true,
        menuConfig: true,
      },
    });
    customers = await prisma.customer.count();
  } catch (error) {
    plans = { error: error instanceof Error ? error.message : String(error) };
  }
  const summarized = Array.isArray(plans)
    ? plans.map((plan) => ({
        ...plan,
        menuConfig: plan.menuConfig ? `set:${String(plan.menuConfig).length}` : null,
      }))
    : plans;
  console.log(JSON.stringify({ tables, planColumns: cols.map((c) => c.COLUMN_NAME), bookingCols, customers, plans: summarized }, null, 2));
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
