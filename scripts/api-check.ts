import { SignJWT } from "jose";
import { prisma } from "../src/lib/prisma";
import { bookingWindowStatus } from "../src/lib/windows";
import { DEFAULT_SETTINGS } from "../src/lib/settings";

const base = "http://localhost:3000";
const phone = "9000000099";

function atIst(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return new Date(2026, 11, 9, h || 0, m || 0, 0);
}

async function main() {
  const results: Record<string, unknown> = {};
  const booking = DEFAULT_SETTINGS.booking;
  results.windows = {
    lunchOpenAtMidnight: bookingWindowStatus("MORNING", booking, atIst("00:00")).open,
    lunchOpenAtNine: bookingWindowStatus("MORNING", booking, atIst("09:00")).open,
    lunchClosedAfterNine: bookingWindowStatus("MORNING", booking, atIst("09:01")).open,
    dinnerOpenAtNoon: bookingWindowStatus("EVENING", booking, atIst("12:00")).open,
    dinnerOpenAtFive: bookingWindowStatus("EVENING", booking, atIst("17:00")).open,
    dinnerClosedAfterFive: bookingWindowStatus("EVENING", booking, atIst("17:01")).open,
    lunchSlots: booking.lunchSlots.length,
    dinnerSlots: booking.dinnerSlots.length,
  };

  const plansRes = await fetch(`${base}/api/plans`);
  const plansBody = await plansRes.json();
  results.plans = (plansBody.plans || []).map((plan: { name: string; pricePaise: number; tiffinAllowance: number; menu: { lunch: { name: string }[]; dinner: { name: string }[]; specialDays: { day: string }[] } }) => ({
    name: plan.name,
    rupees: plan.pricePaise / 100,
    tiffins: plan.tiffinAllowance,
    lunch: plan.menu.lunch.map((item) => item.name),
    dinner: plan.menu.dinner.map((item) => item.name),
    specials: plan.menu.specialDays.map((day) => day.day),
  }));

  const demo = await (await fetch(`${base}/api/demo`)).json();
  results.demoCatalog = {
    rupees: demo.pricePaise / 100,
    veg: demo.vegItems?.map((item: { name: string }) => item.name),
    nonveg: demo.nonVegItems?.map((item: { name: string }) => item.name),
    lunchSlots: demo.lunch?.slots,
    dinnerSlots: demo.dinner?.slots,
    lunchOpen: demo.lunch?.open,
    dinnerOpen: demo.dinner?.open,
    bothMessages: Boolean(demo.lunch?.message && demo.dinner?.message),
  };

  const incomplete = await fetch(`${base}/api/demo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ foodPreference: "VEG" }),
  });
  results.incompleteStatus = incomplete.status;

  const row = await prisma.websiteSettings.findUnique({ where: { id: "default" } });
  if (!row) throw new Error("settings missing");
  const original = row.data;
  const widened = JSON.parse(original);
  widened.booking.lunchWindowStart = "00:00";
  widened.booking.lunchWindowEnd = "23:59";
  widened.booking.dinnerWindowStart = "00:00";
  widened.booking.dinnerWindowEnd = "23:59";
  await prisma.websiteSettings.update({ where: { id: "default" }, data: { data: JSON.stringify(widened) } });

  try {
    await prisma.demoBooking.deleteMany({ where: { phone } });
    const payload = {
      customerName: "Window Check",
      phone,
      address: "12 Rasoi Lane, Lucknow",
      foodPreference: "VEG",
      meal: "LUNCH",
      deliveryDate: demo.today,
      timeSlot: "10:00 AM – 11:00 AM",
    };
    const veg = await fetch(`${base}/api/demo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const vegBody = await veg.json();
    const non = await fetch(`${base}/api/demo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, foodPreference: "NONVEG", meal: "DINNER", timeSlot: "08:00 PM – 09:00 PM" }),
    });
    const nonBody = await non.json();
    const dup = await fetch(`${base}/api/demo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const badSlot = await fetch(`${base}/api/demo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, meal: "DINNER", timeSlot: "10:00 AM – 11:00 AM", deliveryDate: "2026-12-21" }),
    });
    const saved = await prisma.demoBooking.findMany({ where: { phone }, select: { foodPreference: true, meal: true, amountPaise: true, status: true } });
    results.bookings = {
      veg: veg.status,
      vegAmount: vegBody.booking?.amountPaise,
      non: non.status,
      nonAmount: nonBody.booking?.amountPaise,
      duplicate: dup.status,
      badSlot: badSlot.status,
      saved,
    };

    const admin = await prisma.adminUser.findFirst({ select: { id: true, username: true } });
    if (!admin) throw new Error("no admin");
    const token = await new SignJWT({
      role: "admin",
      adminId: admin.id,
      username: admin.username,
      mustChangePassword: false,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(new TextEncoder().encode(process.env.AUTH_SECRET));
    const adminPlans = await fetch(`${base}/api/admin/plans`, { headers: { cookie: `rasoi_admin=${token}` } });
    const adminBody = await adminPlans.json();
    const basic = (adminBody.plans || []).find((plan: { slug: string }) => plan.slug === "basic-veg-two");
    const patched = await fetch(`${base}/api/admin/plans`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie: `rasoi_admin=${token}` },
      body: JSON.stringify({
        id: basic.id,
        name: basic.name,
        priceRupees: basic.pricePaise / 100,
        tiffinAllowance: basic.tiffinAllowance,
        packaging: basic.packaging,
        lunchEnabled: basic.lunchEnabled,
        dinnerEnabled: basic.dinnerEnabled,
        lunchVeg: basic.lunchVeg,
        lunchNonVeg: basic.lunchNonVeg,
        dinnerVeg: basic.dinnerVeg,
        dinnerNonVeg: basic.dinnerNonVeg,
        lunch: JSON.parse(basic.menuConfig).lunch,
        dinner: JSON.parse(basic.menuConfig).dinner,
        sundaySpecial: JSON.parse(basic.menuConfig).sundaySpecial,
        specialDays: JSON.parse(basic.menuConfig).specialDays,
        dishes: basic.nonVegDishes,
        description: basic.description,
        sortOrder: basic.sortOrder,
        isActive: true,
      }),
    });
    results.admin = { list: adminPlans.status, planCount: adminBody.plans?.length, save: patched.status, basicPrice: basic.pricePaise };
    const demoAdmin = await fetch(`${base}/api/admin/demo?q=${phone}`, { headers: { cookie: `rasoi_admin=${token}` } });
    const demoAdminBody = await demoAdmin.json();
    const first = demoAdminBody.bookings?.[0];
    const statusUpdate = await fetch(`${base}/api/admin/demo`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie: `rasoi_admin=${token}` },
      body: JSON.stringify({ id: first.id, status: "CONFIRMED" }),
    });
    results.demoAdmin = { list: demoAdmin.status, found: demoAdminBody.bookings?.length, confirm: statusUpdate.status };
  } finally {
    await prisma.websiteSettings.update({ where: { id: "default" }, data: { data: original } });
    await prisma.demoBooking.deleteMany({ where: { phone } });
  }

  const closed = await fetch(`${base}/api/demo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customerName: "Late Check",
      phone: "9000000098",
      address: "12 Rasoi Lane, Lucknow",
      foodPreference: "VEG",
      meal: "LUNCH",
      deliveryDate: demo.today,
      timeSlot: "10:00 AM – 11:00 AM",
    }),
  });
  const closedBody = await closed.json();
  results.closedAfterRestore = { status: closed.status, error: closedBody.error };
  results.customers = await prisma.customer.count();
  console.log(JSON.stringify(results, null, 2));
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
