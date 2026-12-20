/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./frontend/index.html",
    "./frontend/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        app: "#090B0E",
        card: "#101318",
        elevated: "#171B22",
        subtle: "#1C212A",
        stroke: "rgba(255, 255, 255, 0.08)",
        "stroke-strong": "rgba(255, 255, 255, 0.16)",
        primary: "#F3F4F6",
        secondary: "#A1A9B8",
        muted: "#6E7787",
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
        },
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        mono: ["JetBrains Mono", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(0, 0, 0, 0.45)",
        overlay: "0 4px 16px rgba(0, 0, 0, 0.55)",
        drawer: "-8px 0 32px rgba(0, 0, 0, 0.65)",
      },
    },
  },
  plugins: [],
};
