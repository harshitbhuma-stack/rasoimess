"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { istDateKey } from "@/lib/ist";

type Row = {
  id: string;
  meal: string;
  name: string;
  phone: string;
  address: string;
  plan: string;
  food: string;
  deliverySlot?: string;
  kitchenStatus: string;
  remaining: number;
  special?: string;
};

export default function OrdersPage() {
  const [date, setDate] = useState(istDateKey());
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);

  async function load() {
    const res = await fetch(`/api/admin/orders?date=${date}&q=${encodeURIComponent(q)}`);
    const data = await res.json();
    setRows(data.rows || []);
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [date, q]);

  async function mark(id: string, kitchenStatus: string) {
    const res = await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, kitchenStatus }),
    });
    if (!res.ok) toast.error("Update failed");
    else load();
  }

  const morning = rows.filter((r) => r.meal === "MORNING");
  const evening = rows.filter((r) => r.meal === "EVENING");

  function Table({ list }: { list: Row[] }) {
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-white/50">
            <tr>
              <th className="p-2">Name</th>
              <th className="p-2">Phone</th>
              <th className="p-2">Address</th>
              <th className="p-2">Plan</th>
              <th className="p-2">Food</th>
              <th className="p-2">Slot</th>
              <th className="p-2">Left</th>
              <th className="p-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id} className="border-t border-white/10">
                <td className="p-2">{r.name}</td>
                <td className="p-2">{r.phone}</td>
                <td className="p-2">{r.address}</td>
                <td className="p-2">{r.plan}</td>
                <td className="p-2">
                  {r.food}
                  {r.special ? <span className="mt-1 block text-xs text-rasoi-amber">{r.special}</span> : null}
                </td>
                <td className="p-2">{r.deliverySlot || "—"}</td>
                <td className="p-2">{r.remaining}</td>
                <td className="p-2">
                  <select
                    className="rounded bg-black px-2 py-1"
                    value={r.kitchenStatus}
                    onChange={(e) => mark(r.id, e.target.value)}
                  >
                    <option value="PENDING">Pending</option>
                    <option value="PREPARED">Prepared</option>
                    <option value="DELIVERED">Delivered</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-display text-4xl">Today&apos;s tiffin orders</h1>
      <div className="mt-4 flex flex-wrap gap-3">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-xl bg-black/40 px-3 py-2" />
        <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className="rounded-xl bg-black/40 px-3 py-2" />
        <a className="rounded-full bg-white/10 px-4 py-2" href={`/api/admin/orders?date=${date}&export=csv`}>
          Export CSV
        </a>
        <button className="rounded-full bg-white/10 px-4 py-2" onClick={() => window.print()}>
          Print list
        </button>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-4">
        <Stat label="Morning required" n={morning.length} />
        <Stat label="Evening required" n={evening.length} />
        <Stat label="Morning veg" n={morning.filter((r) => r.food === "VEG").length} />
        <Stat label="Evening veg" n={evening.filter((r) => r.food === "VEG").length} />
      </div>
      <section className="mt-8">
        <h2 className="font-display text-3xl">Morning orders</h2>
        <p className="text-sm text-white/50">Non-veg: {morning.filter((r) => r.food === "NONVEG").length}</p>
        <Table list={morning} />
      </section>
      <section className="mt-8">
        <h2 className="font-display text-3xl">Evening orders</h2>
        <p className="text-sm text-white/50">Non-veg: {evening.filter((r) => r.food === "NONVEG").length}</p>
        <Table list={evening} />
      </section>
    </div>
  );
}

function Stat({ label, n }: { label: string; n: number }) {
  return (
    <div className="glass rounded-2xl p-4">
      <p className="text-xs text-white/50">{label}</p>
      <p className="font-display text-3xl">{n}</p>
    </div>
  );
}
