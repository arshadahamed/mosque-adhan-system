"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { fmtTime, THEME_PALETTES } from "@/components/display/kiosk-theme";
import { EXAMPLE_PRAYERS } from "./example-day";

const palette = THEME_PALETTES.default;
const maghrib = EXAMPLE_PRAYERS[3];
const EARLIEST = 2;
const LATEST = 20;
const SPEED_MS = 170;

const iqamahAt = (wait: number) => fmtTime(`18:${20 + wait}`, false).hm.replace(/^0/, "");

/** Change an iqamah time, and watch the hall, the phones and the website follow. */
export function OneChange() {
  const [wait, setWait] = useState(5);
  const time = iqamahAt(wait);

  return (
    <div className="one-change">
      <div role="group" aria-labelledby="one-change-title" className="one-change-office">
        <p id="one-change-title" className="text-lg font-semibold text-foreground">
          Maghrib iqamah
        </p>
        <p className="mt-0.5 text-base text-muted-foreground">Try it: move it a minute.</p>
        <div className="mt-5 flex items-center justify-between gap-3">
          <button type="button" className="step-button" aria-label="One minute earlier" disabled={wait <= EARLIEST} onClick={() => setWait(wait - 1)}>
            <Minus className="h-5 w-5" />
          </button>
          <p aria-live="polite" className="whitespace-nowrap text-4xl font-semibold tabular-nums text-foreground">
            <Turning value={time} />
            <span className="ms-1.5 text-lg font-medium text-muted-foreground">PM</span>
          </p>
          <button type="button" className="step-button" aria-label="One minute later" disabled={wait >= LATEST} onClick={() => setWait(wait + 1)}>
            <Plus className="h-5 w-5" />
          </button>
        </div>
      </div>

      <ul className="one-change-places" aria-label="Where the new time appears">
        <Place order={0} name="The screen in the hall">
          <Follower time={time} order={0}>
            {(shown) => (
              <div className="rounded-lg p-3 ring-1 ring-muted-foreground/45" style={{ background: palette.bg, color: palette.textPrimary, border: "5px solid #17120c" }}>
                <p className="flex items-baseline justify-between text-base font-semibold">
                  Maghrib <span style={{ color: palette.gold }}>المغرب</span>
                </p>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt style={{ color: palette.textSecondary }}>Adhan</dt>
                    <dd className="text-2xl font-semibold tabular-nums">6:20</dd>
                  </div>
                  <div className="-my-1 rounded-md px-2 py-1" style={{ background: palette.gold, color: "#17130a" }}>
                    <dt>Iqamah</dt>
                    <dd className="text-2xl font-semibold tabular-nums"><Turning value={shown} /></dd>
                  </div>
                </dl>
              </div>
            )}
          </Follower>
        </Place>
        <Place order={1} name="Every phone">
          <Follower time={time} order={1}>
            {(shown) => (
              <div className="mx-auto w-36 rounded-[1.4rem] border-[5px] border-[#17120c] bg-card p-2.5 ring-1 ring-muted-foreground/45 text-foreground">
                <p className="mx-auto mb-2 h-1 w-9 rounded-full bg-muted-foreground/40" />
                {[EXAMPLE_PRAYERS[2], maghrib, EXAMPLE_PRAYERS[4]].map((p) => (
                  <p
                    key={p.key}
                    className={`flex justify-between rounded-md px-1.5 py-1 text-sm tabular-nums ${p === maghrib ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground"}`}
                  >
                    {p.label}
                    {p === maghrib ? <Turning value={shown} /> : <span>{fmtTime(p.iqamaTime, false).hm.replace(/^0/, "")}</span>}
                  </p>
                ))}
              </div>
            )}
          </Follower>
        </Place>
        <Place order={2} name="Your own website">
          <Follower time={time} order={2}>
            {(shown) => (
              <div className="overflow-hidden rounded-lg border border-muted-foreground/35 bg-card">
                <p className="flex gap-1 border-b border-border bg-muted px-2.5 py-2" aria-hidden="true">
                  {[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 rounded-full bg-muted-foreground/45" />)}
                </p>
                <div className="space-y-2 p-3">
                  <p className="h-2 w-3/4 rounded-full bg-muted-foreground/25" />
                  <p className="flex items-baseline justify-between rounded-md border border-primary/50 px-2 py-1.5 text-sm font-semibold text-foreground">
                    Maghrib iqamah <Turning value={shown} />
                  </p>
                  <p className="h-2 w-1/2 rounded-full bg-muted-foreground/25" />
                </div>
              </div>
            )}
          </Follower>
        </Place>
      </ul>
    </div>
  );
}

function Place({ order, name, children }: { order: number; name: string; children: ReactNode }) {
  return (
    <li className="rv one-change-place" style={{ "--i": order + 2 } as CSSProperties}>
      <div className="flex w-full flex-1 flex-col justify-center">{children}</div>
      <p className="mt-3 text-center text-base font-medium text-foreground">{name}</p>
    </li>
  );
}

/** Shows a new time a moment later than the place before it, and lights up when it arrives. */
function Follower({ time, order, children }: { time: string; order: number; children: (shown: string) => ReactNode }) {
  const [shown, setShown] = useState(time);
  useEffect(() => {
    const id = setTimeout(() => setShown(time), (order + 1) * SPEED_MS);
    return () => clearTimeout(id);
  }, [time, order]);
  return (
    <div className="relative">
      {children(shown)}
      <span key={shown} aria-hidden="true" className="one-change-ring" />
    </div>
  );
}

/** A time whose changed digits turn over. */
function Turning({ value }: { value: string }) {
  return (
    <span className="inline-flex overflow-hidden">
      <span className="sr-only">{value}</span>
      {[...value].map((digit, i) => (
        <span key={`${i}-${digit}`} aria-hidden="true" className="turning-digit">
          {digit}
        </span>
      ))}
    </span>
  );
}
