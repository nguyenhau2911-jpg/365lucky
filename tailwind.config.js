/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      // The design tokens live in src/index.css (dark and light). These names let new code use them as classes.
      colors: {
        ink: 'var(--ink)',
        'ink-2': 'var(--ink-2)',
        muted: 'var(--muted)',
        subtle: 'var(--subtle)',
        accent: 'var(--accent)',
        mint: 'var(--mint)',
        danger: 'var(--danger)',
        violet: 'var(--violet)',
        rose: 'var(--rose)',
        sky: 'var(--sky)',
        flame: 'var(--flame)',
        surface: 'var(--surface)',
        'surface-strong': 'var(--surface-strong)',
        'surface-muted': 'var(--surface-muted)',
        line: 'var(--border)',
      },
    },
  },
  plugins: [],
}
