"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import { formatINRFromPaise } from "@/lib/utils";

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

type WindowInfo = { open: boolean; slots: string[]; message: string; hours: string };

export default function DashboardPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [book, setBook] = useState<{
    morningClosed: boolean;
    eveningClosed: boolean;
    lunch?: WindowInfo;
    dinner?: WindowInfo;
    today: { meal: string; wantsTiffin: boolean; deliverySlot?: string | null }[];
  } | null>(null);
  const [morningSlot, setMorningSlot] = useState("");
  const [eveningSlot, setEveningSlot] = useState("");
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([fetch("/api/me"), fetch("/api/bookings")]);
    if (a.status === 401) {
      router.push("/login");
      return;
    }
    setMe(await a.json());
    const booking = await b.json();
    setBook(booking);
    const today = booking.today || [];
    const morning = today.find((row: { meal: string }) => row.meal === "MORNING");
    const evening = today.find((row: { meal: string }) => row.meal === "EVENING");
    setMorningSlot(morning?.deliverySlot || booking.lunch?.slots?.[0] || "");
    setEveningSlot(evening?.deliverySlot || booking.dinner?.slots?.[0] || "");
    setLoading(false);
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  async function choose(meal: "MORNING" | "EVENING", wantsTiffin: boolean, deliverySlot: string) {
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ meal, wantsTiffin, deliverySlot }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error);
      if (data.code === "ALLOWANCE_EXHAUSTED") return;
      return;
    }
    toast.success(data.message);
    load();
  }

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
  const morningSel = book?.today.find((t) => t.meal === "MORNING");
  const eveningSel = book?.today.find((t) => t.meal === "EVENING");
  const morningIncluded = (sub?.mealTiming || me.customer.mealTiming) !== "EVENING";
  const eveningIncluded = (sub?.mealTiming || me.customer.mealTiming) !== "MORNING";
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

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <MealPanel
          title="Lunch"
          question="Do you want today's lunch tiffin?"
          closed={!!book?.morningClosed}
          included={morningIncluded}
          message={book?.lunch?.message || ""}
          slots={book?.lunch?.slots || []}
          slot={morningSlot}
          onSlot={setMorningSlot}
          selection={morningSel?.wantsTiffin}
          disabled={exhausted || me.customer.status !== "ACTIVE" || !morningIncluded}
          onYes={() => choose("MORNING", true, morningSlot)}
          onNo={() => choose("MORNING", false, morningSlot)}
        />
        <MealPanel
          title="Dinner"
          question="Do you want today's dinner tiffin?"
          closed={!!book?.eveningClosed}
          included={eveningIncluded}
          message={book?.dinner?.message || ""}
          slots={book?.dinner?.slots || []}
          slot={eveningSlot}
          onSlot={setEveningSlot}
          selection={eveningSel?.wantsTiffin}
          disabled={exhausted || me.customer.status !== "ACTIVE" || !eveningIncluded}
          onYes={() => choose("EVENING", true, eveningSlot)}
          onNo={() => choose("EVENING", false, eveningSlot)}
        />
      </div>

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

function MealPanel({
  title,
  question,
  closed,
  included,
  message,
  slots,
  slot,
  onSlot,
  selection,
  disabled,
  onYes,
  onNo,
}: {
  title: string;
  question: string;
  closed: boolean;
  included: boolean;
  message: string;
  slots: string[];
  slot: string;
  onSlot: (slot: string) => void;
  selection?: boolean;
  disabled: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  const locked = closed || disabled;
  return (
    <div className="glass rounded-3xl p-6">
      <h3 className="font-display text-3xl">{title}</h3>
      <p className="mt-2 text-lg">{question}</p>
      {!included && <p className="mt-3 text-sm text-amber-200">This meal is not included in your current plan.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {slots.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => onSlot(item)}
            className={`rounded-full px-3 py-2 text-sm ${slot === item ? "bg-rasoi-green text-black" : "bg-white/10"}`}
          >
            {item}
          </button>
        ))}
      </div>
      {message && <p className={`mt-3 text-sm ${closed ? "text-amber-200" : "text-rasoi-green"}`}>{message}</p>}
      <div className="mt-6 grid grid-cols-2 gap-3">
        <button disabled={locked} onClick={onYes} className="rounded-2xl bg-rasoi-green py-6 text-lg font-bold disabled:opacity-40">
          YES, I NEED TIFFIN
        </button>
        <button disabled={locked} onClick={onNo} className="rounded-2xl bg-rasoi-red py-6 text-lg font-bold disabled:opacity-40">
          NO, I DON&apos;T NEED TIFFIN
        </button>
      </div>
      {selection !== undefined && (
        <p className="mt-3 text-sm text-white/60">
          Saved choice: {selection ? "YES" : "NO"}
          {closed ? ". This window is closed, so the choice cannot change right now." : ""}
        </p>
      )}
    </div>
  );
}
