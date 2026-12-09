import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession, getCustomerSession } from "@/lib/auth";
import { formatINRFromPaise } from "@/lib/utils";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const [admin, customer] = await Promise.all([getAdminSession(), getCustomerSession()]);
  if (!admin && !customer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const payment = await prisma.payment.findUnique({
    where: { id: params.id },
    include: { customer: true },
  });
  if (!payment) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!admin && customer?.customerId !== payment.customerId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${payment.receiptNumber}</title>
  <style>body{font-family:Georgia,serif;padding:32px;color:#111} h1{color:#8B0D1E}</style></head>
  <body><h1>RASOI MESS</h1><p>Receipt ${payment.receiptNumber}</p>
  <p>${payment.customer.fullName} · ${payment.customer.phone}</p>
  <p>Amount: ${formatINRFromPaise(payment.amountPaise)}</p>
  <p>Method: ${payment.method} · Status: ${payment.status}</p>
  <p>Txn: ${payment.razorpayPaymentId || "—"}</p>
  <script>window.print()</script></body></html>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html" } });
}
