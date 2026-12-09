import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        rasoi: {
          red: "#8B0D1E",
          crimson: "#C41E3A",
          orange: "#E8A04A",
          amber: "#E8C47A",
          green: "#3D9B6A",
          black: "#070605",
          charcoal: "#14110F",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        glass: "0 8px 32px rgba(0,0,0,0.35)",
        glow: "0 0 40px rgba(249,115,22,0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
