import { adminMealReport, runDailyMealCycle } from "../src/lib/daily-meals";
import { prisma } from "../src/lib/prisma";

async function main() {
  const broken = await prisma.subscription.findMany({
    where: { status: { in: ["ACTIVE", "PENDING"] } },
  });
  for (const sub of broken) {
    if (sub.endDate < sub.startDate) {
      const end = new Date(sub.startDate);
      end.setUTCDate(end.getUTCDate() + 30);
      await prisma.subscription.update({ where: { id: sub.id }, data: { endDate: end } });
    }
  }

  await runDailyMealCycle();
  const report = await adminMealReport({});
  console.log(
    JSON.stringify(
      {
        counts: report.counts,
        rowCount: report.rows.length,
        monthlyCustomers: report.monthly.length,
        sample: report.rows.slice(0, 8).map((x) => ({
          name: x.customer.fullName,
          meal: x.mealType,
          food: x.foodType,
          status: x.status,
          counted: Boolean(x.countedAt),
        })),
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
