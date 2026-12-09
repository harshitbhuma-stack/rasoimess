import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { activateNextCycle } from "@/lib/subscription";

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") || "";
  const verified = verifyWebhookSignature(raw, signature);

  let event = "unknown";
  let payload: { event?: string; payload?: { payment?: { entity?: { order_id?: string; id?: string } } } } = {};
  try {
    payload = JSON.parse(raw);
    event = payload.event || "unknown";
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const hook = await prisma.paymentWebhook.create({
    data: { event, payload: raw, signature, verified, processed: false },
  });

  if (!verified) {
    return NextResponse.json({ ok: false, error: "Invalid webhook signature" }, { status: 400 });
  }

  if (event === "payment.captured" || event === "payment.authorized") {
    const orderId = payload.payload?.payment?.entity?.order_id;
    const paymentId = payload.payload?.payment?.entity?.id;
    if (orderId) {
      const payment = await prisma.payment.findUnique({ where: { razorpayOrderId: orderId } });
      if (payment && payment.status !== "PAID") {
        await prisma.payment.update({
          where: { id: payment.id },
          data: { status: "VERIFIED", razorpayPaymentId: paymentId },
        });
        try {
          await activateNextCycle({ customerId: payment.customerId, paymentId: payment.id });
        } catch {
          // Remaining balance > 0: keep payment verified, do not start a duplicate package.
        }
      }
      await prisma.paymentWebhook.update({
        where: { id: hook.id },
        data: { paymentId: payment?.id, processed: true },
      });
    }
  }

  if (event === "payment.failed") {
    const orderId = payload.payload?.payment?.entity?.order_id;
    if (orderId) {
      await prisma.payment.updateMany({
        where: { razorpayOrderId: orderId, status: { not: "PAID" } },
        data: { status: "FAILED" },
      });
    }
    await prisma.paymentWebhook.update({ where: { id: hook.id }, data: { processed: true } });
  }

  return NextResponse.json({ ok: true });
}
