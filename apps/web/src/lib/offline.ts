import { useEffect } from "react";
import { ADHAN_SCENES } from "./adhan-scene";
import { RAMADAN_PICTURES } from "./ramadan-scene";
import { parseYouTubeEmbedUrl, resolveSafeMediaUrl } from "./display-utils";
import { keepVideos } from "./keep-videos";
import { LOTTIE_ICON_NAMES } from "./lottie-icons";

/**
 * Keeps a screen stored on the device and up to date. The storing itself is in public/sw.js, and
 * for videos in keep-videos.ts.
 */

// ── Pictures and videos ────────────────────────────────────────────────────────

interface NoticeFiles {
  type?: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
}

export interface ScreenWidget {
  mosque: { logoUrl?: string | null; config?: { display?: { bgImageUrl?: string | null } } | null };
  announcements?: NoticeFiles[];
  laterAnnouncements?: NoticeFiles[];
}

export interface ScreenMedia {
  pictures: string[];
  videos: string[];
}

const RETRY_MEDIA_EVERY_MS = 60 * 60_000;

/** Everything a screen may show from the internet. YouTube videos cannot be stored. */
export function screenMedia(widget: ScreenWidget): ScreenMedia {
  const notices = [...(widget.announcements ?? []), ...(widget.laterAnnouncements ?? [])];
  const list = (urls: (string | null | undefined)[]) => [...new Set(urls.map(resolveSafeMediaUrl).filter(Boolean))];
  return {
    pictures: [
      ...ADHAN_SCENES.map((scene) => scene.still),
      ...Object.values(RAMADAN_PICTURES),
      ...list([
        widget.mosque.logoUrl,
        widget.mosque.config?.display?.bgImageUrl,
        ...notices.map((n) => n.imageUrl),
      ]),
    ],
    videos: [
      ...ADHAN_SCENES.map((scene) => scene.film),
      ...list(notices.map((n) => n.videoUrl)).filter((url) => !parseYouTubeEmbedUrl(url)),
    ],
  };
}

/** Undefined where a page cannot be stored: old browsers, and addresses without https. */
function workers(): ServiceWorkerContainer | undefined {
  try {
    return navigator.serviceWorker;
  } catch {
    return undefined; // A frame may forbid storage, and then even reading this fails.
  }
}

function tellWorker(message: Record<string, unknown>) {
  // Without a registered worker (during development, for example) `ready` never settles.
  void workers()?.ready.then(({ active }) => active?.postMessage(message));
}

/** Stores what a screen may show, and tries again every hour and after each reconnect. */
export function useKeepMedia(widget: ScreenWidget | null, offline: boolean) {
  const media = widget ? JSON.stringify(screenMedia(widget)) : null;
  useEffect(() => {
    if (!media || offline) return;
    const { pictures, videos } = JSON.parse(media) as ScreenMedia;
    const keep = async () => {
      tellWorker({ type: "pictures", pictures });
      // The worker plays the stored videos, so without one there is no use in storing them.
      if (await workers()?.ready) await keepVideos(videos, () => tellWorker({ type: "videos" }));
    };
    void keep();
    const timer = setInterval(keep, RETRY_MEDIA_EVERY_MS);
    return () => clearInterval(timer);
  }, [media, offline]);
}

// ── Restarting for an update, without interrupting anyone ──────────────────────

interface ScreenState {
  /** Adhan, iqamah, prayer, a message sent to the screens, or no internet. */
  busy: boolean;
  /** Sound or full screen was switched on by hand, and a restart would switch it off. */
  keepOpen: boolean;
  online: boolean;
}

export function createRestarter({
  state,
  restart,
  tried,
}: {
  state: () => ScreenState;
  restart: () => void;
  /** Versions this screen has already restarted for. */
  tried: { has(id: string): boolean; add(id: string): void };
}) {
  let asked = false;
  let update: string | null = null;

  return {
    /** Someone pressed "Restart screens". */
    askedFor() {
      asked = true;
    },
    /** `newest` is the code of the page now on the server, `running` the code on this screen. */
    newestCode(newest: string[], running: string[]) {
      const id = newest.join(",");
      update = newest.some((file) => !running.includes(file)) && !tried.has(id) ? id : null;
    },
    /** Restarts if there is a reason to and this is a good moment. */
    check() {
      const now = state();
      if (now.busy || !now.online) return;
      if (!asked && (update === null || now.keepOpen)) return;
      if (update !== null) tried.add(update);
      asked = false;
      update = null;
      restart();
    },
  };
}

const TRIED_KEY = "mawaqit:updates-tried";
/** After this long a version may be tried again, for example when an update was taken back. */
const TRY_AGAIN_MS = 6 * 60 * 60_000;

const readTried = () =>
  JSON.parse(window.sessionStorage.getItem(TRIED_KEY) ?? "{}") as Record<string, number>;

/** One entry for each layout on screen; the Eid layout can open inside the main one. */
const screens = new Set<{ busy: boolean; soundOn: boolean }>();

