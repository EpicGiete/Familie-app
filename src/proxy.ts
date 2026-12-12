import { NextResponse, type NextRequest } from "next/server";

// Snelle controle: zonder sessiecookie meteen naar de loginpagina.
// De echte controle van sessie en rechten gebeurt op de server per pagina en per actie.
const PUBLIC = ["/login", "/setup"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has("familie_sessie");
  if (!hasSession && !PUBLIC.some((p) => pathname.startsWith(p))) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/|api/health|api/agenda/|manifest.webmanifest|icons/|favicon.ico|sw.js).*)"],
};
