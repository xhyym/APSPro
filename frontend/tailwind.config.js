/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F5F7FA",
        sheet: "#FFFFFF",
        ink: "#131629",
        "ink-muted": "#5C6378",
        brand: {
          DEFAULT: "#2CEAA3",
          50: "#E8FDF5",
          100: "#C5F9E5",
          400: "#47F0B2",
          500: "#1DD692",
          600: "#10B97C",
          700: "#0B9362",
        },
        pop: {
          DEFAULT: "#6C5CE7",
          50: "#F2F0FE",
          100: "#E4DFFD",
          500: "#6C5CE7",
          600: "#5846D6",
        },
      },
      boxShadow: {
        neo: "4px 4px 0px #131629",
        "neo-sm": "2px 2px 0px #131629",
        "neo-brand": "5px 5px 0px #2CEAA3",
        card: "0 2px 10px rgba(19, 22, 41, 0.05)",
        "card-hover": "0 10px 24px rgba(19, 22, 41, 0.10)",
      },
    },
  },
  plugins: [],
};
