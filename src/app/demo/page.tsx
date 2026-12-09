"use client";

import { Navbar } from "@/components/Navbar";
import { DemoBookingForm } from "@/components/DemoBookingForm";

export default function DemoPage() {
  return (
    <main className="relative min-h-screen">
      <Navbar />
      <div className="mx-auto max-w-3xl px-4 py-12">
        <DemoBookingForm />
      </div>
    </main>
  );
}
