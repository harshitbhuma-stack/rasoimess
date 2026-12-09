import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const cols = await prisma.$queryRawUnsafe(
  `SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND (
       (TABLE_NAME = 'subscription_plans' AND COLUMN_NAME IN ('dietMode','menuConfig','packaging','lunchEnabled'))
       OR (TABLE_NAME = 'daily_bookings' AND COLUMN_NAME = 'deliverySlot')
     )`,
);
const tables = await prisma.$queryRawUnsafe(
  `SELECT TABLE_NAME FROM information_schema.TABLES
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME IN ('demo_bookings','plan_nonveg_dishes','_prisma_migrations','customers','subscription_plans')`,
);
let migrations = [];
try {
  migrations = await prisma.$queryRawUnsafe(
    "SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY started_at",
  );
} catch (error) {
  migrations = [{ error: error instanceof Error ? error.message : String(error) }];
}
const counts = await prisma.$queryRawUnsafe(
  "SELECT (SELECT COUNT(*) FROM customers) AS customers, (SELECT COUNT(*) FROM subscription_plans) AS plans",
);
console.log(JSON.stringify({ cols, tables, migrations, counts }, (_, value) => (typeof value === "bigint" ? Number(value) : value), 2));
await prisma.$disconnect();
