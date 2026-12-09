import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_SETTINGS } from "../src/lib/settings";
import { assertTidbUrl } from "../src/lib/tidb";

assertTidbUrl(process.env.DATABASE_URL);
const prisma = new PrismaClient();

async function main() {
  const username = process.env.ADMIN_INITIAL_USERNAME || "user-rasoimessd43@4312";
  const password = process.env.ADMIN_INITIAL_PASSWORD || "Rasoimess@33445566uYt$₹";

  const existingAdmin = await prisma.adminUser.findUnique({ where: { username } });
  if (!existingAdmin) {
    const admin = await prisma.adminUser.create({
      data: {
        username,
        passwordHash: await bcrypt.hash(password, 12),
        mustChangePassword: true,
      },
    });
    await prisma.user.create({ data: { role: "ADMIN", adminUserId: admin.id } });
  } else if (!(await prisma.user.findUnique({ where: { adminUserId: existingAdmin.id } }))) {
    await prisma.user.create({ data: { role: "ADMIN", adminUserId: existingAdmin.id } });
  }

  const plans = [
    { name: "Basic Veg Plan", slug: "basic-veg-two", foodPreference: "VEG", mealTiming: "BOTH", tiffinAllowance: 60, pricePaise: 220000, sortOrder: 1, description: "Monthly veg tiffin with normal packing." },
    { name: "Standard Plan", slug: "standard-veg-two", foodPreference: "BOTH", mealTiming: "BOTH", tiffinAllowance: 60, pricePaise: 250000, sortOrder: 2, description: "Monthly tiffin with normal packing." },
    { name: "Deluxe Plan", slug: "deluxe-veg-two", foodPreference: "BOTH", mealTiming: "BOTH", tiffinAllowance: 60, pricePaise: 300000, sortOrder: 3, description: "Silver foil packing with salad, achar and papad." },
    { name: "Royal Premium / VIP Plan", slug: "royal-premium-veg-two", foodPreference: "BOTH", mealTiming: "BOTH", tiffinAllowance: 60, pricePaise: 400000, sortOrder: 4, description: "Silver foil packing — grand feast, with a separate dinner menu." },
  ];

  for (const plan of plans) {
    const existing = await prisma.subscriptionPlan.findUnique({ where: { slug: plan.slug } });
    if (!existing) await prisma.subscriptionPlan.create({ data: plan });
  }

  await prisma.websiteSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default", data: JSON.stringify(DEFAULT_SETTINGS) },
  });

  console.log("Seed complete. Admin username:", username);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
