import { prisma } from "./prisma";

export async function hitRateLimit(key: string, max: number, windowMs: number) {
  const since = new Date(Date.now() - windowMs);
  await prisma.rateLimitHit.deleteMany({ where: { createdAt: { lt: since } } });
  const count = await prisma.rateLimitHit.count({
    where: { key, createdAt: { gte: since } },
  });
  if (count >= max) return false;
  await prisma.rateLimitHit.create({ data: { key } });
  return true;
}
