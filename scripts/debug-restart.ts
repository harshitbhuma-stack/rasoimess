import { prisma } from "../src/lib/prisma";
import { addDaysKey, istDateKey, istMidnight, nowIst } from "../src/lib/ist";
import { pauseCustomerService, resumeCustomerService } from "../src/lib/customer-account";
import { createVacation, reviewVacation } from "../src/lib/vacation";
import { cutoffFor, finalizeDueMeals, MEAL_DINNER, MEAL_LUNCH } from "../src/lib/daily-meals";
import { cutoffHasPassed } from "../src/lib/daily-meals";

const phone = "9876504399";

async function show(label: string, customerId: string) {
  const meals = await prisma.dailyMealRecord.findMany({
    where: { customerId },
    orderBy: [{ mealDate: "asc" }, { mealType: "asc" }],
  });
  const lunchEnd = await cutoffFor(MEAL_LUNCH);
  const dinnerEnd = await cutoffFor(MEAL_DINNER);
  const at = nowIst();
  console.log(
    label,
    JSON.stringify(
      meals.map((row) => ({
        date: row.mealDate,
        meal: row.mealType,
        status: row.status,
        note: row.note,
        counted: Boolean(row.countedAt),
        due: cutoffHasPassed(row.mealType === "Dinner" ? MEAL_DINNER : MEAL_LUNCH, row.mealDate, row.mealType === "Dinner" ? dinnerEnd : lunchEnd, at),
      })),
    ),
  );
}

async function wipe(id: string) {
  await prisma.dailyMealRecord.deleteMany({ where: { customerId: id } });
  await prisma.tiffinTransaction.deleteMany({ where: { customerId: id } });
  await prisma.dailyBooking.deleteMany({ where: { customerId: id } });
  await prisma.vacationRequest.deleteMany({ where: { customerId: id } });
  await prisma.subscription.deleteMany({ where: { customerId: id } });
  await prisma.user.deleteMany({ where: { customerId: id } });
  await prisma.customerAddress.deleteMany({ where: { customerId: id } });
  await prisma.customer.delete({ where: { id } }).catch(() => undefined);
}

async function main() {
  const admin = await prisma.adminUser.findFirst({ orderBy: { createdAt: "asc" } });
  const plan = await prisma.subscriptionPlan.findFirst({ where: { isActive: true } });
  if (!admin || !plan) throw new Error("fixtures");
  const stale = await prisma.customer.findUnique({ where: { phone } });
  if (stale) await wipe(stale.id);
  const today = istDateKey();
  const customer = await prisma.customer.create({
    data: {
      fullName: "Restart Debug",
      phone,
      foodPreference: "VEG",
      mealTiming: "BOTH",
      status: "ACTIVE",
      serviceStartDate: istMidnight(addDaysKey(today, -20)),
      subscriptions: {
        create: {
          planId: plan.id,
          status: "ACTIVE",
          mealTiming: "BOTH",
          foodPreference: "VEG",
          allowance: 40,
          usedTiffins: 6,
          startDate: istMidnight(addDaysKey(today, -20)),
          endDate: istMidnight(addDaysKey(today, 60)),
        },
      },
    },
  });
  try {
    const pending = await createVacation({
      customerId: customer.id,
      startDate: today,
      endDate: addDaysKey(today, 9),
      source: "CUSTOMER",
    });
    if (!pending.ok) throw new Error(pending.error);
    await reviewVacation({ id: pending.vacation.id, action: "approve", adminId: admin.id });
    await prisma.dailyMealRecord.create({
      data: { customerId: customer.id, mealDate: today, mealType: "Lunch", foodType: "Veg", status: "Scheduled" },
    });
    await show("after today lunch", customer.id);
    await finalizeDueMeals(nowIst(), [customer.id]);
    await show("after vacation finalize", customer.id);
    await pauseCustomerService(customer.id, admin.id, "debug");
    await prisma.dailyMealRecord.create({
      data: { customerId: customer.id, mealDate: addDaysKey(today, -4), mealType: "Dinner", foodType: "Veg", status: "Scheduled" },
    });
    await show("after pause dinner create", customer.id);
    await finalizeDueMeals(nowIst(), [customer.id]);
    await show("after pause finalize", customer.id);
    await resumeCustomerService(customer.id, admin.id);
    await show("after resume", customer.id);
    await prisma.dailyMealRecord.create({
      data: { customerId: customer.id, mealDate: addDaysKey(today, -3), mealType: "Lunch", foodType: "Veg", status: "Scheduled" },
    });
    await show("before restart finalize", customer.id);
    const first = await finalizeDueMeals(nowIst(), [customer.id]);
    await show("after first", customer.id);
    const second = await finalizeDueMeals(nowIst(), [customer.id]);
    await show("after second", customer.id);
    const sub = await prisma.subscription.findFirst({ where: { customerId: customer.id } });
    console.log("RESULT", JSON.stringify({ first, second, used: sub?.usedTiffins, lunchEnd: await cutoffFor(MEAL_LUNCH), dinnerEnd: await cutoffFor(MEAL_DINNER) }));
  } finally {
    await wipe(customer.id);
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
