"use client";

import { Navbar } from "@/components/Navbar";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function LoginPage() {
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [allowOnScreen, setAllowOnScreen] = useState(true);
  const [screenCode, setScreenCode] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    fetch("/api/settings/public")
      .then((r) => r.json())
      .then((s) => {
        const allow = s.allowOnScreenOtp !== false;
        setAllowOnScreen(allow);
        setOnScreen(allow);
      })
      .catch(() => {});
  }, []);

  async function requestOtp() {
    setLoading(true);
    const res = await fetch("/api/auth/otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, step: "request", onScreen }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) return toast.error(data.error);
    setSent(true);
    if (data.onScreenOtp) {
      setScreenCode(data.onScreenOtp);
      setOtp(data.onScreenOtp);
      toast.success("OTP is shown on this screen");
    } else {
      setScreenCode("");
      toast.success(data.message || "OTP sent to your phone");
    }
  }

  async function verify() {
    setLoading(true);
    const res = await fetch("/api/auth/otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, otp, step: "verify" }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) return toast.error(data.error);
    toast.success("Welcome back");
    router.push("/dashboard");
  }

  return (
    <main className="relative min-h-screen">
      <Navbar />
      <div className="relative mx-auto max-w-md px-4 py-16">
        <div className="glass rounded-[2rem] p-8">
          <h1 className="font-display text-4xl">Customer login</h1>
          <p className="mt-2 text-sm text-white/60">Enter your mobile number, then confirm with OTP.</p>
          <input
            className="mt-6 w-full rounded-xl bg-black/40 px-4 py-3 outline-none ring-1 ring-white/10"
            placeholder="10-digit mobile number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          {allowOnScreen && (
            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-black/30 p-3 text-sm">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-orange-500"
                checked={onScreen}
                onChange={(e) => setOnScreen(e.target.checked)}
              />
              <span>
                <strong>OTP on this screen</strong>
                <span className="mt-0.5 block text-white/55">
                  Show the 6-digit code here now. Uncheck to receive SMS instead.
                </span>
              </span>
            </label>
          )}
          {sent && (
            <input
              className="mt-3 w-full rounded-xl bg-black/40 px-4 py-3 tracking-[0.4em] outline-none ring-1 ring-white/10"
              placeholder="6-digit OTP"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              inputMode="numeric"
              maxLength={6}
            />
          )}
          {screenCode && (
            <div className="mt-4 rounded-2xl border border-rasoi-orange/50 bg-rasoi-orange/15 p-4 text-center">
              <p className="text-xs uppercase tracking-widest text-white/60">Your OTP</p>
              <p className="mt-1 font-display text-5xl tracking-[0.35em] text-rasoi-orange">{screenCode}</p>
              <p className="mt-2 text-xs text-white/50">Valid for 5 minutes. Already filled in the box above.</p>
            </div>
          )}
          <button
            disabled={loading}
            onClick={sent ? verify : requestOtp}
            className="mt-6 w-full rounded-full bg-rasoi-orange py-3 font-semibold text-black"
          >
            {sent ? "Verify OTP" : onScreen ? "Show OTP on screen" : "Send OTP"}
          </button>
          {sent && (
            <button
              type="button"
              disabled={loading}
              onClick={requestOtp}
              className="mt-3 w-full text-sm text-white/50"
            >
              Get a new OTP
            </button>
          )}
          <p className="mt-4 text-center text-sm">
            New here?{" "}
            <Link href="/register" className="text-rasoi-orange">
              Register
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
