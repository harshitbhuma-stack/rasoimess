import { NextRequest, NextResponse } from "next/server";
import { requireCustomer } from "@/lib/auth";
import { verifyPaymentSignature } from "@/lib/razorpay";
import { prisma } from "@/lib/prisma";
import { activateNextCycle } from "@/lib/subscription";

export async function POST(req: NextRequest) {
  const auth = await requireCustomer();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();

  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: String(razorpay_order_id || "") },
  });
  if (!payment || payment.customerId !== auth.customer.id) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }
  if (payment.status === "PAID") {
    return NextResponse.json({ ok: true, alreadyProcessed: true });
  }

  const valid = verifyPaymentSignature(
    String(razorpay_order_id),
    String(razorpay_payment_id),
    String(razorpay_signature),
  );
  if (!valid) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED", razorpayPaymentId: String(razorpay_payment_id) },
    });
    return NextResponse.json({ error: "Payment signature verification failed" }, { status: 400 });
  }

  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      status: "VERIFIED",
      razorpayPaymentId: String(razorpay_payment_id),
      razorpaySignature: String(razorpay_signature),
    },
  });

  try {
    await activateNextCycle({ customerId: auth.customer.id, paymentId: payment.id });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not activate package";
    return NextResponse.json({ error: message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
