"use client";

import { useDeferredValue, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { ARCH, ARCH_INNER } from "@/components/display/kiosk-primitives";
import { fmtTime } from "@/components/display/kiosk-theme";
import { DAY_END, DAY_START, inDay, introStart, partOfDay, sunAt } from "@/lib/sun-day";
import { cn } from "@/lib/utils";
import { DISTANCE } from "./courtyard-mesh";
import type { CourtyardScene, Viewpoint } from "./courtyard-scene";
import { EXAMPLE_PRAYERS } from "./example-day";
import { HallScreen } from "./hall-screen";

const EYE_LEVEL = 4;
const SCREEN_DEPTH = 0.4; // how far the screen hangs in front of the portal's opening

const minuteOf = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};
const minuteNow = () => {
  const now = new Date();
  return inDay(now.getHours() * 60 + now.getMinutes());
};
const clockAt = (minute: number) => {
  const { hm, ampm } = fmtTime(`${Math.floor(minute / 60) % 24}:${Math.floor(minute % 60)}`, false);
  return `${hm.replace(/^0/, "")} ${ampm}`;
};
const onSlider = (minute: number) => (minute - DAY_START) / (DAY_END - DAY_START);
const lessMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The homepage's opening: a courtyard in the light of any minute of the day. The visitor moves the
 * sun, and the prayer screen in the portal shows that time.
 */
