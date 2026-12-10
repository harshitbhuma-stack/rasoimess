import { NextRequest, NextResponse } from "next/server";
import { requireCustomer } from "@/lib/auth";
import { cancelOwnPendingVacation } from "@/lib/vacation";

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireCustomer();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const result = await cancelOwnPendingVacation(auth.customer.id, params.id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
