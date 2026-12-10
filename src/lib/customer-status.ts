export const PORTAL_STATUSES = ["Active", "Vacation", "Paused", "Payment Pending", "Inactive"] as const;
export type PortalStatus = (typeof PORTAL_STATUSES)[number];

export function portalStatus(input: {
  status: string;
  archivedAt?: Date | null;
  paymentStatus?: string | null;
  onVacation: boolean;
}): PortalStatus {
  if (input.archivedAt || input.status === "DISABLED") return "Inactive";
  if (input.status === "PAUSED") return "Paused";
  if (input.onVacation && input.status === "ACTIVE") return "Vacation";
  if (input.paymentStatus === "PENDING" && input.status === "ACTIVE") return "Payment Pending";
  if (input.status === "ACTIVE") return "Active";
  return "Inactive";
}
