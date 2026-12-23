/**
 * Server-side storage for host-uploaded artwork: covers, logos, backgrounds,
 * sponsor slides and wedding-page images.
 *
 * These go to the same Bunny S3 zone as guest photos. They used to be written
 * to the legacy Bunny Storage zone with a separate key, so once that key
 * stopped being valid every artwork upload failed with a 401 while guest
 * uploads kept working. Legacy storage is only for installations without S3.
 */
import { isBunnyStorageConfigured, uploadToBunnyStorage } from "@/lib/storage/bunny";
import {
  createBunnyS3PresignedUpload,
  isBunnyS3Configured,
  isBunnyS3Selected,
} from "@/lib/storage/bunny-s3";

export function isAlbumAssetStorageConfigured(): boolean {
  // Fail closed on a partial S3 config, like the guest upload route.
  return isBunnyS3Selected() ? isBunnyS3Configured() : isBunnyStorageConfigured();
}

/** Stores the bytes and returns the URL to persist. For S3 this is a
 *  site-relative path that enforces the album's own access rules. */
export async function storeAlbumAsset(
  key: string,
  bytes: Uint8Array | ArrayBuffer,
  contentType: string,
): Promise<string> {
  const body = new Blob([new Uint8Array(bytes)]);
  if (!isBunnyS3Selected()) {
    return uploadToBunnyStorage(body.stream(), key, contentType, body.size);
  }

  // Same presigned PUT the guests' browsers use.
  const { presignedUrl, publicUrl } = await createBunnyS3PresignedUpload({ key, contentType });
  const res = await fetch(presignedUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body,
  });
  if (!res.ok) {
    const message = await res.text().catch(() => res.statusText);
    throw new Error(`Bunny S3 upload failed (${res.status}): ${message.slice(0, 300)}`);
  }
  return publicUrl;
}
