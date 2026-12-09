import { prisma } from "./prisma";

export type WebsiteSettingsData = {
  messName: string;
  ownerName: string;
  ownerPhone: string;
  whatsappNumber: string;
  whatsappPrefill: string;
  address: string;
  footerText: string;
  developerCredit: string;
  developerPhone: string;
  logoUrl: string;
  faviconUrl: string;
  heroHeading: string;
  heroSubheading: string;
  homepageIntro: string;
  theme: {
    primary: string;
    orange: string;
    green: string;
    background: string;
  };
  booking: {
    morningDeadline: string;
    morningGraceMinutes: number;
    eveningDeadline: string;
    eveningGraceMinutes: number;
    morningEnabled: boolean;
    eveningEnabled: boolean;
  };
  subscription: {
    defaultTwoTimeAllowance: number;
    defaultOneTimeAllowance: number;
    durationDays: number;
    lockWhenExhausted: boolean;
    requireAdminApproval: boolean;
  };
  allowOnScreenOtp: boolean;
};

export const DEFAULT_SETTINGS: WebsiteSettingsData = {
  messName: "RASOI MESS",
  ownerName: "RASOI MESS",
  ownerPhone: "+91-7647024957",
  whatsappNumber: "917647024957",
  whatsappPrefill:
    "Hello RASOI MESS, I would like to enquire about a tiffin subscription.",
  address: "",
  footerText: "Daily homemade meals, delivered with care.",
  developerCredit: "Made with ❤️ by HKS Web Development Company",
  developerPhone: "9406112110",
  logoUrl: "",
  faviconUrl: "/favicon.ico",
  heroHeading: "Delicious Food. Daily Convenience.",
  heroSubheading:
    "Your daily meals, managed with a smarter and simpler tiffin subscription.",
  homepageIntro:
    "Choose veg or non-veg, morning or evening, and confirm each meal only when you need it. Unused tiffins carry forward until you consume them — a new month never expires your balance.",
  theme: {
    primary: "#8B0D1E",
    orange: "#F97316",
    green: "#16A34A",
    background: "#0A0A0A",
  },
  booking: {
    morningDeadline: "09:00",
    morningGraceMinutes: 10,
    eveningDeadline: "17:00",
    eveningGraceMinutes: 10,
    morningEnabled: true,
    eveningEnabled: true,
  },
  subscription: {
    defaultTwoTimeAllowance: 60,
    defaultOneTimeAllowance: 30,
    durationDays: 30,
    lockWhenExhausted: true,
    requireAdminApproval: true,
  },
  allowOnScreenOtp: true,
};

export async function getSettings(): Promise<WebsiteSettingsData> {
  const row = await prisma.websiteSettings.findUnique({ where: { id: "default" } });
  if (!row) return DEFAULT_SETTINGS;
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(row.data) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(data: WebsiteSettingsData) {
  await prisma.websiteSettings.upsert({
    where: { id: "default" },
    update: { data: JSON.stringify(data) },
    create: { id: "default", data: JSON.stringify(data) },
  });
}

export function parseHm(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return { hours: h || 0, minutes: m || 0 };
}
