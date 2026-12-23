/**
 * Vercel rejects function request bodies over 4.5 MB with a 413 before our
 * route runs, so any image sent through an API route has to fit under that.
 * Files that already fit are sent untouched; larger ones are downscaled and
 * re-encoded in the browser.
 */
export const MAX_FUNCTION_UPLOAD_BYTES = 4 * 1024 * 1024;

/** The image is too big to send and this browser cannot decode it (HEIC
 *  outside Safari, or a corrupt file), so it can't be shrunk either. */
export class ImageShrinkError extends Error {}

const TYPE_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
  webp: "image/webp", heic: "image/heic", heif: "image/heif",
};

/** File.type is empty for .heic on most Windows/Linux browsers. */
export function imageMimeType(file: File): string {
  return file.type || TYPE_BY_EXTENSION[file.name.split(".").pop()?.toLowerCase() ?? ""] || "";
}

function encode(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function shrinkImageForUpload(
  file: File,
  maxWidth: number,
  maxHeight: number,
): Promise<{ blob: Blob; contentType: string }> {
  const sourceType = imageMimeType(file);
  if (file.size <= MAX_FUNCTION_UPLOAD_BYTES) return { blob: file, contentType: sourceType };

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ImageShrinkError("undecodable_image");
  }

  try {
    let scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height);
    for (let attempt = 0; attempt < 5; attempt++, scale *= 0.75) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      // Safari can't encode WebP and silently returns a PNG instead, which is
      // still the right result for a source that may have transparency.
      let out = await encode(canvas, "image/webp", 0.9);
      const mayHaveAlpha = sourceType === "image/png" || sourceType === "image/webp";
      if (out?.type !== "image/webp" && !(mayHaveAlpha && out && out.size <= MAX_FUNCTION_UPLOAD_BYTES)) {
        // JPEG has no alpha: put white, not black, behind transparent pixels.
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        out = await encode(canvas, "image/jpeg", 0.9);
      }
      if (out && out.size <= MAX_FUNCTION_UPLOAD_BYTES) return { blob: out, contentType: out.type };
    }
  } finally {
    bitmap.close();
  }
  throw new ImageShrinkError("still_too_large");
}
