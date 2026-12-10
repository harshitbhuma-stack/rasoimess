"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import Link from "next/link";
import { istDateKey } from "@/lib/ist";

type CustomerRow = {
  id: string;
  fullName: string;
  phone: string;
  status: string;
  foodPreference: string;
  mealTiming: string;
  notes?: string | null;
  addresses?: { line: string }[];
  subscriptions: { plan: { name: string }; planId: string; allowance: number; usedTiffins: number; carriedForward: number }[];
};

export default function CustomersPage() {
  const [q, setQ] = useState("");
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [editing, setEditing] = useState<null | {
    id: string;
    fullName: string;
    phone: string;
    address: string;
    foodPreference: string;
    mealTiming: string;
    status: string;
    planId: string;
    notes: string;
  }>(null);
  const [saving, setSaving] = useState(false);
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

  function openEdit(customer: CustomerRow) {
    setEditing({
      id: customer.id,
      fullName: customer.fullName,
      phone: customer.phone,
      address: customer.addresses?.[0]?.line || "",
      foodPreference: customer.foodPreference,
      mealTiming: customer.mealTiming,
      status: customer.status,
      planId: customer.subscriptions[0]?.planId || plans[0]?.id || "",
      notes: customer.notes || "",
    });
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const res = await fetch(`/api/admin/customers/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editing),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) return toast.error(data.error || "Could not update customer");
    toast.success("Customer updated");
    setEditing(null);
    load();
  }

  async function deleteCustomer(customer: CustomerRow) {
    if (
      !window.confirm(
        `Delete ${customer.fullName} (${customer.phone}) permanently? Meals, payments, and login for this customer will be removed. This cannot be undone.`,
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/customers/${customer.id}?permanent=1`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || "Could not delete customer");
    toast.success("Customer deleted");
    if (editing?.id === customer.id) setEditing(null);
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
              <th className="p-2">Actions</th>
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
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="rounded-full bg-white/10 px-3 py-1 text-sm" onClick={() => openEdit(c)}>
                      Edit
                    </button>
                    <Link className="rounded-full bg-rasoi-orange/20 px-3 py-1 text-sm text-rasoi-orange" href={`/admin/customers/${c.id}`}>
                      Open
                    </Link>
                    <button type="button" className="rounded-full bg-rasoi-red/30 px-3 py-1 text-sm text-red-200" onClick={() => deleteCustomer(c)}>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 md:items-center">
          <form onSubmit={saveEdit} className="glass max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl p-6">
            <h2 className="font-display text-3xl">Edit customer</h2>
            <p className="mt-1 text-sm text-white/50">Change name, phone, plan, or status. Delete is on the customer list.</p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Name" value={editing.fullName} onChange={(e) => setEditing({ ...editing, fullName: e.target.value })} />
              <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Phone" value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} />
              <textarea className="rounded-xl bg-black/40 px-3 py-2 md:col-span-2" placeholder="Address" value={editing.address} onChange={(e) => setEditing({ ...editing, address: e.target.value })} />
              <select className="rounded-xl bg-black/40 px-3 py-2" value={editing.foodPreference} onChange={(e) => setEditing({ ...editing, foodPreference: e.target.value })}>
                <option value="VEG">Veg</option>
                <option value="NONVEG">Non-veg</option>
              </select>
              <select className="rounded-xl bg-black/40 px-3 py-2" value={editing.mealTiming} onChange={(e) => setEditing({ ...editing, mealTiming: e.target.value })}>
                <option value="BOTH">Both</option>
                <option value="MORNING">Morning</option>
                <option value="EVENING">Evening</option>
              </select>
              <select className="rounded-xl bg-black/40 px-3 py-2" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                <option value="PENDING">Pending</option>
                <option value="ACTIVE">Active</option>
                <option value="DISABLED">Disabled</option>
              </select>
              <select className="rounded-xl bg-black/40 px-3 py-2" value={editing.planId} onChange={(e) => setEditing({ ...editing, planId: e.target.value })}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <input className="rounded-xl bg-black/40 px-3 py-2 md:col-span-2" placeholder="Notes" value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button disabled={saving} className="rounded-full bg-rasoi-orange px-5 py-2 font-semibold text-black disabled:opacity-40">
                {saving ? "Saving…" : "Save changes"}
              </button>
              <button type="button" className="rounded-full bg-white/10 px-5 py-2" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
