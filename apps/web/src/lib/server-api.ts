/** The API's address as seen from the Next.js server, which may differ from the browser's. */
export function getServerApiBase(): string {
  if (process.env.API_INTERNAL_URL) {
    return `${process.env.API_INTERNAL_URL.replace(/\/$/, "")}/api/v1`;
  }
  const pub = process.env.NEXT_PUBLIC_API_URL;
  if (pub && /^https?:\/\//.test(pub)) return pub.replace(/\/$/, "");
  return "http://localhost:4000/api/v1";
}

/** Next hands a page's name over encoded or decoded, depending on where it is read. */
export function pathPart(name: string): string {
  try {
    return encodeURIComponent(decodeURIComponent(name));
  } catch {
    return encodeURIComponent(name);
  }
}

const PATIENCE_MS = 5000;

/**
 * Asks the API, and shares a good answer between visitors for some seconds. Next keeps the last
 * good answer until a newer one comes, so the pages of a deleted mosque would stay open for ever.
 * An older answer is therefore only used while the API cannot be reached.
 */
export async function askApi(path: string, seconds: number): Promise<Response> {
  const url = getServerApiBase() + path;
  const saved = await fetch(url, { next: { revalidate: seconds } });
  const sentAt = Date.parse(saved.headers.get("date") ?? "");
  const tooOld = Date.now() - sentAt > seconds * 1000;
  if (!tooOld) return saved;
  const now = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(PATIENCE_MS) }).catch(() => null);
  return now && (now.ok || now.status === 404) ? now : saved;
}
