/**
 * Builds the animated 3D icon set: public/lottie/<name>.json (self-contained Lottie)
 * and public/lottie/<name>.webp (still, used at small sizes and for reduced motion).
 *
 *   node scripts/build-lottie-icons.mjs
 *
 * Each icon is also drawn in the colours of the logo, blue, white and orange, for the admin
 * panel: public/lottie/brand/<name>.json and .webp.
 *
 * Every animation starts and ends on the rest pose, so it can loop, or play once and stop.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");

const here = dirname(fileURLToPath(import.meta.url));
const ART = join(here, "lottie-art");
const OUT = join(here, "..", "public", "lottie");
const FPS = 60;
const SIZE = 320; // Artboard; the 256px art sits inside with room to move.
const C = SIZE / 2;

// ── The logo's colours ─────────────────────────────────────────────────────────
const BLUE = 225 / 360;
const ORANGE = 11 / 360;

function toHsl(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, d / (1 - Math.abs(2 * l - 1)), l];
}

function toRgb(h, s, l) {
  const channel = (n) => {
    const k = (n + h * 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

/** Yellow, orange, red and pink become the logo's orange, every other colour its blue. Light and shade stay. */
async function inBrandColours(art) {
  const { data, info } = await sharp(art).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, l] = toHsl(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
    const warm = h < 70 / 360 || h > 330 / 360;
    const vivid = Math.min(1, Math.max(0, (s - 0.12) / 0.2)) * Math.min(1, Math.max(0, (0.97 - l) / 0.12));
    const wood = warm && l < 0.4 && s < 0.6;
    const [r, g, b] =
      warm && !wood
        ? toRgb(ORANGE, s * vivid + 0.15 * (1 - vivid), l + (1 - l) * 0.24 * vivid)
        : toRgb(BLUE, (0.45 + s * 0.4) * vivid + 0.25 * (1 - vivid), l);
    data[i] = Math.round(r * 255);
    data[i + 1] = Math.round(g * 255);
    data[i + 2] = Math.round(b * 255);
  }
  return sharp(data, { raw: info }).webp({ quality: 88, alphaQuality: 90, effort: 6 }).toBuffer();
}

// ── Lottie primitives ──────────────────────────────────────────────────────────
const still = (k) => ({ a: 0, k });
/** Keyframes from [frame, value] pairs, eased in and out. */
const keys = (pairs) => ({
  a: 1,
  k: pairs.map(([t, v], i) => {
    const s = Array.isArray(v) ? v : [v];
    if (i === pairs.length - 1) return { t, s };
    const n = s.length;
    return {
      t,
      s,
      i: { x: Array(n).fill(0.4), y: Array(n).fill(1) },
      o: { x: Array(n).fill(0.6), y: Array(n).fill(0) },
    };
  }),
});
const posKeys = (pairs) => {
  const k = keys(pairs.map(([t, x, y]) => [t, [x, y, 0]]));
  k.k.forEach((f) => {
    if (f.i) Object.assign(f, { i: { x: 0.4, y: 1 }, o: { x: 0.6, y: 0 }, ti: [0, 0, 0], to: [0, 0, 0] });
  });
  return k;
};
const transform = ({ p, a = [0, 0], s, r, o, sk } = {}) => ({
  o: o ?? still(100),
  r: r ?? still(0),
  p: p ?? still([C, C, 0]),
  a: still([...a, 0]),
  s: s ?? still([100, 100, 100]),
  ...(sk ? { sk, sa: still(0) } : {}),
});
const layer = (op, nm, rest) => ({ ddd: 0, sr: 1, ao: 0, ip: 0, op, st: 0, bm: 0, nm, ...rest });
const image = (op, ks, extra = {}) => layer(op, "art", { ty: 2, refId: "art", ks, ...extra });
const groupTransform = {
  ty: "tr", p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100),
};
const shape = (op, nm, items, ks) =>
  layer(op, nm, { ty: 4, ks, shapes: [{ ty: "gr", nm, it: [...items, groupTransform] }] });
const fill = (rgb, o = 100) => ({ ty: "fl", c: still([...rgb, 1]), o: still(o), r: 1 });

