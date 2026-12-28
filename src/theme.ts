// The Mantine theme, tuned for WCAG AA contrast (engineering-rigour.md WI-8:
// the axe pass found Mantine's defaults short of 4.5:1 in the light scheme).
// Scorers read this outdoors on a phone, so contrast matters more than usual.

import { createTheme, darken, type CSSVariablesResolver } from '@mantine/core'

export const theme = createTheme({
  // Two steps below Mantine's xs (10px), for the gaps inside one thing, so
  // every gap is named (shared-status-and-headings.md WI-4).
  spacing: { '3xs': '0.125rem', '2xs': '0.375rem' },
  // Blue 6 under white text, and as link text on white, is 3.55:1; blue 8 is 5.0:1.
  primaryShade: { light: 8, dark: 8 },
  // Filled colours pick black or white text by the background's luminance.
  // 0.18 is where black and white give the same contrast, so the pick is
  // always the better one (green 8 takes black text at 6.1:1, not white at 3.5:1).
  autoContrast: true,
  luminanceThreshold: 0.18,
})

export const cssVariablesResolver: CSSVariablesResolver = (resolved) => ({
  variables: {},
  light: {
    // Dimmed text: gray 6 is 3.3:1 on white; gray 7 is 7.9:1.
    '--mantine-color-dimmed': resolved.colors.gray[7],
    // A field's error message (engineering-rigour.md WI-1): Mantine's red 6
    // is 3.3:1 on white; red 9 is 5.5:1.
    '--mantine-color-error': resolved.colors.red[9],
    // Light badges and alert titles: shade 9 on its own pale background is as
    // low as 2.7:1 (yellow). Darkened, every colour passes 4.5:1.
    ...Object.fromEntries(
      Object.entries(resolved.colors).map(([name, shades]) => [
        `--mantine-color-${name}-light-color`,
        darken(shades[9], 0.35),
      ]),
    ),
  },
  // Dimmed text in the dark scheme: dark 2 is 3.5:1 on a card; dark 1 passes.
  dark: {
    '--mantine-color-dimmed': resolved.colors.dark[1],
    // A field's error message: Mantine's red 8 is 3.4:1 on the page and 3.0:1
    // on a card; red 4 is 6.7:1 and 5.9:1.
    '--mantine-color-error': resolved.colors.red[4],
  },
})
