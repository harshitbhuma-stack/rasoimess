import { prisma } from "../src/lib/prisma";
import {
  ensureDailyMeals,
  finalizeDueMeals,
  restoreCustomerMeal,
  skipCustomerMeals,
} from "../src/lib/daily-meals";
import { addDaysKey, istDateKey } from "../src/lib/ist";

const phones = ["9000000101", "9000000102", "9000000103", "9000000104", "9000000105"];

function atIst(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return new Date(2026, 11, 9, h || 0, m || 0, 0);
}

async function cleanup() {
  const customers = await prisma.customer.findMany({ where: { phone: { in: phones } }, select: { id: true } });
  const ids = customers.map((row) => row.id);
  if (!ids.length) return;
  await prisma.dailyMealRecord.deleteMany({ where: { customerId: { in: ids } } });
  await prisma.tiffinTransaction.deleteMany({ where: { customerId: { in: ids } } });
  await prisma.dailyBooking.deleteMany({ where: { customerId: { in: ids } } });
  await prisma.subscription.deleteMany({ where: { customerId: { in: ids } } });
  await prisma.customer.deleteMany({ where: { id: { in: ids } } });
}

async function makeCustomer(phone: string, food: string, status: string, start: Date) {
  const plan = await prisma.subscriptionPlan.findUnique({ where: { slug: "basic-veg-two" } });
  if (!plan) throw new Error("Basic plan missing");
  const customer = await prisma.customer.create({
    data: { fullName: `Meal Test ${phone.slice(-2)}`, phone, foodPreference: food, mealTiming: "BOTH", status },
  });
  if (status === "ACTIVE") {
    await prisma.subscription.create({
      data: {
        customerId: customer.id,
        planId: plan.id,
        mealTiming: "BOTH",
        foodPreference: food,
        allowance: 60,
        startDate: start,
        endDate: new Date("2027-01-31T00:00:00+05:30"),
        status: "ACTIVE",
      },
    });
  }
  return customer;
}

