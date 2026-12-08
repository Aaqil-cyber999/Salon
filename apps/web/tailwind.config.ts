import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          50: "#F6F4F0",
          100: "#E9E5DE",
          200: "#D6D0C5",
          300: "#B7AEA0",
          400: "#8F8577",
          500: "#6D6458",
          600: "#544D44",
          700: "#403A33",
          800: "#2A2621",
          900: "#1F1C18",
          950: "#141210",
        },
        cream: "#F7F3EC",
        paper: "#FFFDF8",
        brand: {
          50: "#EAF5F0",
          100: "#CFE9DE",
          200: "#A2D3C0",
          300: "#6DB79D",
          400: "#3E997C",
          500: "#147A5F",
          600: "#0E644E",
          700: "#0C5140",
          800: "#0A4134",
          900: "#08342A",
        },
        gold: {
          400: "#D8B15E",
          500: "#C89B3C",
          600: "#A87F2C",
        },
        danger: {
          50: "#FDF0EE",
          100: "#FADCD7",
          500: "#C2452F",
          600: "#A43725",
        },
      },
      fontFamily: {
        sans: ["Inter Variable", "Inter", "system-ui", "sans-serif"],
      },
      borderRadius: {
        xl: "0.9rem",
        "2xl": "1.25rem",
        "3xl": "1.75rem",
      },
      boxShadow: {
        card: "0 1px 2px rgba(20,18,16,0.05), 0 12px 32px -18px rgba(20,18,16,0.28)",
        lift: "0 2px 4px rgba(20,18,16,0.06), 0 22px 48px -20px rgba(20,18,16,0.35)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "sheet-up": {
          "0%": { transform: "translateY(100%)" },
          "100%": { transform: "translateY(0)" },
        },
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
      },
      animation: {
        "fade-up": "fade-up 220ms ease-out both",
        "sheet-up": "sheet-up 240ms cubic-bezier(0.2,0.8,0.2,1) both",
        marquee: "marquee 20s linear infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
