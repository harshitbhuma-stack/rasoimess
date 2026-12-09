import { NextResponse } from "next/server";
import { requireCustomer } from "@/lib/auth";
import { getRazorpay, nextReceiptNumber, razorpayConfigured } from "@/lib/razorpay";
import { prisma } from "@/lib/prisma";
import { remainingOf } from "@/lib/ledger";

export async function POST() {
  const auth = await requireCustomer();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!razorpayConfigured()) {
    return NextResponse.json(
      {
        error:
          "Razorpay is not configured. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and NEXT_PUBLIC_RAZORPAY_KEY_ID in .env",
        configured: false,
      },
      { status: 503 },
    );
  }

  const sub =
    auth.customer.subscriptions.find((s) => s.status === "LOCKED" || s.status === "ACTIVE") ??
    auth.customer.subscriptions[0];
  if (!sub) return NextResponse.json({ error: "No subscription found" }, { status: 400 });
  const remaining = remainingOf(sub);
  if (remaining > 0) {
    return NextResponse.json(
      {
        error: `Your remaining ${remaining} tiffins are still available. Renewal is not required until the package is fully consumed.`,
      },
      { status: 400 },
    );
  }

  const amount = sub.plan.pricePaise;
  const receipt = nextReceiptNumber();
  const order = await getRazorpay().orders.create({
    amount,
    currency: "INR",
    receipt,
    notes: { customerId: auth.customer.id, planId: sub.planId },
  });

  const payment = await prisma.payment.create({
    data: {
      customerId: auth.customer.id,
      subscriptionId: sub.id,
      amountPaise: amount,
      method: "RAZORPAY",
      status: "CREATED",
      razorpayOrderId: order.id,
      receiptNumber: receipt,
      idempotencyKey: `order:${order.id}`,
    },
  });

  return NextResponse.json({
    ok: true,
    keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
    order,
    paymentId: payment.id,
    customerName: auth.customer.fullName,
    phone: auth.customer.phone,
  });
}