async function main() {
  await cleanup();
  const today = istDateKey();
  const veg = await makeCustomer(phones[0], "VEG", "ACTIVE", new Date("2026-12-01T00:00:00+05:30"));
  const nonveg = await makeCustomer(phones[1], "NONVEG", "ACTIVE", new Date("2026-12-01T00:00:00+05:30"));
  const inactive = await makeCustomer(phones[2], "VEG", "PENDING", new Date("2026-12-01T00:00:00+05:30"));
  const future = await makeCustomer(phones[3], "VEG", "ACTIVE", new Date("2026-12-20T00:00:00+05:30"));
  const expired = await makeCustomer(phones[4], "VEG", "ACTIVE", new Date("2026-10-01T00:00:00+05:30"));
  await prisma.subscription.updateMany({
    where: { customerId: expired.id },
    data: { endDate: new Date("2026-11-30T00:00:00+05:30") },
  });

  const first = await ensureDailyMeals(today);
  const second = await ensureDailyMeals(today);
  const rows = await prisma.dailyMealRecord.findMany({
    where: { customerId: { in: [veg.id, nonveg.id, inactive.id, future.id, expired.id] }, mealDate: today },
    orderBy: [{ customerId: "asc" }, { mealType: "asc" }],
  });

  const morning = atIst("08:00");
  const skipLunch = await skipCustomerMeals(veg.id, "Lunch", morning);
  const afterLunch = await prisma.dailyMealRecord.findMany({ where: { customerId: veg.id, mealDate: today } });
  const skipBoth = await skipCustomerMeals(nonveg.id, "Both", morning);
  const restored = await restoreCustomerMeal(veg.id, "Lunch", morning);
  const vegAfterRestore = await prisma.dailyMealRecord.findMany({ where: { customerId: veg.id, mealDate: today } });

  const yesterday = addDaysKey(today, -1);
  const lastMonth = today.slice(5, 7) === "01" ? `${Number(today.slice(0, 4)) - 1}-12-15` : `${today.slice(0, 4)}-${String(Number(today.slice(5, 7)) - 1).padStart(2, "0")}-15`;
  const nextYear = `${Number(today.slice(0, 4)) + 1}-01-02`;
  await prisma.dailyMealRecord.deleteMany({ where: { customerId: veg.id, mealDate: { in: [yesterday, lastMonth, nextYear] } } });
  await prisma.dailyMealRecord.create({
    data: {
      customerId: veg.id,
      mealDate: yesterday,
      mealType: "Dinner",
      foodType: "Veg",
      status: "Scheduled",
    },
  });
  await prisma.dailyMealRecord.create({
    data: {
      customerId: veg.id,
      mealDate: lastMonth,
      mealType: "Lunch",
      foodType: "Veg",
      status: "Skipped",
    },
  });
  await prisma.dailyMealRecord.create({
    data: {
      customerId: veg.id,
      mealDate: nextYear,
      mealType: "Lunch",
      foodType: "Veg",
      status: "Scheduled",
    },
  });
  const beforeUsed = (await prisma.subscription.findFirst({ where: { customerId: veg.id } }))?.usedTiffins;
  const counted = await finalizeDueMeals(new Date(), [veg.id]);
  const afterUsed = (await prisma.subscription.findFirst({ where: { customerId: veg.id } }))?.usedTiffins;
  let duplicate = "allowed";
  try {
    await prisma.dailyMealRecord.create({
      data: { customerId: veg.id, mealDate: yesterday, mealType: "Dinner", foodType: "Veg", status: "Scheduled" },
    });
  } catch {
    duplicate = "blocked";
  }
  const pastCounted = await prisma.dailyMealRecord.count({
    where: { customerId: veg.id, mealDate: yesterday, countedAt: { not: null } },
  });
  const skippedNotCounted = await prisma.dailyMealRecord.count({
    where: { customerId: veg.id, mealDate: lastMonth, countedAt: null, status: "Skipped" },
  });
  const futureNotCounted = await prisma.dailyMealRecord.count({
    where: { customerId: veg.id, mealDate: nextYear, countedAt: null },
  });

  const real = await prisma.customer.findFirst({ where: { phone: "9406112110" }, include: { subscriptions: true } });

  console.log(
    JSON.stringify(
      {
        today,
        firstCreated: first.created,
        secondCreated: second.created,
        testRows: rows.map((row) => `${row.customerId === veg.id ? "veg" : row.customerId === nonveg.id ? "nonveg" : "other"} ${row.mealType} ${row.foodType} ${row.status}`),
        inactiveRows: rows.filter((row) => row.customerId === inactive.id).length,
        futureRows: rows.filter((row) => row.customerId === future.id).length,
        expiredRows: rows.filter((row) => row.customerId === expired.id).length,
        skipLunch,
        lunchStillScheduled: afterLunch.find((row) => row.mealType === "Dinner")?.status,
        lunchSkipped: afterLunch.find((row) => row.mealType === "Lunch")?.status,
        skipBoth,
        restored,
        restoredLunch: vegAfterRestore.find((row) => row.mealType === "Lunch")?.status,
        counted: counted.counted,
        beforeUsed,
        afterUsed,
        duplicate,
        pastCounted,
        skippedNotCounted,
        futureNotCounted,
        realRemaining: real ? real.subscriptions[0].allowance - real.subscriptions[0].usedTiffins : null,
      },
      null,
      2,
    ),
  );

  await cleanup();
  const leftover = await prisma.customer.count({ where: { phone: { in: phones } } });
  const realAfter = await prisma.customer.count({ where: { phone: "9406112110" } });
  console.log(JSON.stringify({ leftoverTestCustomers: leftover, realCustomerStillThere: realAfter }));
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await cleanup().catch(() => undefined);
    await prisma.$disconnect();
    process.exit(1);
  });
