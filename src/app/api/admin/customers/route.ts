import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isValidIndianMobile, normalizePhone } from "@/lib/utils";
import { getSettings } from "@/lib/settings";
import { writeAudit } from "@/lib/audit";
import { portalStatus } from "@/lib/customer-status";
import { istDateKey } from "@/lib/ist";
import { applyServiceStart, retireCustomerAccess } from "@/lib/customer-account";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const q = url.searchParams.get("q") || "";
  const skip = Math.max(0, Number(url.searchParams.get("skip") || 0));
  const take = Math.min(1000, Math.max(1, Number(url.searchParams.get("take") || 200)));
  const today = istDateKey();
  const customers = await prisma.customer.findMany({
    where: q
      ? {
          archivedAt: null,
          OR: [{ fullName: { contains: q } }, { phone: { contains: q } }],
        }
      : { archivedAt: null },
    include: {
      addresses: true,
      subscriptions: { orderBy: { createdAt: "desc" }, include: { plan: true }, take: 1 },
      vacations: {
        where: { status: "APPROVED", startDate: { lte: today }, endDate: { gte: today } },
        select: { id: true },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
    skip,
    take,
  });
  return NextResponse.json({
    customers: customers.map((customer) => ({
      ...customer,
      portalStatus: portalStatus({
        status: customer.status,
        archivedAt: customer.archivedAt,
        paymentStatus: customer.paymentStatus,
        onVacation: customer.vacations.length > 0,
      }),
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const phone = normalizePhone(String(body.phone || ""));
  if (!isValidIndianMobile(phone)) {
    return NextResponse.json({ error: "Invalid phone number" }, { status: 400 });
  }
  const exists = await prisma.customer.findUnique({ where: { phone } });
  if (exists && !exists.archivedAt) return NextResponse.json({ error: "Phone already registered" }, { status: 409 });
  if (exists?.archivedAt) await retireCustomerAccess(exists.id, auth.admin.id);

  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: String(body.planId) } });
  if (!plan) return NextResponse.json({ error: "Plan not found" }, { status: 400 });
  const settings = await getSettings();
  const startDate = body.startDate ? applyServiceStart(String(body.startDate).slice(0, 10)) : new Date();
  const endDate = body.endDate
    ? new Date(body.endDate)
    : new Date(startDate.getTime() + settings.subscription.durationDays * 86400000);
  const activate = Boolean(body.activate);
  const allowance = Number(body.allowance || plan.tiffinAllowance);

  const customer = await prisma.$transaction(async (tx) => {
    const c = await tx.customer.create({
      data: {
        fullName: String(body.fullName).trim(),
        phone,
        foodPreference: body.foodPreference,
        mealTiming: body.mealTiming,
        status: activate ? "ACTIVE" : "PENDING",
        notes: body.notes || null,
        planKind: body.planKind === "CUSTOM" ? "CUSTOM" : "MONTHLY",
        paymentStatus: Number(body.amountPaid) > 0 ? "PAID" : "PENDING",
        billedAmountPaise: Math.round(Number(body.amountPaid || 0) * 100),
        serviceStartDate: startDate,
        addresses: { create: { line: String(body.address).trim(), isPrimary: true } },
      },
    });
    await tx.user.create({ data: { role: "CUSTOMER", customerId: c.id } });
    const sub = await tx.subscription.create({
      data: {
        customerId: c.id,
        planId: plan.id,
        status: activate ? "ACTIVE" : "PENDING",
        mealTiming: body.mealTiming,
        foodPreference: body.foodPreference,
        allowance,
        usedTiffins: 0,
        carriedForward: 0,
        startDate,
        endDate,
        renewalDate: null,
      },
    });
    await tx.tiffinTransaction.create({
      data: {
        customerId: c.id,
        subscriptionId: sub.id,
        type: "PACKAGE_GRANT",
        tiffinsAdded: allowance,
        tiffinsConsumed: 0,
        previousBalance: 0,
        newBalance: allowance,
        delta: allowance,
        reason: "PACKAGE_GRANT",
        note: "Initial package created by admin",
      },
    });
    if (body.amountPaid && Number(body.amountPaid) > 0) {
      await tx.payment.create({
        data: {
          customerId: c.id,
          amountPaise: Math.round(Number(body.amountPaid) * 100),
          method: "CASH",
          status: "PAID",
          receiptNumber: `RM-ADM-${Date.now()}`,
          recordedBy: auth.admin.id,
          paidAt: new Date(),
          notes: "Recorded while adding customer",
          idempotencyKey: `add-customer:${c.id}`,
        },
      });
    }
    return c;
  });

  await writeAudit({
    adminId: auth.admin.id,
    action: "CUSTOMER_CREATE",
    entity: "Customer",
    entityId: customer.id,
    details: { phone, activate },
  });
  return NextResponse.json({ ok: true, customer });
}
