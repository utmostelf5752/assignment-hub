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
          "system-ui",
          "sans-serif",
        ],
        // Display/editorial serif. `ui-serif` maps to New York on macOS.
        serif: ["ui-serif", "New York", "Georgia", "Cambria", "serif"],
        mono: ["ui-monospace", "SFMono-Regular", "SF Mono", "Menlo", "monospace"],
      },
      colors: {
        // Cool-neutral paper surfaces with a monochrome ink accent system.
        paper: "#f7f6f2",
        raised: "#f0eee8",
        surface: "#ffffff",
        line: "#e2dfd6",
        ink: {
          DEFAULT: "#171613",
          soft: "#524e46",
          faint: "#90897c",
          inverse: "#f7f6f2",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(23, 22, 19, 0.05)",
        pop: "0 10px 28px rgba(23, 22, 19, 0.08)",
      },
    },
  },
  plugins: [],
};
