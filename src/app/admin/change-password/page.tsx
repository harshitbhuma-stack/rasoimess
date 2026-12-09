"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";

export default function ChangePasswordPage() {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error);
    toast.success("Password updated");
    router.push("/admin");
  }

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <form onSubmit={submit} className="glass w-full max-w-md rounded-3xl p-8">
        <h1 className="font-display text-3xl">Change administrator password</h1>
        <p className="mt-2 text-sm text-white/60">Required after first login. Use a unique 12+ character password.</p>
        <input type="password" className="mt-6 w-full rounded-xl bg-black/50 px-4 py-3" placeholder="Current password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} />
        <input type="password" className="mt-3 w-full rounded-xl bg-black/50 px-4 py-3" placeholder="New password" value={newPassword} onChange={(e) => setNew(e.target.value)} />
        <button className="mt-6 w-full rounded-full bg-rasoi-orange py-3 font-semibold text-black">Save</button>
      </form>
    </main>
  );
}
