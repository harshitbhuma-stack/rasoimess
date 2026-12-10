import { prisma } from "./prisma";
import { addDaysKey, istDateKey } from "./ist";

const OPEN = ["PENDING", "APPROVED"] as const;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: string) {
  if (!DATE_KEY.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === (m || 1) - 1 && dt.getUTCDate() === d;
}

export function inclusiveDays(start: string, end: string) {
  const [y, m, d] = start.split("-").map(Number);
  const [y2, m2, d2] = end.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y, m - 1, d)) / 86400000) + 1;
}

export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && bStart <= aEnd;
}

export async function approvedVacationsFor(customerIds: string[]) {
  if (!customerIds.length) return [];
  return prisma.vacationRequest.findMany({
    where: { status: "APPROVED", customerId: { in: customerIds } },
    select: { customerId: true, startDate: true, endDate: true },
  });
}

export function dateCovered(
  vacations: { customerId: string; startDate: string; endDate: string }[],
  customerId: string,
  date: string,
) {
  return vacations.some((row) => row.customerId === customerId && row.startDate <= date && row.endDate >= date);
}

export async function deliveryBlockReason(customerId: string, date: string) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { status: true, archivedAt: true },
  });
  if (!customer || customer.archivedAt) return "This account is not active.";
  if (customer.status === "PAUSED") return "Tiffin service is paused until the mess resumes it.";
  if (customer.status !== "ACTIVE") return "Account is not active yet.";
  const vacation = await prisma.vacationRequest.findFirst({
    where: { customerId, status: "APPROVED", startDate: { lte: date }, endDate: { gte: date } },
  });
  if (vacation) return `Tiffin service is on vacation until ${vacation.endDate}.`;
  return null;
}

async function assertRange(customerId: string, startDate: string, endDate: string, excludeId?: string, admin = false) {
  if (!isDateKey(startDate) || !isDateKey(endDate) || endDate < startDate) {
    return "Choose a valid start date and an end date on or after it.";
  }
  const span = inclusiveDays(startDate, endDate);
  if (span > (admin ? 366 : 180)) return "That vacation is longer than the allowed range.";
  if (!admin && startDate < istDateKey()) return "Vacation can start today or later.";
  const open = await prisma.vacationRequest.findMany({
    where: {
      customerId,
      status: { in: [...OPEN] },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });
  if (open.some((row) => rangesOverlap(startDate, endDate, row.startDate, row.endDate))) {
    return "Those dates overlap another vacation request.";
  }
  return null;
}

export async function holdMealsForVacation(customerId: string, startDate: string, endDate: string) {
  await prisma.dailyMealRecord.updateMany({
    where: {
      customerId,
      mealDate: { gte: startDate, lte: endDate },
      status: "Scheduled",
      countedAt: null,
    },
    data: { status: "Cancelled", note: "Vacation hold" },
  });
  await prisma.dailyBooking.updateMany({
    where: { customerId, serviceDate: { gte: startDate, lte: endDate }, deducted: false },
    data: { wantsTiffin: false },
  });
}

export async function releaseVacationHold(customerId: string, startDate: string, endDate: string) {
  const today = istDateKey();
  const from = startDate > today ? startDate : today;
  if (from > endDate) return;
  await prisma.dailyMealRecord.deleteMany({
    where: {
      customerId,
      mealDate: { gte: from, lte: endDate },
      countedAt: null,
      status: "Cancelled",
      note: "Vacation hold",
    },
  });
}

export async function createVacation(input: {
  customerId: string;
  startDate: string;
  endDate: string;
  reason?: string;
  source: "CUSTOMER" | "ADMIN";
  reviewedBy?: string;
}) {
  const admin = input.source === "ADMIN";
  const error = await assertRange(input.customerId, input.startDate, input.endDate, undefined, admin);
  if (error) return { ok: false as const, error };
  const customer = await prisma.customer.findFirst({
    where: { id: input.customerId, archivedAt: null },
    select: { id: true },
  });
  if (!customer) return { ok: false as const, error: "Customer not found." };
  const status = admin ? "APPROVED" : "PENDING";
  const created = await prisma.vacationRequest.create({
    data: {
      customerId: input.customerId,
      startDate: input.startDate,
      endDate: input.endDate,
      reason: input.reason?.trim() || null,
      status,
      source: input.source,
      reviewedBy: admin ? input.reviewedBy || null : null,
    },
  });
  if (status === "APPROVED") await holdMealsForVacation(input.customerId, input.startDate, input.endDate);
  return { ok: true as const, vacation: created };
}

export async function reviewVacation(input: {
  id: string;
  action: "approve" | "reject" | "cancel" | "edit";
  adminId: string;
  startDate?: string;
  endDate?: string;
  reviewNote?: string;
}) {
  const existing = await prisma.vacationRequest.findUnique({ where: { id: input.id } });
  if (!existing) return { ok: false as const, error: "Vacation request not found." };

  if (input.action === "edit") {
    const startDate = input.startDate || existing.startDate;
    const endDate = input.endDate || existing.endDate;
    const error = await assertRange(existing.customerId, startDate, endDate, existing.id, true);
    if (error) return { ok: false as const, error };
    if (existing.status === "APPROVED") await releaseVacationHold(existing.customerId, existing.startDate, existing.endDate);
    const updated = await prisma.vacationRequest.update({
      where: { id: existing.id },
      data: { startDate, endDate, reviewNote: input.reviewNote?.trim() || existing.reviewNote, reviewedBy: input.adminId },
    });
    if (updated.status === "APPROVED") await holdMealsForVacation(updated.customerId, updated.startDate, updated.endDate);
    return { ok: true as const, vacation: updated };
  }

  if (input.action === "approve") {
    if (existing.status !== "PENDING") return { ok: false as const, error: "Only a pending request can be approved." };
    const updated = await prisma.vacationRequest.update({
      where: { id: existing.id },
      data: { status: "APPROVED", reviewedBy: input.adminId, reviewNote: input.reviewNote?.trim() || null },
    });
    await holdMealsForVacation(updated.customerId, updated.startDate, updated.endDate);
    return { ok: true as const, vacation: updated };
  }

  if (input.action === "reject" || input.action === "cancel") {
    if (!["PENDING", "APPROVED"].includes(existing.status)) {
      return { ok: false as const, error: "That vacation is already closed." };
    }
    if (existing.status === "APPROVED") await releaseVacationHold(existing.customerId, existing.startDate, existing.endDate);
    const updated = await prisma.vacationRequest.update({
      where: { id: existing.id },
      data: {
        status: input.action === "reject" ? "REJECTED" : "CANCELLED",
        reviewedBy: input.adminId,
        reviewNote: input.reviewNote?.trim() || null,
      },
    });
    return { ok: true as const, vacation: updated };
  }

  return { ok: false as const, error: "Unknown action." };
}

export async function cancelOwnPendingVacation(customerId: string, id: string) {
  const existing = await prisma.vacationRequest.findFirst({ where: { id, customerId } });
  if (!existing) return { ok: false as const, error: "Vacation request not found." };
  if (existing.status !== "PENDING") return { ok: false as const, error: "Only a pending request can be cancelled here." };
  const updated = await prisma.vacationRequest.update({ where: { id }, data: { status: "CANCELLED" } });
  return { ok: true as const, vacation: updated };
}

export function vacationWindow(start = istDateKey(), days = 10) {
  return { startDate: start, endDate: addDaysKey(start, days - 1) };
}
