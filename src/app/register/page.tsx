"use client";

import { Navbar } from "@/components/Navbar";
import { useEffect, useMemo, useState, Suspense } from "react";
import toast from "react-hot-toast";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { foodChoices, timingChoices, type DietFlags } from "@/lib/plan-config";
import { istDateKey } from "@/lib/ist";

type PublicPlan = DietFlags & { id: string; name: string };

function RegisterForm() {
  const params = useSearchParams();
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [hint, setHint] = useState("");
  const [sent, setSent] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [allowOnScreen, setAllowOnScreen] = useState(true);
  const [screenCode, setScreenCode] = useState("");
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    address: "",
    foodPreference: "VEG",
    planId: params.get("plan") || "",
    mealTiming: "BOTH",
    startDate: istDateKey(),
    otp: "",
  });

  useEffect(() => {
    fetch("/api/plans")
      .then((r) => r.json())
      .then((d) => {
        setPlans(d.plans || []);
        setForm((f) => ({ ...f, planId: f.planId || d.plans?.[0]?.id || "" }));
      });
    fetch("/api/settings/public")
      .then((r) => r.json())
      .then((s) => {
        const allow = s.allowOnScreenOtp !== false;
        setAllowOnScreen(allow);
        setOnScreen(allow);
      })
      .catch(() => {});
  }, []);

  const selected = plans.find((plan) => plan.id === form.planId) || plans[0];
  const timings = useMemo(() => (selected ? timingChoices(selected) : (["BOTH", "MORNING", "EVENING"] as Array<"BOTH" | "MORNING" | "EVENING">)), [selected]);
  const foods = useMemo(() => {
    if (!selected) return ["VEG", "NONVEG"] as Array<"VEG" | "NONVEG">;
    const meal = timings.includes(form.mealTiming as "BOTH" | "MORNING" | "EVENING")
      ? (form.mealTiming as "BOTH" | "MORNING" | "EVENING")
      : timings[0] || "BOTH";
    return foodChoices(selected, meal);
  }, [selected, timings, form.mealTiming]);

  useEffect(() => {
    if (!selected) return;
    setForm((current) => {
      const nextTiming = timings.includes(current.mealTiming as "MORNING" | "EVENING" | "BOTH")
        ? current.mealTiming
        : timings[0] || "BOTH";
      const allowed = foodChoices(selected, nextTiming as "MORNING" | "EVENING" | "BOTH");
      const nextFood = allowed.includes(current.foodPreference as "VEG" | "NONVEG") ? current.foodPreference : allowed[0] || "VEG";
      if (nextTiming === current.mealTiming && nextFood === current.foodPreference && current.planId === selected.id) return current;
      return { ...current, planId: selected.id, mealTiming: nextTiming, foodPreference: nextFood };
    });
  }, [selected, timings]);

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function submit(step: "start" | "complete") {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, step, onScreen }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error);
    if (step === "start") {
      setSent(true);
      if (data.onScreenOtp) {
        setScreenCode(data.onScreenOtp);
        set("otp", data.onScreenOtp);
        setHint("");
        toast.success("OTP is shown on this screen");
      } else {
        setScreenCode("");
        toast.success(data.message);
      }
    } else {
      toast.success(data.message);
    }
  }

  return (
    <div className="glass rounded-[2rem] p-8">
      <h1 className="font-display text-4xl">New customer registration</h1>
      <div className="mt-6 grid gap-3">
        <input className="rounded-xl bg-black/40 px-4 py-3" placeholder="Full name" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} />
        <input className="rounded-xl bg-black/40 px-4 py-3" placeholder="Phone number" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        <textarea className="rounded-xl bg-black/40 px-4 py-3" placeholder="Full address" value={form.address} onChange={(e) => set("address", e.target.value)} />
        <select className="rounded-xl bg-black/40 px-4 py-3" value={form.planId} onChange={(e) => set("planId", e.target.value)}>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select className="rounded-xl bg-black/40 px-4 py-3" value={form.mealTiming} onChange={(e) => set("mealTiming", e.target.value)}>
          {timings.map((timing) => (
            <option key={timing} value={timing}>
              {timing === "BOTH" ? "Lunch + Dinner" : timing === "MORNING" ? "Lunch only" : "Dinner only"}
            </option>
          ))}
        </select>
        <select className="rounded-xl bg-black/40 px-4 py-3" value={form.foodPreference} onChange={(e) => set("foodPreference", e.target.value)}>
          {foods.map((food) => (
            <option key={food} value={food}>
              {food === "VEG" ? "Veg" : "Non-veg"}
            </option>
          ))}
        </select>
        <input type="date" className="rounded-xl bg-black/40 px-4 py-3" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
        {allowOnScreen && (
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-black/30 p-3 text-sm">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-orange-500"
              checked={onScreen}
              onChange={(e) => setOnScreen(e.target.checked)}
            />
            <span>
              <strong>OTP on this screen</strong>
              <span className="mt-0.5 block text-white/55">Show the 6-digit code here now. Uncheck to receive SMS instead.</span>
            </span>
          </label>
        )}
        {sent && (
          <input
            className="rounded-xl bg-black/40 px-4 py-3 tracking-[0.4em]"
            placeholder="6-digit OTP"
            value={form.otp}
            onChange={(e) => set("otp", e.target.value)}
            inputMode="numeric"
            maxLength={6}
          />
        )}
      </div>
      {screenCode && (
        <div className="mt-4 rounded-2xl border border-rasoi-orange/50 bg-rasoi-orange/15 p-4 text-center">
          <p className="text-xs uppercase tracking-widest text-white/60">Your OTP</p>
          <p className="mt-1 font-display text-5xl tracking-[0.35em] text-rasoi-orange">{screenCode}</p>
          <p className="mt-2 text-xs text-white/50">Valid for 5 minutes. Already filled in the box above.</p>
        </div>
      )}
      {hint && <p className="mt-3 text-xs text-amber-300">{hint}</p>}
      <button onClick={() => submit(sent ? "complete" : "start")} className="mt-6 w-full rounded-full bg-rasoi-orange py-3 font-semibold text-black">
        {sent ? "Verify & register" : onScreen ? "Show OTP on screen" : "Send OTP"}
      </button>
      <p className="mt-4 text-center text-sm">
        Already registered? <Link href="/login" className="text-rasoi-orange">Login</Link>
      </p>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <main className="relative min-h-screen">
      <Navbar />
      <div className="relative mx-auto max-w-lg px-4 py-12">
        <Suspense>
          <RegisterForm />
        </Suspense>
      </div>
    </main>
  );
}
