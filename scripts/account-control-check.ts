import { prisma, tidbTransaction } from "../src/lib/prisma";
import { addDaysKey, istDateKey, istMidnight, nowIst } from "../src/lib/ist";
import { remainingOf } from "../src/lib/ledger";
import { portalStatus } from "../src/lib/customer-status";
import {
  pauseCustomerService,
  recordCashPayment,
  resumeCustomerService,
  retireCustomerAccess,
  setTiffinQuantities,
} from "../src/lib/customer-account";
import { approvedVacationsFor, createVacation, dateCovered, deliveryBlockReason, reviewVacation } from "../src/lib/vacation";
import { finalizeDueMeals } from "../src/lib/daily-meals";

const results: Record<string, string> = {};

function pass(name: string, detail: string) {
  results[name] = detail;
  console.log(`PASS ${name}: ${detail}`);
}

function fail(name: string, detail: string): never {
  results[name] = `FAIL ${detail}`;
  throw new Error(`${name}: ${detail}`);
}

async function wipeCustomer(id: string) {
  await prisma.$transaction(async (tx) => {
    const payments = await tx.payment.findMany({ where: { customerId: id }, select: { id: true } });
    const paymentIds = payments.map((row) => row.id);
    if (paymentIds.length) await tx.paymentWebhook.deleteMany({ where: { paymentId: { in: paymentIds } } });
    await tx.vacationRequest.deleteMany({ where: { customerId: id } });
    await tx.tiffinTransaction.deleteMany({ where: { customerId: id } });
    await tx.dailyBooking.deleteMany({ where: { customerId: id } });
    await tx.dailyMealRecord.deleteMany({ where: { customerId: id } });
    await tx.subscriptionCarryForwardHistory.deleteMany({ where: { customerId: id } });
    await tx.payment.deleteMany({ where: { customerId: id } });
    await tx.notification.deleteMany({ where: { customerId: id } });
    await tx.otpChallenge.deleteMany({ where: { customerId: id } });
    await tx.planChangeRequest.deleteMany({ where: { customerId: id } });
    await tx.user.deleteMany({ where: { customerId: id } });
    await tx.customerAddress.deleteMany({ where: { customerId: id } });
    await tx.subscription.deleteMany({ where: { customerId: id } });
    await tx.customer.delete({ where: { id } }).catch(() => undefined);
  }, tidbTransaction);
}

async function visiblePrajjwalit() {
  return prisma.customer.findMany({
    where: { archivedAt: null, fullName: { contains: "Prajjwalit" } },
    select: { id: true, fullName: true, phone: true, status: true },
  });
}

