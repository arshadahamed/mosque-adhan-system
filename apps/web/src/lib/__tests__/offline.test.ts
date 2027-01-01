import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADHAN_SCENES } from "../adhan-scene";
import { createRestarter, restartWhenFree, screenMedia, startOfflineSupport } from "../offline";
import { RAMADAN_PICTURES } from "../ramadan-scene";

describe("screenMedia", () => {
  it("lists every picture and video a screen can show", () => {
    const widget = {
      mosque: { logoUrl: "https://x.test/logo.png", config: { display: { bgImageUrl: "https://x.test/bg.jpg" } } },
      announcements: [
        { type: "IMAGE", imageUrl: "https://x.test/a.png" },
        { type: "VIDEO", videoUrl: "https://x.test/v.mp4", imageUrl: "https://x.test/v.png" },
        { type: "VIDEO", videoUrl: "https://youtu.be/dQw4w9WgXcQ" },
        { type: "TEXT", imageUrl: "javascript:alert(1)" },
      ],
      laterAnnouncements: [{ type: "IMAGE", imageUrl: "https://x.test/a.png" }, { type: "IMAGE", imageUrl: "https://x.test/b.png" }],
    };
    const { pictures, videos } = screenMedia(widget);
    expect(pictures).toEqual(
      expect.arrayContaining(["https://x.test/logo.png", "https://x.test/bg.jpg", "https://x.test/a.png", "https://x.test/v.png", "https://x.test/b.png"])
    );
    expect(pictures.filter((url) => url === "https://x.test/a.png")).toHaveLength(1);
    expect(pictures.join()).not.toContain("javascript");
    expect(videos).toContain("https://x.test/v.mp4");
    expect(videos.join()).not.toContain("youtu.be");
  });

  it("starts with what every screen needs: the scenes of the five adhans, and the pictures for Ramadan", () => {
    const stills = ADHAN_SCENES.map((scene) => scene.still);
    const films = ADHAN_SCENES.map((scene) => scene.film);
    expect(films).toHaveLength(5);
    const ramadan = Object.values(RAMADAN_PICTURES);
    expect(ramadan).toHaveLength(2);
    expect(screenMedia({ mosque: {} })).toEqual({ pictures: [...stills, ...ramadan], videos: films });
    const video = { type: "VIDEO", videoUrl: "https://x.test/v.mp4" };
    expect(screenMedia({ mosque: {}, announcements: [video] }).videos).toEqual([...films, video.videoUrl]);
  });
});

