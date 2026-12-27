/**
 * The site's three typefaces. All are SIL Open Font License 1.1, fetched from
 * Google Fonts by next/font AT BUILD TIME and served from this site's own
 * static files (the visitor's browser never contacts Google). next/font also
 * emits a size-adjusted local fallback for each, so the swap does not shift
 * the layout.
 *
 * Each font exposes one CSS variable (--ff-*). app/globals.css maps the
 * Tailwind tokens (--font-sans, --font-grotesk, --font-serif, --font-mono)
 * onto these. Change a typeface here, not in CSS.
 */
import { Inter, Geist_Mono, Newsreader } from "next/font/google";

/** Body text AND the grotesk display ladder (.display-1..4). The opsz axis
 *  gives the large headings Inter's Display cut automatically. */
export const sans = Inter({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--ff-sans",
  display: "swap",
});

/** Mono labels: eyebrows, nav, the studio console. */
export const mono = Geist_Mono({
  subsets: ["latin"],
  variable: "--ff-mono",
  display: "swap",
});

/** The light, high-contrast display serif (.h-serif): the hero marquee, the
 *  range quote, the orb captions, the studio console title. */
export const serif = Newsreader({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--ff-serif",
  display: "swap",
});

export const fontVars = `${sans.variable} ${mono.variable} ${serif.variable}`;
