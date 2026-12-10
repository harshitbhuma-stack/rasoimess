"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { StatusPill } from "@/components/StatusPill";

const field = "rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm";

type Account = {
  portalStatus: string;
  purchased: number;
  consumed: number;
  remaining: number;
  serviceStartDate: string;
  lastDeliveryDate: string | null;
  planKind: string;
  paymentStatus: string;
  billedAmountPaise: number;
  pausedAt: string | null;
  resumedAt: string | null;
  onVacation: boolean;
};

function istStamp(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [edit, setEdit] = useState<any>({});
  const [balance, setBalance] = useState({ purchased: "0", consumed: "0", note: "" });
  const [cash, setCash] = useState({ amountRupees: "", notes: "" });
  const [bill, setBill] = useState("");
  const [pauseNote, setPauseNote] = useState("");
  const [vacation, setVacation] = useState({ startDate: "", endDate: "", reason: "" });
  const [vacationEdits, setVacationEdits] = useState<Record<string, { startDate: string; endDate: string }>>({});
  const [payEdit, setPayEdit] = useState<Record<string, string>>({});

  const remaining = useMemo(() => {
    const purchased = Number(balance.purchased);
    const consumed = Number(balance.consumed);
    if (!Number.isFinite(purchased) || !Number.isFinite(consumed)) return 0;
    return purchased - consumed;
  }, [balance.purchased, balance.consumed]);

  async function load() {
    const [c, p] = await Promise.all([
      fetch(`/api/admin/customers/${id}`).then((r) => r.json()),
      fetch("/api/admin/plans").then((r) => r.json()),
    ]);
    if (!c.customer) {
      toast.error(c.error || "Customer not found");
      return;
    }
    setData(c.customer);
    setAccount(c.account);
    setPlans(p.plans || []);
    const sub = c.customer.subscriptions?.find((row: { status: string }) => ["ACTIVE", "LOCKED", "PENDING"].includes(row.status)) || c.customer.subscriptions?.[0];
    setEdit({
      fullName: c.customer.fullName,
      phone: c.customer.phone,
      address: c.customer.addresses?.[0]?.line || "",
      foodPreference: c.customer.foodPreference,
      mealTiming: c.customer.mealTiming,
      status: c.customer.status,
      planId: sub?.planId || "",
      notes: c.customer.notes || "",
      planKind: c.account?.planKind || "MONTHLY",
      paymentStatus: c.account?.paymentStatus || "UNSET",
      serviceStartDate: c.account?.serviceStartDate || "",
    });
    setBalance({
      purchased: String(c.account?.purchased ?? 0),
      consumed: String(c.account?.consumed ?? 0),
      note: "",
    });
    setBill(String((c.account?.billedAmountPaise || 0) / 100));
    const amounts: Record<string, string> = {};
    for (const payment of c.customer.payments || []) amounts[payment.id] = String(payment.amountPaise / 100);
    setPayEdit(amounts);
    const dates: Record<string, { startDate: string; endDate: string }> = {};
    for (const row of c.customer.vacations || []) dates[row.id] = { startDate: row.startDate, endDate: row.endDate };
    setVacationEdits(dates);
  }

  useEffect(() => {
    load();
  }, [id]);

  async function post(body: object, ok = "Saved") {
    const res = await fetch(`/api/admin/customers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await res.json();
    if (!res.ok) {
      toast.error(payload.error || "Could not save");
      return false;
    }
    toast.success(ok);
    await load();
    return true;
  }

  async function saveProfile() {
    const body = { ...edit };
    if (body.status === "PAUSED") delete body.status;
    await post(body, "Customer profile updated");
  }

  async function saveBalance(e: React.FormEvent) {
    e.preventDefault();
    const purchased = Number(balance.purchased);
    const consumed = Number(balance.consumed);
    await post(
      {
        action: "set-balance",
        purchased,
        consumed,
        remaining: purchased - consumed,
        note: balance.note,
      },
      "Tiffin balance updated",
    );
  }

  function setRemaining(value: string) {
    const next = Number(value);
    const purchased = Number(balance.purchased);
    if (!Number.isFinite(next) || !Number.isFinite(purchased)) return;
    if (next <= purchased) setBalance({ ...balance, consumed: String(purchased - next) });
    else setBalance({ ...balance, purchased: String(next + Number(balance.consumed || 0)) });
  }

  async function vacationAction(vacationId: string, action: string, extra?: object) {
    const res = await fetch(`/api/admin/vacations/${vacationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const payload = await res.json();
    if (!res.ok) return toast.error(payload.error || "Could not update vacation");
    toast.success("Vacation updated");
    load();
  }

  if (!data || !account) return <div className="skeleton h-40" />;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin/customers" className="text-sm text-white/50">
            Customers
          </Link>
          <h1 className="font-display text-4xl">{data.fullName}</h1>
          <p className="mt-1 text-sm text-white/50">{data.phone}</p>
        </div>
        <StatusPill status={account.portalStatus} />
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Purchased", account.purchased],
          ["Consumed", account.consumed],
          ["Remaining", account.remaining],
          ["Service started", account.serviceStartDate || "—"],
          ["Last delivery", account.lastDeliveryDate || "—"],
        ].map(([label, value]) => (
          <div key={String(label)} className="glass rounded-2xl p-4">
            <p className="text-xs uppercase tracking-widest text-white/45">{label}</p>
            <p className="mt-2 font-display text-2xl">{value}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm text-white/50">Remaining tiffins = purchased − consumed. Vacation days are not deducted. A manual pause stays off until you resume it.</p>

      <section className="glass mt-8 rounded-3xl p-5">
        <h2 className="font-display text-2xl">Customer profile</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm">
            Customer name
            <input className={field} value={edit.fullName || ""} onChange={(e) => setEdit({ ...edit, fullName: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            Phone number
            <input className={field} value={edit.phone || ""} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            Starting date
            <input type="date" className={field} value={edit.serviceStartDate || ""} onChange={(e) => setEdit({ ...edit, serviceStartDate: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            Veg / Non-veg
            <select className={field} value={edit.foodPreference} onChange={(e) => setEdit({ ...edit, foodPreference: e.target.value })}>
              <option value="VEG">Veg</option>
              <option value="NONVEG">Non-veg</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Lunch / dinner
            <select className={field} value={edit.mealTiming} onChange={(e) => setEdit({ ...edit, mealTiming: e.target.value })}>
              <option value="MORNING">Lunch (morning tiffin)</option>
              <option value="EVENING">Dinner (evening tiffin)</option>
              <option value="BOTH">Lunch and dinner</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Morning / evening preference
            <select className={field} value={edit.mealTiming} onChange={(e) => setEdit({ ...edit, mealTiming: e.target.value })}>
              <option value="MORNING">Morning only</option>
              <option value="EVENING">Evening only</option>
              <option value="BOTH">Morning and evening</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Plan
            <select className={field} value={edit.planId} onChange={(e) => setEdit({ ...edit, planId: e.target.value })}>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>{plan.name}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Monthly or custom
            <select className={field} value={edit.planKind} onChange={(e) => setEdit({ ...edit, planKind: e.target.value })}>
              <option value="MONTHLY">Monthly</option>
              <option value="CUSTOM">Custom</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Account status
            <select className={field} value={edit.status === "PAUSED" ? "PAUSED" : edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })} disabled={edit.status === "PAUSED"}>
              <option value="PENDING">Pending approval</option>
              <option value="ACTIVE">Active</option>
              <option value="DISABLED">Inactive</option>
              {edit.status === "PAUSED" && <option value="PAUSED">Paused — use Resume</option>}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Payment status
            <select className={field} value={edit.paymentStatus} onChange={(e) => setEdit({ ...edit, paymentStatus: e.target.value })}>
              <option value="PAID">Paid</option>
              <option value="PENDING">Payment pending</option>
              <option value="UNSET">Not set</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm md:col-span-2">
            Address
            <input className={field} value={edit.address || ""} onChange={(e) => setEdit({ ...edit, address: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm md:col-span-2">
            Customer notes
            <textarea className={field} rows={3} value={edit.notes || ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
          </label>
        </div>
        <button onClick={saveProfile} className="mt-4 rounded-full bg-rasoi-orange px-5 py-2 font-semibold text-black">
          Save profile
        </button>
      </section>

      <form onSubmit={saveBalance} className="glass mt-8 rounded-3xl p-5">
        <h2 className="font-display text-2xl">Tiffin balance</h2>
        <p className="mt-1 text-sm text-white/50">Changing purchased or consumed recalculates the remaining balance and writes a history entry.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          <label className="grid gap-1 text-sm">
            Total purchased
            <input className={field} inputMode="numeric" value={balance.purchased} onChange={(e) => setBalance({ ...balance, purchased: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            Total consumed
            <input className={field} inputMode="numeric" value={balance.consumed} onChange={(e) => setBalance({ ...balance, consumed: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">
            Remaining
            <input className={field} inputMode="numeric" value={Number.isFinite(remaining) ? String(remaining) : ""} onChange={(e) => setRemaining(e.target.value)} />
          </label>
          <label className="grid gap-1 text-sm">
            Reason for this change
            <input className={field} value={balance.note} onChange={(e) => setBalance({ ...balance, note: e.target.value })} placeholder="Cash top-up, correction…" />
          </label>
        </div>
        <button className="mt-4 rounded-full bg-white/10 px-5 py-2">Save tiffin balance</button>
      </form>

      <section className="glass mt-8 rounded-3xl p-5">
        <h2 className="font-display text-2xl">Service and payment control</h2>
        <p className="mt-1 text-sm text-white/50">
          Recording cash does not restart a paused tiffin. Resume service only when you want counting and delivery to begin again.
          {account.pausedAt ? ` Paused ${istStamp(account.pausedAt)}.` : ""}
          {account.resumedAt ? ` Last resumed ${istStamp(account.resumedAt)}.` : ""}
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-sm">
            Pause note
            <input className={field} value={pauseNote} onChange={(e) => setPauseNote(e.target.value)} placeholder="Optional reason" />
          </label>
          <label className="grid gap-1 text-sm">
            Billed amount (₹)
            <input className={field} value={bill} onChange={(e) => setBill(e.target.value)} />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="rounded-full bg-amber-500/20 px-4 py-2" onClick={() => post({ action: "pause", note: pauseNote }, "Tiffin service paused")}>
            Pause tiffin service
          </button>
          <button className="rounded-full bg-rasoi-green/20 px-4 py-2" onClick={() => post({ action: "resume" }, "Tiffin service resumed")}>
            Resume / unlock service
          </button>
          <button className="rounded-full bg-white/10 px-4 py-2" onClick={() => post({ action: "mark-paid" }, "Marked as paid")}>
            Mark payment as paid
          </button>
          <button className="rounded-full bg-white/10 px-4 py-2" onClick={() => post({ action: "update-billed-amount", amountRupees: Number(bill) }, "Billed amount updated")}>
            Update payment amount
          </button>
        </div>

        <form
          className="mt-6 grid gap-3 md:grid-cols-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await post(
              { action: "record-cash", amountRupees: Number(cash.amountRupees), notes: cash.notes },
              "Cash payment recorded. Service was not resumed.",
            );
            if (ok) setCash({ amountRupees: "", notes: "" });
          }}
        >
          <h3 className="font-display text-xl md:col-span-3">Record cash payment</h3>
          <input className={field} placeholder="Amount received (₹)" value={cash.amountRupees} onChange={(e) => setCash({ ...cash, amountRupees: e.target.value })} />
          <input className={field} placeholder="Payment note" value={cash.notes} onChange={(e) => setCash({ ...cash, notes: e.target.value })} />
          <button className="rounded-full bg-rasoi-orange px-4 py-2 font-semibold text-black">Save cash payment</button>
        </form>
      </section>

      <section className="glass mt-8 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl">Vacation for this customer</h2>
          <Link href="/admin/vacations" className="text-sm text-rasoi-orange">
            All vacation requests
          </Link>
        </div>
        <form
          className="mt-4 grid gap-3 md:grid-cols-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch("/api/admin/vacations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ customerId: id, ...vacation }),
            });
            const payload = await res.json();
            if (!res.ok) return toast.error(payload.error || "Could not add vacation");
            toast.success("Vacation added");
            setVacation({ startDate: "", endDate: "", reason: "" });
            load();
          }}
        >
          <input type="date" className={field} value={vacation.startDate} onChange={(e) => setVacation({ ...vacation, startDate: e.target.value })} required />
          <input type="date" className={field} value={vacation.endDate} onChange={(e) => setVacation({ ...vacation, endDate: e.target.value })} required />
          <input className={field} placeholder="Reason" value={vacation.reason} onChange={(e) => setVacation({ ...vacation, reason: e.target.value })} />
          <button className="rounded-full bg-white/10 px-4 py-2">Add vacation</button>
        </form>
        <ul className="mt-4 space-y-2 text-sm">
          {(data.vacations || []).map((row: any) => (
            <li key={row.id} className="grid gap-2 rounded-xl bg-black/30 px-3 py-2 md:grid-cols-[1fr_auto]">
              <div>
                <p>
                  {row.status}
                  {row.reason ? ` · ${row.reason}` : ""}
                </p>
                {["PENDING", "APPROVED"].includes(row.status) ? (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <input
                      type="date"
                      className={field}
                      value={vacationEdits[row.id]?.startDate || row.startDate}
                      onChange={(e) =>
                        setVacationEdits({
                          ...vacationEdits,
                          [row.id]: { startDate: e.target.value, endDate: vacationEdits[row.id]?.endDate || row.endDate },
                        })
                      }
                    />
                    <input
                      type="date"
                      className={field}
                      value={vacationEdits[row.id]?.endDate || row.endDate}
                      onChange={(e) =>
                        setVacationEdits({
                          ...vacationEdits,
                          [row.id]: { startDate: vacationEdits[row.id]?.startDate || row.startDate, endDate: e.target.value },
                        })
                      }
                    />
                  </div>
                ) : (
                  <p className="text-white/50">{row.startDate} → {row.endDate}</p>
                )}
              </div>
              <span className="flex flex-wrap gap-2">
                {["PENDING", "APPROVED"].includes(row.status) && (
                  <button
                    className="rounded-full bg-white/10 px-3 py-1"
                    onClick={() =>
                      vacationAction(row.id, "edit", {
                        startDate: vacationEdits[row.id]?.startDate || row.startDate,
                        endDate: vacationEdits[row.id]?.endDate || row.endDate,
                      })
                    }
                  >
                    Save dates
                  </button>
                )}
                {row.status === "PENDING" && (
                  <button className="rounded-full bg-rasoi-green/20 px-3 py-1" onClick={() => vacationAction(row.id, "approve")}>
                    Approve
                  </button>
                )}
                {row.status === "PENDING" && (
                  <button className="rounded-full bg-white/10 px-3 py-1" onClick={() => vacationAction(row.id, "reject")}>
                    Reject
                  </button>
                )}
                {["PENDING", "APPROVED"].includes(row.status) && (
                  <button className="rounded-full bg-white/10 px-3 py-1" onClick={() => vacationAction(row.id, "cancel")}>
                    Cancel
                  </button>
                )}
              </span>
            </li>
          ))}
          {!data.vacations?.length && <li className="text-white/50">No vacation periods yet.</li>}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="font-display text-2xl">Payments</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {data.payments.map((payment: any) => (
            <li key={payment.id} className="glass grid gap-2 rounded-2xl p-3 md:grid-cols-[1.4fr_1fr_auto]">
              <div>
                <p>₹{payment.amountPaise / 100} · {payment.method === "CASH" ? "Cash" : payment.method} · {payment.status}</p>
                <p className="text-white/50">
                  {payment.receiptNumber} · {istStamp(payment.paidAt || payment.createdAt)}
                  {payment.recordedByName ? ` · recorded by ${payment.recordedByName}` : ""}
                </p>
                {payment.notes && <p className="text-white/70">{payment.notes}</p>}
              </div>
              <input className={field} value={payEdit[payment.id] || ""} onChange={(e) => setPayEdit({ ...payEdit, [payment.id]: e.target.value })} />
              <button
                className="rounded-full bg-white/10 px-3 py-2"
                onClick={() => post({ action: "update-payment", paymentId: payment.id, amountRupees: Number(payEdit[payment.id]) }, "Payment amount updated")}
              >
                Update amount
              </button>
            </li>
          ))}
          {!data.payments.length && <li className="text-sm text-white/50">No payments yet.</li>}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="font-display text-2xl">Balance history</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {data.tiffinTxns?.map((txn: any) => (
            <li key={txn.id} className="border-t border-white/10 py-2">
              {istStamp(txn.createdAt)} · {txn.type} · {txn.previousBalance} → {txn.newBalance}
              {txn.note ? ` · ${txn.note}` : ""}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-8 flex flex-wrap gap-2">
        <button
          className="rounded-full bg-white/10 px-4 py-2"
          onClick={async () => {
            if (!confirm("Reset used tiffins to 0? Remaining tiffins stay available and history is kept.")) return;
            await post({ resetAllowance: true, confirmReset: true }, "Allowance reset");
          }}
        >
          Reset consumed tiffins
        </button>
        <button
          className="rounded-full bg-white/10 px-4 py-2"
          onClick={async () => {
            if (!confirm("Hide this customer from lists? Their payment records stay in the database.")) return;
            const res = await fetch(`/api/admin/customers/${id}`, { method: "DELETE" });
            const payload = await res.json();
            if (!res.ok) return toast.error(payload.error || "Could not archive");
            toast.success("Customer archived");
            router.push("/admin/customers");
          }}
        >
          Archive
        </button>
        <button
          className="rounded-full bg-rasoi-red px-4 py-2"
          onClick={async () => {
            if (!confirm(`Delete ${data.fullName} permanently? Meals, payments, and login for this customer will be removed.`)) return;
            const res = await fetch(`/api/admin/customers/${id}?permanent=1`, { method: "DELETE" });
            const payload = await res.json();
            if (!res.ok) return toast.error(payload.error || "Could not delete customer");
            toast.success("Customer deleted");
            router.push("/admin/customers");
          }}
        >
          Delete customer
        </button>
      </div>
    </div>
  );
}
