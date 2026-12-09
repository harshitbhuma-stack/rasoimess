"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { FoodScene } from "@/components/FoodScene";
import { DemoBookingForm } from "@/components/DemoBookingForm";
import { PlanShowcase, type ShowcasePlan } from "@/components/PlanShowcase";

export default function HomePage() {
  const [plans, setPlans] = useState<ShowcasePlan[]>([]);
  const [copy, setCopy] = useState({
    heroHeading: "Delicious Food. Daily Convenience.",
    heroSubheading: "Your daily meals, managed with a smarter and simpler tiffin subscription.",
    homepageIntro: "",
    ownerPhone: "+91-7647024957",
    developerCredit: "Made with ❤️ by HKS Web Development Company",
    developerPhone: "9406112110",
    footerText: "",
    demoPriceLabel: "₹80",
    bookingHours: { lunch: "12:00 AM to 9:00 AM IST", dinner: "12:00 PM to 5:00 PM IST" },
  });

  useEffect(() => {
    fetch("/api/plans")
      .then((r) => r.json())
      .then((d) => setPlans(d.plans || []))
      .catch(() => {});
    fetch("/api/settings/public")
      .then((r) => r.json())
      .then((data) => setCopy((current) => ({ ...current, ...data })))
      .catch(() => {});
  }, []);

  return (
    <main className="relative overflow-hidden">
      <Navbar />

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-2 md:py-20">
        <div>
          <p className="eyebrow">Rasoi Mess · Daily tiffin</p>
          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 font-display text-5xl leading-[0.95] md:text-7xl"
          >
            {copy.heroHeading}
          </motion.h1>
          <div className="gold-line my-6 max-w-xs" />
          <p className="max-w-xl text-lg leading-relaxed text-amber-50/75">{copy.heroSubheading}</p>
          <p className="mt-3 max-w-xl text-sm text-amber-50/50">{copy.homepageIntro}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="rounded-full bg-gradient-to-r from-rasoi-orange to-rasoi-amber px-6 py-3 font-semibold text-black shadow-glow"
            >
              Customer Login
            </Link>
            <a href="#plans" className="rounded-full border border-amber-200/25 px-6 py-3 text-amber-50/90">
              Explore Plans
            </a>
            <Link href="/register" className="rounded-full bg-rasoi-red px-6 py-3">
              New Customer Registration
            </Link>
            <Link href="/demo" className="rounded-full border border-rasoi-green/50 px-6 py-3 text-rasoi-green">
              Demo tiffin {copy.demoPriceLabel || "₹80"}
            </Link>
          </div>
          <p className="mt-6 text-sm text-amber-100/60">Owner: {copy.ownerPhone}</p>
        </div>
        <FoodScene />
      </section>

      <section id="menu" className="mx-auto max-w-6xl px-4 py-8">
        <p className="eyebrow">On the plate</p>
        <h2 className="mt-2 font-display text-4xl md:text-5xl">A thali worth coming home to</h2>
        <div className="mt-8 grid items-center gap-8 md:grid-cols-2">
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/veg-thali.jpg" alt="Vegetarian thali" className="mx-auto w-full max-w-md rounded-full object-contain" />
            <figcaption className="mt-4 text-center text-sm text-amber-50/70">Vegetarian thali — roti, dal, sabzi, rice, raita.</figcaption>
          </figure>
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/nonveg-thali.png" alt="Non-vegetarian thali" className="mx-auto w-full max-w-md object-contain" />
            <figcaption className="mt-4 text-center text-sm text-amber-50/70">Non-veg thali — chicken, fish, egg curry, rice.</figcaption>
          </figure>
        </div>
      </section>

      <section id="plans" className="mx-auto max-w-6xl px-4 py-16">
        <p className="eyebrow">Subscriptions</p>
        <h2 className="mt-2 font-display text-4xl md:text-5xl">Our subscription plans</h2>
        <p className="mt-2 max-w-2xl text-amber-50/55">
          Database-driven pricing. One-time prices are configured separately — never auto-halved.
        </p>
        <PlanShowcase plans={plans} />
        <a href="#demo" className="mt-8 inline-block rounded-full border border-rasoi-amber/40 px-6 py-3 text-rasoi-amber">
          Book a demo tiffin · {copy.demoPriceLabel || "₹80"}
        </a>
      </section>

      <section id="demo" className="mx-auto max-w-6xl px-4 py-8">
        <DemoBookingForm />
      </section>

      <section id="how" className="mx-auto grid max-w-6xl gap-6 px-4 py-16 md:grid-cols-3">
        {[
          { n: "01", t: "Subscribe", d: "Pick veg or non-veg, one-time (30) or two-time (60). Unused tiffins carry forward until you eat them." },
          { n: "02", t: "Confirm daily", d: `Lunch bookings are accepted ${copy.bookingHours?.lunch || "from midnight to 9:00 AM IST"}. Dinner bookings are accepted ${copy.bookingHours?.dinner || "from 12:00 PM to 5:00 PM IST"}. Both sections stay visible.` },
          { n: "03", t: "We cook & deliver", d: "Admin sees every confirmed tiffin with address, veg/non-veg split, and kitchen status." },
        ].map((s) => (
          <div key={s.t} className="glass rounded-[1.75rem] p-7 transition hover:-translate-y-1">
            <p className="font-display text-4xl text-rasoi-amber/50">{s.n}</p>
            <h3 className="mt-2 font-display text-3xl">{s.t}</h3>
            <p className="mt-2 text-amber-50/65">{s.d}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-2">
        <div className="glass h-full rounded-[2rem] p-8">
          <h3 className="font-display text-3xl">Lunch booking</h3>
          <p className="mt-2 text-amber-50/70">
            Open {copy.bookingHours?.lunch || "12:00 AM to 9:00 AM IST"}. Slots stay on screen when the window is closed.
          </p>
        </div>
        <div className="glass h-full rounded-[2rem] p-8">
          <h3 className="font-display text-3xl">Dinner booking</h3>
          <p className="mt-2 text-amber-50/70">
            Open {copy.bookingHours?.dinner || "12:00 PM to 5:00 PM IST"}. Lunch and dinner are booked separately.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="font-display text-4xl">Subscription benefits</h2>
        <ul className="mt-6 grid gap-3 md:grid-cols-2">
          {[
            "Unused tiffins are never deducted and never expire at month-end",
            "OTP login — on this screen, or by SMS",
            "Two-time 60 / one-time 30 package — pay again only when remaining is zero",
            "Renew only after verified Razorpay payment",
            "Veg and non-veg kitchen counts for the cook",
            "Admin-managed plan and timing changes",
          ].map((b) => (
            <li key={b} className="glass rounded-2xl px-5 py-4">
              {b}
            </li>
          ))}
        </ul>
      </section>

      <section id="faq" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="font-display text-4xl">Frequently asked questions</h2>
        <div className="mt-6 space-y-3">
          {[
            ["What if I skip a day?", "Tap NO before the deadline. That tiffin stays in your remaining balance and carries into the next calendar month."],
            ["Do unused tiffins expire?", "No. The package is consumption-based. A new month never resets or expires remaining tiffins."],
            ["How do I log in?", "Use your registered mobile number, then confirm with OTP on this screen or by SMS."],
            ["When does booking close?", `Lunch is accepted ${copy.bookingHours?.lunch || "from 12:00 AM to 9:00 AM IST"}. Dinner is accepted ${copy.bookingHours?.dinner || "from 12:00 PM to 5:00 PM IST"}. The form stays visible outside those hours and shows a closed message.`],
          ].map(([q, a]) => (
            <details key={q} className="glass rounded-2xl p-5">
              <summary className="cursor-pointer font-medium">{q}</summary>
              <p className="mt-2 text-amber-50/65">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="contact" className="mx-auto max-w-6xl px-4 py-16">
        <div className="glass rounded-[2rem] p-8 md:p-12">
          <p className="eyebrow">Visit · Call · WhatsApp</p>
          <h2 className="mt-2 font-display text-4xl">Contact us</h2>
          <p className="mt-4 text-lg">Owner: {copy.ownerPhone}</p>
          <p className="text-amber-50/60">Developer: {copy.developerPhone}</p>
        </div>
      </section>

      <footer className="border-t border-amber-200/10 px-4 py-10 text-center text-sm text-amber-50/50">
        <p>{copy.footerText}</p>
        <p className="mt-2">{copy.developerCredit}</p>
        <p>Contact: {copy.developerPhone}</p>
      </footer>
    </main>
  );
}

