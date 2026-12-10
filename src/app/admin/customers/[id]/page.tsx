"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useParams, useRouter } from "next/navigation";

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [edit, setEdit] = useState<any>({});
  const [pay, setPay] = useState({ amountRupees: "", method: "CASH", notes: "", activateCycle: false });
  const [adjust, setAdjust] = useState({ delta: "0", note: "" });

  async function load() {
    const [c, p] = await Promise.all([
      fetch(`/api/admin/customers/${id}`).then((r) => r.json()),
      fetch("/api/admin/plans").then((r) => r.json()),
    ]);
    setData(c.customer);
    setPlans(p.plans || []);
    setEdit({
      fullName: c.customer.fullName,
      phone: c.customer.phone,
      address: c.customer.addresses[0]?.line || "",
      foodPreference: c.customer.foodPreference,
      mealTiming: c.customer.mealTiming,
      status: c.customer.status,
      planId: c.customer.subscriptions[0]?.planId,
      notes: c.customer.notes || "",
    });
  }

  useEffect(() => {
    load();
  }, [id]);

  async function save() {
    const res = await fetch(`/api/admin/customers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(edit),
    });
    const d = await res.json();
    if (!res.ok) return toast.error(d.error);
    toast.success("Updated");
    load();
  }

  if (!data) return <div className="skeleton h-40" />;

  return (
    <div>
      <h1 className="font-display text-4xl">{data.fullName}</h1>
      <div className="mt-6 grid gap-3 md:grid-cols-2">
        {Object.entries({
          fullName: "Name",
          phone: "Phone",
          address: "Address",
        }).map(([k, label]) => (
          <label key={k} className="grid gap-1 text-sm">
            {label}
            <input className="rounded-xl bg-black/40 px-3 py-2" value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />
          </label>
        ))}
        <select className="rounded-xl bg-black/40 px-3 py-2" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
          <option>PENDING</option>
          <option>ACTIVE</option>
          <option>DISABLED</option>
        </select>
        <select className="rounded-xl bg-black/40 px-3 py-2" value={edit.foodPreference} onChange={(e) => setEdit({ ...edit, foodPreference: e.target.value })}>
          <option value="VEG">VEG</option>
          <option value="NONVEG">NONVEG</option>
        </select>
        <select className="rounded-xl bg-black/40 px-3 py-2" value={edit.mealTiming} onChange={(e) => setEdit({ ...edit, mealTiming: e.target.value })}>
          <option>BOTH</option>
          <option>MORNING</option>
          <option>EVENING</option>
        </select>
        <select className="rounded-xl bg-black/40 px-3 py-2" value={edit.planId} onChange={(e) => setEdit({ ...edit, planId: e.target.value })}>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <label className="grid gap-1 text-sm md:col-span-2">
          Notes
          <input className="rounded-xl bg-black/40 px-3 py-2" value={edit.notes || ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={save} className="rounded-full bg-rasoi-orange px-4 py-2 text-black">Save changes</button>
        <button
          className="rounded-full bg-white/10 px-4 py-2"
          onClick={async () => {
            await fetch(`/api/admin/customers/${id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ extendDays: 7 }),
            });
            toast.success("Extended 7 days");
            load();
          }}
        >
          Extend 7 days
        </button>
        <button
          className="rounded-full bg-white/10 px-4 py-2"
          onClick={async () => {
            if (!confirm("Reset used tiffins to 0? Remaining tiffins stay available and history is kept.")) return;
            await fetch(`/api/admin/customers/${id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ resetAllowance: true, confirmReset: true }),
            });
            toast.success("Allowance reset");
            load();
          }}
        >
          Reset allowance
        </button>
        <button
          className="rounded-full bg-white/10 px-4 py-2"
          onClick={async () => {
            if (!confirm("Disable and hide this customer from the list? You can still keep their records.")) return;
            const res = await fetch(`/api/admin/customers/${id}`, { method: "DELETE" });
            const d = await res.json();
            if (!res.ok) return toast.error(d.error || "Could not archive");
            toast.success("Customer archived");
            router.push("/admin/customers");
          }}
        >
          Archive
        </button>
        <button
          className="rounded-full bg-rasoi-red px-4 py-2"
          onClick={async () => {
            if (
              !confirm(
                `Delete ${data.fullName} permanently? Meals, payments, and login for this customer will be removed. This cannot be undone.`,
              )
            ) {
              return;
            }
            const res = await fetch(`/api/admin/customers/${id}?permanent=1`, { method: "DELETE" });
            const d = await res.json();
            if (!res.ok) return toast.error(d.error || "Could not delete customer");
            toast.success("Customer deleted");
            router.push("/admin/customers");
          }}
        >
          Delete customer
        </button>
      </div>

      {data.subscriptions?.[0] && (
        <div className="glass mt-8 grid gap-3 rounded-2xl p-4 md:grid-cols-4">
          <p>Package: <b>{data.subscriptions[0].allowance}</b></p>
          <p>Used: <b>{data.subscriptions[0].usedTiffins}</b></p>
          <p>Remaining: <b>{Math.max(0, data.subscriptions[0].allowance - data.subscriptions[0].usedTiffins)}</b></p>
          <p>Carried forward: <b>{data.subscriptions[0].carriedForward}</b></p>
        </div>
      )}

      <form
        className="glass mt-8 grid gap-3 rounded-2xl p-4 md:grid-cols-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await fetch(`/api/admin/customers/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              adjustDelta: Number(adjust.delta),
              confirmAdjust: true,
              adjustNote: adjust.note,
            }),
          });
          const d = await res.json();
          if (!res.ok) return toast.error(d.error || "Adjustment failed");
          toast.success("Balance adjusted and audited");
          load();
        }}
      >
        <h2 className="font-display text-2xl md:col-span-4">Manual tiffin adjustment</h2>
        <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Delta (+ add / - consume)" value={adjust.delta} onChange={(e) => setAdjust({ ...adjust, delta: e.target.value })} />
        <input className="rounded-xl bg-black/40 px-3 py-2 md:col-span-2" placeholder="Reason (audit)" value={adjust.note} onChange={(e) => setAdjust({ ...adjust, note: e.target.value })} />
        <button className="rounded-full bg-white/10 px-4 py-2">Apply adjustment</button>
      </form>

      <form
        className="glass mt-8 grid gap-3 rounded-2xl p-4 md:grid-cols-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await fetch("/api/admin/payments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...pay, customerId: id }),
          });
          const d = await res.json();
          if (!res.ok) return toast.error(d.error);
          toast.success("Payment recorded");
          load();
        }}
      >
        <h2 className="font-display text-2xl md:col-span-4">Manual payment</h2>
        <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Amount ₹" value={pay.amountRupees} onChange={(e) => setPay({ ...pay, amountRupees: e.target.value })} />
        <select className="rounded-xl bg-black/40 px-3 py-2" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
          <option>CASH</option>
          <option>UPI</option>
          <option>BANK</option>
        </select>
        <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Notes" value={pay.notes} onChange={(e) => setPay({ ...pay, notes: e.target.value })} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={pay.activateCycle} onChange={(e) => setPay({ ...pay, activateCycle: e.target.checked })} />
          Activate next package (only if remaining is 0)
        </label>
        <button className="rounded-full bg-rasoi-green px-4 py-2">Add payment</button>
      </form>

      <h2 className="mt-8 font-display text-2xl">Orders</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {data.bookings.map((b: any) => (
          <li key={b.id}>
            {b.serviceDate} {b.meal} — {b.wantsTiffin ? "YES" : "NO"}
          </li>
        ))}
      </ul>
      <h2 className="mt-8 font-display text-2xl">Payments</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {data.payments.map((p: any) => (
          <li key={p.id}>
            ₹{p.amountPaise / 100} {p.method} {p.status} {p.receiptNumber}
          </li>
        ))}
      </ul>
      <h2 className="mt-8 font-display text-2xl">Tiffin ledger</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {data.tiffinTxns?.map((t: any) => (
          <li key={t.id}>
            {new Date(t.createdAt).toLocaleString("en-IN")} · {t.type} · {t.previousBalance} → {t.newBalance}
          </li>
        ))}
      </ul>
      <h2 className="mt-8 font-display text-2xl">Carry-forward</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {data.carryForwards?.map((c: any) => (
          <li key={c.id}>
            {c.fromMonth} → {c.toMonth}: {c.remainingCarried} remaining carried
          </li>
        ))}
      </ul>
    </div>
  );
}
