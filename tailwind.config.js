/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/client/**/*.{ts,tsx,html}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#0b1016",
          900: "#121922",
          800: "#1a2330",
          700: "#243044",
          600: "#334155",
        },
        ember: {
          400: "#f0b429",
          500: "#d97706",
        },
      },
      fontFamily: {
        sans: ["IBM Plex Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
