import { NextResponse } from "next/server";
import { requireCustomer } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { istDateKey } from "@/lib/ist";
import { packageView, snapshotCarryForwardForSubscription } from "@/lib/ledger";
import { portalStatus } from "@/lib/customer-status";
import { serviceStartKey } from "@/lib/customer-account";

export async function GET() {
  const auth = await requireCustomer();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const sub =
    auth.customer.subscriptions.find((s) => s.status === "ACTIVE" || s.status === "LOCKED") ??
    auth.customer.subscriptions[0];
  if (sub) await snapshotCarryForwardForSubscription(sub.id);

  const fresh = sub
    ? await prisma.subscription.findUnique({ where: { id: sub.id }, include: { plan: true } })
    : null;

  const payments = await prisma.payment.findMany({
    where: { customerId: auth.customer.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  const recentBookings = await prisma.dailyBooking.findMany({
    where: { customerId: auth.customer.id },
    orderBy: [{ serviceDate: "desc" }],
    take: 14,
  });
  const address = auth.customer.addresses.find((a) => a.isPrimary) ?? auth.customer.addresses[0];
  const view = fresh ? packageView(fresh) : null;
  const today = istDateKey();
  const vacations = await prisma.vacationRequest.findMany({
    where: { customerId: auth.customer.id },
    orderBy: { startDate: "desc" },
  });
  const onVacation = vacations.some((row) => row.status === "APPROVED" && row.startDate <= today && row.endDate >= today);
  const lastMeal = await prisma.dailyMealRecord.findFirst({
    where: { customerId: auth.customer.id, countedAt: { not: null } },
    orderBy: { mealDate: "desc" },
    select: { mealDate: true },
  });
  const statusLabel = portalStatus({
    status: auth.customer.status,
    archivedAt: auth.customer.archivedAt,
    paymentStatus: auth.customer.paymentStatus,
    onVacation,
  });

  return NextResponse.json({
    customer: {
      id: auth.customer.id,
      fullName: auth.customer.fullName,
      phone: auth.customer.phone,
      status: auth.customer.status,
      foodPreference: auth.customer.foodPreference,
      mealTiming: auth.customer.mealTiming,
      address: address?.line ?? "",
      paymentStatus: auth.customer.paymentStatus,
      planKind: auth.customer.planKind,
      notes: auth.customer.notes,
    },
    portalStatus: statusLabel,
    serviceStartDate: serviceStartKey(auth.customer, fresh),
    lastDeliveryDate: lastMeal?.mealDate || null,
    vacations,
    subscription: fresh
      ? {
          id: fresh.id,
          status: fresh.status,
          planName: fresh.plan.name,
          mealTiming: fresh.mealTiming,
          foodPreference: fresh.foodPreference,
          allowance: fresh.allowance,
          used: fresh.usedTiffins,
          remaining: view?.remaining ?? 0,
          carriedForward: view?.carriedForward ?? 0,
          packageTiffins: view?.packageTiffins ?? fresh.allowance,
          needsRenewal: view?.needsRenewal ?? false,
          nextPackageStatus: view?.nextPackageStatus,
          startDate: fresh.startDate,
          endDate: fresh.endDate,
          renewalDate: fresh.renewalDate,
          lockedReason: fresh.lockedReason,
          pricePaise: fresh.plan.pricePaise,
        }
      : null,
    payments,
    recentBookings,
    today,
  });
}
