import { NextResponse } from "next/server";
import { getSettings } from "@/lib/settings";

export async function GET() {
  const s = await getSettings();
  return NextResponse.json({
    messName: s.messName,
    ownerPhone: s.ownerPhone,
    whatsappNumber: s.whatsappNumber,
    whatsappPrefill: s.whatsappPrefill,
    address: s.address,
    footerText: s.footerText,
    developerCredit: s.developerCredit,
    developerPhone: s.developerPhone,
    logoUrl: s.logoUrl,
    heroHeading: s.heroHeading,
    heroSubheading: s.heroSubheading,
    homepageIntro: s.homepageIntro,
    theme: s.theme,
    allowOnScreenOtp: s.allowOnScreenOtp !== false,
    smsConfigured: Boolean(process.env.FAST2SMS_API_KEY),
  });
}
