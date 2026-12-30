import type { CSSProperties } from "react";
import localFont from "next/font/local";

/*
 * The fonts of the website, split by script as Google Fonts serves them, so that a page only loads
 * the parts it shows. `localFont` takes nothing but plain values, hence the repeated ranges.
 */

const outfit = localFont({
  src: "./outfit-latin.woff2",
  weight: "100 900",
  display: "swap",
});

const outfitExt = localFont({
  src: "./outfit-latin-ext.woff2",
  weight: "100 900",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const amiri = localFont({
  src: [
    { path: "./amiri-latin-400.woff2", weight: "400" },
    { path: "./amiri-latin-700.woff2", weight: "700" },
  ],
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const amiriExt = localFont({
  src: [
    { path: "./amiri-latin-ext-400.woff2", weight: "400" },
    { path: "./amiri-latin-ext-700.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const amiriArabic = localFont({
  src: [
    { path: "./amiri-arabic-400.woff2", weight: "400" },
    { path: "./amiri-arabic-700.woff2", weight: "700" },
  ],
  display: "swap",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+0870-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FEFC, U+10E60-10EFF, U+1EE00-1EEFF" }],
});

const noto = localFont({
  src: "./noto-naskh-latin.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: "Times New Roman",
});

const notoExt = localFont({
  src: "./noto-naskh-latin-ext.woff2",
  weight: "400 700",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const notoArabic = localFont({
  src: "./noto-naskh-arabic.woff2",
  weight: "400 700",
  display: "swap",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+0870-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FEFC, U+10E60-10EFF, U+1EE00-1EEFF" }],
});

/** The Latin part goes last: a system font stands in while it loads, and that has letters of every script. */
const inOrder = (...parts: (typeof outfit)[]) => parts.map((part) => part.style.fontFamily).join(", ");

/** The variables that globals.css sets its texts with. */
export const fontVariables = {
  "--font-outfit": inOrder(outfitExt, outfit),
  "--font-amiri": inOrder(amiriExt, amiriArabic, amiri),
  "--font-arabic": inOrder(notoExt, notoArabic, noto),
} as CSSProperties;
