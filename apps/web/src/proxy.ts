import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SETUP_COOKIE, addSetupCode, readSetupCode } from "@/lib/approval";

const HALF_A_YEAR = 180 * 24 * 60 * 60;

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/mosques/")) return openScreen(request);

  if (!request.cookies.has("refresh_token")) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

/**
 * A TV opens the screen of a mosque that is waiting for approval. Its code goes into a cookie,
 * which travels with everything the screen asks for, and out of the address, which stays the same
 * after the approval.
 */
function openScreen(request: NextRequest) {
  const address = new URL(request.url);
  const code = readSetupCode(address.searchParams.get("setup") ?? "");
  address.searchParams.delete("setup");
  const response = NextResponse.redirect(address);
  if (code) {
    response.cookies.set(SETUP_COOKIE, addSetupCode(request.cookies.get(SETUP_COOKIE)?.value, code), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: HALF_A_YEAR,
      // Not `secure`: screens in a mosque's own network are often opened without https.
    });
  }
  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", { source: "/mosques/:path*", has: [{ type: "query", key: "setup" }] }],
};
