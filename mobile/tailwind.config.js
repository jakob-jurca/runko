// The web app's design tokens (../tailwind.config.js) for NativeWind.
const { colors, FONTS } = require('./lib/theme-tokens')

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}', './lib/**/*.js'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: colors.primary, dark: colors.primaryDark, light: colors.primaryLight, faint: 'rgba(249, 115, 22, 0.12)' },
        canvas: colors.canvas,
        surface: { DEFAULT: colors.surface, raised: colors.raised, line: colors.line },
        zinc: colors.zinc,
      },
      fontFamily: Object.fromEntries(Object.entries(FONTS).map(([k, v]) => [`f-${k}`, [v]])),
      borderRadius: { card: 20 },
    },
  },
  plugins: [],
}
