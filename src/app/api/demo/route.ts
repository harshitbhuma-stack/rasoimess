import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { istDateKey } from "@/lib/ist";
import { isValidIndianMobile, normalizePhone } from "@/lib/utils";
import { hitRateLimit } from "@/lib/rate-limit";
import { bookingWindowStatus } from "@/lib/windows";

const schema = z.object({
  customerName: z.string().trim().min(2).max(80),
  phone: z.string(),
  address: z.string().trim().min(8).max(400),
  foodPreference: z.enum(["VEG", "NONVEG"]),
  meal: z.enum(["LUNCH", "DINNER"]),
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeSlot: z.string().trim().min(3).max(40),
});

export async function GET() {
  const settings = await getSettings();
  const lunch = bookingWindowStatus("MORNING", settings.booking);
  const dinner = bookingWindowStatus("EVENING", settings.booking);
  return NextResponse.json({
    pricePaise: settings.demo.pricePaise,
    vegItems: settings.demo.vegItems,
    nonVegItems: settings.demo.nonVegItems,
    lunch,
    dinner,
    today: istDateKey(),
  });
}

export async function POST(req: NextRequest) {
  const allowed = await hitRateLimit(`demo:${req.ip ?? "x"}`, 12, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "Too many demo bookings. Please try again later." }, { status: 429 });

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Complete every field before confirming." }, { status: 400 });

  const phone = normalizePhone(parsed.data.phone);
  if (!isValidIndianMobile(phone)) {
    return NextResponse.json({ error: "Enter a valid 10-digit Indian mobile number." }, { status: 400 });
  }
  if (parsed.data.deliveryDate < istDateKey()) {
    return NextResponse.json({ error: "Choose today or a future delivery date." }, { status: 400 });
  }

  const settings = await getSettings();
  const service = parsed.data.meal === "LUNCH" ? "MORNING" : "EVENING";
  const window = bookingWindowStatus(service, settings.booking);
  if (!window.open) return NextResponse.json({ error: window.message }, { status: 400 });
  if (!window.slots.includes(parsed.data.timeSlot)) {
    return NextResponse.json({ error: "Choose one of the available delivery slots." }, { status: 400 });
  }

  const items = parsed.data.foodPreference === "VEG" ? settings.demo.vegItems : settings.demo.nonVegItems;
  const amountPaise = settings.demo.pricePaise;

  try {
    const booking = await prisma.demoBooking.create({
      data: {
        customerName: parsed.data.customerName,
        phone,
        address: parsed.data.address,
        foodPreference: parsed.data.foodPreference,
        meal: parsed.data.meal,
        deliveryDate: parsed.data.deliveryDate,
        timeSlot: parsed.data.timeSlot,
        amountPaise,
        menuSnapshot: JSON.stringify(items),
        status: "PENDING",
      },
    });
    return NextResponse.json({ ok: true, booking });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "A demo booking for this mobile number, date and meal already exists." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "Could not save the demo booking." }, { status: 500 });
  }
}
