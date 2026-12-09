import { prisma } from "./prisma";
import type { MenuLine } from "./plan-config";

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
    lunchWindowStart: string;
    lunchWindowEnd: string;
    dinnerWindowStart: string;
    dinnerWindowEnd: string;
    lunchSlots: string[];
    dinnerSlots: string[];
  };
  demo: {
    pricePaise: number;
    vegItems: MenuLine[];
    nonVegItems: MenuLine[];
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
    lunchWindowStart: "00:00",
    lunchWindowEnd: "09:00",
    dinnerWindowStart: "12:00",
    dinnerWindowEnd: "17:00",
    lunchSlots: ["10:00 AM – 11:00 AM", "12:00 PM – 01:00 PM", "02:00 PM – 03:00 PM"],
    dinnerSlots: ["08:00 PM – 09:00 PM"],
  },
  demo: {
    pricePaise: 8000,
    vegItems: [
      { category: "Rice", name: "Rice", quantity: "1" },
      { category: "Dal", name: "Dal", quantity: "1" },
      { category: "Sabji", name: "Seasonal Sabji", quantity: "1" },
      { category: "Roti", name: "Roti", quantity: "3" },
    ],
    nonVegItems: [
      { category: "Rice", name: "Rice", quantity: "1" },
      { category: "Dal", name: "Dal", quantity: "1" },
      { category: "Non-Veg", name: "Non-Veg Dish", quantity: "1" },
      { category: "Roti", name: "Roti", quantity: "3" },
    ],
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

function asLines(value: unknown, fallback: MenuLine[]) {
  if (!Array.isArray(value)) return fallback;
  const lines = value
    .map((row) => {
      const item = row as MenuLine;
      return {
        category: String(item?.category || "").trim().slice(0, 40),
        name: String(item?.name || "").trim().slice(0, 120),
        quantity: String(item?.quantity || "1").trim().slice(0, 20) || "1",
      };
    })
    .filter((row) => row.category && row.name)
    .slice(0, 20);
  return lines.length ? lines : fallback;
}

function asSlots(value: unknown, fallback: string[]) {
  const slots = Array.isArray(value) ? value : String(value || "").split(/\n|,/);
  const clean = slots.map((slot) => String(slot).trim()).filter(Boolean).slice(0, 12);
  return clean.length ? clean : fallback;
}

export function normalizeSettings(input: Partial<WebsiteSettingsData> | null | undefined): WebsiteSettingsData {
  const parsed = input || {};
  const booking = { ...DEFAULT_SETTINGS.booking, ...(parsed.booking || {}) };
  if (!parsed.booking?.lunchWindowEnd && parsed.booking?.morningDeadline) {
    booking.lunchWindowEnd = parsed.booking.morningDeadline;
  }
  if (!parsed.booking?.dinnerWindowEnd && parsed.booking?.eveningDeadline) {
    booking.dinnerWindowEnd = parsed.booking.eveningDeadline;
  }
  booking.lunchWindowStart = validHm(booking.lunchWindowStart) ? booking.lunchWindowStart : DEFAULT_SETTINGS.booking.lunchWindowStart;
  booking.lunchWindowEnd = validHm(booking.lunchWindowEnd) ? booking.lunchWindowEnd : DEFAULT_SETTINGS.booking.lunchWindowEnd;
  booking.dinnerWindowStart = validHm(booking.dinnerWindowStart) ? booking.dinnerWindowStart : DEFAULT_SETTINGS.booking.dinnerWindowStart;
  booking.dinnerWindowEnd = validHm(booking.dinnerWindowEnd) ? booking.dinnerWindowEnd : DEFAULT_SETTINGS.booking.dinnerWindowEnd;
  booking.lunchSlots = asSlots(booking.lunchSlots, DEFAULT_SETTINGS.booking.lunchSlots);
  booking.dinnerSlots = asSlots(booking.dinnerSlots, DEFAULT_SETTINGS.booking.dinnerSlots);
  const demo = { ...DEFAULT_SETTINGS.demo, ...(parsed.demo || {}) };
  const price = Number(demo.pricePaise);
  demo.pricePaise = Number.isFinite(price) && price >= 100 ? Math.round(price) : DEFAULT_SETTINGS.demo.pricePaise;
  demo.vegItems = asLines(demo.vegItems, DEFAULT_SETTINGS.demo.vegItems);
  demo.nonVegItems = asLines(demo.nonVegItems, DEFAULT_SETTINGS.demo.nonVegItems);
  return {
    ...DEFAULT_SETTINGS,
    ...parsed,
    theme: { ...DEFAULT_SETTINGS.theme, ...(parsed.theme || {}) },
    booking,
    subscription: { ...DEFAULT_SETTINGS.subscription, ...(parsed.subscription || {}) },
    demo,
  };
}

export async function getSettings(): Promise<WebsiteSettingsData> {
  const row = await prisma.websiteSettings.findUnique({ where: { id: "default" } });
  if (!row) return DEFAULT_SETTINGS;
  try {
    return normalizeSettings(JSON.parse(row.data));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(data: WebsiteSettingsData) {
  const normalized = normalizeSettings(data);
  await prisma.websiteSettings.upsert({
    where: { id: "default" },
    update: { data: JSON.stringify(normalized) },
    create: { id: "default", data: JSON.stringify(normalized) },
  });
}

function validHm(hm: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(hm || ""));
}

export function parseHm(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return { hours: h || 0, minutes: m || 0 };
}
