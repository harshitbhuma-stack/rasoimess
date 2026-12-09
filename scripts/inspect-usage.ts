import { prisma } from "../src/lib/prisma";

async function main() {
  const subs = await prisma.subscription.findMany({
    select: { id: true, status: true, plan: { select: { slug: true, name: true } }, customer: { select: { fullName: true, phone: true } } },
  });
  const settings = await prisma.websiteSettings.findUnique({ where: { id: "default" } });
  const parsed = settings ? JSON.parse(settings.data) : null;
  console.log(
    JSON.stringify(
      {
        subs,
        booking: parsed?.booking,
        demo: parsed?.demo
          ? { pricePaise: parsed.demo.pricePaise, veg: parsed.demo.vegItems?.length, nonveg: parsed.demo.nonVegItems?.length }
          : null,
        demos: await prisma.demoBooking.count(),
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
