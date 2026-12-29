/** Shared vocabulary for the live kiosk: palettes, prayer names, copy and sizing. */

export interface PrayerEntry {
  key: string;
  label: string;
  arabic: string;
  adhan: string;
  iqamaTime: string;
  iqamaTag: string;
  hasIqamah: boolean;
}

export interface ThemePalette {
  id: string;
  label: string;
  isLight: boolean;
  bg: string;
  gold: string;
  green: string;
  cardBg: string;
  subCardBg: string;
  border: string;
  accentGlow: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  headerBg: string;
  footerBg: string;
}

export const WALLPAPER_BG: Record<string, string> = {
  void: "radial-gradient(ellipse at 18% 12%, #0c2b20 0%, #050d0a 56%, #020504 100%)",
  "dark-purple": "radial-gradient(ellipse at 25% 15%, #2b0f4d 0%, #100622 60%, #06030d 100%)",
  blue: "radial-gradient(ellipse at 20% 10%, #10325c 0%, #071426 60%, #030912 100%)",
  green: "radial-gradient(ellipse at 20% 15%, #0a422b 0%, #041d13 60%, #020d08 100%)",
  cosmic: "radial-gradient(ellipse at 70% 15%, #22114a 0%, #0a081e 60%, #04040d 100%)",
  teal: "radial-gradient(ellipse at 20% 20%, #08444d 0%, #041e24 60%, #020e12 100%)",
  charcoal: "radial-gradient(ellipse at 30% 20%, #242629 0%, #111316 60%, #08090b 100%)",
  amber: "radial-gradient(ellipse at 25% 15%, #422006 0%, #1c0d03 60%, #0c0601 100%)",
  dawn: "radial-gradient(ellipse at 75% 20%, #3b1c36 0%, #140f24 60%, #080612 100%)",
  "deep-sea": "radial-gradient(ellipse at 20% 15%, #062849 0%, #031124 60%, #010812 100%)",
  mosque: "radial-gradient(ellipse at 25% 15%, #4a2a19 0%, #1e110a 60%, #0d0704 100%)",
  night: "radial-gradient(ellipse at 50% 10%, #121833 0%, #070a17 60%, #03040a 100%)",
};

