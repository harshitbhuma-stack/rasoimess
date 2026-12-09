import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { monthRangeIst } from "@/lib/ist";
import { csvEscape, remainingTiffins } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const year = Number(url.searchParams.get("year") || new Date().getFullYear());
  const month = Number(url.searchParams.get("month") || new Date().getMonth() + 1);
  const asPdf = url.searchParams.get("format") === "pdf";
  const { start, end } = monthRangeIst(year, month);

  const customers = await prisma.customer.findMany({
    where: { archivedAt: null },
    include: {
      addresses: true,
      subscriptions: { orderBy: { createdAt: "desc" }, include: { plan: true }, take: 1 },
      payments: { where: { paidAt: { gte: start, lt: end }, status: "PAID" } },
      bookings: { where: { serviceDate: { gte: start.toISOString().slice(0, 10), lt: end.toISOString().slice(0, 10) } } },
    },
  });

  const rows = customers.map((c) => {
    const sub = c.subscriptions[0];
    const morning = c.bookings.filter((b) => b.meal === "MORNING" && b.wantsTiffin).length;
    const evening = c.bookings.filter((b) => b.meal === "EVENING" && b.wantsTiffin).length;
    const declined = c.bookings.filter((b) => !b.wantsTiffin).length;
    const paid = c.payments.reduce((a, p) => a + p.amountPaise, 0);
    const price = sub?.plan.pricePaise ?? 0;
    return {
      name: c.fullName,
      phone: c.phone,
      address: c.addresses[0]?.line || "",
      plan: sub?.plan.name || "",
      allowance: sub?.allowance ?? 0,
      morning,
      evening,
      total: morning + evening,
      remaining: sub ? remainingTiffins(sub.allowance, sub.usedTiffins) : 0,
      carriedForward: sub?.carriedForward ?? 0,
      usedLifetime: sub?.usedTiffins ?? 0,
      packageTiffins: sub?.allowance ?? 0,
      pricePaise: price,
      paidPaise: paid,
      pendingPaise: Math.max(0, price - paid),
      paymentStatus: paid >= price && price > 0 ? "PAID" : paid > 0 ? "PARTIAL" : "PENDING",
      subscriptionStatus: sub?.status || "",
      food: c.foodPreference,
      declined,
    };
  });

  const totals = {
    consumed: rows.reduce((a, r) => a + r.total, 0),
    declined: rows.reduce((a, r) => a + r.declined, 0),
    revenuePaise: rows.reduce((a, r) => a + r.paidPaise, 0),
    pendingPaise: rows.reduce((a, r) => a + r.pendingPaise, 0),
    vegOrders: rows.filter((r) => r.food === "VEG").reduce((a, r) => a + r.total, 0),
    nonVegOrders: rows.filter((r) => r.food === "NONVEG").reduce((a, r) => a + r.total, 0),
  };

  if (url.searchParams.get("export") === "csv") {
    const csv = [
      ["Name", "Phone", "Plan", "Morning", "Evening", "Total", "Remaining", "CarriedForward", "Paid", "Pending", "Status"].join(","),
      ...rows.map((r) =>
        [r.name, r.phone, r.plan, r.morning, r.evening, r.total, r.remaining, r.carriedForward, r.paidPaise / 100, r.pendingPaise / 100, r.paymentStatus]
          .map(csvEscape)
          .join(","),
      ),
    ].join("\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename=report-${year}-${month}.csv`,
      },
    });
  }

  if (asPdf) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>RASOI MESS Report</title>
      <style>body{font-family:sans-serif;padding:24px} table{width:100%;border-collapse:collapse;font-size:12px}
      th,td{border:1px solid #ccc;padding:6px;text-align:left} h1{color:#8B0D1E}</style></head>
      <body><h1>RASOI MESS — ${month}/${year}</h1>
      <p>Consumed: ${totals.consumed} · Declined: ${totals.declined} · Revenue: ₹${totals.revenuePaise / 100}</p>
      <table><thead><tr><th>Name</th><th>Phone</th><th>Plan</th><th>Used</th><th>Remaining</th><th>Paid</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${r.name}</td><td>${r.phone}</td><td>${r.plan}</td><td>${r.total}</td><td>${r.remaining}</td><td>₹${r.paidPaise / 100}</td></tr>`).join("")}</tbody></table>
      <script>window.print()</script></body></html>`;
    return new NextResponse(html, { headers: { "Content-Type": "text/html" } });
  }

  return NextResponse.json({ year, month, rows, totals });
}
