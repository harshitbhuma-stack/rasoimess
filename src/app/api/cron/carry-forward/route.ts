import { NextResponse } from "next/server";
import { snapshotAllCarryForwards } from "@/lib/ledger";

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get("x-cron-secret");
  if (!secret || header !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await snapshotAllCarryForwards();
  return NextResponse.json({ ok: true });
}

export async function GET(req: Request) {
  return POST(req);
}
