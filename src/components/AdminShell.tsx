"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const links = [
  ["/admin", "Dashboard"],
  ["/admin/orders", "Today's orders"],
  ["/admin/customers", "Customers"],
  ["/admin/payments", "Payments"],
  ["/admin/plans", "Plans"],
  ["/admin/reports", "Reports"],
  ["/admin/ledger", "Tiffin ledger"],
  ["/admin/settings", "Settings"],
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 border-r border-white/10 bg-black/80 p-5 md:block">
        <p className="font-display text-2xl">RASOI MESS</p>
        <p className="text-xs text-white/40">Administrator</p>
        <nav className="mt-8 grid gap-1">
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className={`rounded-xl px-3 py-2 ${path === href ? "bg-rasoi-red" : "hover:bg-white/5"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <button
          className="mt-10 text-sm text-white/50"
          onClick={async () => {
            await fetch("/api/admin/logout", { method: "POST" });
            router.push("/admin/login");
          }}
        >
          Sign out
        </button>
      </aside>
      <div className="flex-1 overflow-x-auto p-4 md:p-8">{children}</div>
    </div>
  );
}
