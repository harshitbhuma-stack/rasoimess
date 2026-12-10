import { PrismaClient } from "@prisma/client";
import { assertTidbUrl } from "./tidb";

assertTidbUrl(process.env.DATABASE_URL);

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** TiDB Cloud round-trips can exceed Prisma's 5s interactive-transaction default. */
export const tidbTransaction = { maxWait: 15_000, timeout: 30_000 };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    transactionOptions: tidbTransaction,
    datasources: {
      db: { url: process.env.DATABASE_URL },
    },
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
