import { NextRequest, NextResponse } from "next/server";
import { hashPassword, requireAdmin, setAdminCookie, signAdminSession, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { currentPassword, newPassword } = await req.json();
  if (typeof newPassword !== "string" || newPassword.length < 12) {
    return NextResponse.json({ error: "New password must be at least 12 characters" }, { status: 400 });
  }
  if (!(await verifyPassword(String(currentPassword || ""), auth.admin.passwordHash))) {
    return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
  }
  await prisma.adminUser.update({
    where: { id: auth.admin.id },
    data: { passwordHash: await hashPassword(newPassword), mustChangePassword: false },
  });
  const token = await signAdminSession({
    role: "admin",
    adminId: auth.admin.id,
    username: auth.admin.username,
    mustChangePassword: false,
  });
  await setAdminCookie(token);
  await writeAudit({
    adminId: auth.admin.id,
    action: "PASSWORD_CHANGE",
    entity: "AdminUser",
    entityId: auth.admin.id,
  });
  return NextResponse.json({ ok: true });
}
