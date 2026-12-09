"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { formatINRFromPaise } from "@/lib/utils";

type Booking = {
  id: string;
  customerName: string;
  phone: string;
  address: string;
  foodPreference: string;
  meal: string;
  deliveryDate: string;
  timeSlot: string;
  amountPaise: number;
  status: string;
};

const STATUSES = ["PENDING", "CONFIRMED", "DELIVERED", "CANCELLED"];

export default function AdminDemoPage() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Booking[]>([]);

  async function load(query = q) {
    const res = await fetch(`/api/admin/demo?q=${encodeURIComponent(query)}`);
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || "Could not load demo bookings");
    setRows(data.bookings || []);
  }

  useEffect(() => {
    load("");
  }, []);

  async function setStatus(id: string, status: string) {
    const res = await fetch("/api/admin/demo", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || "Update failed");
    toast.success("Status updated");
    load();
  }

  return (
    <div>
      <h1 className="font-display text-4xl">Demo bookings</h1>
      <p className="text-white/50">Separate from monthly subscriptions. Search by name or mobile number.</p>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="rounded-full bg-white/10 px-4">Search</button>
      </form>
      <div className="mt-6 space-y-3">
        {rows.map((row) => (
          <article key={row.id} className="glass rounded-2xl p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl">{row.customerName}</h2>
                <p className="text-sm text-white/60">{row.phone}</p>
                <p className="mt-1 text-sm">{row.address}</p>
              </div>
              <p className="font-display text-2xl text-rasoi-amber">{formatINRFromPaise(row.amountPaise)}</p>
            </div>
            <p className="mt-3 text-sm">
              {row.foodPreference === "VEG" ? "Normal Veg" : "Normal Non-Veg"} · {row.meal === "LUNCH" ? "Lunch" : "Dinner"} · {row.deliveryDate} · {row.timeSlot}
            </p>
            <label className="mt-3 block text-sm">
              Status
              <select className="ml-2 rounded bg-black px-2 py-1" value={row.status} onChange={(e) => setStatus(row.id, e.target.value)}>
                {STATUSES.map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </label>
          </article>
        ))}
        {rows.length === 0 && <p className="text-white/50">No demo bookings yet.</p>}
      </div>
      <DemoCatalog />
    </div>
  );
}

function DemoCatalog() {
  const [price, setPrice] = useState(80);
  const [veg, setVeg] = useState("");
  const [nonveg, setNonveg] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((data) => {
        const demo = data.settings?.demo;
        if (!demo) return;
        setPrice(Number(demo.pricePaise) / 100);
        setVeg(linesToText(demo.vegItems));
        setNonveg(linesToText(demo.nonVegItems));
        setReady(true);
      })
      .catch(() => toast.error("Could not load demo menu"));
  }, []);

  async function save() {
    const current = await fetch("/api/admin/settings").then((r) => r.json());
    if (!current.settings) return toast.error("Could not load settings");
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...current.settings,
        demo: {
          ...current.settings.demo,
          pricePaise: Math.round(Number(price) * 100),
          vegItems: textToLines(veg),
          nonVegItems: textToLines(nonveg),
        },
      }),
    });
    if (!res.ok) return toast.error("Could not save demo menu");
    toast.success("Demo menu and price saved");
  }

  if (!ready) return null;

  return (
    <section className="mt-10 max-w-3xl">
      <h2 className="font-display text-3xl">Demo menu and price</h2>
      <p className="text-sm text-white/50">Customers only see Normal Veg and Normal Non-Veg. One item per line: Category | Name | Quantity.</p>
      <label className="mt-4 block text-sm">
        Price (₹)
        <input type="number" className="mt-1 w-full rounded-xl bg-black/40 px-3 py-2" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
      </label>
      <label className="mt-3 block text-sm">
        Normal Veg
        <textarea className="mt-1 w-full rounded-xl bg-black/40 px-3 py-2" rows={4} value={veg} onChange={(e) => setVeg(e.target.value)} />
      </label>
      <label className="mt-3 block text-sm">
        Normal Non-Veg
        <textarea className="mt-1 w-full rounded-xl bg-black/40 px-3 py-2" rows={4} value={nonveg} onChange={(e) => setNonveg(e.target.value)} />
      </label>
      <button className="mt-4 rounded-full bg-rasoi-orange px-5 py-2 font-semibold text-black" onClick={save}>
        Save demo menu
      </button>
    </section>
  );
}

function linesToText(items: { category: string; name: string; quantity: string }[]) {
  return (items || []).map((item) => `${item.category} | ${item.name} | ${item.quantity}`).join("\n");
}

function textToLines(text: string) {
  return text
    .split("\n")
    .map((line) => line.split("|").map((part) => part.trim()))
    .filter((parts) => parts[0] && parts[1])
    .map(([category, name, quantity]) => ({ category, name, quantity: quantity || "1" }));
}
