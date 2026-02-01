import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: "#09090b",
          raised: "#0f0f12",
          surface: "#16161a",
          hover: "#1c1c21",
        },
        line: {
          DEFAULT: "#27272a",
          subtle: "#1e1e22",
        },
        text: {
          primary: "#fafafa",
          secondary: "#a1a1aa",
          tertiary: "#71717a",
          ghost: "#3f3f46",
        },
        accent: {
          DEFAULT: "#0ea5e9",
          muted: "rgba(14,165,233,0.12)",
          dim: "rgba(14,165,233,0.06)",
        },
        status: {
          error: "#f87171",
          "error-muted": "rgba(248,113,113,0.12)",
          warn: "#fbbf24",
          "warn-muted": "rgba(251,191,36,0.10)",
          ok: "#4ade80",
          "ok-muted": "rgba(74,222,128,0.10)",
        },
      },
      fontFamily: {
        sans: ['"Geist"', '"SF Pro Display"', '-apple-system', 'system-ui', 'sans-serif'],
        mono: ['"Geist Mono"', '"SF Mono"', '"Fira Code"', 'monospace'],
      },
      fontSize: {
        "2xs": ["0.625rem", { lineHeight: "0.875rem" }],
      },
      borderRadius: {
        "4xl": "2rem",
      },
      animation: {
        "fade-up": "fade-up 0.35s cubic-bezier(0.16,1,0.3,1) forwards",
        "fade-in": "fade-in 0.3s ease-out forwards",
        "pulse-subtle": "pulse-subtle 3s ease-in-out infinite",
        "spin-slow": "spin 2s linear infinite",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "pulse-subtle": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.7" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
