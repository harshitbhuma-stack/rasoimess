"use client";

import Link from "next/link";
import { useState } from "react";
import { Leaf, Drumstick } from "lucide-react";
import { dietLabel, mealOfferLabel, packagingLabel, type PlanMenuConfig } from "@/lib/plan-config";
import { formatINRFromPaise } from "@/lib/utils";

export type ShowcasePlan = {
  id: string;
  name: string;
  description: string | null;
  pricePaise: number;
  tiffinAllowance: number;
  packaging: string;
  dietMode: string;
  lunchEnabled: boolean;
  dinnerEnabled: boolean;
  lunchVeg: boolean;
  lunchNonVeg: boolean;
  dinnerVeg: boolean;
  dinnerNonVeg: boolean;
  menu: PlanMenuConfig;
  nonVegDishes: { meal: string; dayOfWeek: string; name: string; quantity: string; servesAs: string }[];
};

type Line = { category: string; name: string; quantity: string };

export function PlanShowcase({ plans }: { plans: ShowcasePlan[] }) {
  if (!plans.length) {
    return <div className="glass mt-8 h-40 animate-pulse rounded-[1.6rem]" />;
  }
  return (
    <div className="mt-8 grid gap-4 md:grid-cols-2">
      {plans.map((plan) => (
        <PlanCard key={plan.id} plan={plan} />
      ))}
    </div>
  );
}

