import { prisma } from "./prisma";
import { getSettings } from "./settings";
import { nextReceiptNumber } from "./razorpay";
import { remainingOf, writeLedger } from "./ledger";

export async function activateNextCycle(params: {
  customerId: string;
  paymentId: string;
}) {
  const customer = await prisma.customer.findUnique({
    where: { id: params.customerId },
    include: {
      subscriptions: { orderBy: { createdAt: "desc" }, include: { plan: true } },
    },
  });
  if (!customer) throw new Error("Customer not found");

  const current =
    customer.subscriptions.find((s) => s.status === "LOCKED" || s.status === "ACTIVE") ??
    customer.subscriptions[0];
  if (!current) throw new Error("No subscription to renew");

  const remaining = remainingOf(current);
  if (remaining > 0) {
    throw new Error(
      `Cannot activate the next package while ${remaining} tiffins remain. Unused tiffins carry forward until consumed.`,
    );
  }

  const settings = await getSettings();
  const start = new Date();
  const end = new Date(start.getTime() + settings.subscription.durationDays * 86400000);
  const packageSize = current.plan.tiffinAllowance;

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM subscriptions WHERE id = ${current.id} FOR UPDATE`;
    const locked = await tx.subscription.findUnique({ where: { id: current.id } });
    if (!locked) throw new Error("No subscription to renew");
    if (remainingOf(locked) > 0) {
      throw new Error(
        `Cannot activate the next package while ${remainingOf(locked)} tiffins remain. Unused tiffins carry forward until consumed.`,
      );
    }

    if (locked.status === "ACTIVE" || locked.status === "LOCKED") {
      await tx.subscription.update({
        where: { id: current.id },
        data: { status: "COMPLETED", lockedReason: "PACKAGE_CONSUMED" },
      });
    }

    const next = await tx.subscription.create({
      data: {
        customerId: customer.id,
        planId: current.planId,
        cycleNumber: current.cycleNumber + 1,
        status: "ACTIVE",
        mealTiming: current.mealTiming,
        foodPreference: current.foodPreference,
        allowance: packageSize,
        usedTiffins: 0,
        carriedForward: 0,
        startDate: start,
        endDate: end,
        renewalDate: null,
      },
    });

    await writeLedger(tx, {
      customerId: customer.id,
      subscriptionId: next.id,
      type: "PACKAGE_PURCHASE",
      tiffinsAdded: packageSize,
      previousBalance: 0,
      note: `Verified payment activated ${packageSize} fresh tiffins (package ${next.cycleNumber}).`,
    });

    await tx.payment.update({
      where: { id: params.paymentId },
      data: { subscriptionId: next.id, status: "PAID", paidAt: new Date() },
    });

    const owner = await tx.customer.findUnique({ where: { id: customer.id }, select: { status: true } });
    if (owner && owner.status !== "PAUSED") {
      await tx.customer.update({
        where: { id: customer.id },
        data: { status: "ACTIVE" },
      });
    }

    return next;
  });
}

export async function recordManualPayment(params: {
  customerId: string;
  amountPaise: number;
  method: string;
  notes?: string;
  recordedBy: string;
  activateCycle?: boolean;
  idempotencyKey: string;
}) {
  const existing = await prisma.payment.findUnique({
    where: { idempotencyKey: params.idempotencyKey },
  });
  if (existing) return existing;

  const payment = await prisma.payment.create({
    data: {
      customerId: params.customerId,
      amountPaise: params.amountPaise,
      method: params.method,
      status: "PAID",
      receiptNumber: nextReceiptNumber(),
      notes: params.notes,
      recordedBy: params.recordedBy,
      idempotencyKey: params.idempotencyKey,
      paidAt: new Date(),
    },
  });

  if (params.activateCycle) {
    await activateNextCycle({ customerId: params.customerId, paymentId: payment.id });
  }

  return payment;
}

export async function adjustTiffinBalance(params: {
  customerId: string;
  delta: number;
  note: string;
  adminId: string;
}) {
  if (!params.delta || params.delta === 0) throw new Error("Adjustment cannot be zero");

  return prisma.$transaction(async (tx) => {
    const sub = await tx.subscription.findFirst({
      where: { customerId: params.customerId, status: { in: ["ACTIVE", "LOCKED"] } },
      orderBy: { createdAt: "desc" },
    });
    if (!sub) throw new Error("No active package found");

    const previous = remainingOf(sub);
    const nextRemaining = previous + params.delta;
    if (nextRemaining < 0) throw new Error("Adjustment would make remaining tiffins negative");

    const used = Math.max(0, sub.allowance - nextRemaining);
    const locked = nextRemaining <= 0;
    const updated = await tx.subscription.update({
      where: { id: sub.id },
      data: {
        usedTiffins: used,
        status: locked ? "LOCKED" : "ACTIVE",
        lockedReason: locked ? "ALLOWANCE_EXHAUSTED" : null,
        carriedForward: locked ? 0 : nextRemaining,
      },
    });

    await writeLedger(tx, {
      customerId: params.customerId,
      subscriptionId: sub.id,
      type: "ADMIN_ADJUST",
      tiffinsAdded: params.delta > 0 ? params.delta : 0,
      tiffinsConsumed: params.delta < 0 ? Math.abs(params.delta) : 0,
      previousBalance: previous,
      note: `${params.note} (admin ${params.adminId})`,
    });

    return updated;
  });
}
