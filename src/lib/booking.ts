import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { nowIst, istDateKey, parseIstDateTime } from "./ist";
import { getSettings, parseHm } from "./settings";
import { remainingOf, snapshotCarryForwardForSubscription, writeLedger } from "./ledger";
import { timingAllows } from "./utils";
import { bookingWindowStatus } from "./windows";
import { deliveryBlockReason } from "./vacation";

export type Meal = "MORNING" | "EVENING";

export function activeSubscription(subs: { status: string }[]) {
  return subs.find((s) => s.status === "ACTIVE" || s.status === "LOCKED");
}

export async function deadlineFor(meal: Meal, dateKey: string) {
  const settings = await getSettings();
  const hm = meal === "MORNING" ? settings.booking.lunchWindowEnd : settings.booking.dinnerWindowEnd;
  const { hours, minutes } = parseHm(hm);
  return parseIstDateTime(dateKey, hours, minutes);
}

export async function isMealEnabled(meal: Meal) {
  const settings = await getSettings();
  return meal === "MORNING" ? settings.booking.morningEnabled : settings.booking.eveningEnabled;
}

export async function mealWindow(meal: Meal) {
  const settings = await getSettings();
  return bookingWindowStatus(meal, settings.booking, nowIst());
}

export async function isDeadlinePassed(meal: Meal, _dateKey: string) {
  const window = await mealWindow(meal);
  return !window.open;
}

