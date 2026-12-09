import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { normalizePhone, isValidIndianMobile } from "@/lib/utils";
import { adjustTiffinBalance } from "@/lib/subscription";
import { remainingOf, writeLedger } from "@/lib/ledger";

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
    },
  });
  if (!customer) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ customer });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const data: Record<string, unknown> = {};
  if (body.fullName) data.fullName = String(body.fullName).trim();
  if (body.foodPreference) data.foodPreference = body.foodPreference;
  if (body.mealTiming) data.mealTiming = body.mealTiming;
  if (body.status) data.status = body.status;
  if (body.notes !== undefined) data.notes = body.notes;
  if (body.phone) {
    const phone = normalizePhone(body.phone);
    if (!isValidIndianMobile(phone)) return NextResponse.json({ error: "Invalid phone" }, { status: 400 });
    data.phone = phone;
  }

  const customer = await prisma.customer.update({ where: { id: params.id }, data });
  if (body.address) {
    const primary = await prisma.customerAddress.findFirst({
      where: { customerId: params.id, isPrimary: true },
    });
    if (primary) {
      await prisma.customerAddress.update({ where: { id: primary.id }, data: { line: body.address } });
    } else {
      await prisma.customerAddress.create({
        data: { customerId: params.id, line: body.address, isPrimary: true },
      });
    }
  }

  if (body.planId || body.mealTiming || body.allowance !== undefined) {
    const current = await prisma.subscription.findFirst({
      where: { customerId: params.id, status: { in: ["ACTIVE", "LOCKED", "PENDING"] } },
      orderBy: { createdAt: "desc" },
    });
    if (current) {
      const plan = body.planId
        ? await prisma.subscriptionPlan.findUnique({ where: { id: body.planId } })
        : null;
      await prisma.subscription.update({
        where: { id: current.id },
        data: {
          ...(plan ? { planId: plan.id, foodPreference: plan.foodPreference } : {}),
          ...(body.mealTiming ? { mealTiming: body.mealTiming } : {}),
          ...(body.allowance !== undefined ? { allowance: Number(body.allowance) } : {}),
        },
      });
    }
  }

  if (typeof body.adjustDelta === "number" && body.confirmAdjust === true) {
    await adjustTiffinBalance({
      customerId: params.id,
      delta: Number(body.adjustDelta),
      note: String(body.adjustNote || "Admin balance adjustment"),
      adminId: auth.admin.id,
    });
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
    details: body,
  });
  return NextResponse.json({ ok: true, customer });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await prisma.customer.update({
    where: { id: params.id },
    data: { archivedAt: new Date(), status: "DISABLED" },
  });
  await writeAudit({
    adminId: auth.admin.id,
    action: "CUSTOMER_ARCHIVE",
    entity: "Customer",
    entityId: params.id,
  });
  return NextResponse.json({ ok: true });
}
