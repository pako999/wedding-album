import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "@/lib/db";
import { albums } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { hasAlbumRequestAccess } from "@/lib/album-request-access";
import { checkAlbumOwnership } from "@/lib/album-ownership";
import {
  createBunnyS3PresignedRead,
  isBunnyS3Configured,
} from "@/lib/storage/bunny-s3";
import {
  heifContentType,
  isHeifImage,
  isUnsupportedHeifDecodeError,
} from "@/lib/storage/heif";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const DISPLAY_WIDTHS = new Set([
  320, 400, 480, 600, 640, 800, 960, 1200, 1280, 1600, 1800, 2000, 2048, 2400,
]);
const DISPLAY_QUALITIES = new Set([30, 78, 80, 82, 90]);

function allowedNumber(value: string | null, allowed: Set<number>): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return allowed.has(parsed) ? parsed : null;
}

function normalizedPublicCdn(): string {
  let cdn = (process.env.BUNNY_S3_CDN_URL ?? "").trim().replace(/\/+$/, "");
  if (cdn && !/^https?:\/\//i.test(cdn)) cdn = `https://${cdn}`;
  return cdn;
}

function optimizerUrl(
  req: NextRequest,
  source: URL,
  width: number,
  quality: number,
): URL {
  const target = new URL("/_next/image", req.nextUrl.origin);
  target.searchParams.set("url", source.toString());
  target.searchParams.set("w", String(width));
  target.searchParams.set("q", String(quality));
  return target;
}

function displayCacheControl(publicCache: boolean): string {
  return publicCache
    ? "public, max-age=300, s-maxage=86400, stale-while-revalidate=86400"
    : "private, no-store";
}

function originalDisplayResponse(
  body: BodyInit,
  contentType: string,
  publicCache: boolean,
  contentLength?: string | null,
): NextResponse {
  const headers = new Headers();
  headers.set("Cache-Control", displayCacheControl(publicCache));
  headers.set("Content-Type", contentType);
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Content-Type-Options", "nosniff");
  if (contentLength) headers.set("Content-Length", contentLength);
  return new NextResponse(body, { status: 200, headers });
}

async function privateDisplayVariant(
  source: string,
  width: number,
  quality: number,
  publicCache = false,
  key = "",
): Promise<NextResponse> {
  const original = await fetch(source, { cache: "no-store" });
  if (!original.ok) {
    throw new Error(`Private S3 read failed (${original.status})`);
  }

  const declaredType = original.headers.get("content-type");
  // Skip Sharp entirely for HEIF/HEIC. Vercel's Sharp build cannot decode
  // HEVC, and a failed decode still burns Fluid CPU/memory on every retry.
  if (isHeifImage({ key, contentType: declaredType }) && original.body) {
    return originalDisplayResponse(
      original.body,
      heifContentType({ key, contentType: declaredType }),
      publicCache,
      original.headers.get("content-length"),
    );
  }

  const input = Buffer.from(await original.arrayBuffer());
  if (isHeifImage({ key, contentType: declaredType, bytes: input })) {
    return originalDisplayResponse(
      new Uint8Array(input),
      heifContentType({ key, contentType: declaredType }),
      publicCache,
      String(input.byteLength),
    );
  }

  try {
    const output = await sharp(input, { animated: true, failOn: "none" })
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality })
      .toBuffer();

    return new NextResponse(new Uint8Array(output), {
      headers: {
        "Cache-Control": publicCache
          ? "public, max-age=300, s-maxage=86400, stale-while-revalidate=86400"
          : "private, no-store",
        "Content-Type": "image/webp",
        "Content-Length": String(output.byteLength),
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    if (isUnsupportedHeifDecodeError(error) || isHeifImage({ bytes: input })) {
      return originalDisplayResponse(
        new Uint8Array(input),
        heifContentType({ key, contentType: declaredType }),
        publicCache,
        String(input.byteLength),
      );
    }
    throw error;
  }
}

function validKey(key: string): boolean {
  return (
    key.startsWith("albums/") &&
    !key.includes("..") &&
    !key.includes("\\") &&
    !key.includes("//") &&
    key.length <= 1024
  );
}

/** New S3 keys are always albums/{albumId}/{random-file}. */
function albumIdFromKey(key: string): string | null {
  const parts = key.split("/");
  return parts.length >= 3 && parts[0] === "albums" && parts[1]
    ? parts[1]
    : null;
}

/**
 * Stable read URL for objects stored in the NEW Bunny S3 zone.
 *
 * Open, published link-only albums keep the fast public CDN redirect.
 * Password-protected albums are authorized through either owner auth or the
 * same HttpOnly album access cookie used by the guest gallery. Protected and
 * unpublished reads receive a short-lived signed S3 URL rather than a public
 * pull-zone redirect.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const { key: segments } = await params;
  const key = Array.isArray(segments) ? segments.join("/") : "";

  if (!validKey(key)) {
    return NextResponse.json({ error: "Invalid storage key" }, { status: 400 });
  }

  const albumId = albumIdFromKey(key);
  if (!albumId) {
    return NextResponse.json({ error: "Invalid storage key" }, { status: 400 });
  }

  const album = await db.query.albums
    .findFirst({ where: eq(albums.id, albumId) })
    .catch(() => null);
  if (!album) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (!album.isPublished) {
    const owner = await checkAlbumOwnership(album);
    if (!owner.ok) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  } else if (album.password) {
    // A signed-in owner must always be able to manage/download their own
    // protected media from the dashboard without entering the guest password.
    const owner = await checkAlbumOwnership(album);
    if (!owner.ok) {
      const allowed = await hasAlbumRequestAccess(req, album.slug, album);
      if (!allowed) {
        return NextResponse.json({ error: "Album access required" }, { status: 403 });
      }
    }
  }

  if (!isBunnyS3Configured()) {
    return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });
  }

  const s3Cdn = normalizedPublicCdn();
  const downloadOriginal = req.nextUrl.searchParams.get("download") === "1";
  const width = allowedNumber(req.nextUrl.searchParams.get("width"), DISPLAY_WIDTHS);
  const quality =
    allowedNumber(req.nextUrl.searchParams.get("quality"), DISPLAY_QUALITIES) ?? 82;

  try {
    // ZIP creation happens in the browser. A redirect from this same-origin
    // route to the Bunny CDN turns that fetch into a cross-origin request,
    // which Safari/iOS can reject even though the image itself displays fine.
    // For ZIP downloads keep the request on Guestcam and stream the untouched
    // original through this authenticated route instead.
    if (downloadOriginal) {
      const signed = await createBunnyS3PresignedRead(key, 900);
      const original = await fetch(signed, { cache: "no-store" });
      if (!original.ok || !original.body) {
        return NextResponse.json(
          { error: "Original file read unavailable" },
          { status: original.status || 502 },
        );
      }
      const headers = new Headers();
      headers.set("Content-Type", original.headers.get("content-type") ?? "application/octet-stream");
      headers.set("Cache-Control", "private, no-store, max-age=0");
      headers.set("Referrer-Policy", "no-referrer");
      headers.set("X-Content-Type-Options", "nosniff");
      const length = original.headers.get("content-length");
      if (length) headers.set("Content-Length", length);
      return new Response(original.body, { status: 200, headers });
    }

    // The public pull zone currently returns 403 ("domain suspended") even
    // though signed S3 originals are accessible. Use signed S3 as the default
    // image source until the Bunny pull zone is repaired and explicitly enabled.
    // This avoids broken photos without changing gallery data or original files.
    const usePublicCdn = process.env.BUNNY_S3_PUBLIC_CDN_ENABLED === "true";
    if (usePublicCdn && s3Cdn && album.isPublished && !album.password) {
      const target = new URL(`${s3Cdn}/${key}`);
      // Bunny's pull-zone Image Optimizer is optional and is not enabled on
      // every zone. Route display variants through Next's optimizer so the
      // requested width is guaranteed rather than merely advisory.
      const destination = width === null
        ? target
        : optimizerUrl(req, target, width, quality);
      const response = NextResponse.redirect(destination, 307);
      response.headers.set("Cache-Control", "public, max-age=300, s-maxage=300");
      return response;
    }

    // When the public CDN is disabled, serve cacheable photo variants from
    // the original signed S3 object; protected media remains non-cacheable.
    const signed = await createBunnyS3PresignedRead(key, 300);
    if (width !== null) {
      return await privateDisplayVariant(
        signed, width, quality, album.isPublished && !album.password, key,
      );
    }
    const response = NextResponse.redirect(signed, 307);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch (err) {
    console.error("[bunny-s3-file]", err);
    return NextResponse.json({ error: "Storage read unavailable" }, { status: 503 });
  }
}
