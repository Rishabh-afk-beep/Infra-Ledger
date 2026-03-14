/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          indigo: 'rgb(var(--brand-indigo) / <alpha-value>)',
          danger: 'rgb(var(--brand-danger) / <alpha-value>)',
          warning: 'rgb(var(--brand-warning) / <alpha-value>)',
          success: 'rgb(var(--brand-success) / <alpha-value>)',
          bg: 'rgb(var(--brand-bg) / <alpha-value>)',
          card: 'rgb(var(--brand-card) / <alpha-value>)',
          border: 'rgb(var(--brand-border) / <alpha-value>)',
          text: 'rgb(var(--brand-text) / <alpha-value>)',
          muted: 'rgb(var(--brand-muted) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: 'var(--shadow-card)',
      },
    },
  },
  plugins: [],
}

