"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import Link from "next/link";

const field = "rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm";

type Vacation = {
  id: string;
  startDate: string;
  endDate: string;
  reason: string | null;
  status: string;
  source: string;
  customer: { id: string; fullName: string; phone: string; status: string };
};

type CustomerOption = { id: string; fullName: string; phone: string };

export default function VacationsPage() {
  const [rows, setRows] = useState<Vacation[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [filter, setFilter] = useState("");
  const [form, setForm] = useState({ customerId: "", startDate: "", endDate: "", reason: "" });
  const [edits, setEdits] = useState<Record<string, { startDate: string; endDate: string }>>({});

  async function load() {
    const [vacations, people] = await Promise.all([
      fetch(`/api/admin/vacations${filter ? `?status=${filter}` : ""}`).then((r) => r.json()),
      fetch("/api/admin/customers?take=1000").then((r) => r.json()),
    ]);
    setRows(vacations.vacations || []);
    setCustomers(people.customers || []);
    const next: Record<string, { startDate: string; endDate: string }> = {};
    for (const row of vacations.vacations || []) next[row.id] = { startDate: row.startDate, endDate: row.endDate };
    setEdits(next);
  }

  useEffect(() => {
    load();
  }, [filter]);

  async function act(id: string, action: string, extra?: object) {
    const res = await fetch(`/api/admin/vacations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const payload = await res.json();
    if (!res.ok) return toast.error(payload.error || "Could not update vacation");
    toast.success("Vacation updated");
    load();
  }

  return (
    <div>
      <h1 className="font-display text-4xl">Vacations</h1>
      <p className="mt-2 max-w-2xl text-sm text-white/55">
        Approved days are left off the delivery list and are not deducted. The customer returns automatically after the end date. A paused account stays paused until you resume it.
      </p>

      <form
        className="glass mt-6 grid gap-3 rounded-3xl p-5 md:grid-cols-5"
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await fetch("/api/admin/vacations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(form),
          });
          const payload = await res.json();
          if (!res.ok) return toast.error(payload.error || "Could not add vacation");
          toast.success("Vacation added and approved");
          setForm({ customerId: "", startDate: "", endDate: "", reason: "" });
          load();
        }}
      >
        <h2 className="font-display text-2xl md:col-span-5">Add a vacation</h2>
        <select className={field} value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} required>
          <option value="">Customer</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.fullName} · {customer.phone}
            </option>
          ))}
        </select>
        <input type="date" className={field} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
        <input type="date" className={field} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} required />
        <input className={field} placeholder="Reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
        <button className="rounded-full bg-rasoi-orange px-4 py-2 font-semibold text-black">Save vacation</button>
      </form>

      <div className="mt-6 flex flex-wrap gap-2">
        {["", "PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((status) => (
          <button key={status || "all"} className={`rounded-full px-3 py-1 text-sm ${filter === status ? "bg-rasoi-red" : "bg-white/10"}`} onClick={() => setFilter(status)}>
            {status || "All"}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {rows.map((row) => (
          <article key={row.id} className="glass rounded-2xl p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Link href={`/admin/customers/${row.customer.id}`} className="font-semibold text-rasoi-orange">
                  {row.customer.fullName}
                </Link>
                <p className="text-sm text-white/50">{row.customer.phone} · {row.source} · {row.status}</p>
                {row.reason && <p className="mt-1 text-sm">{row.reason}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {row.status === "PENDING" && (
                  <button className="rounded-full bg-rasoi-green/20 px-3 py-1 text-sm" onClick={() => act(row.id, "approve")}>Approve</button>
                )}
                {row.status === "PENDING" && (
                  <button className="rounded-full bg-white/10 px-3 py-1 text-sm" onClick={() => act(row.id, "reject")}>Reject</button>
                )}
                {["PENDING", "APPROVED"].includes(row.status) && (
                  <button className="rounded-full bg-white/10 px-3 py-1 text-sm" onClick={() => act(row.id, "cancel")}>Cancel</button>
                )}
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                type="date"
                className={field}
                value={edits[row.id]?.startDate || row.startDate}
                onChange={(e) => setEdits({ ...edits, [row.id]: { ...edits[row.id], startDate: e.target.value, endDate: edits[row.id]?.endDate || row.endDate } })}
              />
              <input
                type="date"
                className={field}
                value={edits[row.id]?.endDate || row.endDate}
                onChange={(e) => setEdits({ ...edits, [row.id]: { startDate: edits[row.id]?.startDate || row.startDate, endDate: e.target.value } })}
              />
              <button
                className="rounded-full bg-white/10 px-3 py-2 text-sm"
                onClick={() => act(row.id, "edit", { startDate: edits[row.id]?.startDate, endDate: edits[row.id]?.endDate })}
              >
                Save dates
              </button>
            </div>
          </article>
        ))}
        {!rows.length && <p className="text-sm text-white/50">No vacation requests in this view.</p>}
      </div>
    </div>
  );
}
