import type { Config } from 'tailwindcss';

/**
 * Editorial identity. Every colour and family used in a component must come from here —
 * raw hex in a component is a contract violation (00-shared-contract.md).
 *
 * Note on `accent`: every red signal needs a second non-colour cue (underline, gutter
 * word, aria-label). A red-only design is invisible to a colour-blind judge.
 */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#FBF9F4',
        ink: '#1A1815',
        accent: '#A8352A',
        muted: '#6B6459',
        faint: '#8B8378',
        rule: '#E0D9CC',
        surface: '#FFFFFF',
      },
      fontFamily: {
        serif: ['Georgia', 'Iowan Old Style', 'Times New Roman', 'serif'],
        sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Inter', 'sans-serif'],
        mono: ['Menlo', 'Consolas', 'SF Mono', 'monospace'],
      },
      maxWidth: {
        measure: '680px',
      },
      keyframes: {
        wash: {
          '0%': { backgroundColor: 'rgba(168, 53, 42, 0.18)' },
          '100%': { backgroundColor: 'transparent' },
        },
      },
      animation: {
        wash: 'wash 400ms ease-out forwards',
      },
    },
  },
  plugins: [],
};

export default config;
