/**
 * Browser-compatible display masters for HEIF/HEIC originals.
 *
 * Sharp on Vercel cannot decode HEVC. heic-decode uses libheif WASM instead,
 * then Sharp turns the pixels into a cached JPEG that every later width
 * variant can resize without decoding the original again.
 */

import decodeHeic from "heic-decode";
import sharp from "sharp";
import {
  createBunnyS3PresignedRead,
  getBunnyS3Object,
  putBunnyS3Object,
} from "@/lib/storage/bunny-s3";
import { heifDisplayCacheKey } from "@/lib/storage/heif";

const MASTER_MAX_EDGE = 2400;
const MASTER_JPEG_QUALITY = 88;
const MAX_INPUT_PIXELS = 100_000_000;

export async function decodeHeifToJpeg(input: Buffer): Promise<Buffer> {
  const image = await decodeHeic({ buffer: input });
  const pixels = Buffer.from(
    image.data.buffer,
    image.data.byteOffset,
    image.data.byteLength,
  );

  return sharp(pixels, {
    raw: {
      width: image.width,
      height: image.height,
      channels: 4,
    },
    limitInputPixels: MAX_INPUT_PIXELS,
  })
    .resize({
      width: MASTER_MAX_EDGE,
      height: MASTER_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: MASTER_JPEG_QUALITY, mozjpeg: true })
    .toBuffer();
}

export async function loadOrCreateHeifDisplayJpeg(
  originalKey: string,
  loadOriginal: () => Promise<Buffer>,
): Promise<Buffer> {
  const cacheKey = heifDisplayCacheKey(originalKey);
  if (cacheKey) {
    const cached = await getBunnyS3Object(cacheKey).catch(() => null);
    if (cached?.byteLength) return cached;
  }

  const jpeg = await decodeHeifToJpeg(await loadOriginal());
  if (cacheKey) {
    await putBunnyS3Object(cacheKey, jpeg, "image/jpeg").catch((error) => {
      console.warn("[heif-display] cache write failed", error);
    });
  }
  return jpeg;
}

export async function warmHeifDisplayCache(originalKey: string): Promise<void> {
  const cacheKey = heifDisplayCacheKey(originalKey);
  if (!cacheKey) return;
  const cached = await getBunnyS3Object(cacheKey).catch(() => null);
  if (cached?.byteLength) return;

  const signed = await createBunnyS3PresignedRead(originalKey, 120);
  const original = await fetch(signed, { cache: "no-store" });
  if (!original.ok) {
    throw new Error(`HEIF cache warm read failed (${original.status})`);
  }
  await loadOrCreateHeifDisplayJpeg(
    originalKey,
    async () => Buffer.from(await original.arrayBuffer()),
  );
}
