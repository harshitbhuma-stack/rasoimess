import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isValidIndianMobile, normalizePhone } from "@/lib/utils";
import { requestOtp, verifyOtp } from "@/lib/otp";
import { setCustomerCookie, signCustomerSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const phone = normalizePhone(String(body.phone || ""));
  if (!isValidIndianMobile(phone)) {
    return NextResponse.json({ error: "Enter a valid 10-digit mobile number" }, { status: 400 });
  }

  const customer = await prisma.customer.findUnique({ where: { phone } });
  if (!customer || customer.archivedAt) {
    return NextResponse.json({ error: "No account found for this number. Please register." }, { status: 404 });
  }
  if (customer.status === "DISABLED") {
    return NextResponse.json({ error: "This account is deactivated. Contact RASOI MESS." }, { status: 403 });
  }

  if (body.step === "request") {
    const otp = await requestOtp(phone, "LOGIN", customer.id, { onScreen: Boolean(body.onScreen) });
    if (!otp.ok) return NextResponse.json({ error: otp.error }, { status: 400 });
    return NextResponse.json({
      ok: true,
      message: otp.message || "OTP sent. You cannot log in with the phone number alone.",
      provider: otp.provider,
      onScreenOtp: otp.onScreenOtp,
    });
  }

  const otp = await verifyOtp(phone, "LOGIN", String(body.otp || ""));
  if (!otp.ok) return NextResponse.json({ error: otp.error }, { status: 400 });

  const token = await signCustomerSession({
    role: "customer",
    customerId: customer.id,
    phone: customer.phone,
  });
  await setCustomerCookie(token);
  return NextResponse.json({ ok: true, status: customer.status });
}
