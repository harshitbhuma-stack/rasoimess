import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { istMonthKey } from "./ist";

type Tx = Prisma.TransactionClient;

export function remainingOf(sub: { allowance: number; usedTiffins: number }) {
  return Math.max(0, sub.allowance - sub.usedTiffins);
}

export async function writeLedger(
  tx: Tx,
  params: {
    customerId: string;
    subscriptionId: string;
    bookingId?: string | null;
    type: string;
    tiffinsAdded?: number;
    tiffinsConsumed?: number;
    previousBalance: number;
    note?: string;
  },
) {
  const added = params.tiffinsAdded ?? 0;
  const consumed = params.tiffinsConsumed ?? 0;
  const newBalance = params.previousBalance + added - consumed;
  return tx.tiffinTransaction.create({
    data: {
      customerId: params.customerId,
      subscriptionId: params.subscriptionId,
      bookingId: params.bookingId ?? null,
      type: params.type,
      tiffinsAdded: added,
      tiffinsConsumed: consumed,
      previousBalance: params.previousBalance,
      newBalance,
      delta: added - consumed,
      reason: params.type,
      note: params.note,
    },
  });
}

export async function snapshotCarryForwardForSubscription(subscriptionId: string) {
  const monthKey = istMonthKey();
  const sub = await prisma.subscription.findUnique({ where: { id: subscriptionId } });
  if (!sub || sub.status !== "ACTIVE") return null;
  const remaining = remainingOf(sub);
  if (remaining <= 0) return null;
  const startMonth = istMonthKey(sub.startDate);
  if (monthKey <= startMonth) return null;
  if (sub.lastCarryForwardMonth === monthKey) return sub;

  try {
    return await prisma.$transaction(async (tx) => {
      const fresh = await tx.subscription.findUnique({ where: { id: subscriptionId } });
      if (!fresh || fresh.lastCarryForwardMonth === monthKey) return fresh;
      const rem = remainingOf(fresh);
      if (rem <= 0) return fresh;
      await tx.subscriptionCarryForwardHistory.create({
        data: {
          customerId: fresh.customerId,
          subscriptionId: fresh.id,
          fromMonth: fresh.lastCarryForwardMonth || startMonth,
          toMonth: monthKey,
          remainingCarried: rem,
          consumedAtSnapshot: fresh.usedTiffins,
          originalAllowance: fresh.allowance,
          note: `${rem} unused tiffins carried into ${monthKey}. No renewal payment required.`,
        },
      });
      const updated = await tx.subscription.update({
        where: { id: fresh.id },
        data: {
          carriedForward: rem,
          lastCarryForwardMonth: monthKey,
          status: rem > 0 ? "ACTIVE" : fresh.status,
          lockedReason: rem > 0 ? null : fresh.lockedReason,
        },
      });
      await writeLedger(tx, {
        customerId: fresh.customerId,
        subscriptionId: fresh.id,
        type: "CARRY_FORWARD",
        previousBalance: rem,
        note: `Carried ${rem} unused tiffins into ${monthKey}. Balance unchanged. Calendar month-end did not expire or reset the package.`,
      });
      return updated;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return sub;
    throw e;
  }
}

export async function snapshotAllCarryForwards() {
  const monthKey = istMonthKey();
  const ids = await prisma.subscription.findMany({
    where: {
      status: "ACTIVE",
      OR: [{ lastCarryForwardMonth: null }, { lastCarryForwardMonth: { not: monthKey } }],
    },
    select: { id: true },
    take: 2000,
  });
  for (const row of ids) {
    await snapshotCarryForwardForSubscription(row.id);
  }
}

export function packageView(sub: {
  allowance: number;
  usedTiffins: number;
  carriedForward: number;
  status: string;
  startDate: Date;
}) {
  const remaining = remainingOf(sub);
  const startMonth = istMonthKey(sub.startDate);
  const nowMonth = istMonthKey();
  const carried = remaining > 0 && nowMonth > startMonth ? remaining : sub.carriedForward;
  return {
    packageTiffins: sub.allowance,
    consumed: sub.usedTiffins,
    remaining,
    carriedForward: carried,
    needsRenewal: remaining <= 0,
    nextPackageStatus: remaining <= 0 ? "PAYMENT_REQUIRED" : "NOT_REQUIRED",
  };
}
