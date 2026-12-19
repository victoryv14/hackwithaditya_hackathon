/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        app: "#0D0F12",
        card: "#14171C",
        elevated: "#1C2026",
        subtle: "#1C2026",
        stroke: "rgba(255, 255, 255, 0.08)",
        primary: "#F3F4F6",
        secondary: "#9CA3AF",
        muted: "#6B7280",
        sky: {
          primary: "#0284C7",
          focus: "#38BDF8",
        },
        tier: {
          veryLow: "#38BDF8",
          low: "#2DD4BF",
          moderate: "#FBBF24",
          high: "#FB923C",
          veryHigh: "#F43F5E",
        }
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        mono: ["JetBrains Mono", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(0, 0, 0, 0.35)",
        drawer: "-8px 0 24px rgba(0, 0, 0, 0.55)",
      }
    },
  },
  plugins: [],
}
