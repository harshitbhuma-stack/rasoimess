"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { WEEK_DAYS, parseMenuConfig } from "@/lib/plan-config";

type Line = { category: string; name: string; quantity: string };
type Special = { day: string; meal: "LUNCH" | "DINNER"; note: string; enabled: boolean };
type Dish = {
  meal: "LUNCH" | "DINNER";
  dayOfWeek: string;
  name: string;
  quantity: string;
  servesAs: "REPLACE_SABJI" | "ADDITIONAL";
};

type Draft = {
  id?: string;
  name: string;
  priceRupees: number;
  tiffinAllowance: number;
  packaging: "NORMAL" | "SILVER_FOIL";
  lunchEnabled: boolean;
  dinnerEnabled: boolean;
  lunchVeg: boolean;
  lunchNonVeg: boolean;
  dinnerVeg: boolean;
  dinnerNonVeg: boolean;
  lunch: Line[];
  dinner: Line[];
  sundaySpecial: string;
  specialDays: Special[];
  dishes: Dish[];
  description: string;
  sortOrder: number;
  isActive: boolean;
};

const blankLine = (): Line => ({ category: "Sabji", name: "", quantity: "1" });

function blankDraft(): Draft {
  return {
    name: "",
    priceRupees: 2200,
    tiffinAllowance: 60,
    packaging: "NORMAL",
    lunchEnabled: true,
    dinnerEnabled: true,
    lunchVeg: true,
    lunchNonVeg: false,
    dinnerVeg: true,
    dinnerNonVeg: false,
    lunch: [blankLine()],
    dinner: [blankLine()],
    sundaySpecial: "",
    specialDays: [],
    dishes: [],
    description: "",
    sortOrder: 50,
    isActive: true,
  };
}

function fromPlan(plan: Record<string, unknown>): Draft {
  const menu = parseMenuConfig(typeof plan.menuConfig === "string" ? plan.menuConfig : null);
  const dishes = Array.isArray(plan.nonVegDishes) ? (plan.nonVegDishes as Dish[]) : [];
  return {
    id: String(plan.id),
    name: String(plan.name || ""),
    priceRupees: Number(plan.pricePaise) / 100,
    tiffinAllowance: Number(plan.tiffinAllowance),
    packaging: plan.packaging === "SILVER_FOIL" ? "SILVER_FOIL" : "NORMAL",
    lunchEnabled: Boolean(plan.lunchEnabled),
    dinnerEnabled: Boolean(plan.dinnerEnabled),
    lunchVeg: Boolean(plan.lunchVeg),
    lunchNonVeg: Boolean(plan.lunchNonVeg),
    dinnerVeg: Boolean(plan.dinnerVeg),
    dinnerNonVeg: Boolean(plan.dinnerNonVeg),
    lunch: menu.lunch.length ? menu.lunch : [blankLine()],
    dinner: menu.dinner.length ? menu.dinner : [blankLine()],
    sundaySpecial: menu.sundaySpecial,
    specialDays: menu.specialDays,
    dishes: dishes.map((dish) => ({
      meal: dish.meal === "DINNER" ? "DINNER" : "LUNCH",
      dayOfWeek: dish.dayOfWeek,
      name: dish.name,
      quantity: dish.quantity || "1",
      servesAs: dish.servesAs === "ADDITIONAL" ? "ADDITIONAL" : "REPLACE_SABJI",
    })),
    description: String(plan.description || ""),
    sortOrder: Number(plan.sortOrder || 0),
    isActive: Boolean(plan.isActive),
  };
}

