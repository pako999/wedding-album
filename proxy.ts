import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { albums } from "@/lib/db/schema";
import {
  SIGNUP_ATTR_COOKIE,
  SIGNUP_SOURCE_PARAM,
  ATTR_COOKIE_MAX_AGE,
  buildSignupSourceSnapshot,
  collectAttribution,
  parseAttr,
  serializeAttr,
  serializeSignupSourceSnapshot,
} from "@/lib/attribution/signup";
import {
  PRIMARY_GUESTCAM_ORIGIN,
  SERBIAN_GUESTCAM_ORIGIN,
  SPANISH_GUESTCAM_ORIGIN,
  countryPublicPath,
  equivalentCountryPublicPath,
  isPrimaryGuestcamHost,
  isSerbianGuestcamHost,
  isSpanishGuestcamHost,
  normalizedHostname,
} from "@/lib/site-domains";
import {
  ALBUM_PASSWORD_COOKIE_MAX_AGE,
  albumPasswordCookieName,
  sealAlbumPassword,
  unsealAlbumPassword,
} from "@/lib/album-password-cookie";

const PUBLIC_ROOTS = new Set([
  "", "porocni-paket", "blog", "contact", "privacy", "terms", "gdpr", "cookies", "refund",
  "admin", "dashboard", "api", "sign-in", "sign-up", "dev", "wall",
  "sl", "hr", "sr", "de", "en", "es",
  "robots.txt", "sitemap.xml", "favicon.ico", "manifest.json",
  "opengraph-image", "_next",
]);

const SUPPORTED_LOCALES = new Set(["sl", "hr", "sr", "de", "en", "es"]);

function requestLocale(
  countryLocale: "sr" | "es" | null,
  pathname: string,
  searchParams: URLSearchParams,
): string {
  if (countryLocale) return countryLocale;
  const pathLocale = pathname.split("/").filter(Boolean)[0] ?? "";
  if (SUPPORTED_LOCALES.has(pathLocale)) return pathLocale;
  const queryLocale = searchParams.get("lang") ?? "";
  if (SUPPORTED_LOCALES.has(queryLocale)) return queryLocale;
  return "sl";
}

function isAlbumGuestPath(pathname: string): boolean {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length !== 1) return false;
  return !PUBLIC_ROOTS.has(segments[0]);
}

const isInternalApi = createRouteMatcher([
  "/api/integrations(.*)",
  "/api/webhooks/wedflow(.*)",
]);

function parseHostname(url: string | undefined): string {
  if (!url) return "guestcam.si";
  try {
    const raw = url.startsWith("http") ? url : `https://${url}`;
    return new URL(raw).hostname;
  } catch {
    return "guestcam.si";
  }
}

const APP_HOSTNAME = parseHostname(process.env.NEXT_PUBLIC_APP_URL);

function requestHostCandidates(req: NextRequest): string[] {
  const forwarded = (req.headers.get("x-forwarded-host") ?? "")
    .split(",")
    .map((value) => normalizedHostname(value))
    .filter(Boolean);
  const direct = [req.headers.get("host") ?? "", req.nextUrl.hostname]
    .map((value) => normalizedHostname(value))
    .filter(Boolean);
  return [...new Set([...forwarded, ...direct])];
}

function requestHostname(req: NextRequest): string {
  return requestHostCandidates(req)[0] ?? "";
}

function isOwnDomain(hostname: string) {
  const bare = normalizedHostname(hostname);
  return (
    bare === APP_HOSTNAME ||
    bare === `www.${APP_HOSTNAME}` ||
    isSpanishGuestcamHost(bare) ||
    isSerbianGuestcamHost(bare) ||
    bare.endsWith(".vercel.app") ||
    bare.endsWith(".localhost") ||
    bare === "localhost" ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(bare)
  );
}

function isPrimaryAccountPath(pathname: string): boolean {
  return (
    pathname === "/sign-in" || pathname.startsWith("/sign-in/") ||
    pathname === "/sign-up" || pathname.startsWith("/sign-up/") ||
    pathname === "/dashboard" || pathname.startsWith("/dashboard/") ||
    pathname === "/admin" || pathname.startsWith("/admin/") ||
    pathname === "/affiliate/dashboard" || pathname.startsWith("/affiliate/dashboard/")
  );
}

