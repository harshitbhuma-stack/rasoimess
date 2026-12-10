import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { createVacation } from "@/lib/vacation";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const status = new URL(req.url).searchParams.get("status") || "";
  const vacations = await prisma.vacationRequest.findMany({
    where: {
      customer: { archivedAt: null },
      ...(status ? { status } : {}),
    },
    include: { customer: { select: { id: true, fullName: true, phone: true, status: true } } },
    orderBy: { createdAt: "desc" },
    take: 400,
  });
  return NextResponse.json({ vacations });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const result = await createVacation({
    customerId: String(body.customerId || ""),
    startDate: String(body.startDate || ""),
    endDate: String(body.endDate || ""),
    reason: body.reason ? String(body.reason).slice(0, 400) : undefined,
    source: "ADMIN",
    reviewedBy: auth.admin.id,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  await writeAudit({
    adminId: auth.admin.id,
    action: "VACATION_CREATE",
    entity: "VacationRequest",
    entityId: result.vacation.id,
    details: { customerId: body.customerId, startDate: body.startDate, endDate: body.endDate },
  });
  return NextResponse.json({ ok: true, vacation: result.vacation });
}
