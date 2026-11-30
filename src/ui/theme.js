/* Nudge's look as a Chakra UI v3 system, and the tones the board draws with.

   The palette is the one src/styles.css used to declare as custom properties
   (frosted glass over a slow field of colour; ink in three alpha steps; one
   colour that carries meaning at a time). Nothing about it changed in the
   move to React: the same values, the same cascade, now in one place.

   tonesFor() resolves a look the way the old cascade did:
     dark base  <- the tint (its three lights, its accent and ground)
                <- light glass, when the look is light
                <- the light tint's accent and ground (glass only)
                <- plain, which borrows Obsidian's own theme colours.
   tests/look.test.cjs checks every text-on-surface pair here for 4.5:1.

   Fitted to Obsidian (the brief every React + Chakra plugin follows):
   - preflight: false   no CSS reset: Obsidian owns the page;
   - disableLayers      no @layer: layered rules lose to Obsidian's unlayered
                        app.css whatever their weight (and @layer needs iOS 15.4);
   - cssVarsRoot        the tokens live on the board's own box (.nd-app), not
                        :root, so nothing leaks into the rest of the app;
   - dark / light       read from a class on .nd-app itself or an ancestor.
   ESM on purpose: a require() of @chakra-ui/react pulls its whole CommonJS
   build (2.6 MB, and a lookbehind regex the phone can't parse) past
   tree-shaking. */

import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

const FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Segoe UI', Roboto, 'Helvetica Neue', Helvetica, Arial, sans-serif";

/* The dark glass: the base every look starts from. */
const DARK = {
  ink: '#ffffff',
  dim: 'rgba(255, 255, 255, 0.72)',
  faint: 'rgba(255, 255, 255, 0.54)',
  ghost: 'rgba(255, 255, 255, 0.28)',
  glass: 'rgba(255, 255, 255, 0.065)',
  glass2: 'rgba(255, 255, 255, 0.11)',
  glass3: 'rgba(255, 255, 255, 0.17)',
  line: 'rgba(255, 255, 255, 0.13)',
  line2: 'rgba(255, 255, 255, 0.26)',
  shine: 'rgba(255, 255, 255, 0.11)',
  shadow: '0 14px 44px rgba(0, 0, 0, 0.34)',
  ground: '#0a0c12',
  late: '#ff8f7a',
  lateSoft: 'rgba(255, 143, 122, 0.16)',
  warn: '#ffc978',
  ok: '#7fe3b0',
  accent: '#9fd0ff',
  lateLine: 'rgba(255, 143, 122, 0.34)',
  lateRim: 'rgba(255, 143, 122, 0.26)',
  lateRing: 'rgba(255, 143, 122, 0.6)',
  okInk: '#06120c',
  goHover: 'rgba(255, 255, 255, 0.24)',
  lift: '0 2px 26px rgba(0, 0, 0, 0.34)',
  veil: 'linear-gradient(180deg, rgba(6, 8, 14, 0.42) 0%, rgba(6, 8, 14, 0.68) 100%)',
  bgStrength: '0.36',
  solid: 'rgba(22, 26, 38, 0.52)',
  solidLate: 'rgba(62, 30, 32, 0.62)',
  solidDone: 'rgba(22, 26, 38, 0.34)',
  sideSolid: 'rgba(14, 16, 24, 0.9)',
  scrim: 'rgba(0, 0, 0, 0.42)',
  blur: '22px',
  a: 'transparent', b: 'transparent', c: 'transparent',
  scheme: 'dark',
};

/* The light behind the glass: three soft sources, nothing sharp. */
const TINTS = {
  aurora: { a: '#2b6cff', b: '#a24bff', c: '#12b8a6', accent: '#9fd0ff', ground: '#080a12' },
  dusk: { a: '#ff5f7e', b: '#7b3fe4', c: '#ff9d4d', accent: '#ffb3c4', ground: '#0d0810' },
  moss: { a: '#1f9e6b', b: '#0e7490', c: '#8bbf3f', accent: '#a7e8c4', ground: '#06100d' },
  ember: { a: '#ff7a29', b: '#c2410c', c: '#facc15', accent: '#ffcf9e', ground: '#100904' },
  ink: { a: '#4b5b76', b: '#2b3550', c: '#6b7a99', accent: '#c7d4ea', ground: '#080a0e' },
};

/* Light glass: the same recipe inverted, and the warm/cool meaning colours
   deepened until they hold contrast on white. */
