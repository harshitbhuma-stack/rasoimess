"use client";

import { useEffect, useState } from "react";
import { formatINRFromPaise } from "@/lib/utils";

export default function ReportsPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch(`/api/admin/reports?year=${year}&month=${month}`)
      .then((r) => r.json())
      .then(setData);
  }, [year, month]);

  return (
    <div>
      <h1 className="font-display text-4xl">Monthly reports</h1>
      <div className="mt-4 flex gap-3">
        <input type="number" className="rounded-xl bg-black/40 px-3 py-2" value={year} onChange={(e) => setYear(Number(e.target.value))} />
        <input type="number" className="rounded-xl bg-black/40 px-3 py-2" value={month} onChange={(e) => setMonth(Number(e.target.value))} />
        <a className="rounded-full bg-white/10 px-4 py-2" href={`/api/admin/reports?year=${year}&month=${month}&export=csv`}>
          CSV
        </a>
        <a className="rounded-full bg-white/10 px-4 py-2" target="_blank" href={`/api/admin/reports?year=${year}&month=${month}&format=pdf`}>
          Print / PDF
        </a>
      </div>
      {data?.totals && (
        <div className="mt-6 grid gap-3 md:grid-cols-4">
          <Box l="Consumed" v={data.totals.consumed} />
          <Box l="Declined" v={data.totals.declined} />
          <Box l="Revenue" v={formatINRFromPaise(data.totals.revenuePaise)} />
          <Box l="Pending" v={formatINRFromPaise(data.totals.pendingPaise)} />
        </div>
      )}
      <div className="mt-6 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-white/50">
            <tr>
              <th className="p-2">Customer</th>
              <th className="p-2">Plan</th>
              <th className="p-2">M</th>
              <th className="p-2">E</th>
              <th className="p-2">Used</th>
              <th className="p-2">Left</th>
              <th className="p-2">Carried</th>
              <th className="p-2">Paid</th>
              <th className="p-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows?.map((r: any) => (
              <tr key={r.phone} className="border-t border-white/10">
                <td className="p-2">{r.name}<br /><span className="text-white/40">{r.phone}</span></td>
                <td className="p-2">{r.plan}</td>
                <td className="p-2">{r.morning}</td>
                <td className="p-2">{r.evening}</td>
                <td className="p-2">{r.total}</td>
                <td className="p-2">{r.remaining}</td>
                <td className="p-2">{r.carriedForward}</td>
                <td className="p-2">{formatINRFromPaise(r.paidPaise)}</td>
                <td className="p-2">{r.paymentStatus}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Box({ l, v }: { l: string; v: string | number }) {
  return (
    <div className="glass rounded-2xl p-4">
      <p className="text-xs text-white/50">{l}</p>
      <p className="font-display text-3xl">{v}</p>
    </div>
  );
}
