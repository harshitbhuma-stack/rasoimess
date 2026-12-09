"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import { formatINRFromPaise } from "@/lib/utils";
import { ManageTodayTiffin } from "@/components/ManageTodayTiffin";

type Me = {
  customer: { fullName: string; status: string; mealTiming: string; foodPreference: string };
  subscription: null | {
    planName: string;
    status: string;
    allowance: number;
    used: number;
    remaining: number;
    carriedForward: number;
    packageTiffins: number;
    needsRenewal: boolean;
    nextPackageStatus?: string;
    mealTiming: string;
    renewalDate: string;
    lockedReason: string | null;
    pricePaise: number;
    startDate: string;
    endDate: string;
  };
  payments: { id: string; amountPaise: number; status: string; method: string; receiptNumber: string; createdAt: string }[];
  recentBookings: { id: string; serviceDate: string; meal: string; wantsTiffin: boolean; deliverySlot?: string | null }[];
};

export default function DashboardPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const load = useCallback(async () => {
    const a = await fetch("/api/me");
    if (a.status === 401) {
      router.push("/login");
      return;
    }
    setMe(await a.json());
    setLoading(false);
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  async function renew() {
    const res = await fetch("/api/payments/order", { method: "POST" });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => {
      const rz = new (window as unknown as { Razorpay: new (o: object) => { open: () => void } }).Razorpay({
        key: data.keyId,
        amount: data.order.amount,
        currency: "INR",
        name: "RASOI MESS",
        order_id: data.order.id,
        prefill: { name: data.customerName, contact: data.phone },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const v = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response),
          });
          const vd = await v.json();
          if (!v.ok) toast.error(vd.error);
          else {
            toast.success("Payment verified. Fresh tiffin package activated.");
            load();
          }
        },
      });
      rz.open();
    };
    document.body.appendChild(script);
  }

  if (loading || !me) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="h-16 w-16 animate-spin rounded-full border-4 border-rasoi-orange border-t-transparent" />
      </div>
    );
  }

  const sub = me.subscription;
  const exhausted = Boolean(sub?.needsRenewal || sub?.status === "LOCKED" || (sub && sub.remaining <= 0));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-white/50">Customer portal</p>
          <h1 className="font-display text-4xl">Welcome, {me.customer.fullName}</h1>
        </div>
        <button
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" });
            router.push("/");
          }}
          className="rounded-full border border-white/20 px-4 py-2"
        >
          Logout
        </button>
      </header>

      {me.customer.status === "PENDING" && (
        <div className="mb-6 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4">
          Your registration is pending admin approval. Booking unlocks after activation.
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6">
        {[
          ["Current plan", sub?.planName || "—"],
          ["Package tiffins", String(sub?.packageTiffins ?? sub?.allowance ?? "—")],
          ["Consumed", String(sub?.used ?? "—")],
          ["Remaining", String(sub?.remaining ?? "—")],
          ["Carried forward", String(sub?.carriedForward ?? "—")],
          ["Next package", sub?.nextPackageStatus === "PAYMENT_REQUIRED" ? "Renew now" : "Not required yet"],
        ].map(([l, v]) => (
          <motion.div key={l} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass rounded-2xl p-5">
            <p className="text-xs uppercase tracking-widest text-white/50">{l}</p>
            <p className="mt-2 font-display text-3xl">{v}</p>
          </motion.div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <div className="glass rounded-2xl p-5">
          Status: <b>{sub?.status || me.customer.status}</b>
        </div>
        <div className="glass rounded-2xl p-5">
          Food: <b>{me.customer.foodPreference}</b>
        </div>
        <div className="glass rounded-2xl p-5">
          Payment: <b>{exhausted ? "Renewal due" : "No renewal needed"}</b>
        </div>
      </div>

      {sub && !exhausted && (
        <div className="mt-6 rounded-3xl border border-rasoi-green/40 bg-rasoi-green/10 p-6">
          <h2 className="font-display text-3xl">
            Your remaining {sub.remaining} tiffins are safe! You can continue using your existing package. No renewal payment is required yet.
          </h2>
        </div>
      )}

      {exhausted && (
        <div className="mt-6 rounded-3xl border border-rasoi-red bg-rasoi-red/20 p-6">
          <h2 className="font-display text-3xl">Your tiffin package is completed. Renew your package to continue enjoying Rasoi Mess.</h2>
          <p className="mt-2 text-white/70">A new package is activated only after Razorpay payment is verified on the server.</p>
          <button onClick={renew} className="mt-4 rounded-full bg-rasoi-orange px-6 py-3 font-semibold text-black">
            Renew package
          </button>
        </div>
      )}

      <ManageTodayTiffin active={me.customer.status === "ACTIVE" && !exhausted} onChanged={load} />

      <section className="mt-10">
        <h2 className="font-display text-3xl">Recent orders</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-white/50">
              <tr>
                <th className="p-2">Date</th>
                <th className="p-2">Meal</th>
                <th className="p-2">Choice</th>
                <th className="p-2">Slot</th>
              </tr>
            </thead>
            <tbody>
              {me.recentBookings.map((b) => (
                <tr key={b.id} className="border-t border-white/10">
                  <td className="p-2">{b.serviceDate}</td>
                  <td className="p-2">{b.meal}</td>
                  <td className="p-2">{b.wantsTiffin ? "YES" : "NO"}</td>
                  <td className="p-2">{b.deliverySlot || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="font-display text-3xl">Payments</h2>
        <div className="mt-4 space-y-2">
          {me.payments.map((p) => (
            <div key={p.id} className="glass flex justify-between rounded-xl p-4 text-sm">
              <span>
                {formatINRFromPaise(p.amountPaise)} · {p.method} · {p.status}
              </span>
              <span>{p.receiptNumber}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

