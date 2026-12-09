"use client";

import { useEffect, useState } from "react";

export default function LedgerPage() {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    fetch("/api/admin/ledger")
      .then((r) => r.json())
      .then(setData);
  }, []);

  if (!data) return <div className="skeleton h-40" />;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Tiffin ledger</h1>
          <p className="text-white/50">Consumption, carry-forward, and package purchases. Calendar months never reset balances.</p>
        </div>
        <a className="rounded-full bg-white/10 px-4 py-2" href="/api/admin/ledger?export=csv">
          Export CSV
        </a>
      </div>

      <h2 className="mt-8 font-display text-2xl">Remaining balances</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-white/50">
            <tr>
              <th className="p-2">Customer</th>
              <th className="p-2">Package</th>
              <th className="p-2">Used</th>
              <th className="p-2">Remaining</th>
              <th className="p-2">Carried forward</th>
              <th className="p-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {data.remainingRows?.map((r: any) => (
              <tr key={r.customerId} className="border-t border-white/10">
                <td className="p-2">
                  {r.name}
                  <br />
                  <span className="text-white/40">{r.phone}</span>
                </td>
                <td className="p-2">{r.packageTiffins}</td>
                <td className="p-2">{r.consumed}</td>
                <td className="p-2">{r.remaining}</td>
                <td className="p-2">{r.carriedForward}</td>
                <td className="p-2">{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-10 font-display text-2xl">Carry-forward history</h2>
      <ul className="mt-3 space-y-2 text-sm">
        {data.carry?.map((c: any) => (
          <li key={c.id} className="glass rounded-xl p-3">
            {c.customer.fullName}: {c.remainingCarried} tiffins carried from {c.fromMonth} to {c.toMonth}
          </li>
        ))}
        {!data.carry?.length && <li className="text-white/40">No month-boundary carry-forward snapshots yet.</li>}
      </ul>

      <h2 className="mt-10 font-display text-2xl">Transaction ledger</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-white/50">
            <tr>
              <th className="p-2">When</th>
              <th className="p-2">Customer</th>
              <th className="p-2">Type</th>
              <th className="p-2">Added</th>
              <th className="p-2">Consumed</th>
              <th className="p-2">Prev</th>
              <th className="p-2">New</th>
            </tr>
          </thead>
          <tbody>
            {data.transactions?.map((t: any) => (
              <tr key={t.id} className="border-t border-white/10">
                <td className="p-2">{new Date(t.createdAt).toLocaleString("en-IN")}</td>
                <td className="p-2">{t.customer.fullName}</td>
                <td className="p-2">{t.type}</td>
                <td className="p-2">{t.tiffinsAdded}</td>
                <td className="p-2">{t.tiffinsConsumed}</td>
                <td className="p-2">{t.previousBalance}</td>
                <td className="p-2">{t.newBalance}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
