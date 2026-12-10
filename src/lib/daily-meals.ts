import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { addDaysKey, istDateKey, nowIst } from "./ist";
import { getSettings } from "./settings";
import { remainingOf, writeLedger } from "./ledger";
import { clockMinutes, istClockMinutes } from "./windows";
import { writeAudit } from "./audit";
import { approvedVacationsFor, dateCovered, deliveryBlockReason } from "./vacation";

export const MEAL_LUNCH = "Lunch";
export const MEAL_DINNER = "Dinner";
export const STATUS_SCHEDULED = "Scheduled";
export const STATUS_SKIPPED = "Skipped";
export const STATUS_CANCELLED = "Cancelled";

export type MealType = typeof MEAL_LUNCH | typeof MEAL_DINNER;

const SKIPPED_MESSAGE = "Your today's tiffin has been successfully skipped.";

function foodLabel(preference: string) {
  return preference === "NONVEG" ? "Non-Veg" : "Veg";
}

function dateKeyOf(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function inSubscriptionPeriod(sub: { startDate: Date; endDate: Date }, day: string) {
  const start = dateKeyOf(sub.startDate);
  const end = dateKeyOf(sub.endDate);
  if (start > day) return false;
  if (end >= start && end < day) return false;
  return true;
}

export function weekdayKey(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12)).toLocaleDateString("en-US", {
    weekday: "long",
    timeZone: "UTC",
  });
}

export async function cutoffFor(meal: MealType) {
  const settings = await getSettings();
  return meal === MEAL_LUNCH ? settings.booking.lunchWindowEnd : settings.booking.dinnerWindowEnd;
}

export function cutoffHasPassed(meal: MealType, mealDate: string, endHm: string, at = nowIst()) {
  const today = istDateKey(at);
  if (mealDate < today) return true;
  if (mealDate > today) return false;
  return istClockMinutes(at) > clockMinutes(endHm);
}

function includedMeals(sub: {
  mealTiming: string;
  plan: { lunchEnabled: boolean; dinnerEnabled: boolean } | null;
}) {
  const meals: MealType[] = [];
  const lunch = sub.mealTiming !== "EVENING" && sub.plan?.lunchEnabled !== false;
  const dinner = sub.mealTiming !== "MORNING" && sub.plan?.dinnerEnabled !== false;
  if (lunch) meals.push(MEAL_LUNCH);
  if (dinner) meals.push(MEAL_DINNER);
  return meals;
}

async function activePackages(today: string) {
  const subs = await prisma.subscription.findMany({
    where: { status: "ACTIVE", customer: { status: "ACTIVE", archivedAt: null } },
    include: { plan: true, customer: true },
  });
  const vacations = await approvedVacationsFor(subs.map((sub) => sub.customerId));
  return subs.filter(
    (sub) => remainingOf(sub) > 0 && inSubscriptionPeriod(sub, today) && !dateCovered(vacations, sub.customerId, today),
  );
}

/** Cancels uncounted meals when the account is paused, away, or archived. */
export async function suppressHeldMeals(day: string) {
  const rows = await prisma.dailyMealRecord.findMany({
    where: { mealDate: day, status: STATUS_SCHEDULED, countedAt: null },
    select: { id: true, customerId: true },
  });
  if (!rows.length) return 0;
  const ids = [...new Set(rows.map((row) => row.customerId))];
  const [customers, vacations] = await Promise.all([
    prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, status: true, archivedAt: true } }),
    approvedVacationsFor(ids),
  ]);
  const blocked = new Set(customers.filter((row) => row.archivedAt || row.status !== "ACTIVE").map((row) => row.id));
  const pauseIds: string[] = [];
  const vacationIds: string[] = [];
  for (const row of rows) {
    if (blocked.has(row.customerId)) pauseIds.push(row.id);
    else if (dateCovered(vacations, row.customerId, day)) vacationIds.push(row.id);
  }
  if (pauseIds.length) {
    await prisma.dailyMealRecord.updateMany({
      where: { id: { in: pauseIds } },
      data: { status: STATUS_CANCELLED, note: "Service paused" },
    });
  }
  if (vacationIds.length) {
    await prisma.dailyMealRecord.updateMany({
      where: { id: { in: vacationIds } },
      data: { status: STATUS_CANCELLED, note: "Vacation hold" },
    });
  }
  return pauseIds.length + vacationIds.length;
}

