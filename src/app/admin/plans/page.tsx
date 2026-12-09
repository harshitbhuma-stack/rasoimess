"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";

export default function PlansPage() {
  const [plans, setPlans] = useState<any[]>([]);
  const [form, setForm] = useState({
    name: "",
    foodPreference: "VEG",
    mealTiming: "BOTH",
    tiffinAllowance: 60,
    priceRupees: 2200,
    isActive: true,
    isSpecial: false,
    description: "",
  });

  async function load() {
    const d = await fetch("/api/admin/plans").then((r) => r.json());
    setPlans(d.plans || []);
  }
  useEffect(() => {
    load();
  }, []);

  return (
    <div>
      <h1 className="font-display text-4xl">Subscription plans</h1>
      <p className="text-white/50">One-time prices are stored independently. They are never auto-calculated from two-time prices.</p>
      <form
        className="glass mt-6 grid gap-3 rounded-2xl p-4 md:grid-cols-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await fetch("/api/admin/plans", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(form),
          });
          const d = await res.json();
          if (!res.ok) return toast.error(d.error || "Failed");
          toast.success("Plan created");
          load();
        }}
      >
        <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <select className="rounded-xl bg-black/40 px-3 py-2" value={form.foodPreference} onChange={(e) => setForm({ ...form, foodPreference: e.target.value })}>
          <option value="VEG">Veg</option>
          <option value="NONVEG">Non-veg</option>
        </select>
        <select className="rounded-xl bg-black/40 px-3 py-2" value={form.mealTiming} onChange={(e) => setForm({ ...form, mealTiming: e.target.value })}>
          <option value="BOTH">Two-time</option>
          <option value="MORNING">One-time morning</option>
          <option value="EVENING">One-time evening</option>
        </select>
        <input type="number" className="rounded-xl bg-black/40 px-3 py-2" value={form.tiffinAllowance} onChange={(e) => setForm({ ...form, tiffinAllowance: Number(e.target.value) })} />
        <input type="number" className="rounded-xl bg-black/40 px-3 py-2" value={form.priceRupees} onChange={(e) => setForm({ ...form, priceRupees: Number(e.target.value) })} />
        <button className="rounded-full bg-rasoi-orange text-black">Add plan</button>
      </form>
      <div className="mt-6 space-y-3">
        {plans.map((p) => (
          <PlanRow key={p.id} plan={p} onSaved={load} />
        ))}
      </div>
    </div>
  );
}

function PlanRow({ plan, onSaved }: { plan: any; onSaved: () => void }) {
  const [p, setP] = useState({
    ...plan,
    priceRupees: plan.pricePaise / 100,
  });
  return (
    <div className="glass grid gap-2 rounded-2xl p-4 md:grid-cols-6">
      <input className="rounded bg-black/40 px-2 py-1" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
      <input type="number" className="rounded bg-black/40 px-2 py-1" value={p.priceRupees} onChange={(e) => setP({ ...p, priceRupees: Number(e.target.value) })} />
      <input type="number" className="rounded bg-black/40 px-2 py-1" value={p.tiffinAllowance} onChange={(e) => setP({ ...p, tiffinAllowance: Number(e.target.value) })} />
      <select className="rounded bg-black/40 px-2 py-1" value={p.mealTiming} onChange={(e) => setP({ ...p, mealTiming: e.target.value })}>
        <option>BOTH</option>
        <option>MORNING</option>
        <option>EVENING</option>
      </select>
      <label className="text-sm">
        <input type="checkbox" checked={p.isActive} onChange={(e) => setP({ ...p, isActive: e.target.checked })} /> Active
      </label>
      <button
        className="rounded-full bg-white/10 px-3"
        onClick={async () => {
          await fetch("/api/admin/plans", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(p),
          });
          toast.success("Saved");
          onSaved();
        }}
      >
        Save
      </button>
    </div>
  );
}
