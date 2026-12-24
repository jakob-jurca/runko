/** @type {import('tailwindcss').Config} */
export default {
  // The landing page has its own build (tailwind.landing.config.js) so its
  // classes never ship in the app's CSS.
  content: ['./index.html', './src/**/*.{js,jsx}', '!./src/landing/**'],
  theme: {
    extend: {
      colors: {
        // Runko brand: athletic orange on a near-black canvas. Orange is the
        // only accent; workout types keep their own muted semantic tints.
        primary: {
          DEFAULT: '#F97316',
          dark: '#EA580C',
          light: '#FB923C',
          faint: 'rgba(249, 115, 22, 0.12)',
        },
        // One neutral family, warmed towards the orange like asphalt at dusk.
        // Overrides Tailwind's cold zinc, so every grey in the app follows.
        zinc: {
          50: '#FAF6F1', 100: '#F1EBE4', 200: '#DED6CD', 300: '#C3B9AE', 400: '#A1968A',
          500: '#8C8176', 600: '#5F564E', 700: '#453E38', 800: '#2E2925', 900: '#1D1A17', 950: '#12100E',
        },
        canvas: '#12100E',
        surface: {
          DEFAULT: '#1B1815',
          raised: '#26221E',
          line: 'rgba(255, 236, 214, 0.09)',
        },
      },
      fontFamily: {
        // One family in two widths: normal to read, condensed for titles and
        // figures, like the numbers on a race bib (.display in index.css).
        sans: ['Archivo', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['Archivo', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        // Radius rule (AUDIT V3): buttons and chips full pill; inputs, inner panels and
        // icon tiles rounded-xl (12px); cards and chat bubbles rounded-card (20px).
        card: '1.25rem',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'pulse-dot': {
          '0%, 100%': { opacity: '0.3' },
          '50%': { opacity: '1' },
        },
        rise: {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pop: {
          '0%': { opacity: '0', transform: 'scale(0.6)' },
          '60%': { opacity: '1', transform: 'scale(1.12)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.45s cubic-bezier(0.16, 1, 0.3, 1) both',
        'fade-in': 'fade-in 0.3s ease-out both',
        'pulse-dot': 'pulse-dot 1.2s ease-in-out infinite',
        rise: 'rise 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.25s both',
        pop: 'pop 0.45s cubic-bezier(0.16, 1, 0.3, 1) 0.35s both',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
}
