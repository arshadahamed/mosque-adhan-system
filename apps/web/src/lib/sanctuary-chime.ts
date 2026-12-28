"use client";

import { useSyncExternalStore } from "react";

/**
 * Synthesizes distinct, respectful Web Audio sanctuary chimes for Adhan & Iqamah transitions
 * without requiring external audio downloads or CDN access.
 */
export function playSanctuaryChime(preset = "Gentle Chime"): void {
  if (!preset || preset === "None (silent)") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const sequences: Record<
      string,
      { notes: number[]; wave: OscillatorType; step: number; decay: number }
    > = {
      Samover: {
        notes: [440, 554.37, 659.25],
        wave: "triangle",
        step: 0.24,
        decay: 1.35,
      },
      Takbir: {
        notes: [392.0, 523.25, 659.25, 783.99],
        wave: "sine",
        step: 0.19,
        decay: 1.25,
      },
      "Gentle Chime": {
        notes: [523.25, 659.25, 783.99],
        wave: "sine",
        step: 0.22,
        decay: 1.15,
      },
    };

    const cfg = sequences[preset] ?? sequences["Gentle Chime"];
    cfg.notes.forEach((freq, idx) => {
      const start = ctx.currentTime + idx * cfg.step;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = cfg.wave;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + cfg.decay);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + cfg.decay + 0.08);
    });
  } catch {
    // Browser autoplay policy blocked un-interacted audio
  }
}

// ── Reactive Saved / Pinned Mosques Store (SSR-safe useSyncExternalStore) ───────

const FAV_KEY = "mawaqit:saved-mosques";
const listeners = new Set<() => void>();
let cachedRaw = "";
let cachedIds: string[] = [];
const EMPTY_IDS: string[] = [];

function notifyFavListeners() {
  for (const fn of listeners) fn();
}

function subscribeFavorites(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === FAV_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function getClientFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(FAV_KEY) ?? "[]";
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      const parsed = JSON.parse(raw);
      cachedIds = Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [];
    }
    return cachedIds;
  } catch {
    return EMPTY_IDS;
  }
}

function getServerFavorites(): string[] {
  return EMPTY_IDS;
}

export function useSavedMosques() {
  const savedIds = useSyncExternalStore(
    subscribeFavorites,
    getClientFavorites,
    getServerFavorites
  );

  const toggleSaved = (slugOrId: string) => {
    try {
      const current = getClientFavorites();
      const next = current.includes(slugOrId)
        ? current.filter((x) => x !== slugOrId)
        : [...current, slugOrId];
      window.localStorage.setItem(FAV_KEY, JSON.stringify(next));
      notifyFavListeners();
    } catch {
      // storage disabled
    }
  };

  return {
    savedIds,
    isSaved: (slugOrId: string) => savedIds.includes(slugOrId),
    toggleSaved,
  };
}
