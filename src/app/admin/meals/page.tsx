"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";

type Row = {
  id: string;
  customerId: string;
  mealDate: string;
  mealType: string;
  foodType: string;
  status: string;
  countedAt: string | null;
  customer: { fullName: string; phone: string };
};

type Report = {
  today: string;
  month: string;
  counts: {
    lunch: number;
    dinner: number;
    lunchVeg: number;
    lunchNonVeg: number;
    dinnerVeg: number;
    dinnerNonVeg: number;
    skipped: number;
  };
  rows: Row[];
  skipped: Row[];
  monthly: { customerId: string; name: string; phone: string; lunch: number; dinner: number; total: number }[];
  customers: { id: string; fullName: string; phone: string }[];
  customerId?: string;
  history: Row[];
};

const emptyForm = { customerId: "", mealDate: "", mealType: "Lunch", foodType: "Veg", status: "Scheduled" };

export default function DailyMealsPage() {
  const [date, setDate] = useState("");
  const [month, setMonth] = useState("");
  const [q, setQ] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async (nextDate = date, nextMonth = month, nextQ = q, nextCustomer = customerId) => {
    const params = new URLSearchParams();
    if (nextDate) params.set("date", nextDate);
    if (nextMonth) params.set("month", nextMonth);
    if (nextQ) params.set("q", nextQ);
    if (nextCustomer) params.set("customerId", nextCustomer);
    const res = await fetch(`/api/admin/meals?${params}`);
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || "Could not load daily tiffins");
    setReport(data);
    setDate((current) => current || data.today);
    setMonth((current) => current || data.month);
    setForm((current) => ({ ...current, mealDate: current.mealDate || data.today }));
  }, [date, month, q, customerId]);

  useEffect(() => {
    load("", "", "", "");
    // First paint only; later loads go through Refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveStatus(row: Row, status: string) {
    const res = await fetch("/api/admin/meals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, status, foodType: row.foodType }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || "Update failed");
    toast.success("Meal updated");
    load();
  }

  async function remove(id: string) {
    if (!window.confirm("Remove this meal record?")) return;
    const res = await fetch(`/api/admin/meals?id=${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || "Remove failed");
    toast.success("Meal removed");
    load();
  }

  async function addMeal() {
    const res = await fetch("/api/admin/meals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || "Could not add the meal");
    toast.success("Meal added");
    setForm({ ...emptyForm, mealDate: date });
    load();
  }

  if (!report) return <div className="skeleton h-40" />;
  const counts = [
    ["Lunch", report.counts.lunch],
    ["Dinner", report.counts.dinner],
    ["Lunch veg", report.counts.lunchVeg],
    ["Lunch non-veg", report.counts.lunchNonVeg],
    ["Dinner veg", report.counts.dinnerVeg],
    ["Dinner non-veg", report.counts.dinnerNonVeg],
  ];

  return (
    <div>
      <h1 className="font-display text-4xl">Daily tiffin management</h1>
      <p className="text-white/50">Scheduled meals are counted automatically. Skipped meals stay out of the total.</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <input type="date" className="rounded-xl bg-black/40 px-3 py-2" value={date} onChange={(e) => setDate(e.target.value)} />
        <input type="month" className="rounded-xl bg-black/40 px-3 py-2" value={month} onChange={(e) => setMonth(e.target.value)} />
        <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="rounded-xl bg-black/40 px-3 py-2" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
          <option value="">All customers</option>
          {report.customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.fullName} · {customer.phone}
            </option>
          ))}
        </select>
        <button className="rounded-full bg-white/10 px-4" onClick={() => load()}>Refresh</button>
        <a className="rounded-full bg-rasoi-orange px-4 py-2 text-sm font-semibold text-black" href={`/api/admin/meals/export?kind=day&date=${date}`}>
          Export day
        </a>
        <a className="rounded-full border border-rasoi-amber/40 px-4 py-2 text-sm" href={`/api/admin/meals/export?kind=month&month=${month}&date=${date}`}>
          Export month
        </a>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {counts.map(([label, value]) => (
          <div key={String(label)} className="glass rounded-2xl p-4">
            <p className="text-xs uppercase tracking-widest text-white/50">{label}</p>
            <p className="mt-1 font-display text-4xl">{value}</p>
          </div>
        ))}
        <div className="glass rounded-2xl p-4">
          <p className="text-xs uppercase tracking-widest text-white/50">Skipped</p>
          <p className="mt-1 font-display text-4xl">{report.counts.skipped}</p>
        </div>
      </div>

      <section className="mt-8">
        <h2 className="font-display text-3xl">Skipped meals</h2>
        {report.skipped.length === 0 ? (
          <p className="mt-2 text-sm text-white/50">Nobody has skipped a meal on this date.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {report.skipped.map((row) => (
              <li key={row.id} className="glass rounded-xl px-4 py-3 text-sm">
                {row.customer.fullName} · {row.customer.phone} · {row.mealType} · {row.foodType}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="font-display text-3xl">Today&apos;s meals</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-white/50">
              <tr>
                <th className="p-2">Customer</th>
                <th className="p-2">Phone</th>
                <th className="p-2">Meal</th>
                <th className="p-2">Food</th>
                <th className="p-2">Status</th>
                <th className="p-2">Counted</th>
                <th className="p-2" />
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row) => (
                <tr key={row.id} className="border-t border-white/10">
                  <td className="p-2">{row.customer.fullName}</td>
                  <td className="p-2">{row.customer.phone}</td>
                  <td className="p-2">{row.mealType}</td>
                  <td className="p-2">{row.foodType}</td>
                  <td className="p-2">
                    <select className="rounded bg-black px-2 py-1" value={row.status} onChange={(e) => saveStatus(row, e.target.value)}>
                      <option>Scheduled</option>
                      <option>Skipped</option>
                      <option>Cancelled</option>
                    </select>
                  </td>
                  <td className="p-2">{row.countedAt ? "Yes" : "No"}</td>
                  <td className="p-2">
                    <button className="text-red-300" onClick={() => remove(row.id)}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8 glass rounded-3xl p-5">
        <h2 className="font-display text-3xl">Add or correct a meal</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-3">
          <select className="rounded-xl bg-black/40 px-3 py-2" value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}>
            <option value="">Customer</option>
            {report.customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.fullName} · {customer.phone}
              </option>
            ))}
          </select>
          <input type="date" className="rounded-xl bg-black/40 px-3 py-2" value={form.mealDate} onChange={(e) => setForm({ ...form, mealDate: e.target.value })} />
          <select className="rounded-xl bg-black/40 px-3 py-2" value={form.mealType} onChange={(e) => setForm({ ...form, mealType: e.target.value })}>
            <option>Lunch</option>
            <option>Dinner</option>
          </select>
          <select className="rounded-xl bg-black/40 px-3 py-2" value={form.foodType} onChange={(e) => setForm({ ...form, foodType: e.target.value })}>
            <option>Veg</option>
            <option>Non-Veg</option>
          </select>
          <select className="rounded-xl bg-black/40 px-3 py-2" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option>Scheduled</option>
            <option>Skipped</option>
            <option>Cancelled</option>
          </select>
          <button className="rounded-full bg-rasoi-orange px-4 py-2 font-semibold text-black" onClick={addMeal}>
            Save meal
          </button>
        </div>
      </section>

      {customerId && (
        <section className="mt-8">
          <h2 className="font-display text-3xl">Customer daily history</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-white/50">
                <tr>
                  <th className="p-2">Date</th>
                  <th className="p-2">Meal</th>
                  <th className="p-2">Food</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Counted</th>
                </tr>
              </thead>
              <tbody>
                {(report.history || []).map((row) => (
                  <tr key={row.id} className="border-t border-white/10">
                    <td className="p-2">{row.mealDate}</td>
                    <td className="p-2">{row.mealType}</td>
                    <td className="p-2">{row.foodType}</td>
                    <td className="p-2">{row.status}</td>
                    <td className="p-2">{row.countedAt ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="font-display text-3xl">Monthly consumption · {report.month}</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-white/50">
              <tr>
                <th className="p-2">Customer</th>
                <th className="p-2">Phone</th>
                <th className="p-2">Lunch</th>
                <th className="p-2">Dinner</th>
                <th className="p-2">Total</th>
              </tr>
            </thead>
            <tbody>
              {report.monthly.map((row) => (
                <tr key={row.customerId} className="border-t border-white/10">
                  <td className="p-2">{row.name}</td>
                  <td className="p-2">{row.phone}</td>
                  <td className="p-2">{row.lunch}</td>
                  <td className="p-2">{row.dinner}</td>
                  <td className="p-2">{row.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
