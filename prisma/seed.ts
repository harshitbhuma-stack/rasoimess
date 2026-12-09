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
    { name: "Basic Veg", slug: "basic-veg-two", foodPreference: "VEG", mealTiming: "BOTH", tiffinAllowance: 60, pricePaise: 220000, sortOrder: 1, description: "Two-time veg tiffin · 60 meals" },
    { name: "Standard Veg", slug: "standard-veg-two", foodPreference: "VEG", mealTiming: "BOTH", tiffinAllowance: 60, pricePaise: 250000, sortOrder: 2, description: "Two-time veg tiffin · 60 meals" },
    { name: "Deluxe Veg", slug: "deluxe-veg-two", foodPreference: "VEG", mealTiming: "BOTH", tiffinAllowance: 60, pricePaise: 300000, sortOrder: 3, description: "Two-time veg tiffin · 60 meals" },
    { name: "Royal Premium", slug: "royal-premium-veg-two", foodPreference: "VEG", mealTiming: "BOTH", tiffinAllowance: 60, pricePaise: 400000, sortOrder: 4, description: "Two-time veg tiffin · 60 meals" },
    { name: "Standard Non-Veg", slug: "standard-nonveg-two", foodPreference: "NONVEG", mealTiming: "BOTH", tiffinAllowance: 60, pricePaise: 270000, sortOrder: 5, description: "Two-time non-veg tiffin · 60 meals" },
    { name: "Deluxe Non-Veg", slug: "deluxe-nonveg-two", foodPreference: "NONVEG", mealTiming: "BOTH", tiffinAllowance: 60, pricePaise: 330000, sortOrder: 6, description: "Two-time non-veg tiffin · 60 meals" },
    { name: "Royal VIP Non-Veg", slug: "royal-vip-nonveg-two", foodPreference: "NONVEG", mealTiming: "BOTH", tiffinAllowance: 60, pricePaise: 400000, sortOrder: 7, description: "Two-time non-veg tiffin · 60 meals" },
    { name: "Basic Veg One-Time", slug: "basic-veg-one", foodPreference: "VEG", mealTiming: "MORNING", tiffinAllowance: 30, pricePaise: 150000, sortOrder: 11, isSpecial: false, description: "One-time veg · 30 meals. Price is independently configured, not half of two-time." },
    { name: "Standard Veg One-Time", slug: "standard-veg-one", foodPreference: "VEG", mealTiming: "EVENING", tiffinAllowance: 30, pricePaise: 170000, sortOrder: 12, description: "One-time veg · 30 meals. Independent one-time price." },
    { name: "Standard Non-Veg One-Time", slug: "standard-nonveg-one", foodPreference: "NONVEG", mealTiming: "MORNING", tiffinAllowance: 30, pricePaise: 190000, sortOrder: 13, description: "One-time non-veg · 30 meals. Independent one-time price." },
  ];

  for (const plan of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { slug: plan.slug },
      update: plan,
      create: plan,
    });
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
