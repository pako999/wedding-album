/**
 * HEIF/HEIC helpers for the Bunny S3 image reader.
 *
 * Sharp's prebuilt libvips includes AVIF, but not the patent-encumbered
 * HEVC decoder needed for iPhone HEIC/HEIF photos. Passing those bytes to
 * Sharp throws `heif: Support for this compression format has not been
 * built in` after the original has already been downloaded.
 */

const HEIF_CONTENT_TYPES = new Set([
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
]);

const HEIF_BRANDS = new Set([
  "heic",
  "heif",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "hevm",
  "hevs",
  "mif1",
  "msf1",
]);

const AVIF_BRANDS = new Set(["avif", "avis"]);

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end)).toLowerCase();
}

function normalizedContentType(value: string | null | undefined): string {
  return (value ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

export function isHeifContentType(value: string | null | undefined): boolean {
  return HEIF_CONTENT_TYPES.has(normalizedContentType(value));
}

export function isHeifStorageKey(key: string): boolean {
  return /\.(heic|heif)$/i.test(key);
}

function isoBmffBrands(bytes: Uint8Array): string[] | null {
  if (bytes.byteLength < 12) return null;
  if (ascii(bytes, 4, 8) !== "ftyp") return null;

  const boxSize = (
    (bytes[0]! << 24) |
    (bytes[1]! << 16) |
    (bytes[2]! << 8) |
    bytes[3]!
  ) >>> 0;
  const limit = Math.min(
    bytes.byteLength,
    boxSize >= 16 ? boxSize : bytes.byteLength,
    128,
  );

  const brands = [ascii(bytes, 8, 12)];
  for (let offset = 16; offset + 4 <= limit; offset += 4) {
    brands.push(ascii(bytes, offset, offset + 4));
  }
  return brands;
}

export function isAvifBytes(bytes: Uint8Array): boolean {
  const brands = isoBmffBrands(bytes);
  return !!brands?.some((brand) => AVIF_BRANDS.has(brand));
}

/** True when the buffer is HEIF/HEIC. AVIF is excluded so Sharp can still resize it. */
export function isHeifBytes(bytes: Uint8Array): boolean {
  const brands = isoBmffBrands(bytes);
  if (!brands || brands.some((brand) => AVIF_BRANDS.has(brand))) return false;
  return brands.some((brand) => HEIF_BRANDS.has(brand));
}

export function isHeifImage(options: {
  key?: string;
  contentType?: string | null;
  bytes?: Uint8Array;
}): boolean {
  if (options.bytes && isAvifBytes(options.bytes)) return false;
  if (options.key && isHeifStorageKey(options.key)) return true;
  if (isHeifContentType(options.contentType)) return true;
  return !!options.bytes && isHeifBytes(options.bytes);
}

export function heifContentType(options: {
  key?: string;
  contentType?: string | null;
}): string {
  const declared = normalizedContentType(options.contentType);
  if (HEIF_CONTENT_TYPES.has(declared)) return declared;
  if (options.key && /\.heif$/i.test(options.key)) return "image/heif";
  return "image/heic";
}

export function isUnsupportedHeifDecodeError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /heif|heic|compression format has not been built in/i.test(message);
}

/** JPEG master derived from a HEIC/HEIF original. Hidden from gallery listings. */
export function heifDisplayCacheKey(originalKey: string): string | null {
  const parts = originalKey.split("/");
  if (parts.length < 3 || parts[0] !== "albums" || !parts[1]) return null;
  const filename = parts[parts.length - 1] ?? "";
  if (!filename || filename === "." || filename === "..") return null;
  const base = filename.replace(/\.(heic|heif|jpe?g|png|webp|gif)$/i, "") || filename;
  return `albums/${parts[1]}/.heif-display/${base}.jpg`;
}
