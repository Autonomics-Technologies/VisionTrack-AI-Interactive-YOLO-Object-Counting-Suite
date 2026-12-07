/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'monospace'],
      },
      colors: {
        polar: {
          950: '#191d24',
          900: '#202630',
          800: '#2a3240',
          700: '#354052',
        },
        frost: {
          100: '#eceff4',
          200: '#d8dee9',
          400: '#9aa7b8',
          500: '#6b7a90',
        },
        aurora: {
          DEFAULT: '#78c28a',
          soft: '#a3be8c',
          dark: '#5aa66d',
        }
      }
    },
  },
  plugins: [],
}
