import type { NextConfig } from "next";

const APP_ORIGIN = "https://www.guestcam.si";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // heic-decode loads a libheif WASM bundle that Next should not rewrite.
  serverExternalPackages: ["heic-decode", "libheif-js"],
  // Reload stale tabs instead of mixing navigation payloads/assets across releases.
  deploymentId: process.env.NEXT_DEPLOYMENT_ID || process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA,
  // Guestcam is the canonical production site/app. Do not allow an inherited
  // deployment environment variable to make public links or callbacks point
  // back to the retired CamLove domains.
  // Preview QR/share links must stay on their own deployment and test database.
  env: {
    NEXT_PUBLIC_APP_URL:
      process.env.NODE_ENV === "development"
        ? (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3001")
        : process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_URL}`
          : APP_ORIGIN,
  },
  async redirects() {
    return [
      // Older shared links still point to the large PNG; send them to the
      // smaller JPEG while preserving the preview for existing shares.
      { source: "/og-image.png", destination: "/og-image.jpg", permanent: true },
      // /favicon.ico → Next.js dynamic icon route so Google finds a favicon
      // at the conventional path (in addition to the <link rel="icon"> tag).
      { source: "/favicon.ico", destination: "/icon", permanent: false },
      // Some browsers and link preview crawlers still request favicon.png.
      { source: "/favicon.png", destination: "/icon", permanent: false },
      // Older iOS/Safari clients request these conventional filenames even
      // though Next.js publishes the generated image at /apple-icon.
      { source: "/apple-touch-icon.png", destination: "/apple-icon", permanent: false },
      { source: "/apple-touch-icon-precomposed.png", destination: "/apple-icon", permanent: false },
      // Keep the increasingly common well-known AI discovery URL in sync with
      // Guestcam's canonical /llms.txt endpoint.
      { source: "/.well-known/llms.txt", destination: "/llms.txt", permanent: true },
      // Slovenian-language URL aliases for legal pages.
      { source: "/pogoji", destination: "/terms", permanent: true },
      { source: "/zasebnost", destination: "/privacy", permanent: true },
      { source: "/piskotki", destination: "/cookies", permanent: true },
      { source: "/vracilo", destination: "/refund", permanent: true },
      // Preserve the former root-level Slovenian SEO URL and consolidate its
      // ranking signals into the current canonical language-prefixed page.
      { source: "/slike-s-poroke", destination: "/sl/slike-s-poroke", permanent: true },
      // GSC shows both Slovenian wedding-QR URLs competing for the same intent.
      // Consolidate the weaker how-to slug into the stronger primary landing.
      { source: "/sl/qr-koda-za-poroko", destination: "/sl/qr-koda-poroka", permanent: true },
      // Consolidate duplicate HR/SR wedding-QR guides into one commercial
      // landing page per market so both URLs do not compete in search.
      { source: "/hr/qr-kod-za-vjencanje-kako", destination: "/hr/qr-kod-vjencanje", permanent: true },
      { source: "/sr/qr-kod-za-vencanje-kako", destination: "/sr/qr-kod-vencanje", permanent: true },
      // Preserve links to the retired Croatian video-guide slug by sending
      // them to the closest current guide instead of a dead page.
      { source: "/blog/kako-prikupiti-video-snimke-gostiju-vencanje", destination: "/hr/blog/kako-skupiti-fotografije-gostiju-na-vjencanju", permanent: true },
      // Retired/generated blog URLs observed in production logs. Preserve
      // their ranking signals and send visitors to the equivalent live guide.
      { source: "/blog/muro-fotos-boda-en-directo", destination: "/es/blog/como-recopilar-fotos-de-invitados-en-la-boda", permanent: true },
      { source: "/blog/aplikacija-fotografije-vencanje-vs-google-photos", destination: "/sr/blog/aplikacija-za-vencanje-fotografije-qr-kod", permanent: true },
      // A stale client once produced this invalid slug. The blog index is the
      // safest permanent destination and prevents an indexable soft dead end.
      { source: "/blog/null", destination: "/blog", permanent: true },
    ];
  },
  images: {
    // Every width/quality emitted by the album UI must be accepted by the
    // built-in optimizer used for public Bunny S3 display variants.
    deviceSizes: [320, 400, 480, 600, 640, 800, 960, 1200, 1280, 1600, 1800, 1920, 2000, 2048, 2400, 3840],
    qualities: [30, 75, 78, 80, 82, 90],
    localPatterns: [
      // Album image URLs carry validated width/quality query parameters.
      // Omitting `search` intentionally allows those dynamic parameters.
      { pathname: "/api/bunny-s3-file/**" },
      // Setting localPatterns switches Next/Image from its default of allowing
      // every local path to an allow-list. Keep the public website's static
      // image folders on that list; otherwise Vercel returns
      // INVALID_IMAGE_OPTIMIZE_REQUEST and the homepage tiles render empty.
      { pathname: "/hero/**", search: "" },
      { pathname: "/events/**", search: "" },
      { pathname: "/print/**", search: "" },
    ],
    remotePatterns: [
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "api.qrserver.com" },
      // Bunny CDN pull zone
      { protocol: "https", hostname: "frfr1.b-cdn.net" },
      { protocol: "https", hostname: "*.b-cdn.net" },
    ],
  },
  experimental: {
    serverActions: {
      allowedOrigins: [
        "guestcam.si",
        "www.guestcam.si",
        "guestcam.es",
        "www.guestcam.es",
        "guestcam.me",
        "www.guestcam.me",
        "guestcam-*.vercel.app",
        "localhost:3000",
        "localhost:3001",
      ],
    },
  },
};

export default nextConfig;
