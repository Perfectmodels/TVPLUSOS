import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "#0A1931",
          2: "#112240",
          3: "#1A365D",
        },
        accent: "#185ADB",
        app: "#FAF8FF",
        live: "#10B981",
        rec: "#EF4444",
        alerte: "#F59E0B",
      },
      fontFamily: {
        sans: ["Commissioner Variable", "system-ui", "sans-serif"],
        mono: ["Spline Sans Mono Variable", "monospace"],
      },
      borderRadius: {
        card: "12px",
      },
    },
  },
  plugins: [],
};
export default config;