export const THEME_PALETTES: Record<string, ThemePalette> = {
  default: {
    id: "default",
    label: "Andalusian Emerald",
    isLight: false,
    bg: "radial-gradient(ellipse at 18% 12%, #0c2f23 0%, #050f0c 58%, #020605 100%)",
    gold: "#e2bc67",
    green: "#22c55e",
    cardBg: "rgba(7, 22, 17, 0.78)",
    subCardBg: "rgba(255, 255, 255, 0.045)",
    border: "rgba(226, 188, 103, 0.24)",
    accentGlow: "rgba(16, 185, 129, 0.24)",
    textPrimary: "#f7f3ea",
    textSecondary: "rgba(247, 243, 234, 0.78)",
    textMuted: "rgba(247, 243, 234, 0.54)",
    headerBg: "rgba(4, 12, 9, 0.72)",
    footerBg: "rgba(4, 11, 8, 0.90)",
  },
  green: {
    id: "green",
    label: "Emerald Sanctuary",
    isLight: false,
    bg: "radial-gradient(ellipse at 20% 15%, #0b4a32 0%, #041e14 60%, #020c08 100%)",
    gold: "#e8c46d",
    green: "#34d399",
    cardBg: "rgba(6, 28, 20, 0.78)",
    subCardBg: "rgba(255, 255, 255, 0.05)",
    border: "rgba(52, 211, 153, 0.25)",
    accentGlow: "rgba(52, 211, 153, 0.28)",
    textPrimary: "#f6f3eb",
    textSecondary: "rgba(246, 243, 235, 0.80)",
    textMuted: "rgba(246, 243, 235, 0.55)",
    headerBg: "rgba(3, 18, 12, 0.74)",
    footerBg: "rgba(3, 16, 11, 0.92)",
  },
  blue: {
    id: "blue",
    label: "Midnight Dome",
    isLight: false,
    bg: "radial-gradient(ellipse at 20% 10%, #103263 0%, #07142b 60%, #030916 100%)",
    gold: "#eab95e",
    green: "#38bdf8",
    cardBg: "rgba(8, 20, 42, 0.80)",
    subCardBg: "rgba(255, 255, 255, 0.05)",
    border: "rgba(96, 165, 250, 0.24)",
    accentGlow: "rgba(56, 189, 248, 0.24)",
    textPrimary: "#f4f7fb",
    textSecondary: "rgba(244, 247, 251, 0.78)",
    textMuted: "rgba(244, 247, 251, 0.55)",
    headerBg: "rgba(5, 13, 28, 0.76)",
    footerBg: "rgba(4, 10, 22, 0.92)",
  },
  gold: {
    id: "gold",
    label: "Warm Mihrab",
    isLight: false,
    bg: "radial-gradient(ellipse at 25% 15%, #3d2608 0%, #170e04 60%, #090602 100%)",
    gold: "#f2c96b",
    green: "#34d399",
    cardBg: "rgba(24, 16, 7, 0.82)",
    subCardBg: "rgba(255, 235, 190, 0.055)",
    border: "rgba(242, 201, 107, 0.30)",
    accentGlow: "rgba(245, 158, 11, 0.26)",
    textPrimary: "#fbf6eb",
    textSecondary: "rgba(251, 246, 235, 0.80)",
    textMuted: "rgba(251, 246, 235, 0.56)",
    headerBg: "rgba(18, 12, 4, 0.78)",
    footerBg: "rgba(14, 9, 3, 0.92)",
  },
  classic: {
    id: "classic",
    label: "Classic Gold",
    isLight: false,
    bg: "radial-gradient(ellipse at 25% 15%, #362208 0%, #150e04 60%, #080602 100%)",
    gold: "#eab308",
    green: "#22c55e",
    cardBg: "rgba(18, 15, 8, 0.84)",
    subCardBg: "rgba(255, 235, 180, 0.05)",
    border: "rgba(234, 179, 8, 0.28)",
    accentGlow: "rgba(234, 179, 8, 0.22)",
    textPrimary: "#faf6ec",
    textSecondary: "rgba(250, 246, 236, 0.78)",
    textMuted: "rgba(250, 246, 236, 0.54)",
    headerBg: "rgba(14, 11, 5, 0.78)",
    footerBg: "rgba(10, 8, 3, 0.92)",
  },
  dark: {
    id: "dark",
    label: "Obsidian Night",
    isLight: false,
    bg: "radial-gradient(ellipse at 25% 15%, #161d1b 0%, #090b0b 60%, #040505 100%)",
    gold: "#dbb35c",
    green: "#10b981",
    cardBg: "rgba(12, 15, 16, 0.86)",
    subCardBg: "rgba(255, 255, 255, 0.045)",
    border: "rgba(255, 255, 255, 0.14)",
    accentGlow: "rgba(16, 185, 129, 0.18)",
    textPrimary: "#f5f5f4",
    textSecondary: "rgba(245, 245, 244, 0.78)",
    textMuted: "rgba(245, 245, 244, 0.52)",
    headerBg: "rgba(8, 10, 11, 0.80)",
    footerBg: "rgba(7, 9, 10, 0.94)",
  },
  minimal: {
    id: "minimal",
    label: "Nordic Slate",
    isLight: false,
    bg: "radial-gradient(ellipse at 30% 15%, #162338 0%, #0b111c 62%, #05080f 100%)",
    gold: "#e2c37a",
    green: "#38bdf8",
    cardBg: "rgba(11, 18, 30, 0.82)",
    subCardBg: "rgba(255, 255, 255, 0.045)",
    border: "rgba(148, 163, 184, 0.22)",
    accentGlow: "rgba(56, 189, 248, 0.22)",
    textPrimary: "#f8fafc",
    textSecondary: "rgba(248, 250, 252, 0.78)",
    textMuted: "rgba(248, 250, 252, 0.52)",
    headerBg: "rgba(8, 13, 22, 0.78)",
    footerBg: "rgba(6, 10, 18, 0.92)",
  },
  light: {
    id: "light",
    label: "Daylight Ivory",
    isLight: true,
    bg: "radial-gradient(ellipse at 18% 12%, #ffffff 0%, #f5efe2 56%, #e7decb 100%)",
    gold: "#a87920",
    green: "#0b6e4f",
    cardBg: "rgba(255, 253, 248, 0.84)",
    subCardBg: "rgba(11, 93, 67, 0.055)",
    border: "rgba(168, 121, 32, 0.26)",
    accentGlow: "rgba(11, 110, 79, 0.16)",
    textPrimary: "#10211a",
    textSecondary: "#32493f",
    textMuted: "#5e7268",
    headerBg: "rgba(255, 252, 245, 0.88)",
    footerBg: "rgba(250, 245, 234, 0.95)",
  },
};

