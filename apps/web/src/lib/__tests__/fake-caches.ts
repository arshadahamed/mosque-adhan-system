/** In-memory Cache Storage for tests, because Node has none. */
export type Target = string | { url: string };
export type Stores = Map<string, Map<string, Response>>;

export function fakeCaches(stores: Stores, origin: string, isFull: () => boolean) {
  const urlOf = (r: Target) => new URL(typeof r === "string" ? r : r.url, origin).href;
  const cacheOf = (entries: Map<string, Response>) => ({
    match: async (r: Target) => entries.get(urlOf(r))?.clone(),
    // A real cache reads the whole file, then replaces an entry in one step and moves it to the end.
    put: async (r: Target, response: Response) => {
      if (isFull()) throw new DOMException("Quota exceeded.", "QuotaExceededError");
      const file = new Response(await response.blob(), { headers: response.headers });
      entries.delete(urlOf(r));
      entries.set(urlOf(r), file);
    },
    delete: async (r: Target) => entries.delete(urlOf(r)),
    keys: async () => [...entries.keys()].map((url) => ({ url })),
  });
  return {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      return cacheOf(stores.get(name)!);
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (r: Target, { cacheName }: { cacheName: string }) => stores.get(cacheName)?.get(urlOf(r))?.clone(),
  };
}
