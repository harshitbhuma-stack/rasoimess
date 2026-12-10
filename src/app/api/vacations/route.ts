import { NextRequest, NextResponse } from "next/server";
import { requireCustomer } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createVacation } from "@/lib/vacation";

export async function GET() {
  const auth = await requireCustomer();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const vacations = await prisma.vacationRequest.findMany({
    where: { customerId: auth.customer.id },
    orderBy: { startDate: "desc" },
  });
  return NextResponse.json({ vacations });
}

export async function POST(req: NextRequest) {
  const auth = await requireCustomer();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const result = await createVacation({
    customerId: auth.customer.id,
    startDate: String(body.startDate || ""),
    endDate: String(body.endDate || ""),
    reason: body.reason ? String(body.reason).slice(0, 400) : undefined,
    source: "CUSTOMER",
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true, vacation: result.vacation });
}
