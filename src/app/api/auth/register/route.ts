import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isValidIndianMobile, normalizePhone } from "@/lib/utils";
import { requestOtp, verifyOtp } from "@/lib/otp";
import { getSettings } from "@/lib/settings";
import { hitRateLimit } from "@/lib/rate-limit";
import { planChoiceError } from "@/lib/plan-config";
import { retireCustomerAccess } from "@/lib/customer-account";

const startSchema = z.object({
  fullName: z.string().min(2).max(80),
  phone: z.string(),
  address: z.string().min(8).max(400),
  foodPreference: z.enum(["VEG", "NONVEG"]),
  planId: z.string(),
  mealTiming: z.enum(["MORNING", "EVENING", "BOTH"]),
  startDate: z.string(),
  onScreen: z.boolean().optional(),
  step: z.literal("start"),
});

const completeSchema = z.object({
  fullName: z.string().min(2).max(80),
  phone: z.string(),
  address: z.string().min(8).max(400),
  foodPreference: z.enum(["VEG", "NONVEG"]),
  planId: z.string(),
  mealTiming: z.enum(["MORNING", "EVENING", "BOTH"]),
  startDate: z.string(),
  otp: z.string().length(6),
  step: z.literal("complete"),
});

export async function POST(req: NextRequest) {
  const allowed = await hitRateLimit(`register:${req.ip ?? "x"}`, 20, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const body = await req.json();
  if (body.step === "start") {
    const parsed = startSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid details" }, { status: 400 });
    const phone = normalizePhone(parsed.data.phone);
    if (!isValidIndianMobile(phone)) {
      return NextResponse.json({ error: "Enter a valid 10-digit Indian mobile number" }, { status: 400 });
    }
    const exists = await prisma.customer.findUnique({ where: { phone } });
    if (exists && !exists.archivedAt) {
      return NextResponse.json({ error: "This phone number is already registered. Please log in." }, { status: 409 });
    }
    const plan = await prisma.subscriptionPlan.findFirst({
      where: { id: parsed.data.planId, isActive: true },
    });
    if (!plan) return NextResponse.json({ error: "Selected plan is unavailable" }, { status: 400 });
    const choiceError = planChoiceError(plan, parsed.data.foodPreference, parsed.data.mealTiming);
    if (choiceError) return NextResponse.json({ error: choiceError }, { status: 400 });
    const otp = await requestOtp(phone, "REGISTER", undefined, { onScreen: Boolean(parsed.data.onScreen) });
    if (!otp.ok) return NextResponse.json({ error: otp.error }, { status: 400 });
    return NextResponse.json({
      ok: true,
      message: otp.message || "OTP sent to your phone number.",
      provider: otp.provider,
      onScreenOtp: otp.onScreenOtp,
    });
  }

  const parsed = completeSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid details" }, { status: 400 });
  const phone = normalizePhone(parsed.data.phone);
  const otp = await verifyOtp(phone, "REGISTER", parsed.data.otp);
  if (!otp.ok) return NextResponse.json({ error: otp.error }, { status: 400 });

  const exists = await prisma.customer.findUnique({ where: { phone } });
  if (exists && !exists.archivedAt) return NextResponse.json({ error: "Phone already registered" }, { status: 409 });
  if (exists?.archivedAt) await retireCustomerAccess(exists.id);

  const plan = await prisma.subscriptionPlan.findFirst({
    where: { id: parsed.data.planId, isActive: true },
  });
  if (!plan) return NextResponse.json({ error: "Selected plan is unavailable" }, { status: 400 });
  const choiceError = planChoiceError(plan, parsed.data.foodPreference, parsed.data.mealTiming);
  if (choiceError) return NextResponse.json({ error: choiceError }, { status: 400 });

  const settings = await getSettings();
  const startDate = new Date(parsed.data.startDate);
  const endDate = new Date(startDate.getTime() + settings.subscription.durationDays * 86400000);
  const pending = settings.subscription.requireAdminApproval;

  const customer = await prisma.$transaction(async (tx) => {
    const c = await tx.customer.create({
      data: {
        fullName: parsed.data.fullName.trim(),
        phone,
        foodPreference: parsed.data.foodPreference,
        mealTiming: parsed.data.mealTiming,
        status: pending ? "PENDING" : "ACTIVE",
        approvalRequired: pending,
        addresses: { create: { line: parsed.data.address.trim(), isPrimary: true } },
      },
    });
    await tx.user.create({ data: { role: "CUSTOMER", customerId: c.id } });
    const sub = await tx.subscription.create({
      data: {
        customerId: c.id,
        planId: plan.id,
        status: pending ? "PENDING" : "ACTIVE",
        mealTiming: parsed.data.mealTiming,
        foodPreference: parsed.data.foodPreference,
        allowance: plan.tiffinAllowance,
        usedTiffins: 0,
        carriedForward: 0,
        startDate,
        endDate,
        renewalDate: null,
      },
    });
    await tx.tiffinTransaction.create({
      data: {
        customerId: c.id,
        subscriptionId: sub.id,
        type: "PACKAGE_GRANT",
        tiffinsAdded: plan.tiffinAllowance,
        tiffinsConsumed: 0,
        previousBalance: 0,
        newBalance: plan.tiffinAllowance,
        delta: plan.tiffinAllowance,
        reason: "PACKAGE_GRANT",
        note: "Initial package on registration",
      },
    });
    return c;
  });

  return NextResponse.json({
    ok: true,
    pending,
    message: pending
      ? "Registration received. Your account will activate after admin approval."
      : "Registration complete. You can log in now.",
    customerId: customer.id,
  });
}
