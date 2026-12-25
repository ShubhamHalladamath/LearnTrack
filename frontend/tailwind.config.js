/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        cream: {
          DEFAULT: 'rgb(var(--c-cream) / <alpha-value>)',
          soft: 'rgb(var(--c-cream-soft) / <alpha-value>)',
          deep: 'rgb(var(--c-cream-deep) / <alpha-value>)',
          tint: 'rgb(var(--c-cream-tint) / <alpha-value>)',
        },
        sage: {
          DEFAULT: 'rgb(var(--c-sage) / <alpha-value>)',
          light: 'rgb(var(--c-sage-light) / <alpha-value>)',
          border: 'rgb(var(--c-sage-border) / <alpha-value>)',
          dark: 'rgb(var(--c-sage-dark) / <alpha-value>)',
        },
        botanical: {
          heading: 'rgb(var(--c-bot-heading) / <alpha-value>)',
          deep: 'rgb(var(--c-bot-deep) / <alpha-value>)',
          body: 'rgb(var(--c-bot-body) / <alpha-value>)',
          muted: 'rgb(var(--c-bot-muted) / <alpha-value>)',
          soft: 'rgb(var(--c-bot-soft) / <alpha-value>)',
          hover: 'rgb(var(--c-bot-hover) / <alpha-value>)',
          ink: 'rgb(var(--c-bot-ink) / <alpha-value>)',
        },
        primary: {
          DEFAULT: 'rgb(var(--c-primary) / <alpha-value>)',
          hover: 'rgb(var(--c-primary-hover) / <alpha-value>)',
          fg: 'rgb(var(--c-primary-fg) / <alpha-value>)',
        },
        surfaceHover: 'rgb(var(--c-hover) / <alpha-value>)',
        progress: {
          track: 'rgb(var(--c-progress-track) / <alpha-value>)',
          fill: 'rgb(var(--c-progress-fill) / <alpha-value>)',
        },
        overlay: {
          DEFAULT: 'rgb(var(--c-overlay) / <alpha-value>)',
          fg: 'rgb(var(--c-overlay-fg) / <alpha-value>)',
        },
        rust: {
          DEFAULT: 'rgb(var(--c-rust) / <alpha-value>)',
          soft: 'rgb(var(--c-rust-soft) / <alpha-value>)',
          border: 'rgb(var(--c-rust-border) / <alpha-value>)',
        },
      },
      fontFamily: {
        logo: ['"Playfair Display"', 'Georgia', 'serif'],
        heading: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        body: ['"Lora"', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        card: '0.625rem',
        control: '0.45rem',
      },
    },
  },
  plugins: [],
};
