/** The API's address as seen from the Next.js server, which may differ from the browser's. */
export function getServerApiBase(): string {
  if (process.env.API_INTERNAL_URL) {
    return `${process.env.API_INTERNAL_URL.replace(/\/$/, "")}/api/v1`;
  }
  const pub = process.env.NEXT_PUBLIC_API_URL;
  if (pub && /^https?:\/\//.test(pub)) return pub.replace(/\/$/, "");
  return "http://localhost:4000/api/v1";
}
