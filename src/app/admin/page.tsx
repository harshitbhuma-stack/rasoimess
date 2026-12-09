"use client";

import { useEffect, useState } from "react";
import { formatINRFromPaise } from "@/lib/utils";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Stats = Record<string, number>;

export default function AdminHome() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    const load = () => fetch("/api/admin/stats").then((r) => r.json()).then(setStats);
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);

  if (!stats) return <div className="skeleton h-40" />;

  const cards = [
    ["Total customers", stats.totalCustomers],
    ["Active", stats.activeCustomers],
    ["Pending registrations", stats.pendingRegistrations],
    ["Morning tiffins today", stats.morningToday],
    ["Evening tiffins today", stats.eveningToday],
    ["Consumed this month", stats.consumedThisMonth],
    ["Remaining tiffins", stats.remainingTiffins],
    ["Carried-forward tiffins", stats.carriedForwardTiffins],
    ["Packages awaiting renewal", stats.packagesAwaitingRenewal],
  ];

  const chart = [
    { name: "Morning veg", n: stats.morningVeg },
    { name: "Morning non-veg", n: stats.morningNonVeg },
    { name: "Evening veg", n: stats.eveningVeg },
    { name: "Evening non-veg", n: stats.eveningNonVeg },
  ];

  return (
    <div>
      <h1 className="font-display text-4xl">Dashboard</h1>
      <p className="text-white/50">Live kitchen and subscription snapshot (auto-refresh 15s)</p>
      <div className="mt-6 grid gap-4 md:grid-cols-4">
        {cards.map(([l, v]) => (
          <div key={String(l)} className="glass rounded-2xl p-5">
            <p className="text-xs uppercase tracking-widest text-white/50">{l}</p>
            <p className="mt-2 font-display text-4xl">{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="glass rounded-2xl p-5">
          <p>Today&apos;s payments</p>
          <p className="font-display text-4xl text-rasoi-green">{formatINRFromPaise(stats.todayPaymentsPaise)}</p>
        </div>
        <div className="glass rounded-2xl p-5">
          <p>Monthly revenue</p>
          <p className="font-display text-4xl text-rasoi-orange">{formatINRFromPaise(stats.monthlyRevenuePaise)}</p>
        </div>
      </div>
      <div className="glass mt-6 h-72 rounded-2xl p-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chart}>
            <XAxis dataKey="name" stroke="#aaa" fontSize={12} />
            <YAxis stroke="#aaa" />
            <Tooltip />
            <Bar dataKey="n" fill="#f97316" radius={8} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
