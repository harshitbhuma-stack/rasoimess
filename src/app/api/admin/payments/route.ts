import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recordManualPayment } from "@/lib/subscription";
import { writeAudit } from "@/lib/audit";
import { csvEscape } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const exportCsv = new URL(req.url).searchParams.get("export") === "csv";
  const payments = await prisma.payment.findMany({
    where: { customer: { archivedAt: null } },
    include: { customer: true, subscription: { include: { plan: true } } },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  if (exportCsv) {
    const csv = [
      ["Date", "Customer", "Phone", "Plan", "Amount", "Method", "Txn", "Status"].join(","),
      ...payments.map((p) =>
        [
          p.paidAt?.toISOString() || p.createdAt.toISOString(),
          p.customer.fullName,
          p.customer.phone,
          p.subscription?.plan.name || "",
          p.amountPaise / 100,
          p.method,
          p.razorpayPaymentId || p.receiptNumber,
          p.status,
        ]
          .map(csvEscape)
          .join(","),
      ),
    ].join("\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": "attachment; filename=payments.csv",
      },
    });
  }
  return NextResponse.json({ payments });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  let payment;
  try {
    payment = await recordManualPayment({
      customerId: body.customerId,
      amountPaise: Math.round(Number(body.amountRupees) * 100),
      method: body.method,
      notes: body.notes,
      recordedBy: auth.admin.id,
      activateCycle: Boolean(body.activateCycle),
      idempotencyKey:
        body.idempotencyKey ||
        `manual:${body.customerId}:${body.amountRupees}:${body.method}:${String(body.notes || "")}`,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Payment could not be recorded" },
      { status: 400 },
    );
  }
  await writeAudit({
    adminId: auth.admin.id,
    action: "PAYMENT_MANUAL",
    entity: "Payment",
    entityId: payment.id,
    details: body,
  });
  return NextResponse.json({ ok: true, payment });
}
