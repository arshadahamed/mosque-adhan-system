/** One message of the ticker, as measured on the screen. */
export interface TickerItem {
  width: number;
  /** Read from right to left. */
  rtl: boolean;
  letters: number;
}

/** From one message to the next. */
export const GLIDE_MS = 2200;

/** People read from the back of the hall, so slower than from a phone. */
const LETTERS_PER_SEC = 12;
/** Moving letters are harder to read. */
const PASSING_LETTERS_PER_SEC = 8;
/** At the first and the last letters of a message that is too long to stand still. */
const END_WAIT_MS = 2500;

/** The message after `now`, from the messages as they are at this moment. */
export function nextMessage(messages: string[], now: string): string {
  const list = [...new Set(messages)];
  return list[(list.indexOf(now) + 1) % list.length] ?? now;
}

/**
 * Where a message stands while people read it, measured from the left of the area.
 * One that is too long begins with its first letters in sight and ends with its last.
 */
export function tickerStay({ width, rtl, letters }: TickerItem, area: number) {
  const over = width - area;
  if (over <= 0) {
    return { from: -over / 2, to: -over / 2, wait: 0, ms: 5000 + (letters / LETTERS_PER_SEC) * 1000 };
  }
  const passing = ((letters * (over / width)) / PASSING_LETTERS_PER_SEC) * 1000;
  return {
    from: rtl ? -over : 0,
    to: rtl ? 0 : -over,
    wait: END_WAIT_MS,
    ms: 2 * END_WAIT_MS + passing,
  };
}

/** Both messages move left together. The next one waits `nextAt` behind the start of the current one. */
export function tickerGlide(now: TickerItem, next: TickerItem, area: number, gap: number) {
  const from = tickerStay(now, area).to;
  const stand = tickerStay(next, area).from;
  // Out of sight on the right before the glide, and the current one out of sight on the left after it.
  const nextAt = Math.max(area - from, now.width + Math.max(0, stand)) + gap;
  const to = stand - nextAt;
  // A message that leaves over its whole length must not rush past.
  const ms = GLIDE_MS * Math.max(1, Math.sqrt((from - to) / (2 * area)));
  return { from, to, nextAt, ms };
}