/** Creates today's Scheduled rows for every active package. Safe to run repeatedly. */
export async function ensureDailyMeals(today = istDateKey()) {
  await suppressHeldMeals(today);
  const subs = await activePackages(today);
  let created = 0;
  for (const sub of subs) {
    const existing = await prisma.dailyMealRecord.findMany({
      where: { customerId: sub.customerId, mealDate: today },
    });
    const reserved = existing.filter((row) => row.status === STATUS_SCHEDULED && !row.countedAt).length;
    let slots = remainingOf(sub) - reserved;
    for (const meal of includedMeals(sub)) {
      if (existing.some((row) => row.mealType === meal)) continue;
      if (slots <= 0) continue;
      try {
        await prisma.dailyMealRecord.create({
          data: {
            customerId: sub.customerId,
            mealDate: today,
            mealType: meal,
            foodType: foodLabel(sub.foodPreference || sub.customer.foodPreference),
            status: STATUS_SCHEDULED,
          },
        });
        created += 1;
        slots -= 1;
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      }
    }
  }
  await matchEarlierBookings(today);
  return { created, customers: subs.length };
}

/** A YES that already deducted a tiffin must not be deducted again by the automatic count. */
async function matchEarlierBookings(today: string) {
  const bookings = await prisma.dailyBooking.findMany({ where: { serviceDate: today } });
  for (const booking of bookings) {
    const mealType = booking.meal === "MORNING" ? MEAL_LUNCH : booking.meal === "EVENING" ? MEAL_DINNER : "";
    if (!mealType) continue;
    const row = await prisma.dailyMealRecord.findUnique({
      where: { customerId_mealDate_mealType: { customerId: booking.customerId, mealDate: today, mealType } },
    });
    if (!row || row.countedAt) continue;
    if (!booking.wantsTiffin && row.status === STATUS_SCHEDULED) {
      await prisma.dailyMealRecord.update({
        where: { id: row.id },
        data: { status: STATUS_SKIPPED, note: "Matched an earlier NO booking" },
      });
    } else if (booking.wantsTiffin && booking.deducted && row.status === STATUS_SCHEDULED) {
      await prisma.dailyMealRecord.update({
        where: { id: row.id },
        data: { countedAt: new Date(), note: "Already counted on the earlier YES booking" },
      });
    }
  }
}

