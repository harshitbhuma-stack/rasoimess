import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

const COOKIE_CUSTOMER = "rasoi_customer";
const COOKIE_ADMIN = "rasoi_admin";

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not configured");
  return new TextEncoder().encode(s);
}

export type CustomerSession = { role: "customer"; customerId: string; phone: string };
export type AdminSession = { role: "admin"; adminId: string; username: string; mustChangePassword: boolean };

export async function signCustomerSession(payload: CustomerSession) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(secret());
}

export async function signAdminSession(payload: AdminSession) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret());
}

export async function setCustomerCookie(token: string) {
  cookies().set(COOKIE_CUSTOMER, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function setAdminCookie(token: string) {
  cookies().set(COOKIE_ADMIN, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export function clearCustomerCookie() {
  cookies().set(COOKIE_CUSTOMER, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export function clearAdminCookie() {
  cookies().set(COOKIE_ADMIN, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export async function getCustomerSession(): Promise<CustomerSession | null> {
  const token = cookies().get(COOKIE_CUSTOMER)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.role !== "customer" || !payload.customerId) return null;
    return payload as unknown as CustomerSession;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const token = cookies().get(COOKIE_ADMIN)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.role !== "admin" || !payload.adminId) return null;
    return payload as unknown as AdminSession;
  } catch {
    return null;
  }
}

export async function requireCustomer() {
  const s = await getCustomerSession();
  if (!s) return null;
  const customer = await prisma.customer.findUnique({
    where: { id: s.customerId },
    include: { addresses: true, subscriptions: { orderBy: { createdAt: "desc" }, include: { plan: true } } },
  });
  if (!customer || customer.archivedAt || customer.status === "DISABLED") return null;
  return { session: s, customer };
}

export async function requireAdmin() {
  const s = await getAdminSession();
  if (!s) return null;
  const admin = await prisma.adminUser.findUnique({ where: { id: s.adminId } });
  if (!admin) return null;
  return { session: s, admin };
}

export async function hashPassword(plain: string) {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

export async function ensureBootstrapAdmin() {
  const count = await prisma.adminUser.count();
  if (count > 0) return;
  const username = process.env.ADMIN_INITIAL_USERNAME;
  const password = process.env.ADMIN_INITIAL_PASSWORD;
  if (!username || !password) {
    throw new Error("ADMIN_INITIAL_USERNAME and ADMIN_INITIAL_PASSWORD must be set for first-time setup");
  }
  const admin = await prisma.adminUser.create({
    data: {
      username,
      passwordHash: await hashPassword(password),
      mustChangePassword: true,
    },
  });
  await prisma.user.create({
    data: { role: "ADMIN", adminUserId: admin.id },
  });
}
