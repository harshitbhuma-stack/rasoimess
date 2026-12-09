import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { istDateKey, monthRangeIst, nowIst } from "@/lib/ist";
import { snapshotAllCarryForwards } from "@/lib/ledger";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await snapshotAllCarryForwards();
  const today = istDateKey();
  const n = nowIst();
  const { start, end } = monthRangeIst(n.getFullYear(), n.getMonth() + 1);
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);

  const [
    totalCustomers,
    activeCustomers,
    pendingRegistrations,
    morningYes,
    eveningYes,
    morningVeg,
    eveningVeg,
    consumedThisMonth,
    remainingAgg,
    todayPayments,
    monthlyRevenue,
    pendingPayments,
    awaitingRenewal,
  ] = await Promise.all([
    prisma.customer.count({ where: { archivedAt: null } }),
    prisma.customer.count({ where: { status: "ACTIVE", archivedAt: null } }),
    prisma.customer.count({ where: { status: "PENDING", archivedAt: null } }),
    prisma.dailyBooking.count({ where: { serviceDate: today, meal: "MORNING", wantsTiffin: true } }),
    prisma.dailyBooking.count({ where: { serviceDate: today, meal: "EVENING", wantsTiffin: true } }),
    prisma.dailyBooking.count({
      where: {
        serviceDate: today,
        meal: "MORNING",
        wantsTiffin: true,
        customer: { foodPreference: "VEG" },
      },
    }),
    prisma.dailyBooking.count({
      where: {
        serviceDate: today,
        meal: "EVENING",
        wantsTiffin: true,
        customer: { foodPreference: "VEG" },
      },
    }),
    prisma.tiffinTransaction.aggregate({
      where: { createdAt: { gte: start, lt: end }, delta: { lt: 0 } },
      _sum: { delta: true },
    }),
    prisma.subscription.findMany({
      where: { status: { in: ["ACTIVE", "LOCKED"] } },
      select: { allowance: true, usedTiffins: true, carriedForward: true },
    }),
    prisma.payment.aggregate({
      where: { status: "PAID", paidAt: { gte: dayStart } },
      _sum: { amountPaise: true },
    }),
    prisma.payment.aggregate({
      where: { status: "PAID", paidAt: { gte: start, lt: end } },
      _sum: { amountPaise: true },
    }),
    prisma.subscription.count({ where: { status: { in: ["PENDING", "LOCKED"] } } }),
    prisma.subscription.count({ where: { status: "LOCKED", lockedReason: "ALLOWANCE_EXHAUSTED" } }),
  ]);

  const remainingTiffins = remainingAgg.reduce((a, s) => a + Math.max(0, s.allowance - s.usedTiffins), 0);
  const carriedForwardTiffins = remainingAgg.reduce(
    (a, s) => a + (s.allowance - s.usedTiffins > 0 ? Math.max(s.carriedForward, 0) : 0),
    0,
  );

  return NextResponse.json({
    totalCustomers,
    activeCustomers,
    pendingRegistrations,
    morningToday: morningYes,
    eveningToday: eveningYes,
    morningVeg,
    morningNonVeg: morningYes - morningVeg,
    eveningVeg,
    eveningNonVeg: eveningYes - eveningVeg,
    consumedThisMonth: Math.abs(consumedThisMonth._sum.delta ?? 0),
    remainingTiffins,
    todayPaymentsPaise: todayPayments._sum.amountPaise ?? 0,
    monthlyRevenuePaise: monthlyRevenue._sum.amountPaise ?? 0,
    pendingPayments,
    packagesAwaitingRenewal: awaitingRenewal,
    carriedForwardTiffins,
  });
}
