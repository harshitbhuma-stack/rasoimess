"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import Link from "next/link";
import { istDateKey } from "@/lib/ist";

export default function CustomersPage() {
  const [q, setQ] = useState("");
  const [customers, setCustomers] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    address: "",
    foodPreference: "VEG",
    planId: "",
    mealTiming: "BOTH",
    allowance: 60,
    startDate: istDateKey(),
    endDate: "",
    amountPaid: "",
    notes: "",
    activate: true,
  });

  async function load() {
    const [c, p] = await Promise.all([
      fetch(`/api/admin/customers?q=${encodeURIComponent(q)}`).then((r) => r.json()),
      fetch("/api/admin/plans").then((r) => r.json()),
    ]);
    setCustomers(c.customers || []);
    setPlans(p.plans || []);
    setForm((f) => ({ ...f, planId: f.planId || p.plans?.[0]?.id || "" }));
  }

  useEffect(() => {
    load();
  }, [q]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error);
    toast.success("Customer saved. They can log in with OTP on this phone.");
    load();
  }

  return (
    <div>
      <h1 className="font-display text-4xl">Customers</h1>
      <input className="mt-4 rounded-xl bg-black/40 px-4 py-2" placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
      <form onSubmit={add} className="glass mt-6 grid gap-3 rounded-3xl p-6 md:grid-cols-2">
        <h2 className="font-display text-2xl md:col-span-2">Add customer</h2>
        <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
        <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <textarea className="rounded-xl bg-black/40 px-3 py-2 md:col-span-2" placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        <select className="rounded-xl bg-black/40 px-3 py-2" value={form.foodPreference} onChange={(e) => setForm({ ...form, foodPreference: e.target.value })}>
          <option value="VEG">Veg</option>
          <option value="NONVEG">Non-veg</option>
        </select>
        <select className="rounded-xl bg-black/40 px-3 py-2" value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })}>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select className="rounded-xl bg-black/40 px-3 py-2" value={form.mealTiming} onChange={(e) => setForm({ ...form, mealTiming: e.target.value })}>
          <option value="BOTH">Both</option>
          <option value="MORNING">Morning</option>
          <option value="EVENING">Evening</option>
        </select>
        <input type="number" className="rounded-xl bg-black/40 px-3 py-2" placeholder="Allowance" value={form.allowance} onChange={(e) => setForm({ ...form, allowance: Number(e.target.value) })} />
        <input type="date" className="rounded-xl bg-black/40 px-3 py-2" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
        <input type="date" className="rounded-xl bg-black/40 px-3 py-2" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
        <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Amount paid (₹)" value={form.amountPaid} onChange={(e) => setForm({ ...form, amountPaid: e.target.value })} />
        <input className="rounded-xl bg-black/40 px-3 py-2 md:col-span-2" placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.activate} onChange={(e) => setForm({ ...form, activate: e.target.checked })} />
          Activate subscription immediately
        </label>
        <button className="rounded-full bg-rasoi-orange py-2 font-semibold text-black">Save customer</button>
      </form>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-white/50">
            <tr>
              <th className="p-2">Name</th>
              <th className="p-2">Phone</th>
              <th className="p-2">Plan</th>
              <th className="p-2">Remaining</th>
              <th className="p-2">Carried</th>
              <th className="p-2">Status</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="border-t border-white/10">
                <td className="p-2">{c.fullName}</td>
                <td className="p-2">{c.phone}</td>
                <td className="p-2">{c.subscriptions[0]?.plan.name}</td>
                <td className="p-2">
                  {c.subscriptions[0]
                    ? Math.max(0, c.subscriptions[0].allowance - c.subscriptions[0].usedTiffins)
                    : "—"}
                </td>
                <td className="p-2">{c.subscriptions[0]?.carriedForward ?? 0}</td>
                <td className="p-2">{c.status}</td>
                <td className="p-2">
                  <Link className="text-rasoi-orange" href={`/admin/customers/${c.id}`}>
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
