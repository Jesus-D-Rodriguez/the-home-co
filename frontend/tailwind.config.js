/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#004526",
          container: "#1B5E3A",
          soft: "#92D5A8",
        },
        ink: "#191C1C",
        muted: "#404942",
        surface: "#F8FAF9",
        surfaceLow: "#F2F4F3",
        surfaceContainer: "#ECEEED",
        surfaceHigh: "#E6E9E8",
        line: "#C0C9BF",
        outline: "#707971",
        accent: "#9B4500",
        accentSoft: "#FFDBCA",
        accentInk: "#532200",
        warning: "#B45309",
        danger: "#BA1A1A",
        dangerSoft: "#FFDAD6",
      },
      fontFamily: {
        display: ['"Outfit"', "sans-serif"],
        body: ['"Work Sans"', "sans-serif"],
        mono: ['"Fira Code"', "monospace"],
      },
      fontSize: {
        display: ["44px", { lineHeight: "52px", letterSpacing: "-0.5px", fontWeight: "700" }],
        "display-sm": ["32px", { lineHeight: "38px", letterSpacing: "-0.25px", fontWeight: "700" }],
        headline: ["34px", { lineHeight: "42px", letterSpacing: "-0.25px", fontWeight: "600" }],
        "headline-sm": ["26px", { lineHeight: "32px", letterSpacing: "-0.2px", fontWeight: "600" }],
        "headline-md": ["24px", { lineHeight: "32px", letterSpacing: "-0.15px", fontWeight: "600" }],
        title: ["20px", { lineHeight: "28px", fontWeight: "600" }],
        "title-md": ["16px", { lineHeight: "24px", fontWeight: "600" }],
        body: ["16px", { lineHeight: "24px" }],
        "body-md": ["14px", { lineHeight: "20px" }],
        label: ["14px", { lineHeight: "20px", letterSpacing: "0.1px", fontWeight: "600" }],
        "label-sm": ["12px", { lineHeight: "16px", letterSpacing: "0.2px", fontWeight: "500" }],
        mono: ["14px", { lineHeight: "20px", fontWeight: "500" }],
        "mono-sm": ["12px", { lineHeight: "16px" }],
      },
      borderRadius: {
        sm: "6px",
        DEFAULT: "12px",
        md: "12px",
        lg: "20px",
        xl: "24px",
        full: "9999px",
      },
      spacing: {
        page: "24px",
        section: "48px",
        gutter: "16px",
      },
      maxWidth: {
        page: "1280px",
        prose: "65ch",
      },
      boxShadow: {
        panel: "0 1px 2px rgba(25, 28, 28, 0.04), 0 12px 32px -20px rgba(0, 69, 38, 0.25)",
        lift: "0 18px 40px -24px rgba(25, 28, 28, 0.35)",
      },
      transitionDuration: {
        120: "120ms",
        240: "240ms",
      },
      keyframes: {
        "drawer-in": {
          from: { transform: "translateX(100%)" },
          to: { transform: "translateX(0)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "rise-in": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "drawer-in": "drawer-in 240ms cubic-bezier(0.2, 0, 0, 1)",
        "fade-in": "fade-in 160ms ease-out",
        "rise-in": "rise-in 240ms cubic-bezier(0.2, 0, 0, 1)",
      },
    },
  },
  plugins: [],
};
