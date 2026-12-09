export type SmsResult = { ok: boolean; provider: string; message: string };

export async function sendOtpSms(phone: string, code: string): Promise<SmsResult> {
  const key = process.env.FAST2SMS_API_KEY;
  const sender = process.env.SMS_SENDER_ID || "RASOIM";
  const message = `RASOI MESS OTP is ${code}. Valid for 5 minutes. Do not share this code.`;

  if (!key) {
    console.info(`[RASOI MESS] SMS provider not configured. OTP for ${phone}: ${code}`);
    return {
      ok: true,
      provider: "dev-console",
      message:
        "FAST2SMS_API_KEY is not set. OTP was written to the server console for local development only.",
    };
  }

  const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
    method: "POST",
    headers: {
      authorization: key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      route: "q",
      sender_id: sender,
      message,
      language: "english",
      flash: 0,
      numbers: phone,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    console.error("Fast2SMS error", text);
    return { ok: false, provider: "fast2sms", message: "SMS provider rejected the request." };
  }

  return { ok: true, provider: "fast2sms", message: "OTP sent" };
}
