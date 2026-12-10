import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef5ff",
          100: "#d9e8ff",
          200: "#bcd7ff",
          300: "#8ebcff",
          400: "#5998ff",
          500: "#2f74ff",
          600: "#1656f0",
          700: "#0f43cc",
          800: "#0f39a3",
          900: "#10337f",
          950: "#0b1220",
        },
      },
      boxShadow: { card: "0 1px 2px rgb(0 0 0 / 0.04), 0 4px 16px rgb(0 0 0 / 0.06)" },
    },
  },
  plugins: [],
};
export default config;
