"use client";

import { usePathname } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path === "/admin/login" || path === "/admin/change-password") return <>{children}</>;
  return <AdminShell>{children}</AdminShell>;
}
