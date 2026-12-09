import { NextResponse } from "next/server";
import { requireCustomer } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { istDateKey } from "@/lib/ist";
import { packageView, snapshotCarryForwardForSubscription } from "@/lib/ledger";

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

  return NextResponse.json({
    customer: {
      id: auth.customer.id,
      fullName: auth.customer.fullName,
      phone: auth.customer.phone,
      status: auth.customer.status,
      foodPreference: auth.customer.foodPreference,
      mealTiming: auth.customer.mealTiming,
      address: address?.line ?? "",
    },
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
    today: istDateKey(),
  });
}
