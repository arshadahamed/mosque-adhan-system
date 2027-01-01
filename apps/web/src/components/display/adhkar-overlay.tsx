"use client";

import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { adhkarAfter, adhkarAt, type Dhikr } from "@/lib/adhkar";
import type { AdhkarMoment } from "@/lib/display-utils";
import { cn } from "@/lib/utils";
import { GOLD, Screen, UrgentBar, type MomentProps } from "./kiosk-notice";
import { TimeText } from "./kiosk-primitives";
import { u, ut, type PrayerEntry } from "./kiosk-theme";

type AdhkarPrayer = Pick<PrayerEntry, "key" | "label" | "arabic">;

/**
 * The adhkar after a prayer, one at a time and as large as the screen allows. A string of prayer
 * beads along the bottom shows how far they are.
 */
export function AdhkarOverlay({
  prayer,
  moment,
  is24h,
  alert,
  simulated,
}: MomentProps & { prayer: AdhkarPrayer; moment: AdhkarMoment }) {
  const list = adhkarAfter(prayer.key);
  const { index, passed } = adhkarAt(list, moment.elapsed, moment.total);
  return (
    <Screen style={{ padding: 0 }} simulated={simulated && "Adhkar after prayer"}>
      <div dir="ltr" className="adhkar-scene">
        <header className="adhkar-head">
          <TimeText time={moment.clock} is24h={is24h} className="font-semibold" style={{ fontSize: u(4.8) }} />
          <h1 className="adhkar-title">
            <span style={{ fontSize: ut(2.9), color: "rgba(247,243,234,0.82)" }}>Adhkar after {prayer.label}</span>
            <span lang="ar" className="font-arabic font-bold" style={{ fontSize: u(4), lineHeight: 1.4, color: GOLD }}>
              الأذكار بعد صلاة {prayer.arabic}
            </span>
          </h1>
        </header>
        <Words key={list[index].id} dhikr={list[index]} meaning={moment.meaning} />
        <Beads count={list.length} at={index + passed} />
      </div>
      {alert && (
        <UrgentBar className="relative self-stretch" style={{ fontSize: ut(alert.length > 120 ? 2.3 : 3) }}>
          {alert}
        </UrgentBar>
      )}
    </Screen>
  );
}

const PREVIEW_SECS = 150;

/** For the admin panel: all of them in a short time, from the first one on. */
export function AdhkarPreview({ now, ...props }: Omit<Parameters<typeof AdhkarOverlay>[0], "moment"> & {
  now: number;
  clock: string;
  meaning: boolean;
}) {
  const [since] = useState(now);
  const { clock, meaning, ...rest } = props;
  const elapsed = (now - since) % PREVIEW_SECS;
  return <AdhkarOverlay moment={{ elapsed, total: PREVIEW_SECS, clock, meaning }} simulated {...rest} />;
}

function Words({ dhikr, meaning }: { dhikr: Dhikr; meaning: boolean }) {
  const room = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const arabic = useRef<HTMLParagraphElement>(null);

  // The largest size at which everything fits. Measured, because Arabic letters join and
  // so no rule about their number says how wide they are.
  useLayoutEffect(() => {
    const [box, all, text] = [room.current!, words.current!, arabic.current!];
    const fit = () => {
      const { clientWidth, clientHeight } = box;
      let [fits, tooLarge] = [8, Math.min(clientWidth * 0.17, clientHeight * 0.36)];
      while (tooLarge - fits > 0.5) {
        const size = (fits + tooLarge) / 2;
        text.style.fontSize = `${size}px`;
        if (all.offsetHeight <= clientHeight && text.scrollWidth <= clientWidth) fits = size;
        else tooLarge = size;
      }
      text.style.fontSize = `${fits}px`;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(box);
    let here = true;
    document.fonts?.ready.then(() => here && fit());
    return () => {
      here = false;
      watch.disconnect();
    };
  }, [dhikr, meaning]);

  const note = dhikr.meaning ?? dhikr.verses!;
  return (
    <div ref={room} className="adhkar-room">
      <div ref={words} className="adhkar-words">
        <p ref={arabic} lang="ar" dir="rtl" className="font-arabic adhkar-arabic">
          {dhikr.parts.map((part) => (
            <Fragment key={part.text}>
              <span className={cn(!part.verse && "block")}>
                <Together text={part.text}>
                  {part.times && <Count times={part.times} />}
                  {part.verse && <Verse number={part.verse} />}
                </Together>
              </span>{" "}
            </Fragment>
          ))}
        </p>
        {meaning && (
          <p className="adhkar-meaning" style={{ fontSize: ut(note.length > 200 ? 1.85 : 2.3) }}>
            {note} <span style={{ color: GOLD }}>({dhikr.source})</span>
          </p>
        )}
      </div>
    </div>
  );
}

/** The pause marks of the Qur'an stay on the line of the word before them, and so does what follows the text. */
function Together({ text, children }: { text: string; children: ReactNode }) {
  const words = text.replace(/ (?=[\u06D6-\u06DC])/g, "\u00A0");
  const last = words.lastIndexOf(" ") + 1;
  return (
    <>
      {words.slice(0, last)}
      <span className="whitespace-nowrap">
        {words.slice(last)}
        {children}
      </span>
    </>
  );
}

/** How often it is read, on a bead of its own. */
function Count({ times }: { times: number }) {
  return (
    <span dir="ltr" className="adhkar-count">
      {times}×
    </span>
  );
}

const Verse = ({ number }: { number: number }) => (
  <span className="adhkar-verse">{number.toLocaleString("ar-EG", { useGrouping: false })}</span>
);

// ── The string of beads ───────────────────────────────────────────────────────

/** Small beads from one large bead to the next. */
const BETWEEN = 5;
const HALF = 47;
/** It hangs a little lower in the middle. */
const sag = (x: number) => 1.6 + 2.6 * (1 - (x / HALF) ** 2);

/** One large bead for each dhikr, from right to left as the text is read. */
function Beads({ count, at }: { count: number; at: number }) {
  const steps = count * BETWEEN;
  const beads = Array.from({ length: steps + 1 }, (_, i) => {
    const x = HALF - (i / steps) * 2 * HALF;
    return { x, y: sag(x), large: i % BETWEEN === 0 && i < steps, place: i / BETWEEN };
  });
  return (
    <svg className="adhkar-beads" viewBox="-50 0 100 6.4" aria-hidden="true">
      <path d={`M${-HALF} ${sag(HALF)}Q0 ${sag(0) * 2 - sag(HALF)} ${HALF} ${sag(HALF)}`} className="adhkar-thread" />
      {beads.map(({ x, y, large, place }) => (
        <circle
          key={place}
          cx={x.toFixed(2)}
          cy={y.toFixed(2)}
          r={large ? 1.15 : 0.5}
          className={cn(
            "adhkar-bead",
            place <= at && "adhkar-bead-read",
            large && place === Math.min(Math.floor(at), count - 1) && "adhkar-bead-now"
          )}
        />
      ))}
    </svg>
  );
}
