import { neon } from "@neondatabase/serverless";

/**
 * Paid storage extension: €10 keeps an expiring gallery for one more year.
 *
 * Deliberately separate from plan purchases. The payment is never written to
 * albums.stripeSessionId: that column guards the original plan purchase, and
 * replacing it would let a replayed plan webhook reset the extended expiry.
 */
export const EXTENSION_PLAN_ID = "extend_year";
export const EXTENSION_PRICE_CENTS = 1000;
export const EXTENSION_DAYS = 365;
/** Customers are warned, and offered the extension, this long before expiry. */
export const EXPIRY_WARNING_DAYS = 14;
/** The checkout opens a little earlier than the email. It closes again once
 *  the gallery is extended, so a second click cannot buy a second year. */
const EXTENSION_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;

export interface ExtendableAlbum {
  plan: string;
  expiresAt: Date | null;
  photoCount: number;
  pendingCount: number;
}

export type ExtensionState = "available" | "not_paid_plan" | "never_expires" | "too_early" | "media_gone";

export function extensionState(album: ExtendableAlbum, now = new Date()): ExtensionState {
  if (album.plan === "free") return "not_paid_plan";
  if (!album.expiresAt) return "never_expires";
  if (album.expiresAt.getTime() - now.getTime() > EXTENSION_WINDOW_DAYS * DAY_MS) return "too_early";
  // Never charge for storing files that have already been deleted.
  if (album.expiresAt <= now && album.photoCount + album.pendingCount <= 0) return "media_gone";
  return "available";
}

export function extendedExpiry(expiresAt: Date, now = new Date()): Date {
  return new Date(Math.max(expiresAt.getTime(), now.getTime()) + EXTENSION_DAYS * DAY_MS);
}

/**
 * Dates here sit inside sentences ("do 20. 12. 2026"). Intl returns Slovenian
 * and Serbian month names in the nominative, so those languages use numbers.
 */
export function extensionDate(date: Date, lang: string): string {
  const numeric = lang === "sl" || lang === "hr" || lang === "sr";
  const parts = new Intl.DateTimeFormat(numeric || lang === "en" ? "en-GB" : lang, {
    day: "numeric", month: numeric ? "numeric" : "long", year: "numeric", timeZone: "Europe/Ljubljana",
  });
  if (!numeric) return parts.format(date);
  const get = (type: string) => parts.formatToParts(date).find((part) => part.type === type)?.value ?? "";
  return `${Number(get("day"))}. ${Number(get("month"))}. ${get("year")}`;
}

function client() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL not configured");
  return neon(url);
}

let readyPromise: Promise<void> | null = null;

async function ensureTable() {
  if (!readyPromise) {
    readyPromise = (async () => {
      const sql = client();
      await sql`
        CREATE TABLE IF NOT EXISTS album_extensions (
          payment_id TEXT PRIMARY KEY,
          album_id   TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          applied_at TIMESTAMPTZ
        )
      `;
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  await readyPromise;
}

/** Remember an opened checkout so the return page can find its payment. */
export async function recordExtensionPayment(paymentId: string, albumId: string): Promise<void> {
  await ensureTable();
  const sql = client();
  await sql`
    INSERT INTO album_extensions (payment_id, album_id)
    VALUES (${paymentId}, ${albumId})
    ON CONFLICT (payment_id) DO NOTHING
  `;
}

export async function latestExtensionPayment(albumId: string): Promise<string | null> {
  await ensureTable();
  const sql = client();
  const rows = await sql`
    SELECT payment_id FROM album_extensions
    WHERE album_id = ${albumId}
    ORDER BY created_at DESC
    LIMIT 1
  `;
  return (rows[0]?.payment_id as string | undefined) ?? null;
}

/**
 * Add one year for a PAID payment, exactly once. The webhook and the return
 * page can both call this at the same time: claiming the payment and moving
 * the expiry are one SQL statement, so only the first caller changes anything.
 * Returns whether this call was the one that applied it.
 */
export async function applyExtension(paymentId: string, albumId: string): Promise<boolean> {
  await ensureTable();
  const sql = client();
  const rows = await sql`
    WITH claimed AS (
      INSERT INTO album_extensions (payment_id, album_id, applied_at)
      VALUES (${paymentId}, ${albumId}, NOW())
      ON CONFLICT (payment_id) DO UPDATE SET applied_at = NOW()
        WHERE album_extensions.applied_at IS NULL
      RETURNING album_id
    )
    UPDATE albums
    SET expires_at = GREATEST(albums.expires_at, NOW() AT TIME ZONE 'UTC') + make_interval(days => ${EXTENSION_DAYS}::int)
    FROM claimed
    WHERE albums.id::text = claimed.album_id AND albums.expires_at IS NOT NULL
    RETURNING albums.id
  `;
  return rows.length > 0;
}
