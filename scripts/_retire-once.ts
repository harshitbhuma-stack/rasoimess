import { prisma } from "../src/lib/prisma";
import { retireCustomerAccess } from "../src/lib/customer-account";

async function main() {
  const id = "cmxgiwzw6000k109lxs0n9x3x";
  const before = await prisma.customer.findUnique({
    where: { id },
    include: { user: true, payments: true },
  });
  if (!before) throw new Error("missing");
  const result = await retireCustomerAccess(id);
  const after = await prisma.customer.findUnique({
    where: { id },
    include: {
      user: true,
      payments: { select: { id: true, amountPaise: true, status: true, method: true } },
    },
  });
  const visible = await prisma.customer.count({
    where: { archivedAt: null, fullName: { contains: "Prajjwalit" } },
  });
  const login = await prisma.customer.findUnique({ where: { phone: "6262729667" } });
  console.log(
    JSON.stringify(
      {
        before: {
          status: before.status,
          archived: Boolean(before.archivedAt),
          user: Boolean(before.user),
          payments: before.payments.length,
          phoneStillLive: before.phone === "6262729667",
        },
        result: { already: result.already },
        after: {
          status: after?.status,
          archived: Boolean(after?.archivedAt),
          user: Boolean(after?.user),
          payments: after?.payments,
          phoneFreed: after?.phone.startsWith("retired-"),
        },
        visible,
        phoneReusable: !login,
      },
      null,
      2,
    ),
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
