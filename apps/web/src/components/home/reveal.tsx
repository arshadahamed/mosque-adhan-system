"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Lets its parts arrive one after the other when it scrolls into view. Parts are marked with the
 * class `rv` (or `rv-line` for a line that is drawn) and take their turn from `--i`. Without
 * JavaScript, and for whatever is on screen from the start, everything is simply there.
 */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || el.getBoundingClientRect().top < window.innerHeight) return;
    el.dataset.reveal = "wait";
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.dataset.reveal = "seen";
        watch.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px" }
    );
    watch.observe(el);
    return () => {
      watch.disconnect();
      delete el.dataset.reveal;
    };
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
