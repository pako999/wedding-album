import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

/**
 * Idempotent migrations — safe to run on every cold start.
 * Uses IF NOT EXISTS / IF EXISTS so re-running never fails.
 *
 * IMPORTANT: every statement is executed **independently** via `run()`. A
 * single failing statement (e.g. a transient Neon error, or a column add that
 * conflicts on an older DB) must never abort the whole migration and leave the
 * schema half-applied — that previously caused "column X does not exist"
 * errors when a new/restored database was only partially migrated.
 */
export async function runMigrations() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.warn("[migrations] DATABASE_URL not set — skipping migrations");
    return;
  }

  const sql = neon(url);
  let failures = 0;
  let consecutiveTimeouts = 0;
  let aborted = false;

  // A step is a "transient" failure if it's a network/timeout error from
  // the Neon HTTP transport (ETIMEDOUT, ECONNRESET, "fetch failed", 5xx).
  // Those get retried; real SQL errors (constraint violations, syntax) go
  // straight to the failure counter.
  const isTransient = (err: unknown): boolean => {
    if (!err || typeof err !== "object") return false;
    const e = err as Record<string, unknown>;
    const cause = (e.cause as Record<string, unknown> | undefined) ?? {};
    const source = (e.sourceError as Record<string, unknown> | undefined) ?? {};
    const codes = new Set(["ETIMEDOUT", "ECONNRESET", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_SOCKET"]);
    if (typeof e.code === "string" && codes.has(e.code)) return true;
    if (typeof cause.code === "string" && codes.has(cause.code)) return true;
    if (typeof (cause.cause as { code?: string })?.code === "string"
        && codes.has(((cause.cause as { code?: string }).code) ?? "")) return true;
    if (typeof source.message === "string" && source.message.includes("fetch failed")) return true;
    if (typeof e.message === "string" && /fetch failed|ETIMEDOUT|socket|network/i.test(e.message)) return true;
    return false;
  };

  // Run one statement, swallowing (but logging) any error so the next
  // statement still gets a chance to apply. On transient network errors
  // (Neon HTTP timeout) we retry once with a small backoff — most cold-
  // start blips resolve inside a second. If several statements in a row
  // still time out we abort the whole migration to avoid burning ~60
  // more HTTP round-trips against a dead endpoint.
  const run = async (
    label: string,
    fn: (q: NeonQueryFunction<false, false>) => Promise<unknown>,
  ) => {
    if (aborted) return;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await fn(sql);
        consecutiveTimeouts = 0;
        return;
      } catch (err) {
        const transient = isTransient(err);
        if (transient && attempt === 0) {
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }
        failures++;
        console.error(`[migrations] step failed (${label}):`, err);
        if (transient) {
          consecutiveTimeouts++;
          if (consecutiveTimeouts >= 3) {
            aborted = true;
            console.error("[migrations] aborting — 3 consecutive Neon timeouts, DB unreachable");
          }
        } else {
          consecutiveTimeouts = 0;
        }
        return;
      }
    }
  };

  // ── Albums ────────────────────────────────────────────────────────────────
  await run("create albums", (q) => q`
    CREATE TABLE IF NOT EXISTS albums (
      id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      slug             VARCHAR(80) NOT NULL UNIQUE,
      owner_clerk_id   TEXT NOT NULL,
      owner_email      TEXT,
      event_type       TEXT NOT NULL DEFAULT 'wedding',
      couple_name      TEXT NOT NULL,
      wedding_date     TEXT NOT NULL,
      location         TEXT,
      cover_image_url  TEXT,
      password         TEXT,
      is_published     BOOLEAN NOT NULL DEFAULT false,
      plan             TEXT NOT NULL DEFAULT 'free',
      max_photos       INTEGER NOT NULL DEFAULT 50,
      moderation_enabled BOOLEAN NOT NULL DEFAULT false,
      custom_domain    TEXT,
      notify_email     TEXT,
      photo_count      INTEGER NOT NULL DEFAULT 0,
      pending_count    INTEGER NOT NULL DEFAULT 0,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // Columns that may be missing in older / restored databases. Each runs on
  // its own so one failure can't block the others.
  await run("albums.owner_email",       (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS owner_email TEXT`);
  await run("albums.event_type",        (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS event_type TEXT NOT NULL DEFAULT 'wedding'`);
  await run("albums.theme",             (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS theme TEXT NOT NULL DEFAULT 'navy'`);
  await run("albums.pending_count",     (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS pending_count INTEGER NOT NULL DEFAULT 0`);
  await run("albums.cover_image_url",   (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS cover_image_url TEXT`);
  await run("albums.custom_domain",     (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS custom_domain TEXT`);
  await run("albums.notify_email",      (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS notify_email TEXT`);
  await run("albums.stripe_session_id", (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS stripe_session_id TEXT`);
  await run("albums.expires_at",        (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ`);
  await run("albums.film_tier",         (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS film_tier TEXT NOT NULL DEFAULT 'free'`);
  await run("albums.card_headline",     (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS card_headline TEXT`);
  await run("albums.card_subtitle",     (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS card_subtitle TEXT`);
  await run("albums.card_cta",          (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS card_cta TEXT`);
  await run("albums event offer idx",   (q) => q`CREATE INDEX IF NOT EXISTS albums_event_offer_due_idx ON albums (plan, wedding_date)`);
  await run("albums owner idx",         (q) => q`CREATE INDEX IF NOT EXISTS albums_owner_idx ON albums (owner_clerk_id)`);

  // ── Photos ────────────────────────────────────────────────────────────────
  await run("create photos", (q) => q`
    CREATE TABLE IF NOT EXISTS photos (
      id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      album_id            TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      guest_id            TEXT,
      uploader_name       TEXT,
      blob_url            TEXT NOT NULL,
      thumbnail_url       TEXT,
      blur_hash           TEXT,
      cf_stream_video_id  TEXT,
      width               INTEGER,
      height              INTEGER,
      size_bytes          INTEGER,
      mime_type           TEXT,
      original_filename   TEXT,
      status              TEXT NOT NULL DEFAULT 'published',
      caption             TEXT,
      sort_order          INTEGER NOT NULL DEFAULT 0,
      uploaded_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("photos.cf_stream_video_id", (q) => q`ALTER TABLE photos ADD COLUMN IF NOT EXISTS cf_stream_video_id TEXT`);
  await run("photos.moment_id",          (q) => q`ALTER TABLE photos ADD COLUMN IF NOT EXISTS moment_id TEXT`);
  await run("photos album idx",          (q) => q`CREATE INDEX IF NOT EXISTS photos_album_idx ON photos (album_id)`);
  await run("photos status idx",         (q) => q`CREATE INDEX IF NOT EXISTS photos_status_idx ON photos (album_id, status)`);
  await run("photos gallery idx",        (q) => q`CREATE INDEX IF NOT EXISTS photos_album_status_sort_idx ON photos (album_id, status, sort_order)`);

  // ── Moments ───────────────────────────────────────────────────────────────
  await run("create moments", (q) => q`
    CREATE TABLE IF NOT EXISTS moments (
      id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      album_id    TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      name        TEXT NOT NULL,
      sort_order  INTEGER NOT NULL DEFAULT 0,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("moments idx", (q) => q`CREATE INDEX IF NOT EXISTS moments_album_idx ON moments (album_id)`);

  // ── Guests ────────────────────────────────────────────────────────────────
  await run("create guests", (q) => q`
    CREATE TABLE IF NOT EXISTS guests (
      id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      album_id      TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      name          TEXT NOT NULL,
      email         TEXT,
      phone         TEXT,
      session_token TEXT UNIQUE,
      photo_count   INTEGER NOT NULL DEFAULT 0,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // ── Likes ─────────────────────────────────────────────────────────────────
  await run("create photo_likes", (q) => q`
    CREATE TABLE IF NOT EXISTS photo_likes (
      id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      photo_id      TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
      album_id      TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      uploader_name TEXT NOT NULL,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT photo_likes_unique UNIQUE (photo_id, uploader_name)
    )
  `);
  await run("photo_likes idx", (q) => q`CREATE INDEX IF NOT EXISTS photo_likes_photo_idx ON photo_likes (photo_id)`);

  // ── Comments ──────────────────────────────────────────────────────────────
  await run("create photo_comments", (q) => q`
    CREATE TABLE IF NOT EXISTS photo_comments (
      id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      photo_id      TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
      album_id      TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      uploader_name TEXT NOT NULL,
      body          TEXT NOT NULL,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("photo_comments photo idx", (q) => q`CREATE INDEX IF NOT EXISTS photo_comments_photo_idx ON photo_comments (photo_id)`);
  await run("photo_comments album idx", (q) => q`CREATE INDEX IF NOT EXISTS photo_comments_album_idx ON photo_comments (album_id)`);

  // ── Film generations ──────────────────────────────────────────────────────
  await run("create film_generations", (q) => q`
    CREATE TABLE IF NOT EXISTS film_generations (
      id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      album_id      TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      status        TEXT NOT NULL DEFAULT 'queued',
      clips_total   INTEGER NOT NULL DEFAULT 0,
      clips_done    INTEGER NOT NULL DEFAULT 0,
      clips_failed  INTEGER NOT NULL DEFAULT 0,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      completed_at  TIMESTAMPTZ
    )
  `);
  await run("film_generations idx",          (q) => q`CREATE INDEX IF NOT EXISTS film_gen_album_idx ON film_generations (album_id)`);
  await run("film_generations.shotstack_id", (q) => q`ALTER TABLE film_generations ADD COLUMN IF NOT EXISTS shotstack_render_id TEXT`);
  await run("film_generations.video_url",    (q) => q`ALTER TABLE film_generations ADD COLUMN IF NOT EXISTS video_url TEXT`);

  // ── Film clips ────────────────────────────────────────────────────────────
  await run("create film_clips", (q) => q`
    CREATE TABLE IF NOT EXISTS film_clips (
      id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      generation_id   TEXT NOT NULL REFERENCES film_generations(id) ON DELETE CASCADE,
      album_id        TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      photo_id        TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
      photo_url       TEXT NOT NULL,
      fal_request_id  TEXT,
      status          TEXT NOT NULL DEFAULT 'queued',
      video_url       TEXT,
      error_message   TEXT,
      sort_order      INTEGER NOT NULL DEFAULT 0,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      completed_at    TIMESTAMPTZ
    )
  `);
  await run("film_clips gen idx", (q) => q`CREATE INDEX IF NOT EXISTS film_clips_gen_idx ON film_clips (generation_id)`);
  await run("film_clips fal idx", (q) => q`CREATE INDEX IF NOT EXISTS film_clips_fal_idx ON film_clips (fal_request_id)`);
  await run("film_clips status idx", (q) => q`CREATE INDEX IF NOT EXISTS film_clips_status_idx ON film_clips (status)`);
  await run("film_clips album idx", (q) => q`CREATE INDEX IF NOT EXISTS film_clips_album_idx ON film_clips (album_id)`);

  // ── Upload reminders ──────────────────────────────────────────────────────
  await run("create upload_reminders", (q) => q`
    CREATE TABLE IF NOT EXISTS upload_reminders (
      id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      album_id    TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      email       TEXT NOT NULL,
      send_at     TIMESTAMPTZ NOT NULL,
      sent        BOOLEAN NOT NULL DEFAULT false,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("upload_reminders idx", (q) => q`CREATE INDEX IF NOT EXISTS upload_reminders_due_idx ON upload_reminders (sent, send_at)`);

  // ── Bank orders ───────────────────────────────────────────────────────────
  await run("create bank_orders", (q) => q`
    CREATE TABLE IF NOT EXISTS bank_orders (
      id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      album_slug       VARCHAR(80) NOT NULL,
      email            TEXT NOT NULL,
      plan_id          TEXT NOT NULL,
      plan_name        TEXT NOT NULL,
      plan_price       INTEGER NOT NULL,
      billing_name     TEXT,
      billing_address  TEXT,
      billing_city     TEXT,
      billing_tax_id   TEXT,
      status           TEXT NOT NULL DEFAULT 'pending',
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("bank_orders idx",          (q) => q`CREATE INDEX IF NOT EXISTS bank_orders_slug_idx ON bank_orders (album_slug)`);

  // ── Card-payment billing (invoicing data Mollie doesn't collect) ──────────
  await run("create card_billing", (q) => q`
    CREATE TABLE IF NOT EXISTS card_billing (
      id                 TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      mollie_payment_id  TEXT NOT NULL UNIQUE,
      album_slug         VARCHAR(80) NOT NULL,
      name               TEXT,
      email              TEXT,
      phone              TEXT,
      address            TEXT,
      postal_code        TEXT,
      city               TEXT,
      company_name       TEXT,
      tax_id             TEXT,
      created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("card_billing idx", (q) => q`CREATE INDEX IF NOT EXISTS card_billing_payment_idx ON card_billing (mollie_payment_id)`);
  await run("bank_orders.company_name", (q) => q`ALTER TABLE bank_orders ADD COLUMN IF NOT EXISTS billing_company_name TEXT`);
  await run("bank_orders.email",        (q) => q`ALTER TABLE bank_orders ADD COLUMN IF NOT EXISTS billing_email TEXT`);

  // ── Printed-stand orders (physical fulfilment) ────────────────────────────
  // New table rather than columns on bank_orders / card_billing — see the
  // note on standOrders in schema.ts for why that distinction matters here.
  await run("create stand_orders", (q) => q`
    CREATE TABLE IF NOT EXISTS stand_orders (
      id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      album_slug       VARCHAR(80) NOT NULL,
      source           TEXT NOT NULL,
      order_ref        TEXT,
      plan_id          TEXT,
      plan_name        TEXT,
      plan_cents       INTEGER,
      variant          TEXT NOT NULL,
      qty              INTEGER NOT NULL,
      stands_cents     INTEGER NOT NULL,
      ship_cents       INTEGER NOT NULL,
      ship_carrier     TEXT,
      ship_country     VARCHAR(2),
      ship_customs     BOOLEAN NOT NULL DEFAULT FALSE,
      total_cents      INTEGER NOT NULL,
      recipient_name   TEXT,
      recipient_phone  TEXT,
      recipient_email  TEXT,
      address          TEXT,
      postal_code      TEXT,
      city             TEXT,
      company_name     TEXT,
      tax_id           TEXT,
      status           TEXT NOT NULL DEFAULT 'pending',
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("stand_orders slug idx",   (q) => q`CREATE INDEX IF NOT EXISTS stand_orders_slug_idx ON stand_orders (album_slug)`);
  await run("stand_orders status idx", (q) => q`CREATE INDEX IF NOT EXISTS stand_orders_status_idx ON stand_orders (status)`);

  // ── Event moderation & permission flags (see lib/album-flags.ts) ──────────
  await run("flags.allow_photos",     (q) => q`ALTER TABLE album_feature_flags ADD COLUMN IF NOT EXISTS allow_photos BOOLEAN NOT NULL DEFAULT TRUE`);
  await run("flags.allow_videos",     (q) => q`ALTER TABLE album_feature_flags ADD COLUMN IF NOT EXISTS allow_videos BOOLEAN NOT NULL DEFAULT TRUE`);
  await run("flags.album_permission", (q) => q`ALTER TABLE album_feature_flags ADD COLUMN IF NOT EXISTS album_permission TEXT NOT NULL DEFAULT 'view_upload'`);
  await run("flags.disable_download", (q) => q`ALTER TABLE album_feature_flags ADD COLUMN IF NOT EXISTS disable_download BOOLEAN NOT NULL DEFAULT FALSE`);
  await run("flags.disable_likes",    (q) => q`ALTER TABLE album_feature_flags ADD COLUMN IF NOT EXISTS disable_likes BOOLEAN NOT NULL DEFAULT FALSE`);

  // ── Wall collaborators (wall-scoped co-managers) ──────────────────────────
  await run("create wall_collaborators", (q) => q`
    CREATE TABLE IF NOT EXISTS wall_collaborators (
      id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      album_id    TEXT NOT NULL,
      email       TEXT NOT NULL,
      invited_by  TEXT,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("wall_collaborators idx",    (q) => q`CREATE INDEX IF NOT EXISTS wall_collaborators_album_idx ON wall_collaborators (album_id)`);
  await run("wall_collaborators unique", (q) => q`CREATE UNIQUE INDEX IF NOT EXISTS wall_collaborators_album_email ON wall_collaborators (album_id, email)`);

  // ── Album appearance & welcome screen ─────────────────────────────────────
  await run("create album_appearance", (q) => q`
    CREATE TABLE IF NOT EXISTS album_appearance (
      album_id        TEXT PRIMARY KEY,
      logo_url        TEXT,
      accent_color    VARCHAR(9),
      background_url  TEXT,
      welcome_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      welcome_title   TEXT,
      welcome_text    TEXT,
      welcome_button  TEXT,
      welcome_bg_url  TEXT,
      welcome_font    VARCHAR(16) NOT NULL DEFAULT 'elegant',
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // ── Discount codes ────────────────────────────────────────────────────────
  await run("create discount_codes", (q) => q`
    CREATE TABLE IF NOT EXISTS discount_codes (
      id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      code        VARCHAR(50) NOT NULL UNIQUE,
      percent_off INTEGER NOT NULL,
      max_uses    INTEGER,
      used_count  INTEGER NOT NULL DEFAULT 0,
      expires_at  TIMESTAMPTZ,
      is_active   BOOLEAN NOT NULL DEFAULT true,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("discount_codes idx", (q) => q`CREATE INDEX IF NOT EXISTS discount_codes_code_idx ON discount_codes (code)`);
  // Add the affiliate link column on older DBs that pre-date the partner program.
  await run("discount_codes add affiliate_id", (q) => q`
    ALTER TABLE discount_codes ADD COLUMN IF NOT EXISTS affiliate_id TEXT
  `);
  await run("discount_codes affiliate idx", (q) => q`CREATE INDEX IF NOT EXISTS discount_codes_affiliate_idx ON discount_codes (affiliate_id)`);

  // ── Black Friday 2026 promo code ──────────────────────────────────────────
  // 30% off every plan. Seeded idempotently: ON CONFLICT DO NOTHING means a
  // redeploy never resets its usage count, and admin can deactivate, re-price
  // or extend it afterwards without this seed overriding the change. To turn
  // "limited packages" into a real cap, set max_uses to a number here (or in
  // the admin panel); null = unlimited. Expiry is end of Cyber Monday (UTC).
  await run("seed BLACKFRIDAY code", (q) => q`
    INSERT INTO discount_codes (code, percent_off, max_uses, expires_at, is_active)
    VALUES ('BLACKFRIDAY', 30, NULL, '2026-12-01T23:59:59Z', true)
    ON CONFLICT (code) DO NOTHING
  `);

  // ── Black Friday 40% checkout code ──────────────────────────────────────
  // BLACK40 is a separate, reusable 40% code. Keep the existing BLACKFRIDAY
  // 30% campaign intact. No expiry or usage cap unless changed by an admin.
  // Provide id explicitly: older databases may not have a DB-side id default.
  await run("seed BLACK40 code", (q) => q`
    INSERT INTO discount_codes (id, code, percent_off, max_uses, expires_at, is_active)
    VALUES (gen_random_uuid()::text, 'BLACK40', 40, NULL, NULL, true)
    ON CONFLICT (code) DO NOTHING
  `);

  // ── Marketing contacts (registered-user promo suppression list) ───────────
  // Clerk has no unsubscribe field, so promotional email to registered users
  // consults this table. A row with unsubscribed_at set = do not send promo.
  await run("create marketing_contacts", (q) => q`
    CREATE TABLE IF NOT EXISTS marketing_contacts (
      id                TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      email             TEXT NOT NULL,
      clerk_user_id     TEXT,
      locale            VARCHAR(5),
      unsubscribe_token TEXT NOT NULL DEFAULT gen_random_uuid()::text,
      unsubscribed_at   TIMESTAMPTZ,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("marketing_contacts email unique", (q) => q`CREATE UNIQUE INDEX IF NOT EXISTS marketing_contacts_email_unique ON marketing_contacts (email)`);
  await run("marketing_contacts token unique", (q) => q`CREATE UNIQUE INDEX IF NOT EXISTS marketing_contacts_unsubscribe_token_unique ON marketing_contacts (unsubscribe_token)`);

  // ── Affiliates ────────────────────────────────────────────────────────────
  await run("create affiliates", (q) => q`
    CREATE TABLE IF NOT EXISTS affiliates (
      id                       TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      clerk_user_id            TEXT,
      email                    TEXT NOT NULL UNIQUE,
      name                     TEXT NOT NULL,
      website                  TEXT,
      paypal_email             TEXT,
      bank_iban                TEXT,
      referral_code            VARCHAR(32) NOT NULL UNIQUE,
      commission_rate          INTEGER NOT NULL DEFAULT 20,
      cookie_days              INTEGER NOT NULL DEFAULT 30,
      status                   TEXT NOT NULL DEFAULT 'pending',
      preferred_locale         TEXT NOT NULL DEFAULT 'sl',
      promotion_plan           TEXT,
      notes                    TEXT,
      total_clicks             INTEGER NOT NULL DEFAULT 0,
      total_conversions        INTEGER NOT NULL DEFAULT 0,
      total_earnings_cents     INTEGER NOT NULL DEFAULT 0,
      pending_balance_cents    INTEGER NOT NULL DEFAULT 0,
      available_balance_cents  INTEGER NOT NULL DEFAULT 0,
      approved_at              TIMESTAMPTZ,
      created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("affiliates clerk idx", (q) => q`CREATE INDEX IF NOT EXISTS affiliates_clerk_idx ON affiliates (clerk_user_id)`);
  await run("affiliates code idx", (q) => q`CREATE INDEX IF NOT EXISTS affiliates_code_idx ON affiliates (referral_code)`);
  await run("affiliates status idx", (q) => q`CREATE INDEX IF NOT EXISTS affiliates_status_idx ON affiliates (status)`);
  await run("affiliates.instagram_url", (q) => q`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS instagram_url TEXT`);
  await run("affiliates.facebook_url",  (q) => q`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS facebook_url TEXT`);
  await run("affiliates.x_url",         (q) => q`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS x_url TEXT`);
  await run("affiliates.tiktok_url",    (q) => q`ALTER TABLE affiliates ADD COLUMN IF NOT EXISTS tiktok_url TEXT`);

  await run("create affiliate_clicks", (q) => q`
    CREATE TABLE IF NOT EXISTS affiliate_clicks (
      id                           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      affiliate_id                 TEXT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
      ip_address                   TEXT,
      user_agent                   TEXT,
      referrer_url                 TEXT,
      landing_page                 TEXT,
      converted_mollie_payment_id  TEXT,
      converted_at                 TIMESTAMPTZ,
      clicked_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("clicks affiliate idx", (q) => q`CREATE INDEX IF NOT EXISTS clicks_affiliate_idx ON affiliate_clicks (affiliate_id)`);
  await run("clicks at idx", (q) => q`CREATE INDEX IF NOT EXISTS clicks_clicked_at_idx ON affiliate_clicks (clicked_at)`);

  await run("create affiliate_commissions", (q) => q`
    CREATE TABLE IF NOT EXISTS affiliate_commissions (
      id                       TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      affiliate_id             TEXT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
      mollie_payment_id        TEXT NOT NULL UNIQUE,
      album_slug               TEXT,
      customer_email           TEXT,
      order_description        TEXT,
      order_currency           TEXT NOT NULL DEFAULT 'EUR',
      order_amount_cents       INTEGER NOT NULL,
      commission_rate          INTEGER NOT NULL,
      commission_amount_cents  INTEGER NOT NULL,
      status                   TEXT NOT NULL DEFAULT 'pending',
      lock_until               TIMESTAMPTZ NOT NULL,
      approved_at              TIMESTAMPTZ,
      paid_at                  TIMESTAMPTZ,
      cancelled_at             TIMESTAMPTZ,
      cancel_reason            TEXT,
      email_sent_at            TIMESTAMPTZ,
      created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("commissions affiliate idx", (q) => q`CREATE INDEX IF NOT EXISTS commissions_affiliate_idx ON affiliate_commissions (affiliate_id)`);
  await run("commissions status idx", (q) => q`CREATE INDEX IF NOT EXISTS commissions_status_idx ON affiliate_commissions (status)`);
  await run("commissions lock idx", (q) => q`CREATE INDEX IF NOT EXISTS commissions_lock_idx ON affiliate_commissions (lock_until)`);

  await run("create affiliate_payouts", (q) => q`
    CREATE TABLE IF NOT EXISTS affiliate_payouts (
      id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      affiliate_id  TEXT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
      amount_cents  INTEGER NOT NULL,
      currency      TEXT NOT NULL DEFAULT 'EUR',
      method        TEXT NOT NULL,
      reference     TEXT,
      status        TEXT NOT NULL DEFAULT 'requested',
      notes         TEXT,
      processed_at  TIMESTAMPTZ,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("payouts affiliate idx", (q) => q`CREATE INDEX IF NOT EXISTS payouts_affiliate_idx ON affiliate_payouts (affiliate_id)`);

  await run("create user_plan_overrides", (q) => q`
    CREATE TABLE IF NOT EXISTS user_plan_overrides (
      clerk_id     TEXT PRIMARY KEY,
      plan         TEXT NOT NULL,
      max_photos   INTEGER NOT NULL,
      film_tier    TEXT NOT NULL DEFAULT 'free',
      days_access  INTEGER,
      comp_tag     TEXT,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // Wedding Premium promise: unlimited media and no expiry. Safe, idempotent
  // backfill for every existing paid/comp Premium album and account grant.
  await run("backfill Wedding Premium unlimited entitlements", (q) => q`
    UPDATE albums
       SET max_photos = 2000000000,
           expires_at = NULL
     WHERE plan = 'premium'
       AND (max_photos <> 2000000000 OR expires_at IS NOT NULL)
  `);
  await run("backfill Wedding Premium account grants", (q) => q`
    UPDATE user_plan_overrides
       SET max_photos = 2000000000,
           days_access = NULL
     WHERE plan = 'premium'
       AND (max_photos <> 2000000000 OR days_access IS NOT NULL)
  `);

  await run("create user_meta", (q) => q`
    CREATE TABLE IF NOT EXISTS user_meta (
      clerk_id    TEXT PRIMARY KEY,
      country     VARCHAR(2),
      source      VARCHAR(20) NOT NULL DEFAULT 'ip',
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await run("create onboarding_reminders", (q) => q`
    CREATE TABLE IF NOT EXISTS onboarding_reminders (
      clerk_id  TEXT PRIMARY KEY,
      email     TEXT NOT NULL,
      sent_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await run("create user_attribution", (q) => q`
    CREATE TABLE IF NOT EXISTS user_attribution (
      clerk_id      TEXT PRIMARY KEY,
      channel       VARCHAR(24),
      utm_source    TEXT,
      utm_medium    TEXT,
      utm_campaign  TEXT,
      utm_term      TEXT,
      utm_content   TEXT,
      gclid         TEXT,
      fbclid        TEXT,
      affiliate_ref TEXT,
      referral_code TEXT,
      referrer_url  TEXT,
      landing_page  TEXT,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // user_plan_overrides are persistent admin account grants. Older code
  // deleted them after the first materialized gallery; runtime entitlement
  // reconciliation safely restores those historical grants when needed.

  // Bump affiliate cookie window 30 -> 60 days. Schema default is 60 for
  // new rows; this catches any existing rows still on the old default.
  // Safe to re-run; only touches rows still at exactly 30.
  await run("bump affiliate cookie_days 30 to 60", (q) => q`
    UPDATE affiliates
       SET cookie_days = 60
     WHERE cookie_days = 30
  `);

  // Backfill: publish any admin-created placeholder galleries that were
  // accidentally inserted with is_published = false before the
  // visibility fix. Safe to re-run — it only touches placeholders.
  await run("publish admin-grant placeholders", (q) => q`
    UPDATE albums
       SET is_published = true
     WHERE is_published = false
       AND (stripe_session_id LIKE 'admin-grant:%'
         OR stripe_session_id IN ('comp:influencer','comp:sponsor'))
  `);

  // ── Referral engine (P0) ──────────────────────────────────────────────────
  await run("add albums.referral_code", (q) => q`
    ALTER TABLE albums ADD COLUMN IF NOT EXISTS referral_code VARCHAR(20)
  `);
  // Uniqueness via CREATE UNIQUE INDEX IF NOT EXISTS — Postgres has no
  // IF NOT EXISTS for ADD CONSTRAINT, so the previous form errored 42P07
  // on EVERY cold start once the constraint existed. A constraint's
  // backing index shares its name, so IF NOT EXISTS is a clean no-op on
  // DBs that already have the constraint.
  await run("add albums.referral_code unique", (q) => q`
    CREATE UNIQUE INDEX IF NOT EXISTS albums_referral_code_key ON albums (referral_code)
  `);
  await run("add albums.referral_code idx", (q) => q`
    CREATE INDEX IF NOT EXISTS albums_referral_code_idx ON albums (referral_code)
  `);
  await run("add albums.referral_source_album_id", (q) => q`
    ALTER TABLE albums ADD COLUMN IF NOT EXISTS referral_source_album_id TEXT
  `);
  await run("add albums.referral_touchpoint", (q) => q`
    ALTER TABLE albums ADD COLUMN IF NOT EXISTS referral_touchpoint VARCHAR(30)
  `);
  await run("create guest_emails", (q) => q`
    CREATE TABLE IF NOT EXISTS guest_emails (
      id                 TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      album_id           TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      email              TEXT NOT NULL,
      marketing_consent  BOOLEAN NOT NULL DEFAULT FALSE,
      consent_timestamp  TIMESTAMPTZ,
      locale             VARCHAR(5),
      created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("guest_emails unique", (q) => q`
    CREATE UNIQUE INDEX IF NOT EXISTS guest_emails_album_email_unique ON guest_emails (album_id, email)
  `);
  await run("guest_emails album idx", (q) => q`
    CREATE INDEX IF NOT EXISTS guest_emails_album_idx ON guest_emails (album_id)
  `);
  await run("create referral_conversions", (q) => q`
    CREATE TABLE IF NOT EXISTS referral_conversions (
      id                    TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      source_album_id       TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      new_user_clerk_id     TEXT NOT NULL,
      new_album_id          TEXT REFERENCES albums(id) ON DELETE SET NULL,
      touchpoint            VARCHAR(30),
      converted_to_paid_at  TIMESTAMPTZ,
      created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("refc source idx", (q) => q`CREATE INDEX IF NOT EXISTS refc_source_idx ON referral_conversions (source_album_id)`);
  await run("refc new_user idx", (q) => q`CREATE INDEX IF NOT EXISTS refc_new_user_idx ON referral_conversions (new_user_clerk_id)`);

  // ── Album default gallery language ────────────────────────────────────────
  await run("albums.default_lang", (q) => q`
    ALTER TABLE albums ADD COLUMN IF NOT EXISTS default_lang VARCHAR(5) NOT NULL DEFAULT 'sl'
  `);
  // Backfill from location country/city names. ASCII-safe substrings only
  // (this file must stay ASCII for Turbopack): 'sterreich' catches
  // Oesterreich/Österreich via suffix, 'espa' catches Espana/España via
  // prefix. Only touches rows still on the 'sl' default so a manual
  // change is never overwritten on re-run.
  await run("backfill albums.default_lang", (q) => q`
    UPDATE albums SET default_lang = CASE
      WHEN location ILIKE '%hrvat%' OR location ILIKE '%croat%' OR location ILIKE '%kroat%'
        OR location ILIKE '%zagreb%' OR location ILIKE '%split%' OR location ILIKE '%rijeka%'
        OR location ILIKE '%osijek%' OR location ILIKE '%sisak%' OR location ILIKE '%zadar%'
        OR location ILIKE '%dubrovnik%' THEN 'hr'
      WHEN location ILIKE '%srbij%' OR location ILIKE '%serbi%' OR location ILIKE '%beograd%'
        OR location ILIKE '%belgrad%' OR location ILIKE '%novi sad%' OR location ILIKE '%kragujevac%' THEN 'sr'
      WHEN location ILIKE '%deutsch%' OR location ILIKE '%german%' OR location ILIKE '%sterreich%'
        OR location ILIKE '%austria%' OR location ILIKE '%schweiz%' OR location ILIKE '%switzerland%'
        OR location ILIKE '%berlin%' OR location ILIKE '%wien%' OR location ILIKE '%hamburg%' THEN 'de'
      WHEN location ILIKE '%espa%' OR location ILIKE '%spain%' OR location ILIKE '%spanien%'
        OR location ILIKE '%madrid%' OR location ILIKE '%barcelona%' OR location ILIKE '%valencia%' THEN 'es'
      ELSE default_lang
    END
    WHERE default_lang = 'sl' AND location IS NOT NULL
  `);

  // ── Referral engine (P1) — guest email sequence tracking ─────────────────
  await run("guest_emails.d3_sent_at",         (q) => q`ALTER TABLE guest_emails ADD COLUMN IF NOT EXISTS d3_sent_at TIMESTAMPTZ`);
  await run("guest_emails.d21_sent_at",        (q) => q`ALTER TABLE guest_emails ADD COLUMN IF NOT EXISTS d21_sent_at TIMESTAMPTZ`);
  await run("guest_emails.unsubscribed_at",    (q) => q`ALTER TABLE guest_emails ADD COLUMN IF NOT EXISTS unsubscribed_at TIMESTAMPTZ`);
  await run("guest_emails.unsubscribe_token",  (q) => q`ALTER TABLE guest_emails ADD COLUMN IF NOT EXISTS unsubscribe_token TEXT`);
  // Backfill tokens for existing rows so day-3/day-21 sends can already include an unsubscribe link.
  await run("guest_emails backfill tokens", (q) => q`
    UPDATE guest_emails
       SET unsubscribe_token = gen_random_uuid()::text
     WHERE unsubscribe_token IS NULL
  `);
  await run("guest_emails.unsubscribe_token unique", (q) => q`
    CREATE UNIQUE INDEX IF NOT EXISTS guest_emails_unsubscribe_token_unique ON guest_emails (unsubscribe_token)
  `);
  await run("guest_emails d3 due idx",  (q) => q`CREATE INDEX IF NOT EXISTS guest_emails_d3_due_idx  ON guest_emails (d3_sent_at)`);
  await run("guest_emails d21 due idx", (q) => q`CREATE INDEX IF NOT EXISTS guest_emails_d21_due_idx ON guest_emails (d21_sent_at)`);

  // ── Photo Wall access token ───────────────────────────────────────────────
  // A secret separate from `slug` so the wall link (displayed all night on
  // a shared venue TV) can never be derived from the main gallery link, or
  // vice versa. Backfilled for every pre-existing album so the dashboard
  // always has a token to show immediately, no lazy on-demand generation.
  await run("albums.wall_token", (q) => q`ALTER TABLE albums ADD COLUMN IF NOT EXISTS wall_token TEXT`);
  await run("backfill albums.wall_token", (q) => q`
    UPDATE albums
       SET wall_token = REPLACE(gen_random_uuid()::text, '-', '')
     WHERE wall_token IS NULL
  `);
  await run("albums.wall_token unique", (q) => q`
    CREATE UNIQUE INDEX IF NOT EXISTS albums_wall_token_unique ON albums (wall_token)
  `);

  // ── Photo Wall sponsor slides ─────────────────────────────────────────────
  await run("create wall_sponsors", (q) => q`
    CREATE TABLE IF NOT EXISTS wall_sponsors (
      id          TEXT PRIMARY KEY,
      album_id    TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      image_url   TEXT NOT NULL,
      caption     TEXT,
      sort_order  INTEGER NOT NULL DEFAULT 0,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("wall_sponsors idx", (q) => q`
    CREATE INDEX IF NOT EXISTS wall_sponsors_album_idx ON wall_sponsors (album_id)
  `);

  // ── Per-album feature flags ───────────────────────────────────────────────
  // Own table, never columns on `albums` — see the note in schema.ts.
  await run("create album_feature_flags", (q) => q`
    CREATE TABLE IF NOT EXISTS album_feature_flags (
      album_id            TEXT PRIMARY KEY REFERENCES albums(id) ON DELETE CASCADE,
      guest_data_capture  BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // ── Public gallery header visibility ─────────────────────────────────────
  await run("create album_header_settings", (q) => q`
    CREATE TABLE IF NOT EXISTS album_header_settings (
      album_id          TEXT PRIMARY KEY REFERENCES albums(id) ON DELETE CASCADE,
      show_event_name   BOOLEAN NOT NULL DEFAULT TRUE,
      show_event_type   BOOLEAN NOT NULL DEFAULT TRUE,
      show_event_date   BOOLEAN NOT NULL DEFAULT TRUE,
      event_time        VARCHAR(5),
      cover_position_y  INTEGER NOT NULL DEFAULT 50,
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("album_header_settings.show_event_name", (q) => q`
    ALTER TABLE album_header_settings ADD COLUMN IF NOT EXISTS show_event_name BOOLEAN NOT NULL DEFAULT TRUE
  `);
  await run("album_header_settings.show_event_type", (q) => q`
    ALTER TABLE album_header_settings ADD COLUMN IF NOT EXISTS show_event_type BOOLEAN NOT NULL DEFAULT TRUE
  `);
  await run("album_header_settings.show_event_date", (q) => q`
    ALTER TABLE album_header_settings ADD COLUMN IF NOT EXISTS show_event_date BOOLEAN NOT NULL DEFAULT TRUE
  `);
  await run("album_header_settings.event_time", (q) => q`
    ALTER TABLE album_header_settings ADD COLUMN IF NOT EXISTS event_time VARCHAR(5)
  `);
  await run("album_header_settings.cover_position_y", (q) => q`
    ALTER TABLE album_header_settings ADD COLUMN IF NOT EXISTS cover_position_y INTEGER NOT NULL DEFAULT 50
  `);

  // ── Event lead capture ────────────────────────────────────────────────────
  await run("create event_leads", (q) => q`
    CREATE TABLE IF NOT EXISTS event_leads (
      id                 TEXT PRIMARY KEY,
      album_id           TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      first_name         TEXT NOT NULL,
      last_name          TEXT NOT NULL,
      email              TEXT NOT NULL,
      marketing_consent  BOOLEAN NOT NULL DEFAULT FALSE,
      consent_timestamp  TIMESTAMPTZ,
      consent_text       TEXT,
      locale             VARCHAR(5),
      created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await run("event_leads idx", (q) => q`
    CREATE INDEX IF NOT EXISTS event_leads_album_idx ON event_leads (album_id)
  `);
  await run("event_leads unique", (q) => q`
    CREATE UNIQUE INDEX IF NOT EXISTS event_leads_album_email_unique ON event_leads (album_id, email)
  `);

  // ── Owner lifecycle emails ───────────────────────────────────────────────
  // One durable receipt per user/album + message type prevents duplicate
  // delivery when Vercel retries a cron invocation.
  await run("create lifecycle_email_reminders", (q) => q`
    CREATE TABLE IF NOT EXISTS lifecycle_email_reminders (
      scope_id   TEXT NOT NULL,
      kind       VARCHAR(40) NOT NULL,
      email      TEXT NOT NULL,
      claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      sent_at    TIMESTAMPTZ,
      PRIMARY KEY (scope_id, kind)
    )
  `);

  // Backfill: give every existing album a referral code. Done in the DB
  // (not app-side) so we don't need N round-trips. Uses UPPER + regex
  // fold + album.id suffix for uniqueness.
  //
  // The name part is capped at 17 chars (17 + '-' + 2 = 20 = the
  // VARCHAR(20) column limit) — the uncapped version threw 22001
  // "value too long" for any long couple name, which failed the WHOLE
  // UPDATE and left every NULL row NULL forever, erroring on each cold
  // start. BTRIM drops a trailing hyphen the LEFT() cut can leave;
  // names that fold to nothing (emoji-only) fall back to 'GALLERY'.
  await run("backfill album referral_code", (q) => q`
    UPDATE albums
       SET referral_code = (
             COALESCE(
               NULLIF(BTRIM(LEFT(UPPER(REGEXP_REPLACE(couple_name, '[^A-Za-z0-9]+', '-', 'g')), 17), '-'), ''),
               'GALLERY'
             )
             || '-' || UPPER(SUBSTRING(id, 1, 2))
           )
     WHERE referral_code IS NULL
       AND couple_name IS NOT NULL
       AND couple_name <> ''
  `);

  if (failures === 0) {
    console.log("[migrations] ✓ DB schema up to date");
  } else {
    console.warn(`[migrations] completed with ${failures} failed step(s) — see logs above`);
  }
}