/** Deducts a tiffin once the cutoff has passed and the meal is still Scheduled. */
export async function finalizeDueMeals(at = nowIst(), onlyCustomerIds?: string[]) {
  const today = istDateKey(at);
  const lunchEnd = await cutoffFor(MEAL_LUNCH);
  const dinnerEnd = await cutoffFor(MEAL_DINNER);
  const open = await prisma.dailyMealRecord.findMany({
    where: {
      status: STATUS_SCHEDULED,
      countedAt: null,
      mealDate: { lte: today },
      ...(onlyCustomerIds ? { customerId: { in: onlyCustomerIds } } : {}),
    },
    orderBy: [{ mealDate: "asc" }, { mealType: "asc" }],
    take: 2000,
  });
  const due = open.filter((row) => {
    const meal = row.mealType === MEAL_DINNER ? MEAL_DINNER : MEAL_LUNCH;
    const end = meal === MEAL_LUNCH ? lunchEnd : dinnerEnd;
    return cutoffHasPassed(meal, row.mealDate, end, at);
  });
  due.sort((a, b) => {
    const byDate = a.mealDate.localeCompare(b.mealDate);
    if (byDate) return byDate;
    if (a.mealType === b.mealType) return 0;
    return a.mealType === MEAL_LUNCH ? -1 : 1;
  });

  let counted = 0;
  for (const row of due) {
    const [ownerNow, awayNow] = await Promise.all([
      prisma.customer.findUnique({
        where: { id: row.customerId },
        select: { status: true, archivedAt: true },
      }),
      prisma.vacationRequest.findFirst({
        where: {
          customerId: row.customerId,
          status: "APPROVED",
          startDate: { lte: row.mealDate },
          endDate: { gte: row.mealDate },
        },
        select: { id: true },
      }),
    ]);
    if (!ownerNow || ownerNow.archivedAt || ownerNow.status !== "ACTIVE" || awayNow) {
      await prisma.dailyMealRecord.updateMany({
        where: { id: row.id, status: STATUS_SCHEDULED, countedAt: null },
        data: { status: STATUS_CANCELLED, note: awayNow ? "Vacation hold" : "Service paused" },
      });
      continue;
    }
    const did = await prisma.$transaction(async (tx) => {
      const sub = await tx.subscription.findFirst({
        where: { customerId: row.customerId, status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
      });
      if (!sub) {
        await tx.dailyMealRecord.update({
          where: { id: row.id },
          data: { status: STATUS_CANCELLED, note: "No active subscription" },
        });
        return false;
      }
      await tx.$queryRaw`SELECT id FROM subscriptions WHERE id = ${sub.id} FOR UPDATE`;
      const fresh = await tx.subscription.findUnique({ where: { id: sub.id } });
      const current = await tx.dailyMealRecord.findUnique({ where: { id: row.id } });
      if (!fresh || !current || current.status !== STATUS_SCHEDULED || current.countedAt) return false;
      const owner = await tx.customer.findUnique({
        where: { id: current.customerId },
        select: { status: true, archivedAt: true },
      });
      const away = await tx.vacationRequest.findFirst({
        where: {
          customerId: current.customerId,
          status: "APPROVED",
          startDate: { lte: current.mealDate },
          endDate: { gte: current.mealDate },
        },
      });
      if (!owner || owner.archivedAt || owner.status !== "ACTIVE" || away) {
        await tx.dailyMealRecord.update({
          where: { id: current.id },
          data: { status: STATUS_CANCELLED, note: away ? "Vacation hold" : "Service paused" },
        });
        return false;
      }
      if (!inSubscriptionPeriod(fresh, current.mealDate) || remainingOf(fresh) <= 0) {
        await tx.dailyMealRecord.update({
          where: { id: current.id },
          data: { status: STATUS_CANCELLED, note: "Outside the active package" },
        });
        return false;
      }
      const claimed = await tx.dailyMealRecord.updateMany({
        where: { id: current.id, status: STATUS_SCHEDULED, countedAt: null },
        data: { countedAt: new Date() },
      });
      if (claimed.count !== 1) return false;
      const mealCode = current.mealType === MEAL_DINNER ? "EVENING" : "MORNING";
      await tx.dailyBooking.updateMany({
        where: { customerId: current.customerId, serviceDate: current.mealDate, meal: mealCode },
        data: { deducted: true, wantsTiffin: true, lockedAt: new Date() },
      });
      const previous = remainingOf(fresh);
      await tx.subscription.update({
        where: { id: fresh.id },
        data: { usedTiffins: { increment: 1 } },
      });
      await writeLedger(tx, {
        customerId: fresh.customerId,
        subscriptionId: fresh.id,
        type: "AUTO_TIFFIN",
        tiffinsConsumed: 1,
        previousBalance: previous,
        note: `${current.mealType} ${current.mealDate} counted automatically`,
      });
      const after = previous - 1;
      if (after <= 0) {
        await tx.subscription.update({
          where: { id: fresh.id },
          data: { status: "LOCKED", lockedReason: "ALLOWANCE_EXHAUSTED", carriedForward: 0 },
        });
      }
      return true;
    });
    if (did) counted += 1;
  }
  return { counted };
}

let cycle: Promise<void> | null = null;

function bookingCode(meal: MealType) {
  return meal === MEAL_DINNER ? "EVENING" : "MORNING";
}

async function mirrorBooking(customerId: string, meal: MealType, mealDate: string, wantsTiffin: boolean, deducted = false) {
  const sub = await prisma.subscription.findFirst({
    where: { customerId, status: { in: ["ACTIVE", "LOCKED"] } },
    orderBy: { createdAt: "desc" },
  });
  if (!sub) return;
  await prisma.dailyBooking.upsert({
    where: {
      customerId_serviceDate_meal: { customerId, serviceDate: mealDate, meal: bookingCode(meal) },
    },
    create: {
      customerId,
      subscriptionId: sub.id,
      serviceDate: mealDate,
      meal: bookingCode(meal),
      wantsTiffin,
      deducted,
    },
    update: { wantsTiffin, deducted },
  });
}

export function runDailyMealCycle() {
  if (!cycle) {
    cycle = (async () => {
      const today = istDateKey();
      for (let i = 14; i >= 0; i -= 1) {
        await ensureDailyMeals(addDaysKey(today, -i));
      }
      await finalizeDueMeals();
    })().finally(() => {
      cycle = null;
    });
  }
  return cycle;
}

export async function customerMealBoard(customerId: string) {
  await runDailyMealCycle();
  const today = istDateKey();
  const lunchEnd = await cutoffFor(MEAL_LUNCH);
  const dinnerEnd = await cutoffFor(MEAL_DINNER);
  const [rows, history] = await Promise.all([
    prisma.dailyMealRecord.findMany({ where: { customerId, mealDate: today } }),
    prisma.dailyMealRecord.findMany({
      where: { customerId },
      orderBy: [{ mealDate: "desc" }, { mealType: "asc" }],
      take: 40,
    }),
  ]);
  const lunch = rows.find((row) => row.mealType === MEAL_LUNCH) || null;
  const dinner = rows.find((row) => row.mealType === MEAL_DINNER) || null;
  const decorate = (row: typeof lunch, meal: MealType, end: string) => {
    const open = !cutoffHasPassed(meal, today, end);
    return {
      meal,
      record: row,
      status: row?.status || "Not included",
      foodType: row?.foodType || null,
      open,
      cutoff: end,
    };
  };
  return {
    today,
    lunch: decorate(lunch, MEAL_LUNCH, lunchEnd),
    dinner: decorate(dinner, MEAL_DINNER, dinnerEnd),
    history,
  };
}

async function changeOwnMeal(
  customerId: string,
  meal: MealType,
  next: typeof STATUS_SKIPPED | typeof STATUS_SCHEDULED,
  at = nowIst(),
) {
  const today = istDateKey(at);
  await ensureDailyMeals(today);
  const blocked = await deliveryBlockReason(customerId, today);
  if (blocked) return { ok: false as const, error: blocked };
  const end = await cutoffFor(meal);
  if (cutoffHasPassed(meal, today, end, at)) {
    return { ok: false as const, error: `${meal} changes are closed after ${end} IST.` };
  }
  const row = await prisma.dailyMealRecord.findUnique({
    where: { customerId_mealDate_mealType: { customerId, mealDate: today, mealType: meal } },
  });
  if (!row) return { ok: false as const, error: `Today's ${meal.toLowerCase()} is not part of your package.` };
  if (row.countedAt) return { ok: false as const, error: `Today's ${meal.toLowerCase()} is already counted.` };

  if (next === STATUS_SKIPPED) {
    const updated = await prisma.dailyMealRecord.updateMany({
      where: { id: row.id, status: STATUS_SCHEDULED, countedAt: null },
      data: { status: STATUS_SKIPPED, note: "Skipped by customer" },
    });
    if (updated.count !== 1) return { ok: false as const, error: "This meal can no longer be skipped." };
    await mirrorBooking(customerId, meal, today, false, false);
    return { ok: true as const, message: SKIPPED_MESSAGE };
  }

  const sub = await prisma.subscription.findFirst({
    where: { customerId, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
  });
  if (!sub || remainingOf(sub) <= 0) {
    return { ok: false as const, error: "Your package has no tiffins left to restore." };
  }
  const updated = await prisma.dailyMealRecord.updateMany({
    where: { id: row.id, status: STATUS_SKIPPED, countedAt: null },
    data: { status: STATUS_SCHEDULED, note: "Restored by customer" },
  });
  if (updated.count !== 1) return { ok: false as const, error: "This meal is not skipped." };
  await mirrorBooking(customerId, meal, today, true, false);
  return { ok: true as const, message: `Today's ${meal.toLowerCase()} is scheduled again.` };
}

export async function skipCustomerMeals(customerId: string, target: MealType | "Both", at = nowIst()) {
  const meals: MealType[] = target === "Both" ? [MEAL_LUNCH, MEAL_DINNER] : [target];
  const messages: string[] = [];
  let skipped = 0;
  for (const meal of meals) {
    const result = await changeOwnMeal(customerId, meal, STATUS_SKIPPED, at);
    if (result.ok) skipped += 1;
    else if (target !== "Both") return result;
    else messages.push(result.error);
  }
  if (!skipped) return { ok: false as const, error: messages[0] || "No meal could be skipped." };
  return { ok: true as const, message: SKIPPED_MESSAGE };
}

export async function restoreCustomerMeal(customerId: string, meal: MealType, at = nowIst()) {
  return changeOwnMeal(customerId, meal, STATUS_SCHEDULED, at);
}

async function reverseCount(recordId: string, note: string) {
  await prisma.$transaction(async (tx) => {
    const row = await tx.dailyMealRecord.findUnique({ where: { id: recordId } });
    if (!row?.countedAt) return;
    const sub = await tx.subscription.findFirst({
      where: { customerId: row.customerId },
      orderBy: { createdAt: "desc" },
    });
    if (!sub) return;
    await tx.$queryRaw`SELECT id FROM subscriptions WHERE id = ${sub.id} FOR UPDATE`;
    const fresh = await tx.subscription.findUnique({ where: { id: sub.id } });
    if (!fresh || fresh.usedTiffins <= 0) return;
    const previous = remainingOf(fresh);
    await tx.subscription.update({
      where: { id: fresh.id },
      data: { usedTiffins: { decrement: 1 }, status: "ACTIVE", lockedReason: null },
    });
    await tx.dailyMealRecord.update({
      where: { id: row.id },
      data: { countedAt: null, note },
    });
    await writeLedger(tx, {
      customerId: fresh.customerId,
      subscriptionId: fresh.id,
      type: "AUTO_TIFFIN_REVERSAL",
      tiffinsAdded: 1,
      previousBalance: previous,
      note,
    });
  });
}

export async function adminUpsertMeal(input: {
  id?: string;
  customerId?: string;
  mealDate?: string;
  mealType?: string;
  foodType?: string;
  status?: string;
  adminId: string;
}) {
  const status = input.status || STATUS_SCHEDULED;
  if (![STATUS_SCHEDULED, STATUS_SKIPPED, STATUS_CANCELLED].includes(status)) {
    return { ok: false as const, error: "Status must be Scheduled, Skipped, or Cancelled." };
  }
  const mealType = input.mealType === MEAL_DINNER ? MEAL_DINNER : input.mealType === MEAL_LUNCH ? MEAL_LUNCH : "";
  const foodType = input.foodType === "Non-Veg" ? "Non-Veg" : input.foodType === "Veg" ? "Veg" : "";

  if (input.id) {
    const existing = await prisma.dailyMealRecord.findUnique({ where: { id: input.id } });
    if (!existing) return { ok: false as const, error: "Meal record not found." };
    if (existing.countedAt && status !== STATUS_SCHEDULED) await reverseCount(existing.id, "Admin changed a counted meal");
    const updated = await prisma.dailyMealRecord.update({
      where: { id: existing.id },
      data: {
        status,
        foodType: foodType || existing.foodType,
        note: "Updated by admin",
      },
    });
    if (status === STATUS_SCHEDULED && !updated.countedAt) await finalizeDueMeals();
    await writeAudit({
      adminId: input.adminId,
      action: "MEAL_UPDATE",
      entity: "DailyMealRecord",
      entityId: updated.id,
      details: { status, foodType: updated.foodType },
    });
    return { ok: true as const, record: updated };
  }

  if (!input.customerId || !/^\d{4}-\d{2}-\d{2}$/.test(input.mealDate || "") || !mealType || !foodType) {
    return { ok: false as const, error: "Customer, date, meal, and food type are required." };
  }
  const customer = await prisma.customer.findUnique({ where: { id: input.customerId } });
  if (!customer) return { ok: false as const, error: "Customer not found." };
  try {
    const created = await prisma.dailyMealRecord.create({
      data: {
        customerId: customer.id,
        mealDate: input.mealDate!,
        mealType,
        foodType,
        status,
        note: "Added by admin",
      },
    });
    if (status === STATUS_SCHEDULED) await finalizeDueMeals();
    await writeAudit({
      adminId: input.adminId,
      action: "MEAL_ADD",
      entity: "DailyMealRecord",
      entityId: created.id,
      details: { mealDate: created.mealDate, mealType, foodType, status },
    });
    return { ok: true as const, record: created };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false as const, error: "That customer already has this meal on this date." };
    }
    throw error;
  }
}

