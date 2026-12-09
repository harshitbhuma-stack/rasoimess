import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

const STATUSES = ["PENDING", "CONFIRMED", "DELIVERED", "CANCELLED"] as const;

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q")?.trim() || "";
  const bookings = await prisma.demoBooking.findMany({
    where: q
      ? {
          OR: [{ customerName: { contains: q } }, { phone: { contains: q.replace(/\D/g, "") || q } }],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return NextResponse.json({ bookings });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const status = String(body.status || "");
  if (!STATUSES.includes(status as (typeof STATUSES)[number])) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }
  const booking = await prisma.demoBooking.update({
    where: { id: String(body.id) },
    data: { status },
  });
  await writeAudit({
    adminId: auth.admin.id,
    action: "DEMO_STATUS",
    entity: "DemoBooking",
    entityId: booking.id,
    details: { status },
  });
  return NextResponse.json({ ok: true, booking });
}
