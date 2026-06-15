/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.tsx",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  // `rtl:` / `ltr:` variants follow <html dir="rtl"> (set by i18n when Arabic is selected).
  theme: {
    extend: {},
  },
  plugins: [],
  corePlugins: {
    // preflight: false, // ⭐ CRITICAL: Prevents conflict with Bootstrap
  },
}

