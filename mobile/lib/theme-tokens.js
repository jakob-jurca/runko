/** Runko's colours outside className: SVG, the tab bar, native controls. Same values as the web's tailwind.config.js. */
const colors = {
  canvas: '#12100E',
  surface: '#1B1815',
  raised: '#26221E',
  line: 'rgba(255,236,214,0.09)',
  primary: '#F97316',
  primaryDark: '#EA580C',
  primaryLight: '#FB923C',
  rose: '#FDA4AF',
  amber: '#FCD34D',
  zinc: {
    50: '#FAF6F1', 100: '#F1EBE4', 200: '#DED6CD', 300: '#C3B9AE', 400: '#A1968A',
    500: '#8C8176', 600: '#5F564E', 700: '#453E38', 800: '#2E2925', 900: '#1D1A17', 950: '#12100E',
  },
}

const FONTS = {
  regular: 'Archivo-Regular',
  medium: 'Archivo-Medium',
  semibold: 'Archivo-SemiBold',
  bold: 'Archivo-Bold',
  display: 'ArchivoCondensed-Bold',
}

module.exports = { colors, FONTS }