// ── Shared dressing ────────────────────────────────────────────────────────────
const contactShadow = (op, lift) => {
  const peak = op / 2;
  const scale = lift ? keys([[0, [100, 100, 100]], [peak, [82, 82, 100]], [op, [100, 100, 100]]]) : undefined;
  return [
    shape(op, "shadow-core", [{ ty: "el", p: still([0, 0]), s: still([118, 13]) }, fill([0, 0.05, 0.03], 15)], transform({ p: still([C, 294, 0]), s: scale })),
    shape(op, "shadow-soft", [{ ty: "el", p: still([0, 0]), s: still([162, 21]) }, fill([0, 0.05, 0.03], 9)], transform({ p: still([C, 294, 0]), s: scale })),
  ];
};
const sparkle = (op, x, y, size, at) =>
  shape(op, "sparkle",
    [{ ty: "sr", sy: 1, d: 1, pt: still(4), p: still([0, 0]), r: still(0), ir: still(size * 0.22), is: still(0), or: still(size), os: still(0) }, fill([1, 0.93, 0.68])],
    transform({
      p: still([x, y, 0]),
      r: keys([[at, 0], [at + 50, 45]]),
      s: keys([[at, [0, 0, 100]], [at + 24, [100, 100, 100]], [at + 50, [0, 0, 100]]]),
    }));
/** A band of light crossing the art, clipped to its silhouette. */
const glint = (op, ks, at) => [
  image(op, ks, { td: 1, nm: "glint-matte" }),
  {
    ...shape(op, "glint",
      [{ ty: "rc", p: still([0, 0]), s: still([34, 420]), r: still(0) }, fill([1, 1, 1], 34)],
      transform({ r: still(24), p: posKeys([[at, -40, C], [at + 62, 360, C]]) })),
    tt: 1,
  },
];

// ── Motions: each returns { op, ks } for the art, plus any extra layers ────────
const damped = (from, amp, beats, step, base = 0) => {
  const out = [[from, base]];
  for (let i = 0; i < beats; i++) out.push([from + step * (i + 1), base + amp * (i % 2 ? -1 : 1) * (1 - i / beats)]);
  out.push([from + step * (beats + 1), base]);
  return out;
};
const at256 = (x, y) => ({ p: [x + 32, y + 32, 0], a: [x, y] });

const MOTIONS = {
  /** Rises and turns slightly, as if on a turntable. */
  hover: (op = 240) => ({
    op, lift: true,
    ks: transform({
      a: [128, 128],
      p: posKeys([[0, C, C], [op / 2, C, C - 11], [op, C, C]]),
      s: keys([[0, [100, 100, 100]], [op / 4, [93, 101, 100]], [op / 2, [100, 100, 100]], [(op * 3) / 4, [93, 101, 100]], [op, [100, 100, 100]]]),
    }),
  }),
  /** Heavy things: a slow swell from the base. */
  settle: (op = 240) => ({
    op,
    ks: (() => {
      const { p, a } = at256(128, 250);
      return transform({ p: still(p), a, s: keys([[0, [100, 100, 100]], [50, [101.5, 97.5, 100]], [104, [98.5, 103.5, 100]], [150, [100, 100, 100]], [op, [100, 100, 100]]]) });
    })(),
  }),
  sway: (op = 260, amp = 9) => ({
    op,
    ks: (() => {
      const { p, a } = at256(128, 24);
      return transform({ p: still(p), a, r: keys([[0, 0], [op * 0.25, amp], [op * 0.75, -amp], [op, 0]]) });
    })(),
  }),
  ring: (op = 200, px = 128, py = 20, amp = 15) => ({
    op,
    ks: (() => {
      const { p, a } = at256(px, py);
      return transform({ p: still(p), a, r: keys([...damped(10, amp, 8, 11), [op, 0]]) });
    })(),
  }),
  needle: (op = 260) => ({
    op,
    ks: transform({ a: [128, 128], r: keys([...damped(10, -26, 6, 24), [op, 0]]) }),
  }),
  spin: (op = 480) => ({
    op,
    ks: transform({
      a: [128, 128],
      r: { a: 1, k: [{ t: 0, s: [0], i: { x: [1], y: [1] }, o: { x: [0], y: [0] } }, { t: op, s: [360] }] },
    }),
  }),
  turnOver: (op = 320) => ({
    op,
    ks: transform({ a: [128, 128], r: keys([[0, 0], [30, 0], [84, 180], [190, 180], [244, 360], [op, 360]]) }),
  }),
  call: (op = 200, px = 60, py = 200) => ({
    op,
    ks: (() => {
      const { p, a } = at256(px, py);
      return transform({
        p: still(p), a,
        r: keys([[0, 0], [22, -7], [44, 3], [66, -6], [88, 2], [112, 0], [op, 0]]),
        s: keys([[0, [100, 100, 100]], [22, [106, 106, 100]], [44, [99, 99, 100]], [66, [105, 105, 100]], [88, [99, 99, 100]], [112, [100, 100, 100]], [op, [100, 100, 100]]]),
      });
    })(),
  }),
  drift: (op = 300) => ({
    op,
    ks: transform({ a: [128, 128], p: posKeys([[0, C, C], [op * 0.25, C + 9, C - 3], [op * 0.75, C - 9, C - 3], [op, C, C]]) }),
  }),
};

