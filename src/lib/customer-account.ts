import { randomUUID } from "crypto";
import { prisma } from "./prisma";
import { writeAudit } from "./audit";
import { remainingOf, writeLedger } from "./ledger";
import { istDateKey, istKeyFromInstant, istMidnight } from "./ist";
import { recordManualPayment } from "./subscription";
import { ensureDailyMeals } from "./daily-meals";

function whole(value: unknown) {
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
}

export async function setTiffinQuantities(params: {
  customerId: string;
  purchased: number;
  consumed: number;
  note: string;
  adminId: string;
}) {
  const purchased = whole(params.purchased);
  const consumed = whole(params.consumed);
  if (purchased === null || consumed === null || purchased < 0 || consumed < 0) {
    throw new Error("Purchased and consumed tiffins must be whole numbers of zero or more.");
  }
  if (consumed > purchased) throw new Error("Consumed tiffins cannot be more than purchased tiffins.");

  return prisma.$transaction(async (tx) => {
    const sub = await tx.subscription.findFirst({
      where: { customerId: params.customerId, status: { in: ["ACTIVE", "LOCKED", "PENDING"] } },
      orderBy: { createdAt: "desc" },
    });
    if (!sub) throw new Error("No package found for this customer.");
    await tx.$queryRaw`SELECT id FROM subscriptions WHERE id = ${sub.id} FOR UPDATE`;
    const fresh = await tx.subscription.findUnique({ where: { id: sub.id } });
    if (!fresh) throw new Error("No package found for this customer.");
    const previous = remainingOf(fresh);
    const remaining = purchased - consumed;
    if (fresh.allowance === purchased && fresh.usedTiffins === consumed) {
      return { subscription: fresh, remaining, unchanged: true };
    }
    const locked = remaining <= 0;
    const updated = await tx.subscription.update({
      where: { id: fresh.id },
      data: {
        allowance: purchased,
        usedTiffins: consumed,
        status: locked ? "LOCKED" : fresh.status === "LOCKED" ? "ACTIVE" : fresh.status,
        lockedReason: locked ? "ALLOWANCE_EXHAUSTED" : fresh.status === "LOCKED" ? null : fresh.lockedReason,
        ...(locked ? { carriedForward: 0 } : {}),
      },
    });
    const delta = remaining - previous;
    await writeLedger(tx, {
      customerId: params.customerId,
      subscriptionId: fresh.id,
      type: "MANUAL_BALANCE",
      tiffinsAdded: delta > 0 ? delta : 0,
      tiffinsConsumed: delta < 0 ? Math.abs(delta) : 0,
      previousBalance: previous,
      note: `Purchased ${fresh.allowance} → ${purchased}, consumed ${fresh.usedTiffins} → ${consumed}. ${params.note} (admin ${params.adminId})`,
    });
    return { subscription: updated, remaining, unchanged: false };
  });
}

export async function pauseCustomerService(customerId: string, adminId: string, note?: string) {
  const customer = await prisma.customer.findFirst({ where: { id: customerId, archivedAt: null } });
  if (!customer) throw new Error("Customer not found.");
  if (customer.status === "PAUSED") return customer;
  const today = istDateKey();
  const updated = await prisma.customer.update({
    where: { id: customerId },
    data: { status: "PAUSED", pausedAt: new Date(), pauseNote: note?.trim() || customer.pauseNote },
  });
  await prisma.dailyMealRecord.updateMany({
    where: { customerId, mealDate: { gte: today }, status: "Scheduled", countedAt: null },
    data: { status: "Cancelled", note: "Service paused" },
  });
  await prisma.dailyBooking.updateMany({
    where: { customerId, serviceDate: { gte: today }, deducted: false },
    data: { wantsTiffin: false },
  });
  await writeAudit({
    adminId,
    action: "SERVICE_PAUSE",
    entity: "Customer",
    entityId: customerId,
    details: { note: note || null, from: today },
  });
  return updated;
}

