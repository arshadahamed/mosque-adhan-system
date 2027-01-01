"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { nextMessage, tickerGlide, tickerStay, type TickerItem } from "@/lib/ticker";

const useSafeLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const GLIDE_CURVE = "cubic-bezier(0.65, 0, 0.35, 1)";

const measure = (el: HTMLElement): TickerItem => ({
  width: el.offsetWidth,
  rtl: getComputedStyle(el).direction === "rtl",
  letters: el.textContent?.length ?? 0,
});

const place = (x: number) => `translate3d(${x}px, 0, 0)`;

/**
 * Messages glide in one after the other, stand still to be read, and glide on. One that is too
 * long passes by until its end was in sight. New messages join at the next change, so nothing
 * on the screen is ever interrupted.
 */
export function MessageTicker({ messages }: { messages: string[] }) {
  const area = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const latest = useRef(messages);
  /** `next` is there only while the messages move. */
  const [{ turn, text, next }, setShown] = useState<{ turn: number; text: string; next: string | null }>(() => ({
    turn: 0,
    text: messages[0] ?? "",
    next: null,
  }));
  const [layout, setLayout] = useState(0);

  useEffect(() => {
    latest.current = messages;
  });

  // What stood there while the page was loading need not be read to its end.
  if (turn === 0 && next === null && messages.length > 0 && !messages.includes(text)) {
    setShown({ turn, text: messages[0], next });
  }

  useSafeLayoutEffect(() => {
    const frame = area.current;
    const row = track.current;
    const items = row ? ([...row.children] as HTMLElement[]) : [];
    if (!frame || !row || !items[0]) return;

    const edge = parseFloat(getComputedStyle(frame).paddingLeft) || 0;
    const room = frame.clientWidth - 2 * edge;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const now = measure(items[0]);
    const moves: Animation[] = [];
    let ms: number;

    if (items[1]) {
      const glide = tickerGlide(now, measure(items[1]), room, 3 * edge);
      ms = still ? 0 : glide.ms;
      items[1].style.left = `${glide.nextAt}px`;
      row.style.transform = place(glide.to);
      if (!still) {
        const timing = { duration: ms, easing: GLIDE_CURVE };
        moves.push(row.animate([{ transform: place(glide.from) }, { transform: place(glide.to) }], timing));
        for (const star of row.querySelectorAll("svg")) {
          moves.push(star.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(-360deg)" }], timing));
        }
      }
    } else {
      const stay = tickerStay(now, room);
      ms = stay.ms;
      items[0].style.left = "0px";
      row.style.transform = place(stay.to);
      if (stay.from !== stay.to) {
        const [a, b] = [stay.wait / ms, 1 - stay.wait / ms];
        // Without movement, the message turns like a page.
        const easing = still ? `steps(${Math.ceil(Math.abs(stay.to - stay.from) / (room * 0.8))}, end)` : "linear";
        moves.push(
          row.animate(
            [
              { transform: place(stay.from), offset: 0 },
              { transform: place(stay.from), offset: a, easing },
              { transform: place(stay.to), offset: b },
              { transform: place(stay.to), offset: 1 },
            ],
            { duration: ms }
          )
        );
      }
    }

    const timer = setTimeout(
      () =>
        setShown((s) =>
          s.next === null
            ? { ...s, next: nextMessage(latest.current, s.text) }
            : { turn: s.turn + 1, text: s.next, next: null }
        ),
      ms
    );

    // Another window size, or letters that arrived late.
    const size = () => `${frame.clientWidth} ${items[0].offsetWidth}`;
    const before = size();
    const watch = new ResizeObserver(() => size() !== before && setLayout((n) => n + 1));
    watch.observe(frame);
    watch.observe(items[0]);

    return () => {
      clearTimeout(timer);
      watch.disconnect();
      moves.forEach((m) => m.cancel());
    };
  }, [turn, text, next, layout]);

  return (
    <div ref={area} className="message-ticker">
      <div ref={track} className="message-ticker-track">
        <TickerMessage key={turn} text={text} />
        {next !== null && <TickerMessage key={turn + 1} text={next} coming />}
      </div>
    </div>
  );
}

function TickerMessage({ text, coming = false }: { text: string; coming?: boolean }) {
  return (
    <p dir="auto" aria-hidden={coming || undefined}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 0c1.2 7 5 10.8 12 12-7 1.2-10.8 5-12 12-1.2-7-5-10.8-12-12 7-1.2 10.8-5 12-12z" fill="currentColor" />
      </svg>
      {text}
    </p>
  );
}
