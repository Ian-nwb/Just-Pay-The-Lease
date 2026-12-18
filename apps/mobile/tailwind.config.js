const plugin = require('tailwindcss/plugin');
const { light, dark } = require('./src/lib/tokens');

const asVars = (tokens) => Object.fromEntries(Object.entries(tokens).map(([k, v]) => [`--${k}`, v]));

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: Object.fromEntries(Object.keys(light).map((k) => [k, `var(--${k})`])),
      fontFamily: {
        sans: ['IBMPlexSans_400Regular'],
        medium: ['IBMPlexSans_500Medium'],
        semibold: ['IBMPlexSans_600SemiBold'],
      },
      borderRadius: { control: '8px', card: '12px' },
    },
  },
  plugins: [
    plugin(({ addBase }) => addBase({
      ':root': asVars(light),
      '@media (prefers-color-scheme: dark)': { ':root': asVars(dark) },
    })),
  ],
};
