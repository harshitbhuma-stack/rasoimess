import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { sendOtpSms } from "./sms";
import { hitRateLimit } from "./rate-limit";

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export async function requestOtp(
  phone: string,
  purpose: string,
  customerId?: string,
  opts?: { onScreen?: boolean },
) {
  const allowed = await hitRateLimit(`otp:${phone}`, 5, 15 * 60 * 1000);
  if (!allowed) {
    return { ok: false as const, error: "Too many OTP requests. Please wait 15 minutes." };
  }

  const { getSettings } = await import("./settings");
  const settings = await getSettings();
  const smsConfigured = Boolean(process.env.FAST2SMS_API_KEY);
  const wantOnScreen = Boolean(opts?.onScreen);
  const allowOnScreen = settings.allowOnScreenOtp !== false;
  const useOnScreen = wantOnScreen ? allowOnScreen : !smsConfigured && allowOnScreen;

  if (wantOnScreen && !allowOnScreen) {
    return { ok: false as const, error: "On-screen OTP is disabled. Use the SMS OTP option." };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = await bcrypt.hash(code, 10);
  await prisma.otpChallenge.create({
    data: {
      phone,
      purpose,
      customerId,
      codeHash,
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    },
  });

  if (useOnScreen) {
    return {
      ok: true as const,
      provider: "on-screen",
      onScreenOtp: code,
      message: "OTP is shown on this screen. Valid for 5 minutes.",
    };
  }

  const sms = await sendOtpSms(phone, code);
  if (!sms.ok) {
    if (allowOnScreen) {
      return {
        ok: true as const,
        provider: "on-screen",
        onScreenOtp: code,
        message: "SMS could not be sent. Use the on-screen OTP below.",
      };
    }
    return { ok: false as const, error: sms.message };
  }

  return {
    ok: true as const,
    provider: sms.provider,
    onScreenOtp: undefined as string | undefined,
    message: sms.message,
  };
}

export async function verifyOtp(phone: string, purpose: string, code: string) {
  const challenge = await prisma.otpChallenge.findFirst({
    where: { phone, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!challenge) return { ok: false as const, error: "OTP expired or not found. Request a new code." };
  if (challenge.attempts >= MAX_ATTEMPTS) {
    return { ok: false as const, error: "Too many incorrect attempts. Request a new OTP." };
  }

  const match = await bcrypt.compare(code.trim(), challenge.codeHash);
  await prisma.otpChallenge.update({
    where: { id: challenge.id },
    data: {
      attempts: { increment: 1 },
      consumedAt: match ? new Date() : undefined,
    },
  });

  if (!match) return { ok: false as const, error: "Incorrect OTP." };
  return { ok: true as const, challenge };
}
