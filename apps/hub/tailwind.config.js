/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        // Native macOS stack: no downloads, works offline under the strict CSP.
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "SF Pro Text",
          "Inter",
          "system-ui",
          "sans-serif",
        ],
        // Display/editorial serif. `ui-serif` maps to New York on macOS.
        serif: ["ui-serif", "New York", "Georgia", "Cambria", "serif"],
        mono: ["ui-monospace", "SFMono-Regular", "SF Mono", "Menlo", "monospace"],
      },
      colors: {
        // Warm "paper" surfaces with a monochrome ink accent system.
        paper: "#faf9f6",
        raised: "#f2efe8",
        surface: "#ffffff",
        line: "#e8e3d9",
        ink: {
          DEFAULT: "#1b1a16",
          soft: "#57534b",
          faint: "#9a9488",
          inverse: "#faf9f6",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(27, 26, 22, 0.05)",
        pop: "0 8px 30px rgba(27, 26, 22, 0.10)",
      },
    },
  },
  plugins: [],
};
