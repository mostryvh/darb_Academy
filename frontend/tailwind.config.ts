import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'sans-serif'],
        cairo: ['Cairo', 'sans-serif']
      },
      colors: {
        brand: {
          emerald: '#0D3B22',
          'emerald-hover': '#145231',
          gold: '#C4A04C',
          'gold-hover': '#AD8A3B'
        },
        light: {
          bg: '#F6F4EC',
          surface: '#FFFFFF',
          subtle: '#EDEADE',
          border: '#DFDACA',
          text: '#16241B',
          secondary: '#5C6960'
        },
        dark: {
          bg: '#0B1510',
          sidebar: '#08110C',
          surface: '#122119',
          subtle: '#182B21',
          border: '#233A2E',
          text: '#F3F1E8',
          secondary: '#9AAEA2'
        },
        status: {
          'approved-bg': '#E3F3EA',
          'approved-text': '#0E5A34',
          'pending-bg': '#FBF3DF',
          'pending-text': '#8A6316',
          'alert-bg': '#FBE8E8',
          'alert-text': '#9E2A2B',
          'approved-bg-dark': '#133524',
          'approved-text-dark': '#6EE7B7',
          'pending-bg-dark': '#332810',
          'pending-text-dark': '#FCD34D',
          'alert-bg-dark': '#3A1719',
          'alert-text-dark': '#FCA5A5'
        }
      }
    }
  },
  plugins: []
};

export default config;