const TWINKLE = [[60, 78, 17, 24], [266, 96, 13, 78], [250, 226, 10, 132]];
/** name → motion, plus optional light glint (start frame) and sparkles. */
const ICONS = {
  mosque: { m: MOTIONS.settle(), glint: 120, sparkles: TWINKLE },
  kaaba: { m: MOTIONS.hover(), glint: 90 },
  crescent: { m: MOTIONS.sway(280, 8), glint: 100, sparkles: [[84, 88, 17, 20], [120, 158, 12, 92], [62, 168, 10, 160]] },
  star: { m: MOTIONS.hover(), glint: 90 },
  sun: { m: MOTIONS.spin(720) },
  sunrise: { m: MOTIONS.hover(), glint: 90 },
  clock: { m: MOTIONS.settle(), glint: 110 },
  alarm: { m: MOTIONS.ring(200, 128, 236, 8) },
  hourglass: { m: MOTIONS.turnOver() },
  compass: { m: MOTIONS.needle(), glint: 170 },
  adhan: { m: MOTIONS.call(200, 70, 180) },
  megaphone: { m: MOTIONS.call(200, 60, 210) },
  "silence-phone": { m: MOTIONS.ring(220, 128, 128, 10) },
  tasbih: { m: MOTIONS.sway(300, 11) },
  "media-reel": { m: MOTIONS.hover(), glint: 90 },
  display: { m: MOTIONS.settle(), glint: 110 },
  desktop: { m: MOTIONS.settle(), glint: 110 },
  security: { m: MOTIONS.hover(), glint: 80 },
  key: { m: MOTIONS.ring(220, 170, 84, 12) },
  calendar: { m: MOTIONS.hover(), glint: 90 },
  bell: { m: MOTIONS.ring(200, 128, 16, 17) },
  users: { m: MOTIONS.settle() },
  settings: { m: MOTIONS.spin(600) },
  gallery: { m: MOTIONS.ring(240, 128, 10, 5), glint: 130 },
  broadcast: { m: MOTIONS.call(200, 128, 230) },
  chart: { m: MOTIONS.settle(), glint: 110 },
  quran: { m: MOTIONS.hover(), sparkles: TWINKLE },
  edit: { m: MOTIONS.ring(220, 128, 236, 5) },
  success: { m: MOTIONS.settle(), glint: 100 },
  globe: { m: MOTIONS.hover(300) },
  phone: { m: MOTIONS.ring(220, 128, 236, 6), glint: 130 },
  "weather-cloud": { m: MOTIONS.drift() },
  "weather-partly": { m: MOTIONS.drift() },
  "weather-rain": { m: MOTIONS.drift() },
  "weather-storm": { m: MOTIONS.drift() },
  "weather-snow": { m: MOTIONS.drift() },
};

mkdirSync(join(OUT, "brand"), { recursive: true });
const names = readdirSync(ART).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5));
const missing = names.filter((n) => !ICONS[n]).concat(Object.keys(ICONS).filter((n) => !names.includes(n)));
if (missing.length) throw new Error(`Art and motion are out of step: ${missing.join(", ")}`);

for (const name of names) {
  const { m, glint: glintAt, sparkles = [] } = ICONS[name];
  const { op, ks } = m;
  const weather = name.startsWith("weather-") || name === "sun" || name === "crescent";
  // First layer is drawn on top.
  const layers = [
    ...sparkles.map(([x, y, r, at]) => sparkle(op, x, y, r, at)),
    ...(glintAt === undefined ? [] : glint(op, ks, glintAt)),
    image(op, ks),
    ...(weather ? [] : contactShadow(op, m.lift)),
  ].map((l, i) => ({ ...l, ind: i + 1 }));
  const original = readFileSync(join(ART, `${name}.webp`));
  for (const [folder, art] of [[OUT, original], [join(OUT, "brand"), name === "kaaba" ? original : await inBrandColours(original)]]) {
    const file = {
      v: "5.9.0", fr: FPS, ip: 0, op, w: SIZE, h: SIZE, nm: name, ddd: 0,
      assets: [{ id: "art", w: 256, h: 256, u: "", p: `data:image/webp;base64,${art.toString("base64")}`, e: 1 }],
      layers,
    };
    writeFileSync(join(folder, `${name}.json`), JSON.stringify(file));
    writeFileSync(join(folder, `${name}.webp`), art);
  }
}
console.log(`Built ${names.length} icons`);
