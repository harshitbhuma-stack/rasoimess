import { prisma } from "./prisma";

export async function writeAudit(params: {
  adminId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  details?: unknown;
  ip?: string | null;
}) {
  await prisma.adminAuditLog.create({
    data: {
      adminId: params.adminId ?? undefined,
      action: params.action,
      entity: params.entity,
      entityId: params.entityId ?? undefined,
      details: params.details ? JSON.stringify(params.details) : undefined,
      ip: params.ip ?? undefined,
    },
  });
}
