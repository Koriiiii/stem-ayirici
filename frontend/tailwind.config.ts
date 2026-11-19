import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        studio: {
          950: "#07080b",
          900: "#0c0e13",
          800: "#12151c",
          700: "#1a1e28",
          600: "#252a37",
          500: "#363d4f",
        },
      },
      fontFamily: {
        mono: ["ui-monospace", "SF Mono", "JetBrains Mono", "Menlo", "monospace"],
      },
      keyframes: {
        sweep: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(400%)" },
        },
        eq: {
          "0%,100%": { transform: "scaleY(0.25)" },
          "50%": { transform: "scaleY(1)" },
        },
      },
      animation: {
        sweep: "sweep 1.6s ease-in-out infinite",
        eq: "eq 1s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