export async function resumeCustomerService(customerId: string, adminId: string) {
  const customer = await prisma.customer.findFirst({ where: { id: customerId, archivedAt: null } });
  if (!customer) throw new Error("Customer not found.");
  if (customer.status !== "PAUSED") throw new Error("Only a paused account can be resumed.");
  const today = istDateKey();
  const updated = await prisma.customer.update({
    where: { id: customerId },
    data: { status: "ACTIVE", resumedAt: new Date() },
  });
  await prisma.dailyMealRecord.deleteMany({
    where: {
      customerId,
      mealDate: { gte: today },
      countedAt: null,
      status: "Cancelled",
      note: "Service paused",
    },
  });
  await ensureDailyMeals(today);
  await writeAudit({
    adminId,
    action: "SERVICE_RESUME",
    entity: "Customer",
    entityId: customerId,
    details: { resumedOn: today },
  });
  return updated;
}

export async function recordCashPayment(params: {
  customerId: string;
  amountRupees: number;
  notes?: string;
  adminId: string;
}) {
  const amount = Number(params.amountRupees);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) throw new Error("Enter a valid cash amount.");
  const customer = await prisma.customer.findFirst({ where: { id: params.customerId, archivedAt: null } });
  if (!customer) throw new Error("Customer not found.");
  const payment = await recordManualPayment({
    customerId: params.customerId,
    amountPaise: Math.round(amount * 100),
    method: "CASH",
    notes: params.notes?.trim() || undefined,
    recordedBy: params.adminId,
    activateCycle: false,
    idempotencyKey: `cash:${randomUUID()}`,
  });
  await writeAudit({
    adminId: params.adminId,
    action: "CASH_PAYMENT",
    entity: "Payment",
    entityId: payment.id,
    details: { amountRupees: amount, customerId: params.customerId, statusLeft: customer.status },
  });
  return payment;
}

export async function retireCustomerAccess(customerId: string, adminId?: string) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: { payments: true, user: true },
  });
  if (!customer) throw new Error("Customer not found.");
  const phoneFreed = customer.phone.startsWith("retired-");
  if (customer.archivedAt && phoneFreed && !customer.user) {
    return { already: true as const, phone: customer.phone };
  }
  const summary = {
    fullName: customer.fullName,
    phone: customer.phone,
    payments: customer.payments.map((payment) => ({
      id: payment.id,
      amountPaise: payment.amountPaise,
      method: payment.method,
      status: payment.status,
      receiptNumber: payment.receiptNumber,
      paidAt: payment.paidAt,
    })),
  };
  await prisma.$transaction(async (tx) => {
    await tx.dailyMealRecord.updateMany({
      where: { customerId, countedAt: null },
      data: { status: "Cancelled", note: "Account removed" },
    });
    await tx.dailyBooking.updateMany({
      where: { customerId, deducted: false },
      data: { wantsTiffin: false },
    });
    await tx.vacationRequest.updateMany({
      where: { customerId, status: { in: ["PENDING", "APPROVED"] } },
      data: { status: "CANCELLED" },
    });
    await tx.subscription.updateMany({
      where: { customerId, status: { in: ["ACTIVE", "LOCKED", "PENDING"] } },
      data: { status: "CANCELLED", lockedReason: "ACCOUNT_REMOVED" },
    });
    await tx.otpChallenge.deleteMany({ where: { OR: [{ customerId }, { phone: customer.phone }] } });
    await tx.user.deleteMany({ where: { customerId } });
    await tx.customer.update({
      where: { id: customerId },
      data: {
        archivedAt: customer.archivedAt || new Date(),
        status: "DISABLED",
        phone: phoneFreed ? customer.phone : `retired-${customerId}`,
      },
    });
  });
  await writeAudit({
    adminId,
    action: "CUSTOMER_ACCESS_RETIRED",
    entity: "Customer",
    entityId: customerId,
    details: summary,
  });
  return { already: false as const, phone: summary.phone, summary };
}

export function serviceStartKey(customer: { serviceStartDate: Date | null }, subscription?: { startDate: Date } | null) {
  const date = customer.serviceStartDate || subscription?.startDate;
  return date ? istKeyFromInstant(date) : "";
}

export function applyServiceStart(dateKey: string) {
  return istMidnight(dateKey);
}
