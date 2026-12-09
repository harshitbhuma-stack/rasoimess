"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export function Navbar() {
  const [name, setName] = useState("RASOI MESS");
  const [phone, setPhone] = useState("+91-7647024957");
  const [logo, setLogo] = useState("");
  const [demoPrice, setDemoPrice] = useState("₹80");
  useEffect(() => {
    fetch("/api/settings/public")
      .then((r) => r.json())
      .then((s) => {
        setName(s.messName || "RASOI MESS");
        setPhone(s.ownerPhone || "+91-7647024957");
        setLogo(s.logoUrl || "");
        if (s.demoPriceLabel) setDemoPrice(s.demoPriceLabel);
      })
      .catch(() => {});
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-amber-200/10 bg-[#070605]/75 backdrop-blur-2xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logo || "/images/rasoi-logo.jpg"}
            alt={name}
            className="h-14 w-14 shrink-0 rounded-full object-cover object-center ring-2 ring-amber-200/50 sm:h-16 sm:w-16"
          />
          <span className="truncate font-display text-xl tracking-[0.12em] sm:text-2xl">{name}</span>
        </Link>
        <nav className="hidden items-center gap-7 text-[13px] uppercase tracking-[0.18em] text-amber-50/70 md:flex">
          <a href="#plans" className="hover:text-rasoi-amber">
            Plans
          </a>
          <Link href="/demo" className="hover:text-rasoi-amber">
            Demo {demoPrice}
          </Link>
          <a href="#menu" className="hover:text-rasoi-amber">
            Thali
          </a>
          <a href="#how" className="hover:text-rasoi-amber">
            How it works
          </a>
          <a href="#faq" className="hover:text-rasoi-amber">
            FAQ
          </a>
          <a href={`tel:${phone}`} className="text-rasoi-amber">
            {phone}
          </a>
        </nav>
        <div className="flex gap-2">
          <Link href="/login" className="rounded-full bg-gradient-to-r from-rasoi-orange to-rasoi-amber px-4 py-2 text-sm font-semibold text-black">
            Customer Login
          </Link>
          <Link href="/register" className="hidden rounded-full border border-amber-200/25 px-4 py-2 text-sm text-amber-50/90 sm:inline">
            Register
          </Link>
        </div>
      </div>
      <nav className="mx-auto flex max-w-6xl gap-4 overflow-x-auto px-4 pb-3 text-[11px] uppercase tracking-[0.16em] text-amber-50/70 md:hidden">
        <a href="/#plans">Plans</a>
        <Link href="/demo">Demo {demoPrice}</Link>
        <a href="/#menu">Thali</a>
        <Link href="/register">Register</Link>
        <a href={`tel:${phone}`}>{phone}</a>
      </nav>
    </header>
  );
}
