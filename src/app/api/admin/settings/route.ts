import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { DEFAULT_SETTINGS, getSettings, saveSettings, type WebsiteSettingsData } from "@/lib/settings";
import { writeAudit } from "@/lib/audit";
import { verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ settings: await getSettings() });
}

export async function PUT(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const settings = (await req.json()) as WebsiteSettingsData;
  await saveSettings(settings);
  await writeAudit({
    adminId: auth.admin.id,
    action: "SETTINGS_UPDATE",
    entity: "WebsiteSettings",
    entityId: "default",
  });
  return NextResponse.json({ ok: true });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  if (!(await verifyPassword(String(body.password || ""), auth.admin.passwordHash))) {
    return NextResponse.json({ error: "Re-authentication failed" }, { status: 401 });
  }
  const mode = body.mode as string;
  if (mode === "appearance") {
    const current = await getSettings();
    await saveSettings({
      ...current,
      heroHeading: DEFAULT_SETTINGS.heroHeading,
      heroSubheading: DEFAULT_SETTINGS.heroSubheading,
      homepageIntro: DEFAULT_SETTINGS.homepageIntro,
      theme: DEFAULT_SETTINGS.theme,
      logoUrl: "",
      footerText: DEFAULT_SETTINGS.footerText,
    });
  } else if (mode === "settings") {
    const current = await getSettings();
    await saveSettings({
      ...DEFAULT_SETTINGS,
      ownerPhone: current.ownerPhone,
      whatsappNumber: current.whatsappNumber,
    });
  } else if (mode === "demo") {
    return NextResponse.json({
      error: "No demo dataset is installed. Customer and payment records were not touched.",
    }, { status: 400 });
  } else if (mode === "destructive") {
    if (body.confirmPhrase !== "DELETE FINANCIAL HISTORY") {
      return NextResponse.json({
        error: "Destructive reset refused. Customer records and payments are never deleted by ordinary reset.",
      }, { status: 400 });
    }
    return NextResponse.json({
      error:
        "Destructive database wipe is disabled in this build to protect financial history. Export a backup and contact the developer if a full wipe is required.",
    }, { status: 403 });
  } else {
    return NextResponse.json({ error: "Unknown reset mode" }, { status: 400 });
  }

  await writeAudit({
    adminId: auth.admin.id,
    action: "WEBSITE_RESET",
    entity: "WebsiteSettings",
    details: { mode },
  });
  await prisma.adminAuditLog.create({
    data: {
      adminId: auth.admin.id,
      action: "RESET_BACKUP_NOTE",
      entity: "WebsiteSettings",
      details: JSON.stringify({ note: "Settings snapshot retained in audit log", mode }),
    },
  });
  return NextResponse.json({ ok: true });
}
