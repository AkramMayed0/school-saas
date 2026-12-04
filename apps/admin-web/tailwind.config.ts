import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        academic: {
          primary: '#204D3B',
          'primary-hover': '#163B2D',
          accent: '#B49A65',
          bg: '#F7F7F3',
          surface: '#FFFFFF',
          text: '#222824',
          muted: '#687169',
          border: '#E0E3DD',
          selected: '#E9F0EA',
        },
      },
      fontFamily: {
        sans: [
          '"IBM Plex Sans Arabic"',
          '"Geist Sans"',
          'Geist',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'sans-serif',
        ],
        mono: ['"Geist Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        sm: '4px',
        DEFAULT: '4px',
        md: '6px',
        lg: '6px',
      },
      transitionDuration: {
        DEFAULT: '150ms',
      },
    },
  },
  plugins: [],
};

export default config;
