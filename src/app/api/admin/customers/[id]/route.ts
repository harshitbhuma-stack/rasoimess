import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { normalizePhone, isValidIndianMobile } from "@/lib/utils";
import { adjustTiffinBalance } from "@/lib/subscription";
import { remainingOf, writeLedger } from "@/lib/ledger";
import { portalStatus } from "@/lib/customer-status";
import { istDateKey, istKeyFromInstant } from "@/lib/ist";
import { isDateKey } from "@/lib/vacation";
import {
  applyServiceStart,
  pauseCustomerService,
  recordCashPayment,
  resumeCustomerService,
  retireCustomerAccess,
  serviceStartKey,
  setTiffinQuantities,
} from "@/lib/customer-account";

const MEAL_TIMINGS = new Set(["MORNING", "EVENING", "BOTH"]);
const FOODS = new Set(["VEG", "NONVEG"]);

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const customer = await prisma.customer.findUnique({
    where: { id: params.id },
    include: {
      addresses: true,
      subscriptions: { orderBy: { createdAt: "desc" }, include: { plan: true } },
      bookings: { orderBy: { serviceDate: "desc" }, take: 90 },
      payments: { orderBy: { createdAt: "desc" } },
      tiffinTxns: { orderBy: { createdAt: "desc" }, take: 100 },
      carryForwards: { orderBy: { createdAt: "desc" }, take: 24 },
      vacations: { orderBy: { startDate: "desc" } },
    },
  });
  if (!customer || customer.archivedAt) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const sub = customer.subscriptions.find((row) => ["ACTIVE", "LOCKED", "PENDING"].includes(row.status)) ?? customer.subscriptions[0];
  const today = istDateKey();
  const onVacation = customer.vacations.some(
    (row) => row.status === "APPROVED" && row.startDate <= today && row.endDate >= today,
  );
  const lastMeal = await prisma.dailyMealRecord.findFirst({
    where: { customerId: customer.id, countedAt: { not: null } },
    orderBy: { mealDate: "desc" },
    select: { mealDate: true },
  });
  const adminIds = [...new Set(customer.payments.map((row) => row.recordedBy).filter((id): id is string => Boolean(id)))];
  const admins = adminIds.length
    ? await prisma.adminUser.findMany({ where: { id: { in: adminIds } }, select: { id: true, username: true } })
    : [];
  const names = new Map(admins.map((row) => [row.id, row.username]));
  const remaining = sub ? remainingOf(sub) : 0;

  return NextResponse.json({
    customer: {
      ...customer,
      payments: customer.payments.map((payment) => ({
        ...payment,
        recordedByName: payment.recordedBy ? names.get(payment.recordedBy) || payment.recordedBy : null,
      })),
    },
    account: {
      portalStatus: portalStatus({
        status: customer.status,
        archivedAt: customer.archivedAt,
        paymentStatus: customer.paymentStatus,
        onVacation,
      }),
      purchased: sub?.allowance ?? 0,
      consumed: sub?.usedTiffins ?? 0,
      remaining,
      serviceStartDate: serviceStartKey(customer, sub),
      lastDeliveryDate: lastMeal?.mealDate || null,
      planKind: customer.planKind,
      paymentStatus: customer.paymentStatus,
      billedAmountPaise: customer.billedAmountPaise,
      pausedAt: customer.pausedAt,
      resumedAt: customer.resumedAt,
      onVacation,
    },
  });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const existing = await prisma.customer.findUnique({ where: { id: params.id } });
  if (!existing || existing.archivedAt) return NextResponse.json({ error: "Customer not found." }, { status: 404 });

  try {
    if (body.action === "set-balance") {
      const purchased = Number(body.purchased);
      const consumed = Number(body.consumed);
      const remaining = body.remaining === undefined ? purchased - consumed : Number(body.remaining);
      if (purchased - consumed !== remaining) {
        return NextResponse.json({ error: "Remaining tiffins must equal purchased minus consumed." }, { status: 400 });
      }
      const result = await setTiffinQuantities({
        customerId: params.id,
        purchased,
        consumed,
        note: String(body.note || "Manual balance correction"),
        adminId: auth.admin.id,
      });
      return NextResponse.json({ ok: true, remaining: result.remaining, unchanged: result.unchanged });
    }
    if (body.action === "pause") {
      await pauseCustomerService(params.id, auth.admin.id, body.note ? String(body.note) : undefined);
      return NextResponse.json({ ok: true });
    }
    if (body.action === "resume") {
      await resumeCustomerService(params.id, auth.admin.id);
      return NextResponse.json({ ok: true });
    }
    if (body.action === "mark-paid") {
      await prisma.customer.update({ where: { id: params.id }, data: { paymentStatus: "PAID" } });
      await writeAudit({ adminId: auth.admin.id, action: "MARK_PAID", entity: "Customer", entityId: params.id, details: {} });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "update-billed-amount") {
      const rupees = Number(body.amountRupees);
      if (!Number.isFinite(rupees) || rupees < 0) return NextResponse.json({ error: "Enter a valid amount." }, { status: 400 });
      await prisma.customer.update({
        where: { id: params.id },
        data: { billedAmountPaise: Math.round(rupees * 100) },
      });
      await writeAudit({
        adminId: auth.admin.id,
        action: "UPDATE_BILLED_AMOUNT",
        entity: "Customer",
        entityId: params.id,
        details: { amountRupees: rupees },
      });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "update-payment") {
      const rupees = Number(body.amountRupees);
      if (!body.paymentId || !Number.isFinite(rupees) || rupees < 0) {
        return NextResponse.json({ error: "Choose a payment and a valid amount." }, { status: 400 });
      }
      const payment = await prisma.payment.findFirst({ where: { id: String(body.paymentId), customerId: params.id } });
      if (!payment) return NextResponse.json({ error: "Payment not found." }, { status: 404 });
      await prisma.payment.update({ where: { id: payment.id }, data: { amountPaise: Math.round(rupees * 100) } });
      await writeAudit({
        adminId: auth.admin.id,
        action: "UPDATE_PAYMENT_AMOUNT",
        entity: "Payment",
        entityId: payment.id,
        details: { from: payment.amountPaise, to: Math.round(rupees * 100) },
      });
      return NextResponse.json({ ok: true });
    }
    if (body.action === "record-cash") {
      const payment = await recordCashPayment({
        customerId: params.id,
        amountRupees: Number(body.amountRupees),
        notes: body.notes ? String(body.notes) : undefined,
        adminId: auth.admin.id,
      });
      return NextResponse.json({ ok: true, paymentId: payment.id, status: existing.status });
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update the account." }, { status: 400 });
  }

  const data: Prisma.CustomerUpdateInput = {};
  if (body.fullName !== undefined) {
    const fullName = String(body.fullName).trim();
    if (fullName.length < 2) return NextResponse.json({ error: "Enter the customer name." }, { status: 400 });
    data.fullName = fullName;
  }
  if (body.foodPreference) {
    if (!FOODS.has(body.foodPreference)) return NextResponse.json({ error: "Choose Veg or Non-veg." }, { status: 400 });
    data.foodPreference = body.foodPreference;
  }
  if (body.mealTiming) {
    if (!MEAL_TIMINGS.has(body.mealTiming)) return NextResponse.json({ error: "Choose a meal timing." }, { status: 400 });
    data.mealTiming = body.mealTiming;
  }
  if (body.planKind) {
    if (!["MONTHLY", "CUSTOM"].includes(body.planKind)) return NextResponse.json({ error: "Choose Monthly or Custom." }, { status: 400 });
    data.planKind = body.planKind;
  }
  if (body.paymentStatus) {
    if (!["PAID", "PENDING", "UNSET"].includes(body.paymentStatus)) {
      return NextResponse.json({ error: "Choose a payment status." }, { status: 400 });
    }
    data.paymentStatus = body.paymentStatus;
  }
  if (body.notes !== undefined) data.notes = body.notes ? String(body.notes) : null;
  if (body.serviceStartDate) {
    if (!isDateKey(String(body.serviceStartDate))) return NextResponse.json({ error: "Choose a valid start date." }, { status: 400 });
    data.serviceStartDate = applyServiceStart(String(body.serviceStartDate));
  }
  if (body.status) {
    if (body.status === "PAUSED" || (body.status === "ACTIVE" && existing.status === "PAUSED")) {
      return NextResponse.json(
        { error: existing.status === "PAUSED" ? "Use Resume Service to unlock a paused account." : "Use Pause Tiffin Service." },
        { status: 400 },
      );
    }
    if (!["PENDING", "ACTIVE", "DISABLED"].includes(body.status)) {
      return NextResponse.json({ error: "Unknown account status." }, { status: 400 });
    }
    data.status = body.status;
  }
  if (body.phone) {
    const phone = normalizePhone(body.phone);
    if (!isValidIndianMobile(phone)) return NextResponse.json({ error: "Invalid phone" }, { status: 400 });
    data.phone = phone;
  }

  let customer;
  try {
    customer = await prisma.customer.update({ where: { id: params.id }, data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That phone number is already used by another customer." }, { status: 409 });
    }
    throw error;
  }
  if (body.address !== undefined) {
    const primary = await prisma.customerAddress.findFirst({
      where: { customerId: params.id, isPrimary: true },
    });
    if (primary) {
      await prisma.customerAddress.update({ where: { id: primary.id }, data: { line: String(body.address).trim() } });
    } else if (String(body.address).trim()) {
      await prisma.customerAddress.create({
        data: { customerId: params.id, line: String(body.address).trim(), isPrimary: true },
      });
    }
  }

  if (body.planId || body.mealTiming || body.foodPreference || body.allowance !== undefined || body.serviceStartDate) {
    const current = await prisma.subscription.findFirst({
      where: { customerId: params.id, status: { in: ["ACTIVE", "LOCKED", "PENDING"] } },
      orderBy: { createdAt: "desc" },
    });
    if (current) {
      const plan = body.planId ? await prisma.subscriptionPlan.findUnique({ where: { id: body.planId } }) : null;
      await prisma.subscription.update({
        where: { id: current.id },
        data: {
          ...(plan ? { planId: plan.id, foodPreference: plan.foodPreference } : {}),
          ...(body.foodPreference && FOODS.has(body.foodPreference) ? { foodPreference: body.foodPreference } : {}),
          ...(body.mealTiming && MEAL_TIMINGS.has(body.mealTiming) ? { mealTiming: body.mealTiming } : {}),
          ...(body.allowance !== undefined ? { allowance: Number(body.allowance) } : {}),
          ...(body.serviceStartDate ? { startDate: applyServiceStart(String(body.serviceStartDate)) } : {}),
        },
      });
    }
  }

  if (typeof body.adjustDelta === "number" && body.confirmAdjust === true) {
    try {
      await adjustTiffinBalance({
        customerId: params.id,
        delta: Number(body.adjustDelta),
        note: String(body.adjustNote || "Admin balance adjustment"),
        adminId: auth.admin.id,
      });
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "Adjustment failed" }, { status: 400 });
    }
  }

  if (body.resetAllowance && body.confirmReset === true) {
    const current = await prisma.subscription.findFirst({
      where: { customerId: params.id, status: { in: ["ACTIVE", "LOCKED"] } },
      orderBy: { createdAt: "desc" },
    });
    if (current) {
      const prevBalance = remainingOf(current);
      const restored = current.usedTiffins;
      await prisma.$transaction(async (tx) => {
        await tx.subscription.update({
          where: { id: current.id },
          data: { usedTiffins: 0, status: "ACTIVE", lockedReason: null, carriedForward: current.allowance },
        });
        await writeLedger(tx, {
          customerId: params.id,
          subscriptionId: current.id,
          type: "ADMIN_ALLOWANCE_RESET",
          tiffinsAdded: restored,
          previousBalance: prevBalance,
          note: `Reset used tiffins from ${current.usedTiffins} to 0. History retained.`,
        });
      });
    }
  }

  if (body.extendDays) {
    const current = await prisma.subscription.findFirst({
      where: { customerId: params.id, status: { in: ["ACTIVE", "LOCKED"] } },
      orderBy: { createdAt: "desc" },
    });
    if (current) {
      await prisma.subscription.update({
        where: { id: current.id },
        data: {
          endDate: new Date(current.endDate.getTime() + Number(body.extendDays) * 86400000),
        },
      });
    }
  }

  await writeAudit({
    adminId: auth.admin.id,
    action: "CUSTOMER_UPDATE",
    entity: "Customer",
    entityId: params.id,
    details: { ...body, serviceStartShown: body.serviceStartDate || istKeyFromInstant(existing.serviceStartDate || existing.createdAt) },
  });
  return NextResponse.json({ ok: true, customer });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const existing = await prisma.customer.findUnique({
    where: { id: params.id },
    select: { id: true, fullName: true, phone: true },
  });
  if (!existing) return NextResponse.json({ error: "Customer not found." }, { status: 404 });

  const permanent = new URL(req.url).searchParams.get("permanent") === "1";
  if (!permanent) {
    await retireCustomerAccess(params.id, auth.admin.id);
    return NextResponse.json({ ok: true, archived: true });
  }

  await prisma.$transaction(async (tx) => {
    const payments = await tx.payment.findMany({ where: { customerId: params.id }, select: { id: true } });
    const paymentIds = payments.map((row) => row.id);
    if (paymentIds.length) {
      await tx.paymentWebhook.deleteMany({ where: { paymentId: { in: paymentIds } } });
    }
    await tx.vacationRequest.deleteMany({ where: { customerId: params.id } });
    await tx.tiffinTransaction.deleteMany({ where: { customerId: params.id } });
    await tx.dailyBooking.deleteMany({ where: { customerId: params.id } });
    await tx.dailyMealRecord.deleteMany({ where: { customerId: params.id } });
    await tx.subscriptionCarryForwardHistory.deleteMany({ where: { customerId: params.id } });
    await tx.payment.deleteMany({ where: { customerId: params.id } });
    await tx.notification.deleteMany({ where: { customerId: params.id } });
    await tx.otpChallenge.deleteMany({ where: { customerId: params.id } });
    await tx.planChangeRequest.deleteMany({ where: { customerId: params.id } });
    await tx.user.deleteMany({ where: { customerId: params.id } });
    await tx.customerAddress.deleteMany({ where: { customerId: params.id } });
    await tx.subscription.deleteMany({ where: { customerId: params.id } });
    await tx.customer.delete({ where: { id: params.id } });
  });

  await writeAudit({
    adminId: auth.admin.id,
    action: "CUSTOMER_DELETE",
    entity: "Customer",
    entityId: params.id,
    details: { fullName: existing.fullName, phone: existing.phone },
  });
  return NextResponse.json({ ok: true, deleted: true });
}
