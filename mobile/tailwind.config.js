/** @type {import('tailwindcss').Config} */
const defaults = require("tailwindcss/colors");
const plugin = require("tailwindcss/plugin");

// Shades backed by the CSS variables in tailwind.css; the rest keep Tailwind's values.
const themed = (name, shades) =>
  Object.fromEntries(shades.map((shade) => [shade, `rgb(var(--${name}-${shade}) / <alpha-value>)`]));

module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    // React Native picks a loaded font by family name, one file per weight, so the weight
    // classes choose a family and no fontWeight is set. Names match src/lib/fonts.ts.
    fontWeight: {},
    fontFamily: {
      normal: "Geist-Regular",
      medium: "Geist-Medium",
      semibold: "Geist-SemiBold",
      bold: "Geist-Bold",
      black: "Geist-Bold",
    },
    extend: {
      colors: {
        brand: {
          DEFAULT: "#2563eb",
          fg: "#ffffff",
        },
        surface: "rgb(var(--surface) / <alpha-value>)",
        gray: themed("gray", [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]),
        red: { ...defaults.red, ...themed("red", [50, 700]) },
        green: { ...defaults.green, ...themed("green", [50, 100, 700]) },
        emerald: { ...defaults.emerald, ...themed("emerald", [50, 700, 900]) },
        amber: { ...defaults.amber, ...themed("amber", [50, 700, 800]) },
        blue: { ...defaults.blue, ...themed("blue", [50, 600, 700]) },
        purple: { ...defaults.purple, ...themed("purple", [50]) },
        teal: { ...defaults.teal, ...themed("teal", [50]) },
        rose: { ...defaults.rose, ...themed("rose", [50]) },
        sky: { ...defaults.sky, ...themed("sky", [50, 600]) },
        indigo: { ...defaults.indigo, ...themed("indigo", [50]) },
      },
    },
  },
  plugins: [
    // Native text does not inherit a font from the screen. Every text here has a size or one of
    // these colours, so those classes carry the regular weight; it sits in the components layer
    // so that a font-* class on the same text still wins.
    plugin(({ addComponents, theme }) => {
      const sizes = Object.keys(theme("fontSize")).map((size) => `.text-${size}`);
      const grays = Object.keys(theme("colors.gray")).map((shade) => `.text-gray-${shade}`);
      const tones = ["brand", "blue-700", "red-600", "red-700", "green-700", "amber-700", "amber-800", "emerald-700"].map((tone) => `.text-${tone}`);
      for (const selector of [...sizes, ...grays, ...tones]) addComponents({ [selector]: { fontFamily: "Geist-Regular" } });
    }),
  ],
};
