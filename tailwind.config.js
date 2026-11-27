/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './client/index.html',
    './client/src/**/*.{js,jsx,ts,tsx}'
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'monospace']
      },
      colors: {
        surface: {
          950: '#070b14',
          900: '#0b1120',
          850: '#10182b',
          800: '#162036',
          700: '#1e2c48'
        }
      },
      boxShadow: {
        glow: '0 0 28px rgba(56, 189, 248, 0.14)',
        'glow-emerald': '0 0 24px rgba(16, 185, 129, 0.16)',
        'glow-rose': '0 0 24px rgba(244, 63, 94, 0.16)'
      }
    }
  },
  plugins: []
};
