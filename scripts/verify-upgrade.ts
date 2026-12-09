import { prisma } from "../src/lib/prisma";
import { ensureCanonicalPlans } from "../src/lib/ensure-plans";
import { bookingWindowStatus } from "../src/lib/windows";
import { DEFAULT_SETTINGS } from "../src/lib/settings";
import { parseMenuConfig } from "../src/lib/plan-config";

function atIst(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return new Date(2026, 11, 9, h || 0, m || 0, 0);
}

async function main() {
  const before = await prisma.customer.count();
  await ensureCanonicalPlans();
  const plans = await prisma.subscriptionPlan.findMany({
    where: { slug: { in: ["basic-veg-two", "standard-veg-two", "deluxe-veg-two", "royal-premium-veg-two"] } },
    orderBy: { sortOrder: "asc" },
    include: { nonVegDishes: true },
  });
  const summary = plans.map((plan) => {
    const menu = parseMenuConfig(plan.menuConfig);
    return {
      name: plan.name,
      priceRupees: plan.pricePaise / 100,
      tiffins: plan.tiffinAllowance,
      packaging: plan.packaging,
      dietMode: plan.dietMode,
      lunch: `${plan.lunchEnabled}:${plan.lunchVeg}/${plan.lunchNonVeg}`,
      dinner: `${plan.dinnerEnabled}:${plan.dinnerVeg}/${plan.dinnerNonVeg}`,
      lunchItems: menu.lunch.map((item) => `${item.name} x${item.quantity}`),
      dinnerItems: menu.dinner.map((item) => `${item.name} x${item.quantity}`),
      specials: menu.specialDays.filter((day) => day.enabled).map((day) => day.day),
    };
  });

  const booking = DEFAULT_SETTINGS.booking;
  const windows = {
    lunchMidnight: bookingWindowStatus("MORNING", booking, atIst("00:10")).open,
    lunchNine: bookingWindowStatus("MORNING", booking, atIst("09:00")).open,
    lunchLate: bookingWindowStatus("MORNING", booking, atIst("09:01")).open,
    dinnerNoon: bookingWindowStatus("EVENING", booking, atIst("12:00")).open,
    dinnerFive: bookingWindowStatus("EVENING", booking, atIst("17:00")).open,
    dinnerLate: bookingWindowStatus("EVENING", booking, atIst("17:01")).open,
    lunchSlots: booking.lunchSlots,
    dinnerSlots: booking.dinnerSlots,
  };

  const phone = "9000000091";
  await prisma.demoBooking.deleteMany({ where: { phone } });
  const created = await prisma.demoBooking.create({
    data: {
      customerName: "Window Check",
      phone,
      address: "Test address, Rasoi lane",
      foodPreference: "VEG",
      meal: "LUNCH",
      deliveryDate: "2026-12-20",
      timeSlot: "10:00 AM – 11:00 AM",
      amountPaise: 8000,
      menuSnapshot: "[]",
      status: "PENDING",
    },
  });
  let duplicate = "allowed";
  try {
    await prisma.demoBooking.create({
      data: {
        customerName: "Window Check",
        phone,
        address: "Test address, Rasoi lane",
        foodPreference: "NONVEG",
        meal: "LUNCH",
        deliveryDate: "2026-12-20",
        timeSlot: "12:00 PM – 01:00 PM",
        amountPaise: 8000,
        menuSnapshot: "[]",
        status: "PENDING",
      },
    });
  } catch {
    duplicate = "blocked";
  }
  await prisma.demoBooking.deleteMany({ where: { phone } });
  const after = await prisma.customer.count();
  const leftover = await prisma.demoBooking.count({ where: { phone } });
  console.log(JSON.stringify({ before, after, leftover, created: created.id, duplicate, windows, summary }, null, 2));
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
