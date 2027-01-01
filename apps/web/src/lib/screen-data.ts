import { cookies } from "next/headers";
import { SETUP_COOKIE, setupCodes } from "./approval";
import { askApi, getServerApiBase, pathPart } from "./server-api";

/**
 * Asks the API for a TV page. A TV that is being set up before the approval passes its code on.
 * Those answers are not for everybody, so they are never saved.
 */
async function ask(path: string, seconds: number): Promise<Response> {
  const codes = setupCodes((await cookies()).get(SETUP_COOKIE)?.value).join(".");
  if (!codes) return askApi(path, seconds);
  return fetch(getServerApiBase() + path, { cache: "no-store", headers: { cookie: `${SETUP_COOKIE}=${codes}` } });
}

/** Null if there is no such mosque, or if it is not open to this visitor. */
export async function getScreenMosque(slug: string) {
  const res = await ask(`/mosques/${pathPart(slug)}`, 300);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch mosque");
  return (await res.json()).data;
}

/** The mosque with what is on its screen. The screen asks for the latter itself if it is missing. */
export async function getScreen(slug: string) {
  const mosque = await getScreenMosque(slug);
  if (!mosque) return null;
  const res = await ask(`/mosques/${mosque.id}/widget`, 60);
  return { mosque, widget: res.ok ? (await res.json()).data : null };
}
