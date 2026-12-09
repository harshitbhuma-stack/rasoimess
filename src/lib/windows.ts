import { nowIst } from "./ist";
import { parseHm, type WebsiteSettingsData } from "./settings";

export type ServiceMeal = "MORNING" | "EVENING";

type Windows = WebsiteSettingsData["booking"];

export function clockMinutes(hm: string) {
  const { hours, minutes } = parseHm(hm);
  return hours * 60 + minutes;
}

export function istClockMinutes(date = nowIst()) {
  return date.getHours() * 60 + date.getMinutes();
}

/** Inclusive window. An overnight range (end before start) wraps past midnight. */
export function isClockWindowOpen(start: string, end: string, at = nowIst()) {
  const now = istClockMinutes(at);
  const from = clockMinutes(start);
  const to = clockMinutes(end);
  if (to >= from) return now >= from && now <= to;
  return now >= from || now <= to;
}

export function isDeliveryWindowOpen(meal: ServiceMeal, booking: Windows, at = nowIst()) {
  if (meal === "MORNING") return isClockWindowOpen(booking.lunchWindowStart, booking.lunchWindowEnd, at);
  return isClockWindowOpen(booking.dinnerWindowStart, booking.dinnerWindowEnd, at);
}

export function slotsFor(meal: ServiceMeal, booking: Windows) {
  return meal === "MORNING" ? booking.lunchSlots : booking.dinnerSlots;
}

export function windowLabel(meal: ServiceMeal, booking: Windows) {
  const start = meal === "MORNING" ? booking.lunchWindowStart : booking.dinnerWindowStart;
  const end = meal === "MORNING" ? booking.lunchWindowEnd : booking.dinnerWindowEnd;
  return `${formatHm(start)} to ${formatHm(end)} IST`;
}

export function bookingWindowStatus(meal: ServiceMeal, booking: Windows, at = nowIst()) {
  const open = isDeliveryWindowOpen(meal, booking, at);
  const slots = slotsFor(meal, booking);
  const label = meal === "MORNING" ? "Lunch" : "Dinner";
  const hours = windowLabel(meal, booking);
  return {
    open,
    slots,
    label,
    hours,
    message: open
      ? `${label} booking is open from ${hours}.`
      : `${label} booking window is closed. Bookings are accepted from ${hours}.`,
  };
}

export function formatHm(hm: string) {
  const { hours, minutes } = parseHm(hm);
  const suffix = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 || 12;
  return `${hour12}:${String(minutes).padStart(2, "0")} ${suffix}`;
}
