import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  ensureBootstrapAdmin,
  setAdminCookie,
  signAdminSession,
  verifyPassword,
} from "@/lib/auth";
import { hitRateLimit } from "@/lib/rate-limit";
import { writeAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const allowed = await hitRateLimit(`admin-login:${req.ip ?? "x"}`, 10, 15 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "Too many login attempts" }, { status: 429 });

  await ensureBootstrapAdmin();
  const { username, password } = await req.json();
  const admin = await prisma.adminUser.findUnique({ where: { username: String(username || "") } });
  if (!admin || !(await verifyPassword(String(password || ""), admin.passwordHash))) {
    return NextResponse.json({ error: "Invalid administrator credentials" }, { status: 401 });
  }

  await prisma.adminUser.update({
    where: { id: admin.id },
    data: { lastLoginAt: new Date() },
  });
  const token = await signAdminSession({
    role: "admin",
    adminId: admin.id,
    username: admin.username,
    mustChangePassword: admin.mustChangePassword,
  });
  await setAdminCookie(token);
  await writeAudit({
    adminId: admin.id,
    action: "LOGIN",
    entity: "AdminUser",
    entityId: admin.id,
    ip: req.ip,
  });
  return NextResponse.json({ ok: true, mustChangePassword: admin.mustChangePassword });
}
