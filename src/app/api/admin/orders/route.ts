import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { istDateKey } from "@/lib/ist";
import { csvEscape, remainingTiffins } from "@/lib/utils";
import { writeAudit } from "@/lib/audit";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date") || istDateKey();
  const meal = searchParams.get("meal") || undefined;
  const q = searchParams.get("q")?.toLowerCase() || "";
  const exportCsv = searchParams.get("export") === "csv";

  const bookings = await prisma.dailyBooking.findMany({
    where: {
      serviceDate: date,
      wantsTiffin: true,
      ...(meal ? { meal } : {}),
    },
    include: {
      customer: { include: { addresses: true } },
      subscription: { include: { plan: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const filtered = bookings.filter((b) => {
    if (!q) return true;
    const addr = b.customer.addresses[0]?.line || "";
    return (
      b.customer.fullName.toLowerCase().includes(q) ||
      b.customer.phone.includes(q) ||
      addr.toLowerCase().includes(q)
    );
  });

  const rows = filtered.map((b) => ({
    id: b.id,
    meal: b.meal,
    name: b.customer.fullName,
    phone: b.customer.phone,
    address: b.customer.addresses.find((a) => a.isPrimary)?.line || b.customer.addresses[0]?.line || "",
    plan: b.subscription.plan.name,
    food: b.customer.foodPreference,
    kitchenStatus: b.kitchenStatus,
    remaining: remainingTiffins(b.subscription.allowance, b.subscription.usedTiffins),
  }));

  if (exportCsv) {
    const header = ["Meal", "Name", "Phone", "Address", "Plan", "Food", "Status", "Remaining"];
    const csv = [
      header.join(","),
      ...rows.map((r) =>
        [r.meal, r.name, r.phone, r.address, r.plan, r.food, r.kitchenStatus, r.remaining]
          .map(csvEscape)
          .join(","),
      ),
    ].join("\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="orders-${date}.csv"`,
      },
    });
  }

  return NextResponse.json({ date, rows });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, kitchenStatus } = await req.json();
  if (!["PENDING", "PREPARED", "DELIVERED"].includes(kitchenStatus)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }
  const booking = await prisma.dailyBooking.update({
    where: { id },
    data: { kitchenStatus },
  });
  await writeAudit({
    adminId: auth.admin.id,
    action: "ORDER_STATUS",
    entity: "DailyBooking",
    entityId: id,
    details: { kitchenStatus },
  });
  return NextResponse.json({ ok: true, booking });
}
