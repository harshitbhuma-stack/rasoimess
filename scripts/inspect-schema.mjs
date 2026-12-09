import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const cols = await prisma.$queryRawUnsafe(
  "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subscription_plans'",
);
const tables = await prisma.$queryRawUnsafe(
  "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('demo_bookings','plan_nonveg_dishes','subscription_plans','customers','daily_bookings')",
);
let mig = [];
try {
  mig = await prisma.$queryRawUnsafe("SELECT migration_name, finished_at FROM _prisma_migrations");
} catch (error) {
  mig = [{ error: error instanceof Error ? error.message : String(error) }];
}
const bookingCols = await prisma.$queryRawUnsafe(
  "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'daily_bookings'",
);
console.log(JSON.stringify({ cols, tables, mig, bookingCols }, null, 2));
await prisma.$disconnect();
