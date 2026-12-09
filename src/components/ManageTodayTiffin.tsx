"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";

type MealCard = {
  meal: "Lunch" | "Dinner";
  status: string;
  foodType: string | null;
  open: boolean;
  cutoff: string;
  record: { id: string; countedAt: string | null; status: string } | null;
};

type Board = {
  today: string;
  lunch: MealCard;
  dinner: MealCard;
  history: { id: string; mealDate: string; mealType: string; foodType: string; status: string; countedAt: string | null }[];
};

function badge(status: string) {
  if (status === "Scheduled") return "bg-rasoi-green/20 text-rasoi-green";
  if (status === "Skipped") return "bg-amber-400/20 text-amber-200";
  if (status === "Cancelled") return "bg-rasoi-red/30 text-red-200";
  return "bg-white/10 text-white/60";
}

export function ManageTodayTiffin({ active, onChanged }: { active: boolean; onChanged: () => void }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/meals");
    const data = await res.json();
    if (res.ok) setBoard(data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(action: "skip" | "restore", meal: "Lunch" | "Dinner" | "Both") {
    if (action === "skip" && !window.confirm("Are you sure you don't want today's tiffin?")) return;
    setBusy(true);
    const res = await fetch("/api/meals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, meal }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return toast.error(data.error || "Could not update today's tiffin");
    toast.success(data.message);
    await load();
    onChanged();
  }

  if (!board) return <div className="skeleton mt-8 h-40" />;

  const cards = [board.lunch, board.dinner];

  return (
    <section className="mt-8">
      <p className="text-xs uppercase tracking-[0.22em] text-rasoi-amber">Automatic daily tiffin</p>
      <h2 className="mt-1 font-display text-4xl">Manage Today&apos;s Tiffin</h2>
      <p className="mt-2 max-w-2xl text-sm text-amber-50/65">
        Lunch and dinner are scheduled for you. Skip a meal only when you do not want it. A skip is saved, and you can restore it before the cutoff.
      </p>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {cards.map((card) => (
          <article key={card.meal} className="glass rounded-3xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-3xl">{card.meal}</h3>
                <p className="mt-1 text-sm text-white/60">{card.foodType || "Not in your package"}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-sm ${badge(card.status)}`}>{card.status}</span>
            </div>
            <p className="mt-3 text-sm text-amber-100/70">
              {card.record?.countedAt
                ? "This meal is already counted."
                : card.open
                  ? `You can change this until ${card.cutoff} IST.`
                  : `Changes closed after ${card.cutoff} IST.`}
            </p>
            {card.record && card.status === "Scheduled" && card.open && (
              <button
                type="button"
                disabled={busy || !active}
                onClick={() => act("skip", card.meal)}
                className="mt-4 rounded-full bg-rasoi-red px-4 py-2 text-sm font-semibold disabled:opacity-40"
              >
                Skip Today&apos;s {card.meal}
              </button>
            )}
            {card.record && card.status === "Skipped" && card.open && (
              <button
                type="button"
                disabled={busy || !active}
                onClick={() => act("restore", card.meal)}
                className="mt-4 rounded-full bg-rasoi-green px-4 py-2 text-sm font-semibold text-black disabled:opacity-40"
              >
                Restore today&apos;s {card.meal.toLowerCase()}
              </button>
            )}
          </article>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || !active || !board.lunch.open || board.lunch.status !== "Scheduled"}
          onClick={() => act("skip", "Lunch")}
          className="rounded-full bg-rasoi-red px-4 py-3 text-sm font-semibold disabled:opacity-40"
        >
          Skip Today&apos;s Lunch
        </button>
        <button
          type="button"
          disabled={busy || !active || !board.dinner.open || board.dinner.status !== "Scheduled"}
          onClick={() => act("skip", "Dinner")}
          className="rounded-full bg-rasoi-red px-4 py-3 text-sm font-semibold disabled:opacity-40"
        >
          Skip Today&apos;s Dinner
        </button>
        <button
          type="button"
          disabled={
            busy ||
            !active ||
            ![board.lunch, board.dinner].some((card) => card.open && card.status === "Scheduled")
          }
          onClick={() => act("skip", "Both")}
          className="rounded-full border border-rasoi-red px-4 py-3 text-sm font-semibold disabled:opacity-40"
        >
          Skip Both
        </button>
      </div>
      {board.history.length > 0 && (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-white/50">
              <tr>
                <th className="p-2">Date</th>
                <th className="p-2">Meal</th>
                <th className="p-2">Food</th>
                <th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {board.history.map((row) => (
                <tr key={row.id} className="border-t border-white/10">
                  <td className="p-2">{row.mealDate}</td>
                  <td className="p-2">{row.mealType}</td>
                  <td className="p-2">{row.foodType}</td>
                  <td className="p-2">{row.status}{row.countedAt ? " · counted" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
