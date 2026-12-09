import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.$executeRawUnsafe("CREATE DATABASE IF NOT EXISTS rasoi_mess");
  const rows = await prisma.$queryRawUnsafe<{ Database: string }[]>("SHOW DATABASES");
  console.log("databases:", rows.map((r) => r.Database || Object.values(r)[0]).join(", "));
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
