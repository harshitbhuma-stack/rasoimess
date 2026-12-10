import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { ensureDailyMeals } from "@/lib/daily-meals";
import { istDateKey } from "@/lib/ist";
import { reviewVacation } from "@/lib/vacation";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const action = String(body.action || "");
  if (!["approve", "reject", "cancel", "edit"].includes(action)) {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
  const result = await reviewVacation({
    id: params.id,
    action: action as "approve" | "reject" | "cancel" | "edit",
    adminId: auth.admin.id,
    startDate: body.startDate ? String(body.startDate) : undefined,
    endDate: body.endDate ? String(body.endDate) : undefined,
    reviewNote: body.reviewNote ? String(body.reviewNote) : undefined,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  if (action !== "approve") await ensureDailyMeals(istDateKey());
  await writeAudit({
    adminId: auth.admin.id,
    action: `VACATION_${action.toUpperCase()}`,
    entity: "VacationRequest",
    entityId: params.id,
    details: body,
  });
  return NextResponse.json({ ok: true, vacation: result.vacation });
}