export async function setDailyBooking(params: {
  customerId: string;
  meal: Meal;
  wantsTiffin: boolean;
  serviceDate?: string;
  deliverySlot?: string;
}) {
  const serviceDate = params.serviceDate ?? istDateKey();
  const settings = await getSettings();
  const window = bookingWindowStatus(params.meal, settings.booking, nowIst());

  if (!(await isMealEnabled(params.meal))) {
    return { ok: false as const, error: `${params.meal === "MORNING" ? "Lunch" : "Dinner"} service is currently disabled by admin.` };
  }

  if (!window.open) {
    return { ok: false as const, error: window.message };
  }

  const deliverySlot = String(params.deliverySlot || "").trim();
  if (params.wantsTiffin && !window.slots.includes(deliverySlot)) {
    return { ok: false as const, error: "Choose one of the available delivery time slots." };
  }

  const customer = await prisma.customer.findUnique({
    where: { id: params.customerId },
    include: { subscriptions: { orderBy: { createdAt: "desc" }, include: { plan: true } } },
  });
  if (!customer || customer.archivedAt) {
    return { ok: false as const, error: "Account is not active yet." };
  }
  const blocked = await deliveryBlockReason(customer.id, serviceDate);
  if (blocked) return { ok: false as const, error: blocked };

  const sub =
    customer.subscriptions.find((s) => s.status === "ACTIVE") ??
    customer.subscriptions.find((s) => s.status === "LOCKED");
  if (!sub) {
    return { ok: false as const, error: "No active subscription found." };
  }

  await snapshotCarryForwardForSubscription(sub.id);

  if (!timingAllows(sub.mealTiming, params.meal)) {
    return { ok: false as const, error: "This meal is not included in your plan." };
  }
  if (params.meal === "MORNING" && sub.plan && !sub.plan.lunchEnabled) {
    return { ok: false as const, error: "Lunch is turned off for your plan." };
  }
  if (params.meal === "EVENING" && sub.plan && !sub.plan.dinnerEnabled) {
    return { ok: false as const, error: "Dinner is turned off for your plan." };
  }
  if (serviceDate !== istDateKey()) {
    return { ok: false as const, error: "Subscription meals can be confirmed for today only." };
  }
  if (params.meal === "MORNING" && sub.plan && !sub.plan.lunchEnabled) {
    return { ok: false as const, error: "Lunch is not included in your plan." };
  }
  if (params.meal === "EVENING" && sub.plan && !sub.plan.dinnerEnabled) {
    return { ok: false as const, error: "Dinner is not included in your plan." };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM subscriptions WHERE id = ${sub.id} FOR UPDATE`;

      const fresh = await tx.subscription.findUnique({ where: { id: sub.id } });
      if (!fresh) throw new Error("MISSING");

      let remaining = remainingOf(fresh);
      if (remaining > 0 && fresh.status === "LOCKED") {
        await tx.subscription.update({
          where: { id: fresh.id },
          data: { status: "ACTIVE", lockedReason: null },
        });
      }

      if (remaining <= 0 && params.wantsTiffin) {
        throw new Error("EXHAUSTED");
      }

      const existing = await tx.dailyBooking.findUnique({
        where: {
          customerId_serviceDate_meal: {
            customerId: customer.id,
            serviceDate,
            meal: params.meal,
          },
        },
      });

      if (existing && (await isDeadlinePassed(params.meal, serviceDate))) {
        throw new Error("LOCKED");
      }

      const booking = existing
        ? await tx.dailyBooking.update({
            where: { id: existing.id },
            data: {
              wantsTiffin: params.wantsTiffin,
              deliverySlot: params.wantsTiffin ? deliverySlot : null,
            },
          })
        : await tx.dailyBooking.create({
            data: {
              customerId: customer.id,
              subscriptionId: sub.id,
              serviceDate,
              meal: params.meal,
              wantsTiffin: params.wantsTiffin,
              deliverySlot: params.wantsTiffin ? deliverySlot : null,
            },
          });

      if (params.wantsTiffin) {
        const claimed = await tx.dailyBooking.updateMany({
          where: { id: booking.id, deducted: false },
          data: { deducted: true, wantsTiffin: true },
        });
        if (claimed.count === 1) {
          const latest = await tx.subscription.findUnique({ where: { id: sub.id } });
          if (!latest || remainingOf(latest) <= 0) throw new Error("EXHAUSTED");
          const prev = remainingOf(latest);
          await tx.subscription.update({
            where: { id: sub.id },
            data: { usedTiffins: { increment: 1 } },
          });
          await writeLedger(tx, {
            customerId: customer.id,
            subscriptionId: sub.id,
            bookingId: booking.id,
            type: "BOOKING_YES",
            tiffinsConsumed: 1,
            previousBalance: prev,
            note: `${params.meal} ${serviceDate}`,
          });
        }
      } else {
        const released = await tx.dailyBooking.updateMany({
          where: { id: booking.id, deducted: true },
          data: { deducted: false, wantsTiffin: false },
        });
        if (released.count === 1) {
          const latest = await tx.subscription.findUnique({ where: { id: sub.id } });
          if (!latest) throw new Error("MISSING");
          const prev = remainingOf(latest);
          await tx.subscription.update({
            where: { id: sub.id },
            data: {
              usedTiffins: { decrement: 1 },
              status: "ACTIVE",
              lockedReason: null,
            },
          });
          await writeLedger(tx, {
            customerId: customer.id,
            subscriptionId: sub.id,
            bookingId: booking.id,
            type: "BOOKING_NO_REVERSAL",
            tiffinsAdded: 1,
            previousBalance: prev,
            note: `${params.meal} ${serviceDate}`,
          });
        }
      }

      const after = await tx.subscription.findUnique({ where: { id: sub.id } });
      if (after && remainingOf(after) <= 0 && settings.subscription.lockWhenExhausted) {
        await tx.subscription.update({
          where: { id: sub.id },
          data: { status: "LOCKED", lockedReason: "ALLOWANCE_EXHAUSTED", carriedForward: 0 },
        });
      }

      return tx.dailyBooking.findUnique({ where: { id: booking.id } });
    });

    if (result) {
      const mealType = params.meal === "EVENING" ? "Dinner" : "Lunch";
      const foodType = customer.foodPreference === "NONVEG" ? "Non-Veg" : "Veg";
      await prisma.dailyMealRecord.upsert({
        where: {
          customerId_mealDate_mealType: {
            customerId: customer.id,
            mealDate: serviceDate,
            mealType,
          },
        },
        create: {
          customerId: customer.id,
          mealDate: serviceDate,
          mealType,
          foodType,
          status: params.wantsTiffin ? "Scheduled" : "Skipped",
          countedAt: result.deducted ? new Date() : null,
          note: params.wantsTiffin ? "Confirmed from booking" : "Skipped from booking",
        },
        update: {
          status: params.wantsTiffin ? "Scheduled" : "Skipped",
          countedAt: result.deducted ? new Date() : null,
          note: params.wantsTiffin ? "Confirmed from booking" : "Skipped from booking",
        },
      });
    }
    return { ok: true as const, booking: result };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg === "EXHAUSTED") {
      return {
        ok: false as const,
        error: "Your tiffin package is completed. Renew your package to continue enjoying Rasoi Mess.",
        code: "ALLOWANCE_EXHAUSTED",
      };
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false as const, error: "This booking was already recorded." };
    }
    return { ok: false as const, error: "Could not save booking. Please try again." };
  }
}

export async function lockPastDeadlines() {
  const dateKey = istDateKey();
  for (const meal of ["MORNING", "EVENING"] as Meal[]) {
    if (await isDeadlinePassed(meal, dateKey)) {
      await prisma.dailyBooking.updateMany({
        where: { serviceDate: dateKey, meal, lockedAt: null },
        data: { lockedAt: new Date() },
      });
    }
  }
}
