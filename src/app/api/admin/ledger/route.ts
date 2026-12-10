import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { remainingOf } from "@/lib/ledger";
import { csvEscape } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const customerId = url.searchParams.get("customerId") || undefined;
  const exportCsv = url.searchParams.get("export") === "csv";

  const [transactions, carry, packages] = await Promise.all([
    prisma.tiffinTransaction.findMany({
      where: { customer: { archivedAt: null }, ...(customerId ? { customerId } : {}) },
      include: { customer: true, subscription: { include: { plan: true } } },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
    prisma.subscriptionCarryForwardHistory.findMany({
      where: { customer: { archivedAt: null }, ...(customerId ? { customerId } : {}) },
      include: { customer: true },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    prisma.subscription.findMany({
      where: customerId
        ? { customerId }
        : { status: { in: ["ACTIVE", "LOCKED", "COMPLETED"] }, customer: { archivedAt: null } },
      include: { customer: true, plan: true },
      orderBy: { createdAt: "desc" },
      take: 500,
    }),
  ]);

  const remainingRows = packages
    .filter((s) => s.status === "ACTIVE" || s.status === "LOCKED")
    .map((s) => ({
      customerId: s.customerId,
      name: s.customer.fullName,
      phone: s.customer.phone,
      plan: s.plan.name,
      packageTiffins: s.allowance,
      consumed: s.usedTiffins,
      remaining: remainingOf(s),
      carriedForward: s.carriedForward,
      status: s.status,
    }));

  if (exportCsv) {
    const csv = [
      ["Date", "Customer", "Phone", "Type", "Added", "Consumed", "Prev", "New", "Note"].join(","),
      ...transactions.map((t) =>
        [
          t.createdAt.toISOString(),
          t.customer.fullName,
          t.customer.phone,
          t.type,
          t.tiffinsAdded,
          t.tiffinsConsumed,
          t.previousBalance,
          t.newBalance,
          t.note || "",
        ]
          .map(csvEscape)
          .join(","),
      ),
    ].join("\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": "attachment; filename=tiffin-ledger.csv",
      },
    });
  }

  return NextResponse.json({ transactions, carry, packages, remainingRows });
}
