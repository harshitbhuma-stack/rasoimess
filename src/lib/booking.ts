import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { nowIst, istDateKey, parseIstDateTime } from "./ist";
import { getSettings, parseHm } from "./settings";
import { remainingOf, snapshotCarryForwardForSubscription, writeLedger } from "./ledger";
import { timingAllows } from "./utils";

export type Meal = "MORNING" | "EVENING";

export function activeSubscription(subs: { status: string }[]) {
  return subs.find((s) => s.status === "ACTIVE" || s.status === "LOCKED");
}

export async function deadlineFor(meal: Meal, dateKey: string) {
  const settings = await getSettings();
  const cfg = settings.booking;
  const hm = meal === "MORNING" ? cfg.morningDeadline : cfg.eveningDeadline;
  const grace = meal === "MORNING" ? cfg.morningGraceMinutes : cfg.eveningGraceMinutes;
  const { hours, minutes } = parseHm(hm);
  const total = hours * 60 + minutes + grace;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return parseIstDateTime(dateKey, h, m);
}

export async function isMealEnabled(meal: Meal) {
  const settings = await getSettings();
  return meal === "MORNING" ? settings.booking.morningEnabled : settings.booking.eveningEnabled;
}

export async function isDeadlinePassed(meal: Meal, dateKey: string) {
  const deadline = await deadlineFor(meal, dateKey);
  return nowIst().getTime() >= deadline.getTime();
}

export async function setDailyBooking(params: {
  customerId: string;
  meal: Meal;
  wantsTiffin: boolean;
  serviceDate?: string;
}) {
  const serviceDate = params.serviceDate ?? istDateKey();
  const settings = await getSettings();

  if (!(await isMealEnabled(params.meal))) {
    return { ok: false as const, error: `${params.meal} service is currently disabled.` };
  }

  if (await isDeadlinePassed(params.meal, serviceDate)) {
    return { ok: false as const, error: "Today's selection is closed for this meal." };
  }

  const customer = await prisma.customer.findUnique({
    where: { id: params.customerId },
    include: { subscriptions: { orderBy: { createdAt: "desc" } } },
  });
  if (!customer || customer.status !== "ACTIVE") {
    return { ok: false as const, error: "Account is not active yet." };
  }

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
            data: { wantsTiffin: params.wantsTiffin },
          })
        : await tx.dailyBooking.create({
            data: {
              customerId: customer.id,
              subscriptionId: sub.id,
              serviceDate,
              meal: params.meal,
              wantsTiffin: params.wantsTiffin,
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