export async function adminRemoveMeal(id: string, adminId: string) {
  const existing = await prisma.dailyMealRecord.findUnique({ where: { id } });
  if (!existing) return { ok: false as const, error: "Meal record not found." };
  if (existing.countedAt) await reverseCount(existing.id, "Admin removed a counted meal");
  await prisma.dailyMealRecord.delete({ where: { id } });
  await writeAudit({
    adminId,
    action: "MEAL_REMOVE",
    entity: "DailyMealRecord",
    entityId: id,
    details: { mealDate: existing.mealDate, mealType: existing.mealType, customerId: existing.customerId },
  });
  return { ok: true as const };
}

export async function adminMealReport(query: { date?: string; month?: string; customerId?: string; q?: string }) {
  await runDailyMealCycle();
  const today = query.date || istDateKey();
  const month = query.month || today.slice(0, 7);
  const whereDay = {
    mealDate: today,
    ...(query.customerId ? { customerId: query.customerId } : {}),
  };
  const dayRows = await prisma.dailyMealRecord.findMany({
    where: { ...whereDay, customer: { archivedAt: null } },
    include: { customer: { select: { fullName: true, phone: true, status: true, archivedAt: true } } },
    orderBy: [{ mealType: "asc" }, { customer: { fullName: "asc" } }],
  });
  const awayIds = new Set(
    (
      await prisma.vacationRequest.findMany({
        where: { status: "APPROVED", startDate: { lte: today }, endDate: { gte: today } },
        select: { customerId: true },
      })
    ).map((row) => row.customerId),
  );
  const q = (query.q || "").trim().toLowerCase();
  const visible = dayRows.filter((row) => row.customer.status === "ACTIVE" && !awayIds.has(row.customerId));
  const filtered = q
    ? visible.filter((row) => row.customer.fullName.toLowerCase().includes(q) || row.customer.phone.includes(q))
    : visible;
  const delivering = filtered.filter((row) => row.status === STATUS_SCHEDULED);
  const count = (meal: string, food?: string) =>
    delivering.filter((row) => row.mealType === meal && (!food || row.foodType === food)).length;

  const monthRows = await prisma.dailyMealRecord.findMany({
    where: {
      mealDate: { startsWith: month },
      countedAt: { not: null },
      customer: { archivedAt: null },
      ...(query.customerId ? { customerId: query.customerId } : {}),
    },
    include: { customer: { select: { fullName: true, phone: true } } },
  });
  const monthly = new Map<string, { customerId: string; name: string; phone: string; lunch: number; dinner: number; total: number }>();
  for (const row of monthRows) {
    const current = monthly.get(row.customerId) || {
      customerId: row.customerId,
      name: row.customer.fullName,
      phone: row.customer.phone,
      lunch: 0,
      dinner: 0,
      total: 0,
    };
    if (row.mealType === MEAL_LUNCH) current.lunch += 1;
    if (row.mealType === MEAL_DINNER) current.dinner += 1;
    current.total += 1;
    monthly.set(row.customerId, current);
  }

  const customers = await prisma.customer.findMany({
    where: { archivedAt: null },
    select: { id: true, fullName: true, phone: true },
    orderBy: { fullName: "asc" },
    take: 500,
  });

  const history = query.customerId
    ? await prisma.dailyMealRecord.findMany({
        where: { customerId: query.customerId },
        include: { customer: { select: { fullName: true, phone: true, status: true } } },
        orderBy: [{ mealDate: "desc" }, { mealType: "asc" }],
        take: 90,
      })
    : [];

  return {
    today,
    month,
    customers,
    customerId: query.customerId || "",
    counts: {
      lunch: count(MEAL_LUNCH),
      dinner: count(MEAL_DINNER),
      lunchVeg: count(MEAL_LUNCH, "Veg"),
      lunchNonVeg: count(MEAL_LUNCH, "Non-Veg"),
      dinnerVeg: count(MEAL_DINNER, "Veg"),
      dinnerNonVeg: count(MEAL_DINNER, "Non-Veg"),
      skipped: filtered.filter((row) => row.status === STATUS_SKIPPED).length,
    },
    rows: filtered,
    skipped: filtered.filter((row) => row.status === STATUS_SKIPPED),
    monthly: Array.from(monthly.values()).sort((a, b) => a.name.localeCompare(b.name)),
    history,
  };
}
