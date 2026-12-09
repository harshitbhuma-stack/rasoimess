"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";

export default function AdminLoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error);
    router.push(data.mustChangePassword ? "/admin/change-password" : "/admin");
  }

  return (
    <main className="grid min-h-screen place-items-center bg-black px-4">
      <form onSubmit={submit} className="glass w-full max-w-md rounded-3xl p-8">
        <p className="text-xs uppercase tracking-[0.3em] text-rasoi-orange">Admin portal</p>
        <h1 className="mt-2 font-display text-4xl">RASOI MESS</h1>
        <input
          className="mt-8 w-full rounded-xl bg-black/50 px-4 py-3"
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <input
          type="password"
          className="mt-3 w-full rounded-xl bg-black/50 px-4 py-3"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button className="mt-6 w-full rounded-full bg-rasoi-red py-3 font-semibold">Sign in</button>
      </form>
    </main>
  );
}
