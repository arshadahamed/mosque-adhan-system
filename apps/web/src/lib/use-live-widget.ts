"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isTurnedAway, type Approval } from "./approval";
import { getZonedWallDate } from "./display-utils";
import { restartWhenFree, useKeepMedia, useScreenState, type ScreenWidget } from "./offline";
import {
  newerWidget,
  offlineNote,
  wallDateKey,
  widgetForDate,
  withCurrentNotices,
  type DatedWidget,
  type WidgetForDate,
} from "./schedule-utils";
import { useYearAhead } from "./year-ahead";

const API = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
const REQUEST_TIMEOUT_MS = 15_000;

const cacheKey = (mosqueId: string) => `mawaqit:kiosk-cache:${mosqueId}`;

function readCache<T>(mosqueId: string): T | null {
  try {
    const raw = window.localStorage.getItem(cacheKey(mosqueId));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCache(mosqueId: string, widget: DatedWidget) {
  try {
    window.localStorage.setItem(cacheKey(mosqueId), JSON.stringify(widget));
  } catch {
    // Some TV browsers block storage or run out of room. The screen still works online.
  }
}

/**
 * Data for a public screen. Keeps the newest copy on the device and picks today's times from it
 * by the mosque's date, so the screen stays right when the connection drops. Checks for changes
 * every `pollMs`; pass null when the screen runs its own timer. A `kiosk` also stores a year of
 * times and every picture and video it may show.
 */
export function useLiveWidget<T extends DatedWidget>(
  mosque: { id: string; timezone?: string; approval?: Approval },
  initial: T | null,
  epochSec: number,
  { pollMs = 60_000, kiosk = false }: { pollMs?: number | null; kiosk?: boolean } = {}
) {
  const [stored, setStored] = useState<T | null>(initial);
  const [offline, setOffline] = useState(false);
  const approval = (stored?.mosque ?? mosque).approval;
  const lastApproval = useRef(approval);
  const turnedAway = useRef(false);

  useEffect(() => {
    lastApproval.current = approval;
  }, [approval]);

  const refresh = useCallback(async (): Promise<T | null> => {
    try {
      const res = await fetch(`${API}/mosques/${mosque.id}/widget`, {
        // Always ask the server. A saved reply would hide new changes and a lost connection.
        cache: "no-cache",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (isTurnedAway(res.status, lastApproval.current)) {
        // The page explains it once the screen restarts, which waits for a prayer to end.
        if (!turnedAway.current) restartWhenFree();
        turnedAway.current = true;
        return null;
      }
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()).data as T;
      setStored(next);
      setOffline(false);
      writeCache(mosque.id, next);
      return next;
    } catch {
      setOffline(true);
      return null;
    }
  }, [mosque.id]);

  useEffect(() => {
    // The page itself may be an old saved copy, so check for something newer straight away.
    const start = setTimeout(() => {
      setStored((current) => newerWidget(current, readCache<T>(mosque.id)));
      void refresh();
    }, 0);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onOnline = () => void refresh();
    const onOffline = () => setOffline(true);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      clearTimeout(start);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [mosque.id, refresh]);

  useEffect(() => {
    if (pollMs === null) return;
    const id = setInterval(refresh, pollMs);
    return () => clearInterval(id);
  }, [pollMs, refresh]);

  const timezone = stored?.mosque.timezone ?? mosque.timezone;
  const now = epochSec > 0 ? getZonedWallDate(new Date(epochSec * 1000), timezone) : null;
  const dateKey = now ? wallDateKey(now) : null;
  const later = useYearAhead(mosque.id, kiosk ? dateKey : null);
  useKeepMedia(kiosk ? (stored as ScreenWidget | null) : null, offline);
  // Without internet a restart brings nothing new, and would lose a screen that could not be stored.
  useScreenState({ busy: kiosk && offline });

  const dated = useMemo<WidgetForDate<T> | null>(
    () => (stored && dateKey ? widgetForDate(stored, dateKey, later) : stored),
    [stored, dateKey, later]
  );
  // The server knows the time, so a clock that runs behind must not hide what it just sent.
  const generatedAt = Date.parse(stored?.generatedAt ?? "") || 0;
  const minute = epochSec > 0 ? Math.max(Math.floor(epochSec / 60) * 60_000, generatedAt) : 0;
  const widget = useMemo(
    () => (dated && minute ? withCurrentNotices(dated, minute) : dated),
    [dated, minute]
  );

  const note = offlineNote(offline, epochSec * 1000, generatedAt);


  return { widget, now, dateKey, timezone, offline, offlineNote: note, pending: approval === "pending", refresh };
}