export function DayHero({ children }: { children: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const moves = useRef<{ to: (minute: number, ms: number) => void; look: (view: Viewpoint) => void } | null>(null);
  const [minute, setMinute] = useState<number | null>(null);
  const [live, setLive] = useState(true);
  const [arrived, setArrived] = useState(false);
  const [scene, setScene] = useState<"loading" | "on" | "off">("loading");
  const drag = useRef<{ x: number; minute: number } | null>(null);

  // The picture lives outside React: it is drawn only while something moves.
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    let courtyard: CourtyardScene | null = null;
    let request = 0;
    let gone = false;
    let shown = minuteNow();
    let trip: { from: number; to: number; start: number; ms: number } | null = null;
    const view: Viewpoint = [0, EYE_LEVEL];
    let aim: Viewpoint = [0, EYE_LEVEL];
    const sharp = Math.min(window.devicePixelRatio || 1, 2);
    let moving = sharp;
    let before = 0;
    let slow = 0;

    const draw = (time: number) => {
      request = 0;
      // A weak device gets a coarser picture while it moves instead of a stuttering one
      const gap = time - before;
      before = time;
      if (gap < 500) slow = Math.max(0, slow + (gap > 30 ? 1 : -1));
      if (slow > 8 && moving > 0.75) {
        moving = Math.max(0.75, moving * 0.7);
        slow = 0;
      }
      if (trip) {
        const t = Math.min(1, Math.max(0, (time - trip.start) / trip.ms));
        shown = trip.from + (trip.to - trip.from) * (1 - Math.pow(1 - t, 3));
        if (t === 1) trip = null;
      }
      const far = Math.abs(aim[0] - view[0]) + Math.abs(aim[1] - view[1]) > 0.01;
      if (far) aim.forEach((v, i) => (view[i] += (v - view[i]) * 0.09));
      setMinute(Math.round(shown));
      setArrived(!trip);

      if (courtyard) {
        const box = canvas.getBoundingClientRect();
        const spot = stage.getBoundingClientRect();
        const scale = Math.min(spot.height / 27.4, spot.width / 13);
        courtyard.render(
          shown,
          {
            width: box.width,
            height: box.height,
            centreX: spot.left - box.left + spot.width / 2,
            groundY: spot.bottom - box.top - scale * 2.6,
            scale,
          },
          view,
          trip || far ? moving : sharp
        );
        // The screen hangs a little in front of the wall, so it moves with the viewpoint too
        const nearer = DISTANCE / (DISTANCE - SCREEN_DEPTH) - 1;
        if (screenRef.current) screenRef.current.style.translate = `${-view[0] * nearer * scale}px ${(view[1] - EYE_LEVEL) * nearer * scale}px`;
      }
      if (trip || far) ask();
    };
    const ask = () => {
      if (!request) request = requestAnimationFrame(draw);
    };

    moves.current = {
      to: (to, ms) => {
        if (ms === 0 || lessMotion()) {
          trip = null;
          shown = to;
        } else trip = { from: shown, to, start: performance.now(), ms };
        ask();
      },
      look: (next) => {
        if (lessMotion()) return;
        aim = next;
        ask();
      },
    };

    const start = async () => {
      try {
        const { CourtyardScene } = await import("./courtyard-scene");
        if (gone) return;
        const opened = await CourtyardScene.open(canvas);
        if (gone) return;
        courtyard = opened;
        setScene("on");
      } catch {
        if (!gone) setScene("off"); // An old browser or no graphics: the plain arch stays
      }
    };
    void start().then(() => {
      if (gone) return;
      if (!lessMotion() && courtyard) shown = introStart(shown);
      moves.current?.to(minuteNow(), 3200);
    });

    const resize = new ResizeObserver(ask);
    resize.observe(canvas);
    const lost = (e: Event) => {
      e.preventDefault();
      courtyard = null;
      setScene("off");
    };
    const back = () => void start().then(ask);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", back);
    return () => {
      gone = true;
      cancelAnimationFrame(request);
      resize.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", back);
    };
  }, []);

  useEffect(() => {
    if (!live) return;
    let last = minuteNow();
    const id = setInterval(() => {
      const next = minuteNow();
      if (next === last) return;
      last = next;
      moves.current?.to(next, 0);
    }, 1000);
    return () => clearInterval(id);
  }, [live]);

  const goTo = (to: number, ms = 0) => {
    const target = Math.min(DAY_END, Math.max(DAY_START, to));
    setLive(false);
    if (ms === 0) setMinute(Math.round(target)); // At once, or the slider would jump back
    moves.current?.to(target, ms);
  };

  const look = (e: PointerEvent) => {
    if (drag.current && stageRef.current) {
      goTo(drag.current.minute + ((e.clientX - drag.current.x) / stageRef.current.clientWidth) * 780);
    } else if (e.pointerType === "mouse") {
      const box = e.currentTarget.getBoundingClientRect();
      const x = (e.clientX - box.left) / box.width - 0.5;
      const y = (e.clientY - box.top) / box.height - 0.5;
      moves.current?.look([x * 9, EYE_LEVEL - y * 3.5]);
    }
  };

  const part = minute === null ? null : partOfDay(minute);
  const onScreen = useDeferredValue(minute);
  const dark = minute === null || sunAt(minute).up < 0;

  return (
    <section
      className="day-hero emerald-panel relative isolate overflow-hidden text-foreground"
      data-scene={scene}
      onPointerMove={look}
      onPointerLeave={() => moves.current?.look([0, EYE_LEVEL])}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="day-hero-canvas" />
      <div aria-hidden="true" className="day-hero-shade" />

      <div className="day-hero-grid mx-auto w-full max-w-6xl px-5 sm:px-8">
        <div className="day-hero-text">{children}</div>

        <div
          ref={stageRef}
          className="day-hero-stage"
          onPointerDown={(e) => {
            if (minute === null || e.button !== 0) return;
            drag.current = { x: e.clientX, minute };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="day-hero-arch">
            <path d={ARCH} />
            <path d={ARCH_INNER} />
          </svg>
          <div ref={screenRef} className="day-hero-screen">
            <HallScreen at={onScreen === null || (live && arrived) ? undefined : onScreen} />
          </div>
        </div>

        <div className="day-hero-controls">
          <p className="min-h-6 text-[0.9375rem] sm:text-base" style={{ opacity: part ? 1 : 0 }}>
            <span className="font-semibold tabular-nums text-primary">{minute === null ? "12:00 PM" : clockAt(minute)}</span>{" "}
            <span className="font-semibold">{part?.label ?? "Night"}.</span> <span className="text-[#d5e0da]">{part?.text}</span>
          </p>
          <label className="day-slider" data-night={dark || undefined} style={{ "--at": minute === null ? 0.5 : onSlider(minute) } as CSSProperties}>
            <span className="sr-only">Move the sun: time of day</span>
            <input
              type="range"
              min={DAY_START}
              max={DAY_END}
              step={5}
              value={minute ?? 720}
              aria-valuetext={minute === null ? undefined : `${clockAt(minute)}, ${part?.label}`}
              onChange={(e) => goTo(Number(e.target.value))}
            />
          </label>
          <ul className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {EXAMPLE_PRAYERS.map((p) => (
              <li key={p.key}>
                <button
                  type="button"
                  aria-pressed={part?.key === p.key}
                  aria-label={`Show ${p.label}, ${clockAt(minuteOf(p.adhan))}`}
                  onClick={() => goTo(minuteOf(p.adhan), 1100)}
                  className="day-prayer"
                >
                  <span className="font-semibold">{p.label}</span>
                  <span className="tabular-nums">{clockAt(minuteOf(p.adhan)).replace(/ .*/, "")}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex min-h-11 items-center justify-between gap-3">
            <p className="text-sm text-[#c9d7d0]">Move the sun. Example prayer times.</p>
            <button
              type="button"
              onClick={() => {
                setLive(true);
                moves.current?.to(minuteNow(), 900);
              }}
              className={cn("day-hero-now", live && "invisible")}
            >
              Back to now
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
