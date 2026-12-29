/**
 * Stores videos for playing without internet. The page does this itself, because browsers stop a
 * background worker after five minutes, too soon for a large video on a slow connection. The
 * worker in public/sw.js plays them, and uses the same name for the storage.
 */
const STORE = "mawaqit-videos-v1";
/** The films of the five adhans, and fifteen announcements. */
const MAX_VIDEOS = 20;
const MAX_BYTES = 150 * 1024 * 1024;
/** Videos may fill storage up to here. The rest is kept free for the screen itself. */
const SHARE_OF_SPACE = 0.8;
/** Browsers sometimes drop a download. The next round is an hour away, so it is repeated sooner. */
const RETRY_AFTER_MS = 5_000;
const MAX_TRIES = 3;

async function hasRoomFor(bytes: number) {
  const space = await navigator.storage?.estimate?.();
  return !space?.quota || (space.usage ?? 0) + bytes < space.quota * SHARE_OF_SPACE;
}

let wanted: string[] = [];
let running = false;
let nextTry: ReturnType<typeof setTimeout> | undefined;

/** Says whether a download was dropped, so that a second try may help. */
async function storeAll(list: string[], onStored: () => void) {
  const store = await caches.open(STORE);
  for (const { url } of await store.keys()) {
    if (!list.includes(url)) await store.delete(url);
  }
  let dropped = false;
  for (const url of list) {
    if (list !== wanted) return false; // the announcements changed during a download
    if (await store.match(url)) continue;
    // A video must be readable, because players ask for it in parts. A live stream has no length.
    const response = await fetch(url, { mode: "cors", priority: "low" }).catch(() => null);
    if (!response) {
      dropped = true;
      continue;
    }
    const size = Number(response.headers.get("content-length"));
    if (response.ok && size > 0 && size <= MAX_BYTES && (await hasRoomFor(size))) {
      await store.put(url, response).then(onStored, (error: Error) => {
        // Repeating the download at once does not help when storage is full.
        if (error.name !== "QuotaExceededError") dropped = true;
      });
    } else {
      await response.body?.cancel();
    }
  }
  return dropped;
}

/**
 * Stores these videos and removes all others. `onStored` is called after each new one. A call
 * during a download only changes the list, so nothing is downloaded twice at the same time.
 */
export async function keepVideos(videos: string[], onStored: () => void, tries = MAX_TRIES) {
  clearTimeout(nextTry);
  wanted = videos.slice(0, MAX_VIDEOS).map((url) => new URL(url, window.location.href).href);
  if (running) return;
  running = true;
  let dropped = false;
  try {
    let list: string[];
    do {
      list = wanted;
      dropped = await storeAll(list, onStored);
    } while (list !== wanted);
  } catch {
    // Storage is blocked. The videos still play online.
  } finally {
    running = false;
  }
  if (dropped && tries > 1) {
    nextTry = setTimeout(() => void keepVideos(wanted, onStored, tries - 1), RETRY_AFTER_MS);
  }
}