function PlanCard({ plan }: { plan: ShowcasePlan }) {
  const offersVeg = (plan.lunchEnabled && plan.lunchVeg) || (plan.dinnerEnabled && plan.dinnerVeg);
  const offersNon = (plan.lunchEnabled && plan.lunchNonVeg) || (plan.dinnerEnabled && plan.dinnerNonVeg);
  const [view, setView] = useState<"VEG" | "NONVEG">(offersVeg ? "VEG" : "NONVEG");
  const extras = [...(plan.menu?.lunch || []), ...(plan.menu?.dinner || [])].filter((item) =>
    /extra|side|salad|achar|papad/i.test(item.category),
  );
  const uniqueExtras = extras.filter((item, index) => extras.findIndex((row) => row.name === item.name && row.category === item.category) === index);
  const specials = (plan.menu?.specialDays || []).filter((day) => day.enabled);

  return (
    <article className="glass flex flex-col rounded-[1.6rem] p-5">
      <p className="text-[11px] uppercase tracking-[0.22em] text-rasoi-amber/80">
        {plan.tiffinAllowance} tiffins · {packagingLabel(plan.packaging)}
      </p>
      <h4 className="mt-2 font-display text-3xl">{plan.name}</h4>
      <p className="mt-1 text-sm text-amber-50/55">{plan.description}</p>
      <p className="mt-4 font-display text-4xl text-rasoi-amber">
        {formatINRFromPaise(plan.pricePaise)}
        <span className="ml-2 text-base text-amber-50/50">/ month</span>
      </p>
      <ul className="mt-4 space-y-1 text-sm text-amber-50/80">
        <li>Food: {dietLabel(plan.dietMode)}</li>
        <li>Lunch: {mealOfferLabel(plan.lunchVeg, plan.lunchNonVeg, plan.lunchEnabled)}</li>
        <li>Dinner: {mealOfferLabel(plan.dinnerVeg, plan.dinnerNonVeg, plan.dinnerEnabled)}</li>
        {uniqueExtras.length > 0 && <li>Extras: {uniqueExtras.map((item) => item.name).join(", ")}</li>}
      </ul>

      {offersVeg && offersNon && (
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => setView("VEG")} className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm ${view === "VEG" ? "bg-rasoi-green text-black" : "bg-white/10"}`}>
            <Leaf size={14} /> Veg menu
          </button>
          <button type="button" onClick={() => setView("NONVEG")} className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm ${view === "NONVEG" ? "bg-rasoi-orange text-black" : "bg-white/10"}`}>
            <Drumstick size={14} /> Non-veg menu
          </button>
        </div>
      )}

      {view === "VEG" || !offersNon ? (
        <>
          <MenuDetails title="Lunch menu" items={plan.lunchEnabled ? plan.menu?.lunch || [] : []} hidden={!plan.lunchEnabled} />
          <MenuDetails title="Dinner menu" items={plan.dinnerEnabled ? plan.menu?.dinner || [] : []} hidden={!plan.dinnerEnabled} />
        </>
      ) : (
        <>
          <MenuDetails title="Lunch non-veg" items={nonVegLines(plan, "LUNCH")} hidden={!plan.lunchEnabled || !plan.lunchNonVeg} />
          <MenuDetails title="Dinner non-veg" items={nonVegLines(plan, "DINNER")} hidden={!plan.dinnerEnabled || !plan.dinnerNonVeg} />
          <p className="mt-2 text-sm text-amber-100/70">
            {plan.nonVegDishes.length
              ? "Non-veg dishes below are set by the kitchen. A dish can replace sabji or be served extra."
              : "The kitchen names the non-veg dish. It is served on the special days for this plan."}
          </p>
          {plan.nonVegDishes.length > 0 && (
            <ul className="mt-2 text-sm text-amber-50/70">
              {plan.nonVegDishes.map((dish) => (
                <li key={`${dish.meal}-${dish.dayOfWeek}-${dish.name}`}>
                  {titleCase(dish.dayOfWeek)} {dish.meal.toLowerCase()}: {dish.name} · {dish.quantity}
                  {dish.servesAs === "ADDITIONAL" ? " · extra" : " · replaces sabji"}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {specials.length > 0 && (
        <p className="mt-3 text-sm text-amber-100/70">
          Special days: {specials.map((day) => `${titleCase(day.day)} ${day.meal.toLowerCase()}${day.note ? ` — ${day.note}` : ""}`).join("; ")}
        </p>
      )}
      <Link href={`/register?plan=${plan.id}`} className="mt-5 inline-block w-fit rounded-full bg-rasoi-red px-5 py-2 text-sm">
        Subscribe now
      </Link>
    </article>
  );
}

function nonVegLines(plan: ShowcasePlan, meal: "LUNCH" | "DINNER"): Line[] {
  const enabled = meal === "LUNCH" ? plan.lunchNonVeg : plan.dinnerNonVeg;
  if (!enabled) return [];
  const base = meal === "LUNCH" ? plan.menu?.lunch || [] : plan.menu?.dinner || [];
  const dishes = plan.nonVegDishes.filter((dish) => dish.meal === meal);
  const replaces = dishes.some((dish) => dish.servesAs !== "ADDITIONAL");
  const lines = replaces ? base.filter((item) => !/sabji/i.test(item.category)) : [...base];
  for (const dish of dishes) {
    lines.push({
      category: dish.servesAs === "ADDITIONAL" ? "Extra non-veg" : "Non-veg",
      name: `${dish.name} (${titleCase(dish.dayOfWeek)})`,
      quantity: dish.quantity,
    });
  }
  return lines;
}

function MenuDetails({ title, items, hidden }: { title: string; items: Line[]; hidden?: boolean }) {
  if (hidden) return null;
  return (
    <details className="mt-3 rounded-2xl bg-black/30 p-3">
      <summary className="cursor-pointer font-medium">{title}</summary>
      <MenuList items={items} />
    </details>
  );
}

function MenuList({ items }: { items: Line[] }) {
  if (!items.length) return <p className="mt-2 text-sm text-white/45">Menu is being updated.</p>;
  return (
    <ul className="mt-2 space-y-1 text-sm text-amber-50/75">
      {items.map((item, index) => (
        <li key={`${item.category}-${item.name}-${index}`}>
          {item.category}: {item.name}
          {item.quantity ? ` · ${item.quantity}` : ""}
        </li>
      ))}
    </ul>
  );
}

function titleCase(value: string) {
  const text = value.toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