export default function PlansPage() {
  const [plans, setPlans] = useState<Record<string, unknown>[]>([]);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(blankDraft());

  async function load() {
    const res = await fetch("/api/admin/plans");
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || "Could not load plans");
    setPlans(data.plans || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function save(body: Draft) {
    const res = await fetch("/api/admin/plans", {
      method: body.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || "Save failed");
    toast.success(body.id ? "Plan saved" : "Plan created");
    setCreating(false);
    setDraft(blankDraft());
    load();
  }

  async function remove(id: string, name: string) {
    if (!window.confirm(`Delete ${name}? Customers already on this plan keep their history. A plan in use cannot be deleted.`)) return;
    const res = await fetch(`/api/admin/plans?id=${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error || "Delete failed");
    toast.success("Plan deleted");
    load();
  }

  return (
    <div>
      <h1 className="font-display text-4xl">Subscription plans</h1>
      <p className="text-white/50">Each plan keeps its own price, menu, packing, and veg or non-veg lunch and dinner settings.</p>
      <button className="mt-4 rounded-full bg-rasoi-orange px-5 py-2 font-semibold text-black" onClick={() => setCreating((open) => !open)}>
        {creating ? "Close new plan" : "Add plan"}
      </button>
      {creating && (
        <div className="mt-4">
          <Editor draft={draft} onChange={setDraft} onSave={() => save(draft)} />
        </div>
      )}
      <div className="mt-6 space-y-4">
        {plans.map((plan) => (
          <ExistingPlan key={String(plan.id)} plan={plan} onSave={save} onDelete={() => remove(String(plan.id), String(plan.name))} />
        ))}
      </div>
    </div>
  );
}

function ExistingPlan({
  plan,
  onSave,
  onDelete,
}: {
  plan: Record<string, unknown>;
  onSave: (draft: Draft) => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => fromPlan(plan));
  return (
    <article className="glass rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">{String(plan.name)}</h2>
          <p className="text-sm text-white/50">
            ₹{Number(plan.pricePaise) / 100} · {String(plan.tiffinAllowance)} tiffins · {plan.isActive ? "Active" : "Hidden"}
          </p>
        </div>
        <div className="flex gap-2">
          <button className="rounded-full bg-white/10 px-4 py-2" onClick={() => setOpen((value) => !value)}>
            {open ? "Close" : "Edit"}
          </button>
          <button className="rounded-full bg-rasoi-red px-4 py-2" onClick={onDelete}>
            Delete
          </button>
        </div>
      </div>
      {open && <Editor draft={draft} onChange={setDraft} onSave={() => onSave(draft)} />}
    </article>
  );
}

function Editor({ draft, onChange, onSave }: { draft: Draft; onChange: (draft: Draft) => void; onSave: () => void }) {
  function patch(partial: Partial<Draft>) {
    onChange({ ...draft, ...partial });
  }
  function applyDiet(mode: "VEG" | "NONVEG" | "BOTH") {
    patch({
      lunchVeg: mode !== "NONVEG",
      lunchNonVeg: mode !== "VEG",
      dinnerVeg: mode !== "NONVEG",
      dinnerNonVeg: mode !== "VEG",
    });
  }

  return (
    <div className="mt-4 grid gap-3">
      <div className="grid gap-3 md:grid-cols-3">
        <input className="rounded-xl bg-black/40 px-3 py-2" placeholder="Plan name" value={draft.name} onChange={(e) => patch({ name: e.target.value })} />
        <label className="text-sm">
          Monthly price (₹)
          <input type="number" className="mt-1 w-full rounded-xl bg-black/40 px-3 py-2" value={draft.priceRupees} onChange={(e) => patch({ priceRupees: Number(e.target.value) })} />
        </label>
        <label className="text-sm">
          Monthly tiffins
          <input type="number" className="mt-1 w-full rounded-xl bg-black/40 px-3 py-2" value={draft.tiffinAllowance} onChange={(e) => patch({ tiffinAllowance: Number(e.target.value) })} />
        </label>
        <label className="text-sm">
          Packaging
          <select className="mt-1 w-full rounded-xl bg-black/40 px-3 py-2" value={draft.packaging} onChange={(e) => patch({ packaging: e.target.value as Draft["packaging"] })}>
            <option value="NORMAL">Normal packing</option>
            <option value="SILVER_FOIL">Silver foil packing</option>
          </select>
        </label>
        <label className="text-sm">
          Display order
          <input type="number" className="mt-1 w-full rounded-xl bg-black/40 px-3 py-2" value={draft.sortOrder} onChange={(e) => patch({ sortOrder: Number(e.target.value) })} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={draft.isActive} onChange={(e) => patch({ isActive: e.target.checked })} />
          Plan visible on website
        </label>
      </div>
      <textarea className="rounded-xl bg-black/40 px-3 py-2" placeholder="Short description" value={draft.description} onChange={(e) => patch({ description: e.target.value })} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded-full bg-white/10 px-3 py-1" onClick={() => applyDiet("VEG")}>Veg only</button>
        <button type="button" className="rounded-full bg-white/10 px-3 py-1" onClick={() => applyDiet("NONVEG")}>Non-veg only</button>
        <button type="button" className="rounded-full bg-white/10 px-3 py-1" onClick={() => applyDiet("BOTH")}>Both</button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <MealFlags
          title="Lunch"
          enabled={draft.lunchEnabled}
          veg={draft.lunchVeg}
          nonveg={draft.lunchNonVeg}
          onEnabled={(lunchEnabled) => patch({ lunchEnabled })}
          onVeg={(lunchVeg) => patch({ lunchVeg })}
          onNonVeg={(lunchNonVeg) => patch({ lunchNonVeg })}
        />
        <MealFlags
          title="Dinner"
          enabled={draft.dinnerEnabled}
          veg={draft.dinnerVeg}
          nonveg={draft.dinnerNonVeg}
          onEnabled={(dinnerEnabled) => patch({ dinnerEnabled })}
          onVeg={(dinnerVeg) => patch({ dinnerVeg })}
          onNonVeg={(dinnerNonVeg) => patch({ dinnerNonVeg })}
        />
      </div>
      <MenuEditor title="Lunch menu" lines={draft.lunch} onChange={(lunch) => patch({ lunch })} />
      <MenuEditor title="Dinner menu" lines={draft.dinner} onChange={(dinner) => patch({ dinner })} />
      <label className="text-sm">
        Sunday special note
        <input className="mt-1 w-full rounded-xl bg-black/40 px-3 py-2" value={draft.sundaySpecial} onChange={(e) => patch({ sundaySpecial: e.target.value })} />
      </label>
      <SpecialEditor days={draft.specialDays} onChange={(specialDays) => patch({ specialDays })} />
      <DishEditor dishes={draft.dishes} onChange={(dishes) => patch({ dishes })} />
      <button type="button" className="rounded-full bg-rasoi-orange px-5 py-2 font-semibold text-black" onClick={onSave}>
        Save plan
      </button>
    </div>
  );
}

function MealFlags({
  title,
  enabled,
  veg,
  nonveg,
  onEnabled,
  onVeg,
  onNonVeg,
}: {
  title: string;
  enabled: boolean;
  veg: boolean;
  nonveg: boolean;
  onEnabled: (value: boolean) => void;
  onVeg: (value: boolean) => void;
  onNonVeg: (value: boolean) => void;
}) {
  return (
    <div className="rounded-2xl bg-black/30 p-3 text-sm">
      <label className="flex items-center gap-2 font-medium">
        <input type="checkbox" checked={enabled} onChange={(e) => onEnabled(e.target.checked)} />
        {title} enabled
      </label>
      <label className="mt-2 flex items-center gap-2">
        <input type="checkbox" checked={veg} disabled={!enabled} onChange={(e) => onVeg(e.target.checked)} /> Veg
      </label>
      <label className="mt-1 flex items-center gap-2">
        <input type="checkbox" checked={nonveg} disabled={!enabled} onChange={(e) => onNonVeg(e.target.checked)} /> Non-veg
      </label>
    </div>
  );
}

function MenuEditor({ title, lines, onChange }: { title: string; lines: Line[]; onChange: (lines: Line[]) => void }) {
  return (
    <div>
      <p className="text-sm font-medium">{title}</p>
      <div className="mt-2 space-y-2">
        {lines.map((line, index) => (
          <div key={index} className="grid gap-2 md:grid-cols-4">
            <input className="rounded bg-black/40 px-2 py-1" value={line.category} onChange={(e) => update(index, { category: e.target.value })} placeholder="Rice" />
            <input className="rounded bg-black/40 px-2 py-1 md:col-span-2" value={line.name} onChange={(e) => update(index, { name: e.target.value })} placeholder="Item name" />
            <div className="flex gap-2">
              <input className="w-full rounded bg-black/40 px-2 py-1" value={line.quantity} onChange={(e) => update(index, { quantity: e.target.value })} placeholder="Qty" />
              <button type="button" className="text-sm text-white/50" onClick={() => onChange(lines.filter((_, i) => i !== index))}>
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
      <button type="button" className="mt-2 text-sm text-rasoi-amber" onClick={() => onChange([...lines, blankLine()])}>
        Add food item
      </button>
    </div>
  );

  function update(index: number, partial: Partial<Line>) {
    onChange(lines.map((line, i) => (i === index ? { ...line, ...partial } : line)));
  }
}

function SpecialEditor({ days, onChange }: { days: Special[]; onChange: (days: Special[]) => void }) {
  return (
    <div>
      <p className="text-sm font-medium">Special meal days</p>
      {days.map((day, index) => (
        <div key={index} className="mt-2 grid gap-2 md:grid-cols-4">
          <select className="rounded bg-black/40 px-2 py-1" value={day.day} onChange={(e) => update(index, { day: e.target.value })}>
            {WEEK_DAYS.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <select className="rounded bg-black/40 px-2 py-1" value={day.meal} onChange={(e) => update(index, { meal: e.target.value as Special["meal"] })}>
            <option value="LUNCH">LUNCH</option>
            <option value="DINNER">DINNER</option>
          </select>
          <input className="rounded bg-black/40 px-2 py-1" value={day.note} onChange={(e) => update(index, { note: e.target.value })} placeholder="Note" />
          <label className="text-sm">
            <input type="checkbox" checked={day.enabled} onChange={(e) => update(index, { enabled: e.target.checked })} /> Enabled
            <button type="button" className="ml-3 text-white/50" onClick={() => onChange(days.filter((_, i) => i !== index))}>
              Remove
            </button>
          </label>
        </div>
      ))}
      <button
        type="button"
        className="mt-2 text-sm text-rasoi-amber"
        onClick={() => onChange([...days, { day: "SUNDAY", meal: "DINNER", note: "", enabled: true }])}
      >
        Add special day
      </button>
    </div>
  );

  function update(index: number, partial: Partial<Special>) {
    onChange(days.map((day, i) => (i === index ? { ...day, ...partial } : day)));
  }
}

function DishEditor({ dishes, onChange }: { dishes: Dish[]; onChange: (dishes: Dish[]) => void }) {
  return (
    <div>
      <p className="text-sm font-medium">Non-veg dishes by day</p>
      {dishes.map((dish, index) => (
        <div key={index} className="mt-2 grid gap-2 md:grid-cols-5">
          <select className="rounded bg-black/40 px-2 py-1" value={dish.meal} onChange={(e) => update(index, { meal: e.target.value as Dish["meal"] })}>
            <option value="LUNCH">Lunch</option>
            <option value="DINNER">Dinner</option>
          </select>
          <select className="rounded bg-black/40 px-2 py-1" value={dish.dayOfWeek} onChange={(e) => update(index, { dayOfWeek: e.target.value })}>
            <option value="ANY">ANY</option>
            {WEEK_DAYS.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <input className="rounded bg-black/40 px-2 py-1" value={dish.name} placeholder="Dish name" onChange={(e) => update(index, { name: e.target.value })} />
          <input className="rounded bg-black/40 px-2 py-1" value={dish.quantity} placeholder="Quantity" onChange={(e) => update(index, { quantity: e.target.value })} />
          <div className="flex items-center gap-2">
            <select className="rounded bg-black/40 px-2 py-1" value={dish.servesAs} onChange={(e) => update(index, { servesAs: e.target.value as Dish["servesAs"] })}>
              <option value="REPLACE_SABJI">Replaces sabji</option>
              <option value="ADDITIONAL">Additional</option>
            </select>
            <button type="button" className="text-sm text-white/50" onClick={() => onChange(dishes.filter((_, i) => i !== index))}>
              Remove
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        className="mt-2 text-sm text-rasoi-amber"
        onClick={() => onChange([...dishes, { meal: "DINNER", dayOfWeek: "SUNDAY", name: "", quantity: "1", servesAs: "REPLACE_SABJI" }])}
      >
        Add non-veg dish
      </button>
    </div>
  );

  function update(index: number, partial: Partial<Dish>) {
    onChange(dishes.map((dish, i) => (i === index ? { ...dish, ...partial } : dish)));
  }
}