const LIGHT = {
  ink: '#14161c',
  dim: 'rgba(20, 22, 28, 0.72)',
  faint: 'rgba(20, 22, 28, 0.64)',
  ghost: 'rgba(20, 22, 28, 0.34)',
  glass: 'rgba(255, 255, 255, 0.52)',
  glass2: 'rgba(255, 255, 255, 0.72)',
  glass3: 'rgba(255, 255, 255, 0.9)',
  line: 'rgba(20, 22, 28, 0.09)',
  line2: 'rgba(20, 22, 28, 0.2)',
  shine: 'rgba(255, 255, 255, 0.85)',
  shadow: '0 10px 34px rgba(30, 36, 60, 0.1)',
  ground: '#f3f2f7',
  late: '#b8321c',
  lateSoft: 'rgba(230, 90, 60, 0.11)',
  lateLine: 'rgba(199, 58, 34, 0.3)',
  lateRim: 'rgba(199, 58, 34, 0.22)',
  lateRing: 'rgba(199, 58, 34, 0.55)',
  warn: '#c98100',
  ok: '#14774a',
  okInk: '#ffffff',
  accent: '#2563c9',
  goHover: '#ffffff',
  lift: 'none',
  veil: 'linear-gradient(180deg, rgba(248, 248, 252, 0.34) 0%, rgba(248, 248, 252, 0.6) 100%)',
  bgStrength: '0.42',
  solid: 'rgba(255, 255, 255, 0.7)',
  solidLate: 'rgba(253, 234, 229, 0.9)',
  solidDone: 'rgba(255, 255, 255, 0.45)',
  sideSolid: 'rgba(250, 250, 253, 0.94)',
  scrim: 'rgba(30, 34, 50, 0.18)',
  scheme: 'light',
};

/* The light tints re-spell only the accent and (some) grounds. */
const LIGHT_TINTS = {
  aurora: { accent: '#2563c9' },
  dusk: { accent: '#b8325a', ground: '#f7f1f4' },
  moss: { accent: '#13795b', ground: '#eff5f2' },
  ember: { accent: '#b4520f', ground: '#f8f2ec' },
  ink: { accent: '#3d5078', ground: '#f1f2f5' },
};

/* Plain: borrow the theme instead of bringing our own ground. */
const PLAIN = {
  ink: 'var(--text-normal)',
  dim: 'var(--text-muted)',
  faint: 'var(--text-faint)',
  ghost: 'var(--text-faint)',
  glass: 'var(--background-secondary)',
  glass2: 'var(--background-modifier-hover)',
  glass3: 'var(--background-modifier-active-hover)',
  line: 'var(--background-modifier-border)',
  line2: 'var(--background-modifier-border-hover)',
  shine: 'transparent',
  shadow: '0 6px 22px rgba(0, 0, 0, 0.08)',
  ground: 'var(--background-primary)',
  accent: 'var(--text-accent)',
  late: '#d9534f',
  lateSoft: 'rgba(217, 83, 79, 0.12)',
  lateLine: 'rgba(217, 83, 79, 0.34)',
  lateRim: 'rgba(217, 83, 79, 0.26)',
  lateRing: 'rgba(217, 83, 79, 0.6)',
  goHover: 'var(--background-modifier-active-hover)',
  lift: 'none',
  sideSolid: 'var(--background-secondary)',
};

/* The tones for one look. `mobile` is Obsidian's is-mobile: a lighter blur. */
function tonesFor({ tint, light, plain, mobile }) {
  const t = Object.assign({}, DARK, TINTS[tint || 'aurora'] || {});
  if (light) Object.assign(t, LIGHT);
  if (light && !plain) Object.assign(t, LIGHT_TINTS[tint || 'aurora'] || {});
  if (plain) Object.assign(t, PLAIN);
  if (mobile) t.blur = '14px';
  t.plain = !!plain;
  t.light = !!light;
  return t;
}

const config = defineConfig({
  preflight: false,
  disableLayers: true,
  cssVarsRoot: '.nd-app',
  cssVarsPrefix: 'ndx',
  conditions: {
    dark: '.dark &, &.dark',
    light: '.light &, &.light',
  },
  globalCss: {},
  theme: {
    tokens: {
      fonts: { heading: { value: FONT }, body: { value: FONT } },
      radii: { card: { value: '20px' }, row: { value: '14px' } },
    },
  },
});

const system = createSystem(defaultConfig, config);

export { system, config, tonesFor, DARK, LIGHT, PLAIN, TINTS, LIGHT_TINTS, FONT };