const COUNTRY_ROUTE_PASSTHROUGH = [
  "/api",
  "/_next",
  "/.well-known",
  "/robots.txt",
  "/sitemap.xml",
  "/favicon.ico",
  "/icon",
  "/apple-icon",
  "/manifest.json",
  "/opengraph-image",
  "/twitter-image",
  "/llms.txt",
];

function isCountryRoutePassthrough(pathname: string): boolean {
  return (
    COUNTRY_ROUTE_PASSTHROUGH.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    ) || /\.[a-z0-9]{2,8}$/i.test(pathname)
  );
}

function internalCountryPath(locale: "sr" | "es", pathname: string): string {
  if (isCountryRoutePassthrough(pathname)) return pathname;
  return pathname === "/" ? `/${locale}` : `/${locale}${pathname}`;
}

function permanentCountryRedirect(
  req: NextRequest,
  locale: "sr" | "es",
): NextResponse {
  const origin = locale === "sr" ? SERBIAN_GUESTCAM_ORIGIN : SPANISH_GUESTCAM_ORIGIN;
  const target = new URL(countryPublicPath(locale, req.nextUrl.pathname), origin);
  target.search = req.nextUrl.search;
  return NextResponse.redirect(target, 308);
}

/**
 * Keep Clerk and every authenticated surface on www.guestcam.si. The Serbian
 * and Spanish country domains are marketing-only and are never configured as
 * Clerk satellites. Create-album CTAs open the primary Clerk sign-up directly.
 */
function primaryAccountRedirect(req: NextRequest, countryLocale: "sr" | "es"): NextResponse {
  const { pathname } = req.nextUrl;
  const countryHost = requestHostname(req).replace(/^www\./, "");
  const cookieAttr = parseAttr(req.cookies.get(SIGNUP_ATTR_COOKIE)?.value);
  const requestAttr = collectAttribution(
    req.nextUrl.searchParams,
    req.headers.get("referer"),
    pathname,
  );
  const source = buildSignupSourceSnapshot(cookieAttr ?? requestAttr, {
    affiliateRef: req.cookies.get("gc_ref")?.value,
    referralCode: req.cookies.get("gc_gref")?.value,
    appHost: countryHost,
    siteHost: countryHost,
  });

  if (pathname === "/dashboard/new") {
    const target = new URL("/sign-up", PRIMARY_GUESTCAM_ORIGIN);
    for (const [key, value] of req.nextUrl.searchParams) {
      target.searchParams.append(key, value);
    }
    // The country domain is authoritative even if a stale foreign `lang`
    // query reached it. Carry that choice across the domain boundary and
    // through Clerk's post-sign-up return URL.
    target.searchParams.set("lang", countryLocale);
    target.searchParams.set(SIGNUP_SOURCE_PARAM, serializeSignupSourceSnapshot(source));
    const returnParams = new URLSearchParams(req.nextUrl.searchParams);
    returnParams.set("lang", countryLocale);
    target.searchParams.set("redirect_url", `${pathname}?${returnParams.toString()}`);
    return NextResponse.redirect(target, 307);
  }

  const target = new URL(pathname, PRIMARY_GUESTCAM_ORIGIN);
  target.search = req.nextUrl.search;
  target.searchParams.set("lang", countryLocale);
  if (pathname === "/sign-up" || pathname.startsWith("/sign-up/")) {
    target.searchParams.set(SIGNUP_SOURCE_PARAM, serializeSignupSourceSnapshot(source));
  }
  return NextResponse.redirect(target, 307);
}

