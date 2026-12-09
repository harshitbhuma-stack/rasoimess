"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export function Navbar() {
  const [name, setName] = useState("RASOI MESS");
  const [phone, setPhone] = useState("+91-7647024957");
  const [logo, setLogo] = useState("");
  useEffect(() => {
    fetch("/api/settings/public")
      .then((r) => r.json())
      .then((s) => {
        setName(s.messName || "RASOI MESS");
        setPhone(s.ownerPhone || "+91-7647024957");
        setLogo(s.logoUrl || "");
      })
      .catch(() => {});
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-amber-200/10 bg-[#070605]/75 backdrop-blur-2xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-3">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt={name} className="h-11 w-11 rounded-full object-cover ring-1 ring-amber-200/40" />
          ) : (
            <span className="grid h-11 w-11 place-items-center rounded-full bg-gradient-to-br from-rasoi-red to-rasoi-orange font-display text-lg text-amber-50 shadow-glow">
              R
            </span>
          )}
          <span className="font-display text-2xl tracking-[0.12em]">{name}</span>
        </Link>
        <nav className="hidden items-center gap-7 text-[13px] uppercase tracking-[0.18em] text-amber-50/70 md:flex">
          <a href="#plans" className="hover:text-rasoi-amber">
            Plans
          </a>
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
          <Link href="/register" className="rounded-full border border-amber-200/25 px-4 py-2 text-sm text-amber-50/90">
            Register
          </Link>
        </div>
      </div>
    </header>
  );
}
