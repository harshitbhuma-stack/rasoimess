"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { formatINRFromPaise } from "@/lib/utils";

type Line = { category: string; name: string; quantity: string };
type WindowInfo = { open: boolean; slots: string[]; message: string; hours: string };

type Catalog = {
  pricePaise: number;
  vegItems: Line[];
  nonVegItems: Line[];
  lunch: WindowInfo;
  dinner: WindowInfo;
  today: string;
};

const empty: Catalog = {
  pricePaise: 8000,
  vegItems: [],
  nonVegItems: [],
  lunch: { open: false, slots: [], message: "", hours: "" },
  dinner: { open: false, slots: [], message: "", hours: "" },
  today: "",
};

export function DemoBookingForm() {
  const [catalog, setCatalog] = useState<Catalog>(empty);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [review, setReview] = useState(false);
  const [done, setDone] = useState<null | { id: string }>(null);
  const [form, setForm] = useState({
    customerName: "",
    phone: "",
    address: "",
    foodPreference: "VEG" as "VEG" | "NONVEG",
    meal: "LUNCH" as "LUNCH" | "DINNER",
    deliveryDate: "",
    timeSlot: "",
  });

  useEffect(() => {
    fetch("/api/demo")
      .then((r) => r.json())
      .then((d) => {
        setCatalog({ ...empty, ...d });
        setForm((f) => ({ ...f, deliveryDate: f.deliveryDate || d.today || "" }));
      })
      .catch(() => toast.error("Could not load demo booking"))
      .finally(() => setLoading(false));
  }, []);

  const window = form.meal === "LUNCH" ? catalog.lunch : catalog.dinner;
  const menu = form.foodPreference === "VEG" ? catalog.vegItems : catalog.nonVegItems;
  const slotOk = window.slots.includes(form.timeSlot);
  const complete =
    form.customerName.trim().length >= 2 &&
    form.phone.replace(/\D/g, "").length >= 10 &&
    form.address.trim().length >= 8 &&
    Boolean(form.deliveryDate) &&
    slotOk &&
    window.open;

  const summary = useMemo(
    () => [
      ["Meal", form.foodPreference === "VEG" ? "Normal Veg" : "Normal Non-Veg"],
      ["Service", form.meal === "LUNCH" ? "Lunch" : "Dinner"],
      ["Date", form.deliveryDate],
      ["Time", form.timeSlot || "Select a slot"],
      ["Amount", formatINRFromPaise(catalog.pricePaise)],
    ],
    [form, catalog.pricePaise],
  );

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setReview(false);
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function confirm() {
    if (!complete) return toast.error(window.open ? "Complete every field and choose a delivery slot." : window.message);
    setSaving(true);
    const res = await fetch("/api/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) return toast.error(data.error || "Booking failed");
    setDone({ id: data.booking.id });
    toast.success("Demo tiffin booked");
  }

  if (loading) return <div className="glass h-40 animate-pulse rounded-[2rem]" />;

  if (done) {
    return (
      <div className="glass rounded-[2rem] p-6 md:p-8">
        <p className="text-xs uppercase tracking-[0.2em] text-rasoi-green">Booking confirmed</p>
        <h3 className="mt-2 font-display text-4xl">Your demo tiffin is saved</h3>
        <ul className="mt-4 space-y-2 text-amber-50/80">
          {summary.map(([label, value]) => (
            <li key={label}>
              {label}: <b>{value}</b>
            </li>
          ))}
          <li>Name: {form.customerName}</li>
          <li>Mobile: {form.phone}</li>
          <li>Address: {form.address}</li>
        </ul>
        <p className="mt-4 text-sm text-white/50">Reference {done.id}</p>
      </div>
    );
  }

  return (
    <div className="glass rounded-[2rem] p-6 md:p-8">
      <p className="text-xs uppercase tracking-[0.22em] text-rasoi-amber">Try before you subscribe</p>
      <h3 className="mt-2 font-display text-4xl">Demo tiffin · {formatINRFromPaise(catalog.pricePaise)}</h3>
      <p className="mt-2 max-w-xl text-sm text-amber-50/65">
        Only two choices: Normal Veg or Normal Non-Veg. Lunch and dinner stay visible. A booking is accepted only inside its delivery window.
      </p>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <FoodOption
          active={form.foodPreference === "VEG"}
          title="Normal Veg"
          items={catalog.vegItems}
          onClick={() => set("foodPreference", "VEG")}
        />
        <FoodOption
          active={form.foodPreference === "NONVEG"}
          title="Normal Non-Veg"
          items={catalog.nonVegItems}
          onClick={() => set("foodPreference", "NONVEG")}
        />
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <SlotBlock
          title="Lunch"
          selected={form.meal === "LUNCH"}
          window={catalog.lunch}
          slot={form.timeSlot}
          onPick={() => set("meal", "LUNCH")}
          onSlot={(slot) => {
            setForm((current) => ({ ...current, meal: "LUNCH", timeSlot: slot }));
            setReview(false);
          }}
        />
        <SlotBlock
          title="Dinner"
          selected={form.meal === "DINNER"}
          window={catalog.dinner}
          slot={form.timeSlot}
          onPick={() => set("meal", "DINNER")}
          onSlot={(slot) => {
            setForm((current) => ({ ...current, meal: "DINNER", timeSlot: slot }));
            setReview(false);
          }}
        />
      </div>

      <div className="mt-6 grid gap-3">
        <input className="rounded-xl bg-black/40 px-4 py-3" placeholder="Customer name" value={form.customerName} onChange={(e) => set("customerName", e.target.value)} />
        <input className="rounded-xl bg-black/40 px-4 py-3" placeholder="Mobile number" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        <textarea className="rounded-xl bg-black/40 px-4 py-3" placeholder="Complete delivery address" value={form.address} onChange={(e) => set("address", e.target.value)} />
        <input type="date" min={catalog.today} className="rounded-xl bg-black/40 px-4 py-3" value={form.deliveryDate} onChange={(e) => set("deliveryDate", e.target.value)} />
      </div>

      <div className="mt-6 rounded-2xl bg-black/30 p-4">
        <p className="text-sm text-white/50">Selected menu</p>
        <ul className="mt-2 text-sm">
          {menu.map((item) => (
            <li key={`${item.category}-${item.name}`}>
              {item.category}: {item.name} · {item.quantity}
            </li>
          ))}
        </ul>
        <p className="mt-3 font-display text-3xl text-rasoi-amber">{formatINRFromPaise(catalog.pricePaise)}</p>
      </div>

      {review && (
        <div className="mt-4 rounded-2xl border border-rasoi-amber/40 p-4">
          <p className="font-medium">Booking summary</p>
          <ul className="mt-2 space-y-1 text-sm text-amber-50/80">
            {summary.map(([label, value]) => (
              <li key={label}>
                {label}: {value}
              </li>
            ))}
            <li>Deliver to: {form.customerName}, {form.address}</li>
          </ul>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="rounded-full border border-white/20 px-5 py-3" onClick={() => setReview(true)}>
          Review booking
        </button>
        <button
          type="button"
          disabled={!complete || saving || !review}
          onClick={confirm}
          className="rounded-full bg-rasoi-orange px-5 py-3 font-semibold text-black disabled:opacity-40"
        >
          {saving ? "Saving…" : `Confirm demo · ${formatINRFromPaise(catalog.pricePaise)}`}
        </button>
      </div>
      {!window.open && <p className="mt-3 text-sm text-amber-200">{window.message}</p>}
    </div>
  );
}

function FoodOption({
  active,
  title,
  items,
  onClick,
}: {
  active: boolean;
  title: string;
  items: Line[];
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className={`rounded-2xl border p-4 text-left ${active ? "border-rasoi-orange bg-rasoi-orange/10" : "border-white/10"}`}>
      <p className="font-display text-2xl">{title}</p>
      <ul className="mt-2 text-sm text-amber-50/70">
        {items.map((item) => (
          <li key={`${item.category}-${item.name}`}>
            {item.category}: {item.name}
          </li>
        ))}
      </ul>
    </button>
  );
}

function SlotBlock({
  title,
  selected,
  window,
  slot,
  onPick,
  onSlot,
}: {
  title: string;
  selected: boolean;
  window: WindowInfo;
  slot: string;
  onPick: () => void;
  onSlot: (slot: string) => void;
}) {
  return (
    <div className={`rounded-2xl border p-4 ${selected ? "border-rasoi-green" : "border-white/10"}`}>
      <button type="button" onClick={onPick} className="font-display text-2xl">
        {title}
      </button>
      <p className="mt-1 text-xs text-white/50">{window.hours ? `Booking window ${window.hours}` : ""}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {window.slots.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => onSlot(item)}
            className={`rounded-full px-3 py-2 text-sm ${selected && slot === item ? "bg-rasoi-green text-black" : "bg-white/10"}`}
          >
            {item}
          </button>
        ))}
      </div>
      <p className={`mt-3 text-sm ${window.open ? "text-rasoi-green" : "text-amber-200"}`}>{window.message}</p>
    </div>
  );
}
