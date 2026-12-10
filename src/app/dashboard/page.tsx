"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import { formatINRFromPaise } from "@/lib/utils";
import { ManageTodayTiffin } from "@/components/ManageTodayTiffin";
import { StatusPill } from "@/components/StatusPill";

type Vacation = {
  id: string;
  startDate: string;
  endDate: string;
  reason: string | null;
  status: string;
};

type Me = {
  portalStatus?: string;
  serviceStartDate?: string;
  lastDeliveryDate?: string | null;
  today?: string;
  vacations?: Vacation[];
  customer: { fullName: string; status: string; mealTiming: string; foodPreference: string; paymentStatus?: string; planKind?: string };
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
  const [vacation, setVacation] = useState({ startDate: "", endDate: "", reason: "" });
  const [showVacation, setShowVacation] = useState(false);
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
          <div className="mt-2">
            <StatusPill status={me.portalStatus || me.customer.status} />
          </div>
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
          Service: <b>{me.portalStatus || me.customer.status}</b>
        </div>
        <div className="glass rounded-2xl p-5">
          Food: <b>{me.customer.foodPreference === "NONVEG" ? "Non-veg" : "Veg"}</b>
          <p className="mt-1 text-sm text-white/50">
            {me.customer.mealTiming === "MORNING" ? "Lunch · morning tiffin" : me.customer.mealTiming === "EVENING" ? "Dinner · evening tiffin" : "Lunch and dinner"}
          </p>
        </div>
        <div className="glass rounded-2xl p-5">
          Started: <b>{me.serviceStartDate || "—"}</b>
          <p className="mt-1 text-sm text-white/50">Last delivery {me.lastDeliveryDate || "—"}</p>
        </div>
      </div>

      {me.portalStatus === "Vacation" && (
        <div className="mt-6 rounded-3xl border border-sky-300/40 bg-sky-400/10 p-6">
          <h2 className="font-display text-3xl">Vacation mode is on</h2>
          <p className="mt-2 text-white/70">Tiffins are not counted on these days, and you are off the delivery list. Service resumes on its own after the end date.</p>
        </div>
      )}
      {me.portalStatus === "Paused" && (
        <div className="mt-6 rounded-3xl border border-amber-300/40 bg-amber-400/10 p-6">
          <h2 className="font-display text-3xl">Tiffin service is paused</h2>
          <p className="mt-2 text-white/70">The mess has stopped this account. It starts again only when they unlock it. A vacation end date does not resume a paused account.</p>
        </div>
      )}
      {me.portalStatus === "Payment Pending" && (
        <div className="mt-6 rounded-3xl border border-orange-300/40 bg-orange-400/10 p-6">
          <h2 className="font-display text-3xl">Payment is pending</h2>
          <p className="mt-2 text-white/70">Your tiffin service stays as it is until the mess updates the payment.</p>
        </div>
      )}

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

      <ManageTodayTiffin active={me.customer.status === "ACTIVE" && me.portalStatus !== "Vacation" && !exhausted} onChanged={load} />

      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-3xl">Pause tiffin / vacation mode</h2>
          <button className="rounded-full bg-rasoi-orange px-5 py-2 font-semibold text-black" onClick={() => setShowVacation((open) => !open)}>
            {showVacation ? "Close" : "Pause tiffin / vacation mode"}
          </button>
        </div>
        <p className="mt-2 max-w-3xl text-sm text-white/60">
          Choose the dates you will be away. The mess confirms the request. Approved days are not delivered and are not deducted. Counting starts again the day after the end date. This is separate from a pause set by the mess.
        </p>
        {showVacation && (
          <form
            className="glass mt-4 grid gap-3 rounded-3xl p-5 md:grid-cols-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch("/api/vacations", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(vacation),
              });
              const data = await res.json();
              if (!res.ok) return toast.error(data.error || "Could not save vacation");
              toast.success("Vacation request sent");
              setVacation({ startDate: "", endDate: "", reason: "" });
              setShowVacation(false);
              load();
            }}
          >
            <label className="grid gap-1 text-sm">
              Start date
              <input type="date" required className="rounded-xl bg-black/40 px-3 py-2" value={vacation.startDate} onChange={(e) => setVacation({ ...vacation, startDate: e.target.value })} />
            </label>
            <label className="grid gap-1 text-sm">
              End date
              <input type="date" required className="rounded-xl bg-black/40 px-3 py-2" value={vacation.endDate} onChange={(e) => setVacation({ ...vacation, endDate: e.target.value })} />
            </label>
            <label className="grid gap-1 text-sm md:col-span-2">
              Reason (optional)
              <input className="rounded-xl bg-black/40 px-3 py-2" value={vacation.reason} onChange={(e) => setVacation({ ...vacation, reason: e.target.value })} />
            </label>
            <button className="rounded-full bg-white/10 px-4 py-2 md:col-span-4 md:justify-self-start">Submit request</button>
          </form>
        )}
        <div className="mt-4 space-y-2">
          {(me.vacations || []).map((row) => (
            <div key={row.id} className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-sm">
              <div>
                <p className="font-semibold">{row.startDate} → {row.endDate}</p>
                <p className="text-white/50">{row.status}{row.reason ? ` · ${row.reason}` : ""}</p>
              </div>
              {row.status === "PENDING" && (
                <button
                  className="rounded-full bg-white/10 px-3 py-1"
                  onClick={async () => {
                    const res = await fetch(`/api/vacations/${row.id}`, { method: "DELETE" });
                    const data = await res.json();
                    if (!res.ok) return toast.error(data.error || "Could not cancel");
                    toast.success("Request cancelled");
                    load();
                  }}
                >
                  Cancel request
                </button>
              )}
            </div>
          ))}
          {!me.vacations?.length && <p className="text-sm text-white/45">No upcoming or previous vacation periods.</p>}
        </div>
      </section>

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