export const THEME_CYCLE_ORDER = ["default", "green", "blue", "gold", "dark", "light"] as const;


export const PRAYER_CFG = [
  { key: "fajr", label: "Fajr", arabic: "الفجر" },
  { key: "dhuhr", label: "Dhuhr", arabic: "الظهر" },
  { key: "asr", label: "Asr", arabic: "العصر" },
  { key: "maghrib", label: "Maghrib", arabic: "المغرب" },
  { key: "isha", label: "Isha", arabic: "العشاء" },
] as const;

export const SPIRITUAL_WISDOM = [
  {
    arabic: "إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا",
    english: "Indeed, prayer has been decreed upon the believers a decree of specified times.",
    source: "Surah An-Nisa 4:103",
  },
  {
    arabic: "الصَّلَاةُ فِي جَمَاعَةٍ تَفْضُلُ صَلَاةَ الْفَذِّ بِسَبْعٍ وَعِشْرِينَ دَرَجَةً",
    english: "Prayer in congregation is twenty-seven degrees superior to praying alone.",
    source: "Sahih al-Bukhari & Muslim",
  },
  {
    arabic: "أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ",
    english: "Unquestionably, by the remembrance of Allah do hearts find tranquility.",
    source: "Surah Ar-Ra'd 13:28",
  },
  {
    arabic: "أَقِيمُوا الصُّفُوفَ وَحَاذُوا بَيْنَ الْمَنَاكِبِ وَسُدُّوا الْخَلَلَ",
    english: "Straighten your rows, align shoulder to shoulder, and close the gaps gently.",
    source: "Sunan Abi Dawud",
  },
];

export const POST_PRAYER_ADHKAR = [
  { arabic: "أَسْتَغْفِرُ اللَّهَ (×٣)", english: "I seek the forgiveness of Allah (3 times)" },
  {
    arabic: "اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ",
    english: "O Allah, You are Peace and from You comes peace. Blessed are You, O Possessor of majesty and honor.",
  },
  {
    arabic: "سُبْحَانَ اللَّهِ (٣٣) · الْحَمْدُ لِلَّهِ (٣٣) · اللَّهُ أَكْبَرُ (٣٣)",
    english: "Glory be to Allah (33) · Praise be to Allah (33) · Allah is the Greatest (33)",
  },
];

export function fmtTime(time: string | undefined, is24h: boolean): { hm: string; ampm: string } {
  if (!time?.includes(":")) return { hm: "--:--", ampm: "" };
  const [h, m] = time.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return { hm: "--:--", ampm: "" };
  if (is24h) return { hm: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ampm: "" };
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return { hm: `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ampm: h >= 12 ? "PM" : "AM" };
}

/** One string for sentences, such as "08:15 PM". */
export function timeLabel(time: string | undefined, is24h: boolean): string {
  const { hm, ampm } = fmtTime(time, is24h);
  return ampm ? `${hm} ${ampm}` : hm;
}

/** Digits sit on a fixed pitch, so a ticking clock never shifts sideways. In ems. */
export const DIGIT_WIDTH = 0.62;
export const COLON_WIDTH = 0.3;

/**
 * Kiosk type and spacing scale. One unit is 1% of a 16:9 screen's width, set as `--u`
 * on `.kiosk-root`, so the layout holds its proportions from 720p to 4K.
 */
export const u = (n: number) => `calc(var(--u) * ${n})`;
/** As `u`, for text: never drops below a readable size on small screens. */
export const ut = (n: number) => `max(12px, calc(var(--u) * ${n}))`;