describe("storing a page on the device", () => {
  const ORIGIN = "https://mawaqit.test";
  const register = vi.fn(async (): Promise<unknown> => undefined);
  const persist = vi.fn(async () => true);
  const postMessage = vi.fn();

  interface Options {
    kiosk?: boolean;
    /** Where the page is shown, when it is not a tab of its own. */
    frame?: "admin panel" | "other site" | "locked down";
    search?: string;
  }

  /** A page that has been open for ten seconds. */
  async function openPage(page: string, { kiosk = false, frame, search = "" }: Options) {
    const win: Record<string, unknown> = {
      // A browser only names the surrounding frame when it belongs to the same site.
      frameElement: frame === "admin panel" ? {} : null,
      location: { origin: ORIGIN, href: ORIGIN + page + search, search },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    win.self = win;
    win.top = frame ? {} : win;
    vi.stubGlobal("window", win);
    vi.stubGlobal("document", { scripts: [{ src: `${ORIGIN}/_next/a.js` }], querySelectorAll: () => [] });
    vi.stubGlobal("performance", { getEntriesByType: () => [{ name: `${ORIGIN}/lottie/mosque.webp` }, { name: "https://other.test/x" }] });
    const listeners: Record<string, (event: { data: unknown }) => void> = {};
    const serviceWorker = {
      register,
      ready: Promise.resolve({ active: { postMessage } }),
      addEventListener: (type: string, listener: (event: { data: unknown }) => void) => (listeners[type] = listener),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal("navigator", {
      onLine: true,
      storage: { persist },
      get serviceWorker() {
        if (frame === "locked down") throw new Error("Service worker is disabled because the context is sandboxed");
        return serviceWorker;
      },
    });
    startOfflineSupport({ page, kiosk });
    await vi.advanceTimersByTimeAsync(10_000);
    return (complete: boolean) =>
      listeners.message({ data: { type: "synced", page, code: ["/_next/a.js"], complete } });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("keeps every layout and icon of a mosque screen", async () => {
    await openPage("/mosques/al-noor/portrait", { kiosk: true });
    expect(persist).toHaveBeenCalled();
    const message = postMessage.mock.calls[0][0];
    expect(message.pages).toEqual(["/mosques/al-noor/portrait", "/mosques/al-noor", "/mosques/al-noor/classic", "/mosques/al-noor/eid"]);
    expect(message.icons).toContain("/lottie/adhan.json");
    expect(message.icons.length).toBeGreaterThan(60);
    expect(message.loaded).toEqual([`${ORIGIN}/lottie/mosque.webp`, "/_next/a.js"]);
  });

  it("keeps only what a phone page uses, without asking the visitor anything", async () => {
    await openPage("/mosques/al-noor/mobile", {});
    expect(persist).not.toHaveBeenCalled();
    expect(postMessage.mock.calls[0][0]).toMatchObject({ pages: ["/mosques/al-noor/mobile"], icons: ["/lottie/mosque.webp"] });
  });

  it("tries again after a few minutes until everything is stored, and then checks every hour", async () => {
    const answer = await openPage("/mosques/al-noor", { kiosk: true });
    answer(false); // a weak connection left something out
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(postMessage).toHaveBeenCalledTimes(2);
    // this time there is no answer at all
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(postMessage).toHaveBeenCalledTimes(3);
    answer(true);
    await vi.advanceTimersByTimeAsync(59 * 60_000);
    expect(postMessage).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(postMessage).toHaveBeenCalledTimes(4);
  });

  it("tries again when setting up storage fails the first time", async () => {
    register.mockRejectedValueOnce(new Error("Failed to load the script"));
    await openPage("/mosques/al-noor", { kiosk: true });
    expect(postMessage).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(postMessage).toHaveBeenCalledOnce();
  });

  it("does not wait for someone to answer the browser's question about storage", async () => {
    persist.mockReturnValueOnce(new Promise(() => undefined));
    const answer = await openPage("/mosques/al-noor", { kiosk: true });
    expect(postMessage).toHaveBeenCalledOnce();
    answer(true);
    await vi.advanceTimersByTimeAsync(3 * 60 * 60_000);
    expect(persist).toHaveBeenCalledOnce(); // and does not ask it every hour
  });

  it("asks only for icons that exist, or it would never be finished", async () => {
    await openPage("/mosques/al-noor", { kiosk: true });
    const { icons } = postMessage.mock.calls[0][0] as { icons: string[] };
    expect(icons.filter((icon) => !existsSync(join(__dirname, "../../../public", icon)))).toEqual([]);
  });

  it("stores nothing on the computer of an admin who looks at a preview", async () => {
    await openPage("/mosques/al-noor", { kiosk: true, frame: "admin panel" });
    await openPage("/mosques/al-noor", { kiosk: true, search: "?simulate=adhan" });
    expect(register).not.toHaveBeenCalled();
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("keeps a screen that signage software shows inside its own page", async () => {
    await openPage("/mosques/al-noor", { kiosk: true, frame: "other site" });
    expect(postMessage).toHaveBeenCalledOnce();
  });

  it("leaves the screen running in a frame that forbids storage", async () => {
    await openPage("/mosques/al-noor", { kiosk: true, frame: "locked down" });
    expect(postMessage).not.toHaveBeenCalled();
  });
});

describe("Restart screens", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("waits for a good moment, also on a screen that could not be stored", async () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    vi.stubGlobal("window", { location: { reload } });
    vi.stubGlobal("document", { fullscreenElement: null });
    vi.stubGlobal("navigator", { onLine: false });
    restartWhenFree();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload).not.toHaveBeenCalled();

    vi.stubGlobal("navigator", { onLine: true });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe("restarting a screen", () => {
  let state: { busy: boolean; keepOpen: boolean; online: boolean };
  let restart: ReturnType<typeof vi.fn>;
  let restarter: ReturnType<typeof createRestarter>;
  let tried: Set<string>;

  beforeEach(() => {
    state = { busy: false, keepOpen: false, online: true };
    restart = vi.fn();
    tried = new Set();
    restarter = createRestarter({ state: () => state, restart, tried });
  });

  it("waits for the prayer to finish", () => {
    state.busy = true;
    restarter.askedFor();
    restarter.check();
    expect(restart).not.toHaveBeenCalled();
    state.busy = false;
    restarter.check();
    expect(restart).toHaveBeenCalledTimes(1);
  });

  it("never restarts without internet", () => {
    state.online = false;
    restarter.askedFor();
    restarter.check();
    expect(restart).not.toHaveBeenCalled();
  });

  it("does nothing when no restart is needed", () => {
    restarter.check();
    restarter.newestCode(["/a.js"], ["/a.js", "/b.js"]);
    restarter.check();
    expect(restart).not.toHaveBeenCalled();
  });

  it("updates to new code by itself, but leaves a screen with sound or full screen on until someone asks", () => {
    state.keepOpen = true;
    restarter.newestCode(["/new.js"], ["/old.js"]);
    restarter.check();
    expect(restart).not.toHaveBeenCalled();
    restarter.askedFor();
    restarter.check();
    expect(restart).toHaveBeenCalledTimes(1);
  });

  it("tries each new version only once, so a screen can never restart in a loop", () => {
    restarter.newestCode(["/new.js"], ["/old.js"]);
    restarter.check();
    const afterReload = createRestarter({ state: () => state, restart, tried });
    afterReload.newestCode(["/new.js"], ["/old.js"]);
    afterReload.check();
    expect(restart).toHaveBeenCalledTimes(1);
  });
});