async function main() {
  const columns = await prisma.$queryRawUnsafe<Array<{ COLUMN_NAME: string }>>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'customers' AND COLUMN_NAME IN ('planKind','paymentStatus','billedAmountPaise','serviceStartDate','pausedAt','pauseNote','resumedAt','archivedAt')`,
  );
  const vacationTable = await prisma.$queryRawUnsafe<Array<{ TABLE_NAME: string }>>(
    `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vacation_requests'`,
  );
  if (columns.length !== 8 || !vacationTable.length) {
    fail("schema", `columns ${columns.map((c) => c.COLUMN_NAME).join(",")} vacation ${vacationTable.length}`);
  }
  pass("schema", "customer account columns and vacation_requests are on TiDB");

  const admin = await prisma.adminUser.findFirst({ orderBy: { createdAt: "asc" } });
  const plan = await prisma.subscriptionPlan.findFirst({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
  if (!admin || !plan) fail("fixtures", "Need an admin and an active plan");

  const phone = "9876504321";
  const stale = await prisma.customer.findUnique({ where: { phone } });
  if (stale) await wipeCustomer(stale.id);

  const today = istDateKey();
  const start = istMidnight(addDaysKey(today, -20));
  const end = istMidnight(addDaysKey(today, 60));
  const customer = await prisma.customer.create({
    data: {
      fullName: "Tiffin Control Probe",
      phone,
      foodPreference: "VEG",
      mealTiming: "BOTH",
      status: "ACTIVE",
      planKind: "CUSTOM",
      paymentStatus: "PENDING",
      serviceStartDate: start,
      addresses: { create: { line: "Probe address", isPrimary: true } },
      user: { create: { role: "CUSTOMER" } },
      subscriptions: {
        create: {
          planId: plan.id,
          status: "ACTIVE",
          mealTiming: "BOTH",
          foodPreference: "VEG",
          allowance: 30,
          usedTiffins: 0,
          startDate: start,
          endDate: end,
        },
      },
    },
  });

  try {
    const balance = await setTiffinQuantities({
      customerId: customer.id,
      purchased: 40,
      consumed: 6,
      note: "Scenario balance correction",
      adminId: admin.id,
    });
    const stored = await prisma.subscription.findFirst({ where: { customerId: customer.id, status: { in: ["ACTIVE", "LOCKED"] } } });
    const ledger = await prisma.tiffinTransaction.findFirst({
      where: { customerId: customer.id, type: "MANUAL_BALANCE" },
      orderBy: { createdAt: "desc" },
    });
    if (!stored || remainingOf(stored) !== 34 || balance.remaining !== 34 || stored.allowance !== 40 || stored.usedTiffins !== 6 || !ledger) {
      fail("balance", JSON.stringify({ remaining: stored ? remainingOf(stored) : null, ledger: Boolean(ledger) }));
    }
    const again = await prisma.subscription.findFirst({ where: { id: stored.id } });
    if (!again || remainingOf(again) !== 34) fail("balance-refresh", "balance did not persist");
    pass("1-balance", "purchased 40, consumed 6, remaining 34, ledger stored, reload matches");

    const vacationStart = today;
    const vacationEnd = addDaysKey(today, 9);
    const pending = await createVacation({
      customerId: customer.id,
      startDate: vacationStart,
      endDate: vacationEnd,
      reason: "Travel",
      source: "CUSTOMER",
    });
    if (!pending.ok || pending.vacation.status !== "PENDING") fail("vacation-request", pending.ok ? pending.vacation.status : pending.error);
    if (inclusive(vacationStart, vacationEnd) !== 10) fail("vacation-length", String(inclusive(vacationStart, vacationEnd)));
    const overlap = await createVacation({
      customerId: customer.id,
      startDate: addDaysKey(today, 2),
      endDate: addDaysKey(today, 4),
      source: "CUSTOMER",
    });
    if (overlap.ok) fail("vacation-overlap", "overlap was accepted");
    const backwards = await createVacation({
      customerId: customer.id,
      startDate: addDaysKey(today, 20),
      endDate: addDaysKey(today, 12),
      source: "CUSTOMER",
    });
    if (backwards.ok) fail("vacation-dates", "end before start was accepted");
    const beforeApproval = await deliveryBlockReason(customer.id, today);
    if (beforeApproval) fail("vacation-pending", beforeApproval);
    const approved = await reviewVacation({ id: pending.vacation.id, action: "approve", adminId: admin.id });
    if (!approved.ok) fail("vacation-approve", approved.error);
    const during = await deliveryBlockReason(customer.id, today);
    const after = await deliveryBlockReason(customer.id, addDaysKey(vacationEnd, 1));
    const covered = dateCovered(await approvedVacationsFor([customer.id]), customer.id, vacationEnd);
    const openAfter = dateCovered(await approvedVacationsFor([customer.id]), customer.id, addDaysKey(vacationEnd, 1));
    if (!during || !during.includes("vacation") || after || !covered || openAfter) {
      fail("vacation-window", JSON.stringify({ during, after, covered, openAfter }));
    }
    const stillActive = await prisma.customer.findUnique({ where: { id: customer.id } });
    if (stillActive?.status !== "ACTIVE") fail("vacation-status", stillActive?.status || "missing");
    pass("2-vacation", `${vacationStart} to ${vacationEnd} (10 days) approved; overlap and bad dates rejected`);

    await prisma.dailyMealRecord.create({
      data: {
        customerId: customer.id,
        mealDate: today,
        mealType: "Lunch",
        foodType: "Veg",
        status: "Scheduled",
      },
    });
    const usedBefore = (await prisma.subscription.findFirstOrThrow({ where: { customerId: customer.id, status: "ACTIVE" } })).usedTiffins;
    const held = await finalizeDueMeals(nowIst(), [customer.id]);
    const meal = await prisma.dailyMealRecord.findFirst({ where: { customerId: customer.id, mealDate: today, mealType: "Lunch" } });
    const usedDuring = (await prisma.subscription.findFirstOrThrow({ where: { customerId: customer.id, status: "ACTIVE" } })).usedTiffins;
    if (held.counted !== 0 || usedDuring !== usedBefore || meal?.status !== "Cancelled" || meal.countedAt) {
      fail("3-vacation-count", JSON.stringify({ held, usedBefore, usedDuring, status: meal?.status, countedAt: meal?.countedAt }));
    }
    pass("3-counting-stops", "vacation day was cancelled and the balance was not reduced");
    pass("4-counting-resumes", `no block on ${addDaysKey(vacationEnd, 1)}; account stayed Active rather than Paused`);

    await pauseCustomerService(customer.id, admin.id, "Cash not recorded yet");
    const paused = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
    const pausedBlock = await deliveryBlockReason(customer.id, addDaysKey(vacationEnd, 1));
    if (paused.status !== "PAUSED" || !pausedBlock?.includes("paused")) fail("5-pause", `${paused.status} ${pausedBlock}`);
    const past = addDaysKey(today, -4);
    await prisma.dailyMealRecord.create({
      data: { customerId: customer.id, mealDate: past, mealType: "Dinner", foodType: "Veg", status: "Scheduled" },
    });
    await finalizeDueMeals(nowIst(), [customer.id]);
    const usedPaused = (await prisma.subscription.findFirstOrThrow({
      where: { customerId: customer.id, status: { in: ["ACTIVE", "LOCKED"] } },
    })).usedTiffins;
    if (usedPaused !== usedBefore) fail("5-pause-count", `${usedBefore} -> ${usedPaused}`);
    pass("5-pause", "status Paused; a due meal was not deducted");

    const payment = await recordCashPayment({
      customerId: customer.id,
      amountRupees: 250,
      notes: "Received at the counter",
      adminId: admin.id,
    });
    const afterPay = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
    const savedPay = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    if (
      afterPay.status !== "PAUSED" ||
      savedPay.method !== "CASH" ||
      savedPay.amountPaise !== 25000 ||
      savedPay.recordedBy !== admin.id ||
      !savedPay.paidAt ||
      savedPay.notes !== "Received at the counter"
    ) {
      fail("6-7-cash", JSON.stringify({ status: afterPay.status, method: savedPay.method, amount: savedPay.amountPaise }));
    }
    pass("6-7-cash", `₹250 cash saved at ${savedPay.paidAt.toISOString()} by admin; account stayed paused`);

    await resumeCustomerService(customer.id, admin.id);
    const resumed = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
    if (resumed.status !== "ACTIVE" || !resumed.resumedAt) fail("8-resume", resumed.status);
    const restartDay = addDaysKey(today, -3);
    await prisma.dailyMealRecord.create({
      data: { customerId: customer.id, mealDate: restartDay, mealType: "Lunch", foodType: "Veg", status: "Scheduled" },
    });
    const first = await finalizeDueMeals(nowIst(), [customer.id]);
    const usedOnce = (await prisma.subscription.findFirstOrThrow({ where: { customerId: customer.id } })).usedTiffins;
    const second = await finalizeDueMeals(nowIst(), [customer.id]);
    const usedTwice = (await prisma.subscription.findFirstOrThrow({ where: { customerId: customer.id } })).usedTiffins;
    const countedRow = await prisma.dailyMealRecord.findFirst({ where: { customerId: customer.id, mealDate: restartDay, mealType: "Lunch" } });
    if (first.counted !== 1 || second.counted !== 0 || usedOnce !== usedBefore + 1 || usedTwice !== usedOnce || !countedRow?.countedAt) {
      fail("9-restart", JSON.stringify({ first, second, usedBefore, usedOnce, usedTwice }));
    }
    const label = portalStatus({
      status: resumed.status,
      paymentStatus: resumed.paymentStatus,
      onVacation: dateCovered(await approvedVacationsFor([customer.id]), customer.id, today),
    });
    pass("9-restart", `used ${usedBefore} -> ${usedTwice} once; today still shows ${label} because the vacation is still approved`);

    const reloaded = await prisma.customer.findUniqueOrThrow({
      where: { id: customer.id },
      include: { subscriptions: true, payments: true, vacations: true },
    });
    if (reloaded.payments.length !== 1 || reloaded.vacations.length !== 1 || reloaded.subscriptions[0]?.usedTiffins !== usedTwice) {
      fail("12-persist", "reloaded rows did not match");
    }
    pass("12-persist", "balance, vacation, and cash payment are still present on a fresh read");
  } finally {
    await wipeCustomer(customer.id);
  }

  const before = await prisma.customer.findMany({
    where: { archivedAt: null, fullName: { contains: "Prajjwalit" } },
  });
  const demos = await prisma.demoBooking.findMany({
    where: { customerName: { contains: "Prajjwalit" } },
    select: { id: true, customerName: true, phone: true },
  });
  for (const row of before) {
    const retired = await retireCustomerAccess(row.id, admin.id);
    pass("10-removed-record", `${row.fullName} ${retired.phone} archived; payments kept ${retired.summary?.payments.length ?? 0}`);
  }
  if (!before.length) pass("10-removed-record", "no active Prajjwalit customer was present");

  const hidden = await visiblePrajjwalit();
  const hiddenMeals = await prisma.dailyMealRecord.count({
    where: { status: "Scheduled", customer: { fullName: { contains: "Prajjwalit" }, archivedAt: null } },
  });
  const hiddenStats = await prisma.customer.count({ where: { archivedAt: null, fullName: { contains: "Prajjwalit" } } });
  if (hidden.length || hiddenMeals || hiddenStats) fail("10-lists", JSON.stringify({ hidden, hiddenMeals, hiddenStats }));
  pass("10-lists", `active lists ${hidden.length}, scheduled meals ${hiddenMeals}, customer count ${hiddenStats}, demo rows ${demos.length}`);

  const originalPhone = before[0]?.phone && !before[0].phone.startsWith("retired-") ? before[0].phone : "9876504322";
  const phoneTaken = await prisma.customer.findUnique({ where: { phone: originalPhone } });
  const readdPhone = phoneTaken ? "9876504322" : originalPhone;
  const recreated = await prisma.customer.create({
    data: {
      fullName: "Prajjwalit",
      phone: readdPhone,
      foodPreference: "VEG",
      mealTiming: "BOTH",
      status: "ACTIVE",
      planKind: "MONTHLY",
      paymentStatus: "PAID",
      serviceStartDate: istMidnight(today),
      user: { create: { role: "CUSTOMER" } },
      subscriptions: {
        create: {
          planId: plan.id,
          status: "ACTIVE",
          mealTiming: "BOTH",
          foodPreference: "VEG",
          allowance: 10,
          usedTiffins: 0,
          startDate: istMidnight(today),
          endDate: istMidnight(addDaysKey(today, 30)),
        },
      },
    },
  });
  const shown = await visiblePrajjwalit();
  if (!shown.some((row) => row.id === recreated.id)) fail("11-readd", "new Prajjwalit was not visible");
  pass("11-readd", `new customer ${recreated.id} on ${readdPhone} is visible; the name is not blocked`);
  await retireCustomerAccess(recreated.id, admin.id);
  const goneAgain = await visiblePrajjwalit();
  if (goneAgain.length) fail("11-cleanup", "re-added Prajjwalit is still listed");
  pass("11-cleanup", "re-added Prajjwalit was removed again so the live lists stay clear");

  console.log(JSON.stringify({ today, results, demoBookings: demos }, null, 2));
}

function inclusive(start: string, end: string) {
  const [y, m, d] = start.split("-").map(Number);
  const [y2, m2, d2] = end.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y, m - 1, d)) / 86400000) + 1;
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
