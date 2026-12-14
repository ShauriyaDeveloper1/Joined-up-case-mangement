/** @type {import('tailwindcss').Config} */

// OneStory design tokens (see index.css). Warm paper, calm teal, one urgent red.
const primary = {
  DEFAULT: "#0F5C5A",
  50: "#EDF4F3",
  100: "#D8E7E5",
  200: "#B2CFCC",
  300: "#84B2AE",
  400: "#4F8C88",
  500: "#1F6F6C",
  600: "#0F5C5A",
  700: "#0C4A48",
  800: "#0A3A38",
  900: "#082B2A",
  950: "#051C1B",
};

const urgent = {
  DEFAULT: "#C8553D",
  50: "#FAEDEA",
  100: "#F4DBD4",
  200: "#E9B7AA",
  300: "#DC8E7B",
  400: "#D06E56",
  500: "#C8553D",
  600: "#A8432F",
  700: "#863425",
  800: "#64271C",
  900: "#421A12",
  950: "#2A110C",
};

const waiting = {
  DEFAULT: "#D9A441",
  50: "#FBF5E8",
  100: "#F6EACD",
  200: "#EDD59B",
  300: "#E4C06A",
  400: "#DEB255",
  500: "#D9A441",
  600: "#B5862F",
  700: "#8F6823",
  800: "#694C19",
  900: "#42300F",
};

const done = {
  DEFAULT: "#DDE7DF",
  50: "#F1F5F2",
  100: "#E5EDE7",
  200: "#DDE7DF",
  300: "#C8D6CB",
  400: "#AFC2B3",
  500: "#94AD9B",
  600: "#5D8A66",
  700: "#466B4D",
  800: "#334F39",
  900: "#223426",
};

// Warm neutrals replace the stock cool slate scale everywhere.
const warm = {
  50: "rgb(var(--onestory-paper, 247 243 236) / <alpha-value>)",
  100: "#EFE9DF",
  200: "rgb(var(--onestory-line, 230 223 211) / <alpha-value>)",
  300: "#D5CCBC",
  400: "#636B6F",
  500: "#565E62",
  600: "#4A5155",
  700: "#3E4A4E",
  800: "#2B3639",
  900: "#1F2A2E",
  950: "#141B1D",
};

export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: warm[50],
        surface: "#FFFFFF",
        line: warm[200],
        ink: "rgb(var(--onestory-ink, 31 42 46) / <alpha-value>)",
        muted: "rgb(var(--onestory-muted, 107 115 120) / <alpha-value>)",
        primary,
        urgent,
        waiting,
        done,
        // Semantic aliases kept so existing brand-*/success-*/danger-* classes
        // resolve to the new palette instead of the old indigo/rose one.
        brand: primary,
        success: done,
        danger: urgent,
        slate: warm,
      },
      fontFamily: {
        sans: [
          'var(--onestory-sans, "Instrument Sans")',
          "DM Sans",
          "ui-sans-serif",
          "system-ui",
          "Segoe UI",
          "sans-serif",
        ],
        serif: ["var(--onestory-serif, Fraunces)", "Georgia", "serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: {
        lg: "6px",
        xl: "8px",
        "2xl": "10px",
      },
      boxShadow: {
        // Calm surfaces: hairline borders instead of drop shadows.
        card: "none",
        "card-brand": "none",
        "toast-success": "none",
        "toast-danger": "none",
        "toast-info": "none",
      },
    },
  },
  plugins: [],
};
