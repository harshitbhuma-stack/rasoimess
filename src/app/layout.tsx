import type { Metadata } from "next";
import { Cormorant_Garamond, Outfit } from "next/font/google";
import "./globals.css";
import { Toaster } from "react-hot-toast";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";

const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
});

const sans = Outfit({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "RASOI MESS — Daily Tiffin Subscription",
  description: "Delicious Food. Daily Convenience. Smarter tiffin subscriptions.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body className="font-sans min-h-screen antialiased">
        {children}
        <WhatsAppFloat />
        <Toaster
          position="top-center"
          toastOptions={{
            style: { background: "#141414", color: "#fff", border: "1px solid #8B0D1E" },
          }}
        />
      </body>
    </html>
  );
}