const restarter = createRestarter({
  state: () => ({
    busy: [...screens].some((s) => s.busy),
    keepOpen: [...screens].some((s) => s.soundOn) || Boolean(document.fullscreenElement),
    online: navigator.onLine,
  }),
  restart: () => window.location.reload(),
  tried: {
    has(id) {
      try {
        return Date.now() - (readTried()[id] ?? 0) < TRY_AGAIN_MS;
      } catch {
        return true; // Without storage a loop could not be prevented, so do not restart.
      }
    },
    add(id) {
      window.sessionStorage.setItem(TRIED_KEY, JSON.stringify({ ...readTried(), [id]: Date.now() }));
    },
  },
});

/** For "Restart screens" in the admin panel. */
export function restartWhenFree() {
  restarter.askedFor();
  restarter.check();
  // Keep trying until it restarts, also on a screen that is not stored and never looks for updates.
  setInterval(restarter.check, CHECK_EVERY_MS);
}

/** Tells the updater when a restart would interrupt something. */
export function useScreenState({ busy, soundOn = false }: { busy: boolean; soundOn?: boolean }) {
  useEffect(() => {
    const screen = { busy, soundOn };
    screens.add(screen);
    return () => {
      screens.delete(screen);
    };
  }, [busy, soundOn]);
}

/** An announcement started from the admin panel may still be playing. The longest take minutes. */
export const recentlyForced = (forced: { startedAtEpoch: number } | null, epochSec: number) =>
  forced !== null && epochSec - forced.startedAtEpoch < 5 * 60;

// ── Storing the screen and noticing new versions ───────────────────────────────

const FIRST_SYNC_MS = 5_000;
const SYNC_EVERY_MS = 60 * 60_000;
/** Storing a screen takes about a hundred files, and on a weak connection some may not arrive. */
const RETRY_AFTER_MS = 5 * 60_000;
const CHECK_EVERY_MS = 10_000;

/** The other layouts of the same mosque, which a remote control can switch to. */
const LAYOUTS = ["", "/classic", "/portrait", "/eid"];

const pathOf = (url: string) => new URL(url, window.location.href).pathname;

const runningCode = () => [
  ...[...document.scripts].flatMap((s) => (s.src ? [pathOf(s.src)] : [])),
  ...[...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((l) => pathOf(l.href)),
];

/** Icons for every prayer phase and kind of weather, since they may first appear offline. */
const ICON_FILES = LOTTIE_ICON_NAMES.flatMap((name) => [`/lottie/${name}.json`, `/lottie/${name}.webp`]);

/**
 * Previews in the admin panel, which should not fill the computer of the person who looks at them.
 * Signage software may also show a screen inside its own page. That page is on another site, so
 * `frameElement` is null and the screen is stored as usual.
 */
const isPreview = () =>
  Boolean(window.frameElement) || new URLSearchParams(window.location.search).has("simulate");

/**
 * Stores a page on the device, then checks every hour and after each reconnect for a new version.
 * A `kiosk` also stores its other layouts and all icons, and restarts itself for a new version.
 * Returns a function that stops it.
 */
export function startOfflineSupport({ page, kiosk }: { page: string; kiosk: boolean }) {
  const container = workers();
  if (!container || isPreview()) return;
  const mosquePage = page.match(/^\/mosques\/[^/]+/)?.[0] ?? page;
  const layouts = kiosk ? LAYOUTS.map((layout) => mosquePage + layout).filter((p) => p !== page) : [];

  let timer: ReturnType<typeof setTimeout>;
  const syncIn = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(sync, ms);
  };

  const sync = async () => {
    syncIn(RETRY_AFTER_MS); // until the worker answers that everything is stored
    if (!navigator.onLine) return;
    try {
      await container.register("/sw.js", { scope: "/mosques/", updateViaCache: "none" });
    } catch {
      return; // Not available on this browser or connection. The screen still works online.
    }
    const loaded = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((url) => url.startsWith(window.location.origin));
    tellWorker({
      type: "sync",
      pages: [page, ...layouts],
      icons: kiosk ? ICON_FILES : loaded.map(pathOf).filter((path) => path.startsWith("/lottie/")),
      loaded: [...loaded, ...runningCode()],
    });
  };
  const onMessage = ({ data }: MessageEvent) => {
    if (data?.type !== "synced" || data.page !== page) return;
    restarter.newestCode(data.code, runningCode());
    if (data.complete) syncIn(SYNC_EVERY_MS);
  };

  const start = () => {
    // Ask the browser not to clear this site when space runs low. Some show a question, which
    // nobody may answer on a mosque screen, so do not wait for it. Phones are not asked at all.
    if (kiosk) navigator.storage?.persist?.().catch(() => undefined);
    void sync();
  };

  // Let the screen finish loading first.
  timer = setTimeout(start, FIRST_SYNC_MS);
  const check = kiosk ? setInterval(restarter.check, CHECK_EVERY_MS) : undefined;
  window.addEventListener("online", sync);
  container.addEventListener("message", onMessage);
  return () => {
    clearTimeout(timer);
    clearInterval(check);
    window.removeEventListener("online", sync);
    container.removeEventListener("message", onMessage);
  };
}
