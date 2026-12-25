import { NextResponse, type NextRequest } from "next/server";

// Must match COOKIE_NAME in the backend .env (default "zecroo_token").
const AUTH_COOKIE = "zecroo_token";

/**
 * Optimistic check only: no cookie → send to login before rendering the dashboard.
 * The real check happens in the backend on every API call (an expired or invalid
 * cookie is caught by <SessionGate>, which logs out and redirects).
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(AUTH_COOKIE)) return NextResponse.next();

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
