/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        mono: {
          bg: '#F5F5F5',
          sidebar: '#111111',
          card: '#FFFFFF',
          text: '#111111',
          muted: '#666666',
          border: '#E5E5E5',
          btn: '#111111',
          hover: '#EDEDED',
          input: '#FAFAFA',
          dark: '#1A1A1A',
        },
        safety: {
          normal: '#16A34A',
          warning: '#D97706',
          critical: '#DC2626',
          offline: '#737373',
        },
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
