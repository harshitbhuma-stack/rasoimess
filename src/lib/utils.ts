import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINRFromPaise(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);
}

export function formatINR(rupees: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(rupees);
}

export function normalizePhone(input: string) {
  const digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

export function isValidIndianMobile(phone: string) {
  return /^[6-9]\d{9}$/.test(phone);
}

export function remainingTiffins(allowance: number, used: number) {
  return Math.max(0, allowance - used);
}

export function mealLabel(meal: string) {
  return meal === "MORNING" ? "Morning" : meal === "EVENING" ? "Evening" : meal;
}

export function timingAllows(mealTiming: string, meal: "MORNING" | "EVENING") {
  if (mealTiming === "BOTH") return true;
  return mealTiming === meal;
}

export function csvEscape(value: string | number | boolean | null | undefined) {
  const s = String(value ?? "");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
