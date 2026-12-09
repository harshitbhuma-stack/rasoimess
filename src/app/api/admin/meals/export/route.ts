import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { adminMealReport } from "@/lib/daily-meals";
import { csvEscape } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") === "month" ? "month" : "day";
  const report = await adminMealReport({
    date: url.searchParams.get("date") || undefined,
    month: url.searchParams.get("month") || undefined,
  });

  if (kind === "month") {
    const header = ["Customer", "Phone", "Lunch counted", "Dinner counted", "Total"];
    const lines = report.monthly.map((row) =>
      [row.name, row.phone, row.lunch, row.dinner, row.total].map(csvEscape).join(","),
    );
    const csv = [header.join(","), ...lines].join("\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="tiffins-${report.month}.csv"`,
      },
    });
  }

  const header = ["Date", "Customer", "Phone", "Meal", "Food", "Status", "Counted"];
  const lines = report.rows.map((row) =>
    [row.mealDate, row.customer.fullName, row.customer.phone, row.mealType, row.foodType, row.status, row.countedAt ? "Yes" : "No"]
      .map(csvEscape)
      .join(","),
  );
  const csv = [header.join(","), ...lines].join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="tiffins-${report.today}.csv"`,
    },
  });
}