export default clerkMiddleware(
  async (_auth, req) => {
  const hostCandidates = requestHostCandidates(req);
  const hostname = requestHostname(req);
  const pathname = req.nextUrl.pathname;
  const spanishRequest = hostCandidates.some((host) => isSpanishGuestcamHost(host));
  const serbianRequest = hostCandidates.some((host) => isSerbianGuestcamHost(host));
  const primaryRequest = hostCandidates.some((host) => isPrimaryGuestcamHost(host));
  const countryLocale: "sr" | "es" | null = serbianRequest
    ? "sr"
    : spanishRequest
      ? "es"
      : null;
  const effectivePathname = countryLocale
    ? internalCountryPath(countryLocale, pathname)
    : pathname;

  // ── Normalize malformed paths with backslashes ─────────────────────────────
  if (pathname.includes("\\") || pathname.includes("%5C") || pathname.includes("%5c")) {
    const cleanPath = pathname.replace(/(?:\\|%5C|%5c)+/gi, "").replace(/\/+$/, "") || "/";
    const target = req.nextUrl.clone();
    target.pathname = cleanPath;
    return NextResponse.redirect(target, 308);
  }

  // Consolidate old language-prefix URLs onto the clean country-domain paths.
  // This also moves the former .si/sr and .si/es pages one-to-one without
  // losing their path or query string.
  const officialMarketingRequest = primaryRequest || serbianRequest || spanishRequest;
  if (countryLocale) {
    const localizedCountryPath = equivalentCountryPublicPath(countryLocale, pathname);
    if (localizedCountryPath !== null) {
      const canonicalPath = countryPublicPath(countryLocale, pathname);
      if (localizedCountryPath !== canonicalPath || pathname !== canonicalPath) {
        const origin = countryLocale === "sr" ? SERBIAN_GUESTCAM_ORIGIN : SPANISH_GUESTCAM_ORIGIN;
        const target = new URL(localizedCountryPath, origin);
        target.search = req.nextUrl.search;
        return NextResponse.redirect(target, 308);
      }
    }
  }
  if (
    officialMarketingRequest && !countryLocale &&
    (pathname === "/sr" || pathname.startsWith("/sr/"))
  ) {
    return permanentCountryRedirect(req, "sr");
  }
  if (
    officialMarketingRequest && !countryLocale &&
    (pathname === "/es" || pathname.startsWith("/es/"))
  ) {
    return permanentCountryRedirect(req, "es");
  }

  if (countryLocale && isPrimaryAccountPath(pathname)) {
    return primaryAccountRedirect(req, countryLocale);
  }

  // Public "Create album" and pricing CTAs target /dashboard/new. The
  // dashboard layout would otherwise show the SIGN-IN form to a first-time
  // visitor. Take anonymous visitors straight to Clerk SIGN-UP instead,
  // retaining their selected plan and language after account creation.
  // Signed-in users continue to the existing create-album wizard unchanged.
  if (!countryLocale && pathname === "/dashboard/new") {
    const session = await _auth().catch(() => null);
    if (!session?.userId) {
      const selectedPlan = req.nextUrl.searchParams.get("plan");
      const requestedLang = req.nextUrl.searchParams.get("lang");
      const afterParams = new URLSearchParams();
      if (selectedPlan === "basic" || selectedPlan === "plus" || selectedPlan === "premium") {
        afterParams.set("plan", selectedPlan);
      }
      if (requestedLang && SUPPORTED_LOCALES.has(requestedLang)) {
        afterParams.set("lang", requestedLang);
      }
      const afterSignup = `/dashboard/new${afterParams.size ? `?${afterParams}` : ""}`;
      const target = req.nextUrl.clone();
      target.pathname = "/sign-up";
      target.search = "";
      target.searchParams.set("redirect_url", afterSignup);
      if (requestedLang && SUPPORTED_LOCALES.has(requestedLang)) {
        target.searchParams.set("lang", requestedLang);
      }
      return NextResponse.redirect(target, 307);
    }
  }

  // /demo is a real route only on the primary app. Country marketing pages
  // reuse the in-page demo modal, so bookmarked links should return to the
  // matching country homepage and open that modal instead of rewriting to the
  // non-existent /sr/demo or /es/demo route.
  if (countryLocale && pathname === "/demo") {
    const target = req.nextUrl.clone();
    target.pathname = "/";
    target.searchParams.set("demo", "1");
    return NextResponse.redirect(target, 307);
  }

  // ── Resolve customer custom domains where rewrites are supported ───────────
  // App Route Handlers cannot return NextResponse.rewrite() in Next.js 16.
  // Resolve the domain here and rewrite straight to the regular album route.
  let customAlbumSlug: string | null = null;
  const isCustomAlbumPage =
    !spanishRequest &&
    !serbianRequest &&
    !isOwnDomain(hostname) &&
    !isInternalApi(req) &&
    !pathname.startsWith("/api") &&
    !pathname.startsWith("/_next");

  if (isCustomAlbumPage) {
    const bareHost = normalizedHostname(hostname);

    try {
      const customAlbum = await db.query.albums.findFirst({
        columns: { slug: true },
        where: eq(albums.customDomain, bareHost),
      });

      if (!customAlbum) {
        return new NextResponse("Album not found for this domain.", {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        });
      }

      customAlbumSlug = customAlbum.slug;
    } catch (error) {
      console.error("[custom-domain] Domain resolution failed", {
        domain: bareHost,
        error: error instanceof Error ? error.message : String(error),
      });
      return new NextResponse("Album is temporarily unavailable.", {
        status: 503,
        headers: { "Cache-Control": "no-store", "Retry-After": "30" },
      });
    }
  }

  // ── Album password URL hygiene ──────────────────────────────────────────────
  // Existing protected-album forms navigate once to /slug?pw=secret. Capture
  // that value, encrypt it into an HttpOnly cookie and immediately redirect to
  // the clean URL. The raw password is never restored into a URL afterwards.
  const albumSlug = customAlbumSlug ?? (
    !countryLocale && isAlbumGuestPath(pathname)
      ? decodeURIComponent(pathname.split("/").filter(Boolean)[0] ?? "")
      : null
  );

  if (albumSlug) {
    const visiblePassword = req.nextUrl.searchParams.get("pw");
    if (visiblePassword !== null) {
      const sealed = await sealAlbumPassword(albumSlug, visiblePassword);
      // If encryption isn't configured, preserve the old behavior instead of
      // locking users out. Production should always have CLERK_SECRET_KEY or
      // the dedicated ALBUM_ACCESS_SECRET.
      if (sealed) {
        const target = req.nextUrl.clone();
        target.searchParams.delete("pw");
        const response = NextResponse.redirect(target, 303);
        response.cookies.set(albumPasswordCookieName(albumSlug), sealed, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: ALBUM_PASSWORD_COOKIE_MAX_AGE,
        });
        response.headers.set("Referrer-Policy", "no-referrer");
        return response;
      }
    }
  }

  let internalAlbumPassword: string | null = null;
  if (albumSlug) {
    const sealed = req.cookies.get(albumPasswordCookieName(albumSlug))?.value;
    if (sealed) internalAlbumPassword = await unsealAlbumPassword(albumSlug, sealed);
  }

  // ── Internal API key check ─────────────────────────────────────────────────
  if (isInternalApi(req)) {
    const key = req.headers.get("x-api-key");
    if (!process.env.WEDFLOW_API_KEY || key !== process.env.WEDFLOW_API_KEY) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  // Dashboard authentication intentionally lives in app/dashboard/layout.tsx.

  // ── Expose trusted request metadata for Server Components ─────────────────
  const requestHeaders = new Headers(req.headers);
  const resolvedPathname = customAlbumSlug ? `/${customAlbumSlug}` : effectivePathname;
  requestHeaders.set("x-pathname", resolvedPathname);
  requestHeaders.set("x-search", req.nextUrl.search);
  // Trusted locale signal for the root layout and Clerk. Never rely only on
  // Referer: it is commonly stripped when a link opens in a new tab.
  requestHeaders.delete("x-guestcam-lang");
  requestHeaders.set(
    "x-guestcam-lang",
    requestLocale(countryLocale, effectivePathname, req.nextUrl.searchParams),
  );

  // Never trust a browser-supplied value for this internal header. Only the
  // password decrypted from Guestcam's HttpOnly cookie may populate it.
  requestHeaders.delete("x-album-access-password");
  if (albumSlug && internalAlbumPassword) {
    requestHeaders.set("x-album-access-password", internalAlbumPassword);
  }

  let res: NextResponse;
  if (customAlbumSlug) {
    const target = req.nextUrl.clone();
    target.pathname = resolvedPathname;
    res = NextResponse.rewrite(target, { request: { headers: requestHeaders } });
    res.headers.set("Cache-Control", "no-store");
  } else if (countryLocale && effectivePathname !== pathname) {
    const target = req.nextUrl.clone();
    target.pathname = effectivePathname;
    res = NextResponse.rewrite(target, { request: { headers: requestHeaders } });
  } else {
    res = NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ── First-touch marketing attribution capture ─────────────────────────────
  if (!pathname.startsWith("/api/") && !req.cookies.get(SIGNUP_ATTR_COOKIE)) {
    const attr = collectAttribution(
      req.nextUrl.searchParams,
      req.headers.get("referer"),
      effectivePathname,
    );
    if (attr) {
      res.cookies.set(SIGNUP_ATTR_COOKIE, serializeAttr(attr), {
        maxAge: ATTR_COOKIE_MAX_AGE,
        path: "/",
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
      });
    }
  }

  // ── Affiliate ref param capture ────────────────────────────────────────────
  const refParam = req.nextUrl.searchParams.get("ref");
  const tpParam  = req.nextUrl.searchParams.get("tp");
  const onTrackerEndpoint = pathname.startsWith("/api/affiliate/track");
  const isAffiliatePattern = refParam && /^[A-Z0-9]{4,16}$/.test(refParam);
  const isGuestPattern     = refParam && /^[A-Z0-9]+(?:-[A-Z0-9]+){1,3}$/.test(refParam);

  if (
    refParam &&
    isAffiliatePattern &&
    !pathname.startsWith("/api/") &&
    !onTrackerEndpoint
  ) {
    const cleanSearch = new URLSearchParams(req.nextUrl.search);
    cleanSearch.delete("ref");
    const to = pathname + (cleanSearch.toString() ? `?${cleanSearch.toString()}` : "");
    const trackerUrl = req.nextUrl.clone();
    trackerUrl.pathname = "/api/affiliate/track";
    trackerUrl.search = "";
    trackerUrl.searchParams.set("ref", refParam);
    trackerUrl.searchParams.set("to", to);
    const redirected = NextResponse.redirect(trackerUrl);
    for (const c of res.cookies.getAll()) redirected.cookies.set(c);
    return redirected;
  }

  // ── Guest referral capture ─────────────────────────────────────────────────
  if (
    refParam &&
    isGuestPattern &&
    !pathname.startsWith("/api/") &&
    !onTrackerEndpoint
  ) {
    const existing = req.cookies.get("gc_gref")?.value;
    if (!existing) {
      const secure = process.env.NODE_ENV === "production";
      res.cookies.set("gc_gref", refParam, {
        maxAge: 90 * 24 * 60 * 60, path: "/", httpOnly: false, secure, sameSite: "lax",
      });
      if (tpParam && /^[a-z_]{4,30}$/.test(tpParam)) {
        res.cookies.set("gc_gtp", tpParam, {
          maxAge: 90 * 24 * 60 * 60, path: "/", httpOnly: false, secure, sameSite: "lax",
        });
      }
    }
    const cleanSearch = new URLSearchParams(req.nextUrl.search);
    cleanSearch.delete("ref");
    cleanSearch.delete("tp");
    const cleanUrl = req.nextUrl.clone();
    cleanUrl.search = cleanSearch.toString() ? `?${cleanSearch.toString()}` : "";
    const redirected = NextResponse.redirect(cleanUrl);
    for (const c of res.cookies.getAll()) redirected.cookies.set(c);
    return redirected;
  }

  // ── Block crawlers from album guest pages via HTTP header ────────────────
  if (customAlbumSlug || (!countryLocale && isAlbumGuestPath(pathname))) {
    res.headers.set(
      "X-Robots-Tag",
      "noindex, nofollow, noarchive, nosnippet, noimageindex, notranslate, noai, noimageai",
    );
    res.headers.set("Referrer-Policy", "no-referrer");
  }

  return res;
  },
  () => ({ authorizedParties: [PRIMARY_GUESTCAM_ORIGIN] }),
);

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
