"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";

export default function SettingsPage() {
  const [settings, setSettings] = useState<any>(null);
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState("appearance");

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d) => setSettings(d.settings));
  }, []);

  if (!settings) return <div className="skeleton h-40" />;

  async function save() {
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (!res.ok) toast.error("Save failed");
    else toast.success("Settings saved");
  }

  async function upload(kind: "logoUrl" | "faviconUrl", file: File) {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const d = await res.json();
    if (!res.ok) return toast.error(d.error);
    setSettings({ ...settings, [kind]: d.url });
  }

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-4xl">Settings</h1>
      <section className="mt-6 grid gap-3">
        <h2 className="font-display text-2xl">General</h2>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={settings.allowOnScreenOtp !== false}
            onChange={(e) => setSettings({ ...settings, allowOnScreenOtp: e.target.checked })}
          />
          Allow OTP on screen (login and registration)
        </label>
        {["messName", "ownerName", "ownerPhone", "whatsappNumber", "whatsappPrefill", "address", "footerText", "heroHeading", "heroSubheading", "homepageIntro"].map((k) => (
          <label key={k} className="grid gap-1 text-sm">
            {k}
            <input className="rounded-xl bg-black/40 px-3 py-2" value={settings[k] || ""} onChange={(e) => setSettings({ ...settings, [k]: e.target.value })} />
          </label>
        ))}
        <label className="text-sm">
          Logo
          <input type="file" className="mt-1 block" onChange={(e) => e.target.files?.[0] && upload("logoUrl", e.target.files[0])} />
        </label>
        <label className="text-sm">
          Favicon
          <input type="file" className="mt-1 block" onChange={(e) => e.target.files?.[0] && upload("faviconUrl", e.target.files[0])} />
        </label>
      </section>
      <section className="mt-8 grid gap-3 md:grid-cols-2">
        <h2 className="font-display text-2xl md:col-span-2">Booking</h2>
        <input className="rounded-xl bg-black/40 px-3 py-2" value={settings.booking.morningDeadline} onChange={(e) => setSettings({ ...settings, booking: { ...settings.booking, morningDeadline: e.target.value } })} />
        <input type="number" className="rounded-xl bg-black/40 px-3 py-2" value={settings.booking.morningGraceMinutes} onChange={(e) => setSettings({ ...settings, booking: { ...settings.booking, morningGraceMinutes: Number(e.target.value) } })} />
        <input className="rounded-xl bg-black/40 px-3 py-2" value={settings.booking.eveningDeadline} onChange={(e) => setSettings({ ...settings, booking: { ...settings.booking, eveningDeadline: e.target.value } })} />
        <input type="number" className="rounded-xl bg-black/40 px-3 py-2" value={settings.booking.eveningGraceMinutes} onChange={(e) => setSettings({ ...settings, booking: { ...settings.booking, eveningGraceMinutes: Number(e.target.value) } })} />
        <label>
          <input type="checkbox" checked={settings.booking.morningEnabled} onChange={(e) => setSettings({ ...settings, booking: { ...settings.booking, morningEnabled: e.target.checked } })} /> Morning enabled
        </label>
        <label>
          <input type="checkbox" checked={settings.booking.eveningEnabled} onChange={(e) => setSettings({ ...settings, booking: { ...settings.booking, eveningEnabled: e.target.checked } })} /> Evening enabled
        </label>
      </section>
      <section className="mt-8 grid gap-3">
        <h2 className="font-display text-2xl">Subscription</h2>
        <label>
          Require approval
          <input type="checkbox" className="ml-2" checked={settings.subscription.requireAdminApproval} onChange={(e) => setSettings({ ...settings, subscription: { ...settings.subscription, requireAdminApproval: e.target.checked } })} />
        </label>
        <label>
          Lock YES bookings when remaining tiffins reach zero
          <input type="checkbox" className="ml-2" checked={settings.subscription.lockWhenExhausted} onChange={(e) => setSettings({ ...settings, subscription: { ...settings.subscription, lockWhenExhausted: e.target.checked } })} />
        </label>
        <label className="text-sm">
          Billing window days (does not expire unused tiffins)
          <input
            type="number"
            className="ml-2 rounded-xl bg-black/40 px-3 py-2"
            value={settings.subscription.durationDays}
            onChange={(e) =>
              setSettings({
                ...settings,
                subscription: { ...settings.subscription, durationDays: Number(e.target.value) },
              })
            }
          />
        </label>
        <p className="text-sm text-white/50">
          Subscriptions are consumption-based. Calendar month-end never expires unused tiffins. Remaining meals carry
          forward until consumed. A new Razorpay package is allowed only at zero remaining.
        </p>
      </section>
      <button onClick={save} className="mt-6 rounded-full bg-rasoi-orange px-6 py-3 font-semibold text-black">
        Save settings
      </button>

      <section className="mt-16 rounded-3xl border border-red-500/40 p-6">
        <h2 className="font-display text-3xl text-red-400">Reset website</h2>
        <p className="mt-2 text-sm text-white/70">
          Ordinary reset never deletes real customers or payment history. Re-enter your admin password. Appearance resets copy/theme/logo. Settings resets booking defaults. Demo data is not installed. Destructive wipe is blocked.
        </p>
        <select className="mt-4 rounded-xl bg-black/40 px-3 py-2" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="appearance">Reset appearance</option>
          <option value="settings">Reset settings</option>
          <option value="demo">Reset demo data</option>
          <option value="destructive">Destructive (blocked)</option>
        </select>
        <input type="password" className="mt-3 w-full rounded-xl bg-black/40 px-3 py-2" placeholder="Re-enter admin password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button
          className="mt-4 rounded-full bg-rasoi-red px-6 py-3"
          onClick={async () => {
            if (!confirm("This will run the selected reset. Continue?")) return;
            const res = await fetch("/api/admin/settings", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ password, mode }),
            });
            const d = await res.json();
            if (!res.ok) toast.error(d.error);
            else toast.success("Reset complete");
          }}
        >
          Confirm reset
        </button>
      </section>
    </div>
  );
}
