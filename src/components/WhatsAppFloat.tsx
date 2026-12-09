"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export function WhatsAppFloat() {
  const path = usePathname();
  const [href, setHref] = useState("https://wa.me/917647024957");

  useEffect(() => {
    fetch("/api/settings/public")
      .then((r) => r.json())
      .then((s) => {
        const n = String(s.whatsappNumber || "917647024957").replace(/\D/g, "");
        const text = encodeURIComponent(s.whatsappPrefill || "Hello RASOI MESS");
        setHref(`https://wa.me/${n}?text=${text}`);
      })
      .catch(() => {});
  }, []);

  if (path?.startsWith("/admin")) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="fixed bottom-5 right-5 z-50 grid h-14 w-14 place-items-center rounded-full bg-[#25D366] text-white shadow-glow transition hover:scale-110"
      aria-label="WhatsApp RASOI MESS"
    >
      <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current">
        <path d="M20.5 3.5A11 11 0 0 0 2.1 17.2L1 23l5.9-1.1A11 11 0 0 0 20.5 3.5zm-8.5 18a9.1 9.1 0 0 1-4.6-1.3l-.3-.2-3.5.7.7-3.4-.2-.3A9.1 9.1 0 1 1 12 21.5zm5-6.8c-.3-.1-1.6-.8-1.8-.9s-.4-.1-.6.1-.7.9-.8 1-.3.2-.6.1a7.4 7.4 0 0 1-2.2-1.4 8.2 8.2 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.3-.4c.1-.2 0-.3 0-.5l-.8-2c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.8.4s-1 1-1 2.4 1.1 2.8 1.2 3 .2.4 2.1 3.2a14 14 0 0 0 3.4 2c.4.2 1.3.5 1.8.3s1.5-1.1 1.7-1.8.2-1.3.1-1.4-.3-.2-.6-.3z" />
      </svg>
    </a>
  );
}
