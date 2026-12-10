import { prisma } from "../src/lib/prisma";

async function main() {
  const cols = await prisma.$queryRawUnsafe<Array<{ COLUMN_NAME: string }>>(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'customers' AND COLUMN_NAME IN ('planKind','paymentStatus','billedAmountPaise','serviceStartDate','pausedAt','pauseNote','resumedAt','archivedAt')",
  );
  const tables = await prisma.$queryRawUnsafe<Array<{ TABLE_NAME: string }>>(
    "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('vacation_requests','payments','tiffin_transactions','admin_audit_logs')",
  );
  const people = await prisma.customer.findMany({
    where: { fullName: { contains: "Prajjwalit" } },
    select: { id: true, fullName: true, phone: true, status: true, archivedAt: true },
  });
  const phones = await prisma.customer.findMany({
    where: { phone: { in: ["9876504321", "9876504322"] } },
    select: { id: true, fullName: true, phone: true, status: true },
  });
  const vacations = await prisma.vacationRequest.count();
  const id = people[0]?.id;
  const related = id
    ? {
        users: await prisma.user.count({ where: { customerId: id } }),
        meals: await prisma.dailyMealRecord.groupBy({ by: ["status"], where: { customerId: id }, _count: true }),
        payments: await prisma.payment.count({ where: { customerId: id } }),
        subs: await prisma.subscription.findMany({ where: { customerId: id }, select: { status: true, allowance: true, usedTiffins: true } }),
        scheduled: await prisma.dailyMealRecord.count({ where: { customerId: id, status: "Scheduled" } }),
      }
    : null;
  console.log(JSON.stringify({ cols, tables, people, phones, vacations, related }, null, 2));
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
