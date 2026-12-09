import { NextResponse } from "next/server";
import { snapshotAllCarryForwards } from "@/lib/ledger";
import { runDailyMealCycle } from "@/lib/daily-meals";

function cronAuthorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  const header = req.headers.get("x-cron-secret");
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return header === secret || bearer === secret;
}

export async function POST(req: Request) {
  if (!cronAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await snapshotAllCarryForwards();
  await runDailyMealCycle();
  return NextResponse.json({ ok: true });
}

export async function GET(req: Request) {
  return POST(req);
}
