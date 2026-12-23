import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();

async function read(file) {
  return fs.readFile(path.join(root, file), "utf8");
}

async function readTsxTree(directory) {
  const absolute = path.join(root, directory);
  const entries = await fs.readdir(absolute, { withFileTypes: true });
  const chunks = await Promise.all(
    entries.map(async (entry) => {
      const relative = path.join(directory, entry.name);
      if (entry.isDirectory()) return readTsxTree(relative);
      return entry.name.endsWith(".tsx") ? read(relative) : "";
    }),
  );
  return chunks.join("\n");
}

function requireMatch(name, text, pattern, hint) {
  if (!pattern.test(text)) {
    throw new Error(`FAIL: ${name} — ${hint}`);
  }
  console.log(`PASS: ${name}`);
}

function requireAbsent(name, text, pattern, hint) {
  if (pattern.test(text)) {
    throw new Error(`FAIL: ${name} — ${hint}`);
  }
  console.log(`PASS: ${name}`);
}

function requireOccurrences(name, text, pattern, expected, hint) {
  const flags = pattern.flags.includes("g")
    ? pattern.flags
    : `${pattern.flags}g`;
  const matches = text.match(new RegExp(pattern.source, flags)) ?? [];
  if (matches.length !== expected) {
    throw new Error(
      `FAIL: ${name} — ${hint} (expected ${expected}, found ${matches.length})`,
    );
  }
  console.log(`PASS: ${name}`);
}

const files = {
  legacyUpload: await read("app/api/albums/[slug]/upload/route.ts"),
  uploadUrl: await read("app/api/albums/[slug]/upload-url/route.ts"),
  saveUpload: await read("app/api/albums/[slug]/save-upload/route.ts"),
  legacyGateway: await read("app/api/albums/[slug]/bunny-upload/route.ts"),
  legacyDownload: await read("app/api/albums/[slug]/download/route.ts"),
  zipDownloader: await read("components/dashboard/ZipDownloader.tsx"),
  downloadUrls: await read("app/api/albums/[slug]/download-urls/route.ts"),
  albumPage: await read("app/[slug]/page.tsx"),
  albumDashboardPage: await read("app/dashboard/[slug]/page.tsx"),
  albumGuestView: await read("components/album/AlbumGuestView.tsx"),
  uploadModal: await read("components/album/UploadModal.tsx"),
  translations: await read("lib/i18n/translations.ts"),
  moderationNotice: await read(
    "components/dashboard/ModerationEnabledNotice.tsx",
  ),
  eventModeration: await read("components/dashboard/EventModerationCard.tsx"),
  slideshow: await read("components/album/Slideshow.tsx"),
  bunny: await read("lib/storage/bunny.ts"),
  albumHeaderSettings: await read("lib/album-header-settings.ts"),
  shrinkImage: await read("lib/shrink-image-for-upload.ts"),
  photoWallCard: await read("components/dashboard/PhotoWallCard.tsx"),
  coverPhotoSettings: await read("components/dashboard/CoverPhotoSettings.tsx"),
  coverRoute: await read("app/api/albums/[slug]/cover/route.ts"),
  proxy: await read("proxy.ts"),
  resolveDomain: await read("app/api/resolve-domain/route.ts"),
  siteDomains: await read("lib/site-domains.ts"),
  urls: await read("lib/urls.ts"),
  og: await read("lib/og.ts"),
  rootLayout: await read("app/layout.tsx"),
  clerkProvider: await read("components/GuestcamClerkProvider.tsx"),
  vercelConfig: await read("vercel.json"),
  clerkWebhook: await read("app/api/webhooks/clerk/route.ts"),
  signUpPage: await read("app/sign-up/[[...sign-up]]/page.tsx"),
  signInPage: await read("app/sign-in/[[...sign-in]]/page.tsx"),
  signupAttribution: await read("lib/attribution/signup.ts"),
  signupAttributionRecord: await read("lib/attribution/record.ts"),
  signupAttributionTelegram: await read("lib/attribution/telegram.ts"),
  dashboardPage: await read("app/dashboard/page.tsx"),
  dashboardLanguage: await read("lib/i18n/dashboard-language.ts"),
  dashboardLanguageSwitcher: await read(
    "components/dashboard/DashboardLanguageSwitcher.tsx",
  ),
  dashboardLanguagePreference: await read("app/api/account/language/route.ts"),
  dashboardNav: await read("components/dashboard/DashboardNav.tsx"),
  demoButton: await read("components/DemoButton.tsx"),
  headerAuthButtons: await read("components/HeaderAuthButtons.tsx"),
  languageSwitcher: await read("components/LanguageSwitcher.tsx"),
  legalPage: await read("components/LegalPage.tsx"),
  contactPage: await read("components/ContactPage.tsx"),
  blogPostPage: await read("components/BlogPostPage.tsx"),
  eventTopicPage: await read("components/seo/EventTopicPage.tsx"),
  robots: await read("app/robots.ts"),
  s3: await read("lib/storage/bunny-s3.ts"),
  s3Read: await read("app/api/bunny-s3-file/[...key]/route.ts"),
  legacyRead: await read("app/api/img/route.ts"),
  deleteMedia: await read("lib/storage/delete-media.ts"),
  moderationRoute: await read("app/api/albums/[slug]/moderate/route.ts"),
  instrumentation: await read("instrumentation.ts"),
  bankOrder: await read("app/api/bank-order/route.ts"),
  notifications: await read("lib/email/notifications.ts"),
  adminOverview: await read("app/admin/page.tsx"),
  adminEvents: await read("app/admin/events/page.tsx"),
  adminEmails: await read("app/admin/emails/page.tsx"),
  adminEventList: await read("components/admin/AdminEventList.tsx"),
  adminEventsData: await read("lib/admin-events.ts"),
  adminEmailsData: await read("lib/admin-emails.ts"),
  adminPayments: await read("app/admin/payments/page.tsx"),
  adminSales: await read("lib/admin-sales.ts"),
  mollie: await read("lib/mollie.ts"),
  mollieReturn: await read("app/api/mollie-return/route.ts"),
  checkout: await read("app/api/checkout/route.ts"),
  checkoutLocale: await read("lib/i18n/checkout-locale.ts"),
  upgradeTranslations: await read("lib/i18n/upgrade-translations.ts"),
  eventOfferCron: await read("app/api/cron/event-upgrade-reminder/route.ts"),
  eventOfferEmail: await read("lib/email/event-upgrade-reminder.ts"),
  eventOfferLog: await read("lib/event-upgrade-reminder-log.ts"),
  lifecycleCron: await read("app/api/cron/lifecycle-emails/route.ts"),
  dailyCron: await read("app/api/cron/daily/route.ts"),
  sendRemindersCron: await read("app/api/cron/send-reminders/route.ts"),
  lifecycleEmail: await read("lib/email/lifecycle-reminders.ts"),
  lifecycleLog: await read("lib/lifecycle-email-log.ts"),
  vercelConfig: await read("vercel.json"),
  dbSchema: await read("lib/db/schema.ts"),
  upgradePage: await read("components/dashboard/UpgradePage.tsx"),
  upgradePageRoute: await read("app/dashboard/[slug]/upgrade/page.tsx"),
  albumLimits: await read("lib/album-limits.ts"),
  newAlbumPage: await read("app/dashboard/new/page.tsx"),
  adminUserUpgrade: await read(
    "app/api/admin/users/[clerkId]/upgrade/route.ts",
  ),
  adminUsers: await read("app/admin/users/page.tsx"),
  userUpgradeMenu: await read("components/admin/UserUpgradeMenu.tsx"),
  dbMigrations: await read("lib/db/migrations.ts"),
  galleryLimits: await read("lib/gallery-limits.ts"),
  processOverride: await read("components/GuestcamProcessHowOverride.tsx"),
  videoPlayback: await read(
    "app/api/albums/[slug]/video-playback-url/route.ts",
  ),
  videoClient: await read("components/album/IosBunnyPlaybackFix.tsx"),
  filmStatus: await read("app/api/albums/[slug]/film/status/route.ts"),
  envExample: await read(".env.example"),
  homePage: await read("app/page.tsx"),
  srHomePage: await read("app/sr/page.tsx"),
  esHomePage: await read("app/es/page.tsx"),
  slHomePage: await read("app/page.tsx"),
  homeComponent: await read("components/GuestcamHomePage.tsx"),
  localizedHomeComponent: await read(
    "components/LocalizedGuestcamHomePageV3.tsx",
  ),
  albumAdminPanel: await read("components/dashboard/AlbumAdminPanel.tsx"),
  createEventWizard: await read("components/dashboard/CreateEventWizard.tsx"),
  createAlbumAction: await read("app/actions/create-album.ts"),
  albumSettingsRoute: await read("app/api/albums/[slug]/settings/route.ts"),
  seoFooter: await read("components/SeoFooter.tsx"),
  sitemap: await read("app/sitemap.ts"),
  hreflang: await read("lib/seo/hreflang.ts"),
  eventTopics: await read("lib/seo/event-topics.ts"),
  nextConfig: await read("next.config.ts"),
  hrGuide: await read("app/hr/qr-kod-vjencanje/page.tsx"),
  srGuide: await read("app/sr/qr-kod-vencanje/page.tsx"),
  hrAlternatives: await read("app/hr/alternativne-aplikacije/page.tsx"),
  srAlternatives: await read("app/sr/alternativne-aplikacije/page.tsx"),
  regionalBlogContent: (
    await Promise.all(
      (
        await Promise.all(
          ["hr", "sr"].map(async (lang) =>
            (await fs.readdir(path.join(root, "content", "blog", lang)))
              .filter((name) => name.endsWith(".json"))
              .map((name) => `content/blog/${lang}/${name}`),
          ),
        )
      )
        .flat()
        .map(read),
    )
  ).join("\n"),
  globalStyles: await read("app/globals.css"),
  dashboardLayout: await read("app/dashboard/layout.tsx"),
  adminLayout: await read("app/admin/layout.tsx"),
  authenticatedUi: (
    await Promise.all(
      [
        "app/dashboard",
        "app/admin",
        "app/affiliate/dashboard",
        "components/dashboard",
        "components/admin",
      ].map(readTsxTree),
    )
  ).join("\n"),
};

requireMatch(
  "super admin dashboard shows customer event dates and contacts",
  `${files.adminOverview}\n${files.adminEvents}\n${files.adminEventList}`,
  /Prihajajoči dogodki strank[\s\S]*Dogodki strank[\s\S]*eventTime[\s\S]*ownerEmail/,
  "the admin must be able to see who has an event and when it happens",
);

requireMatch(
  "admin event data is sorted and legacy owner emails are resolved",
  files.adminEventsData,
  /orderBy\(asc\(albums\.weddingDate\)[\s\S]*resolveLegacyOwnerEmails\(events\)/,
  "event operations need chronological data and contacts for older albums too",
);

requireMatch(
  "super admin email history uses Resend delivery and open events",
  `${files.adminEmailsData}\n${files.adminEmails}\n${files.adminLayout}`,
  /opened[\s\S]*clicked[\s\S]*bounced[\s\S]*emails\.list\([\s\S]*Poslani e[‑-]maili[\s\S]*\/admin\/emails/,
  "admins need a protected menu with sent, read and delivery-problem states",
);

requireMatch(
  "owner lifecycle email flow covers D15, event countdowns, post-event and expiry",
  `${files.lifecycleCron}\n${files.dailyCron}\n${files.vercelConfig}`,
  /SALES_DELAY_DAYS\s*=\s*15[\s\S]*EVENT_REMINDER_DAYS\s*=\s*\[7, 3, 1\][\s\S]*post-event-d1[\s\S]*expiry-d7[\s\S]*lifecycle-emails[\s\S]*\/api\/cron\/daily/,
  "all requested lifecycle reminders must be scheduled in one daily job",
);

requireMatch(
  "lifecycle emails are multilingual and idempotent",
  `${files.lifecycleEmail}\n${files.lifecycleLog}`,
  /sl-SI[\s\S]*hr-HR[\s\S]*sr-Latn[\s\S]*de-DE[\s\S]*en-GB[\s\S]*es-ES[\s\S]*idempotencyKey[\s\S]*PRIMARY KEY \(scope_id, kind\)/,
  "every locale must have a template and retries must not send duplicates",
);

requireMatch(
  "paid galleries are offered a one-year extension 14 days before deletion",
  `${await read("lib/album-extension.ts")}\n${files.lifecycleCron}\n${files.lifecycleEmail}`,
  /EXTENSION_PRICE_CENTS = 1000[\s\S]*EXPIRY_WARNING_DAYS = 14[\s\S]*row\.plan !== "free"[\s\S]*expiry-d14[\s\S]*isoDay\(expiresAt\)[\s\S]*\/extend\?lang=/,
  "the warning must reach paid galleries at 14 days, repeat after an extension and link to the extension page",
);

requireMatch(
  "a storage extension is applied once and never reaches the plan activation",
  `${await read("lib/album-extension.ts")}\n${await read("app/api/webhooks/mollie/route.ts")}`,
  /WHERE album_extensions\.applied_at IS NULL[\s\S]*planId === EXTENSION_PLAN_ID[\s\S]*applyExtension\([\s\S]*await applyPlanToAlbum\(/,
  "webhook retries and the return page must not add a second year or change the package",
);

requireMatch(
  "email links to a gallery page survive sign-in",
  `${files.dashboardLayout}\n${await read("lib/urls.ts")}`,
  /sign-in\?redirect_url=[\s\S]*upgrade\|extend/,
  "a signed-out customer must land on the extension page, not the dashboard home",
);

requireAbsent(
  "storage extension checkout leaves the plan payment reference alone",
  await read("app/api/albums/[slug]/extend/route.ts"),
  /stripeSessionId/,
  "overwriting it would let a replayed plan webhook reset the extended expiry",
);

requireMatch(
  "unpaid event offer runs exactly 14 days before the event",
  files.eventOfferCron,
  /DAYS_BEFORE_EVENT\s*=\s*14[\s\S]*eq\(albums\.plan, "free"\)[\s\S]*eq\(albums\.weddingDate, targetDay\)/,
  "the promotion must target Free galleries on the exact 14-day date",
);

requireMatch(
  "event offer creates a unique single-use 30 percent code valid for 24 hours",
  files.eventOfferCron,
  /DISCOUNT_PERCENT\s*=\s*30[\s\S]*DISCOUNT_VALID_HOURS\s*=\s*24[\s\S]*GC30-[\s\S]*percentOff:\s*DISCOUNT_PERCENT[\s\S]*maxUses:\s*1[\s\S]*expiresAt/,
  "each eligible customer must receive a generated one-use code with a fixed expiry",
);

requireMatch(
  "event offer is sent at most once per customer",
  files.eventOfferLog,
  /WHERE LOWER\(email\) = LOWER\(\$\{email\}\)/,
  "multiple galleries owned by the same email must not trigger duplicate offers",
);

requireMatch(
  "event offer email links carry and auto-apply the generated code",
  `${files.eventOfferEmail}\n${files.upgradePageRoute}\n${files.upgradePage}`,
  /discount=\$\{encodeURIComponent\(fields\.discountCode\)\}[\s\S]*sp\.discount[\s\S]*validateDiscount\(requestedCode, initialPlan\)[\s\S]*initialDiscount \? "valid" : "idle"/,
  "the email CTA must take the customer to checkout with the one-time code applied",
);

requireAbsent(
  "unused Kling polling no longer keeps Neon awake",
  files.vercelConfig,
  /\/api\/cron\/poll-kling/,
  "the current Shotstack Film Studio must not retain the legacy two-minute Kling cron",
);

requireMatch(
  "scheduled maintenance wakes Neon once a day",
  files.vercelConfig,
  /"crons":\s*\[\s*\{\s*"path":\s*"\/api\/cron\/daily",\s*"schedule":\s*"0 8 \* \* \*"\s*\}\s*\]/,
  "expire, reminder, affiliate and email jobs must share one daily cron instead of hourly wake-ups",
);

requireAbsent(
  "hourly reminder cron no longer keeps Neon awake",
  files.vercelConfig,
  /"schedule":\s*"0 \* \* \* \*"/,
  "send-reminders must not stay on an hourly Vercel schedule",
);

requireMatch(
  "expired album media is never deleted unless explicitly enabled",
  await read("app/api/cron/expire-albums/route.ts"),
  /EXPIRED_ALBUM_DELETION_ENABLED !== "true"[\s\S]*return NextResponse\.json[\s\S]*deleteStoredMedia\(/,
  "customer photos cannot be recovered, so the pause must come before any deletion",
);

requireMatch(
  "daily cron isolates each sub-job and still drains overdue reminders",
  `${files.dailyCron}\n${files.sendRemindersCron}`,
  /expire-albums[\s\S]*send-reminders[\s\S]*affiliate-lock[\s\S]*onboarding-nudge[\s\S]*guest-email-d3[\s\S]*guest-email-d21[\s\S]*event-upgrade-reminder[\s\S]*lifecycle-emails[\s\S]*catch \(err\)[\s\S]*sendAt\} <= \$\{now\}/,
  "one failing sub-job must not block the others, and due reminders must still be selected with send_at <= now",
);

requireMatch(
  "hot album photo and film lookups have matching indexes",
  `${files.dbSchema}\n${files.dbMigrations}`,
  /albums_owner_idx[\s\S]*photos_album_status_sort_idx[\s\S]*t\.albumId, t\.status, t\.sortOrder[\s\S]*film_clips_album_idx[\s\S]*CREATE INDEX IF NOT EXISTS albums_owner_idx ON albums \(owner_clerk_id\)[\s\S]*CREATE INDEX IF NOT EXISTS photos_album_status_sort_idx ON photos \(album_id, status, sort_order\)[\s\S]*CREATE INDEX IF NOT EXISTS film_clips_album_idx ON film_clips \(album_id\)/,
  "gallery, film-clip and owner lookups must not sequential-scan photos, film_clips or albums",
);

requireMatch(
  "event offer lookup has a matching composite index",
  files.dbSchema,
  /albums_event_offer_due_idx[\s\S]*t\.plan, t\.weddingDate/,
  "the daily unpaid-event lookup must not scan the albums table",
);

requireMatch(
  "authenticated screens use the shared onboarding font scope",
  `${files.dashboardLayout}\n${files.adminLayout}`,
  /gc-admin-ui[\s\S]*gc-admin-ui/,
  "dashboard and internal admin layouts must both inherit the onboarding typography system",
);

requireMatch(
  "authenticated typography uses the DM Sans UI family and onboarding title scale",
  files.globalStyles,
  /\.gc-admin-ui\s*\{[\s\S]*font-family:\s*var\(--font-dm-sans\)[\s\S]*\.gc-admin-page-title\s*\{[\s\S]*font-size:\s*1\.5rem[\s\S]*font-weight:\s*700/,
  "the shared product typography tokens must stay aligned with onboarding",
);

requireAbsent(
  "authenticated page titles do not reintroduce one-off fonts or sizes",
  files.authenticatedUi,
  /<h1\b(?![^>]*\bgc-admin-page-title\b)[^>]*>/,
  "every dashboard, onboarding, partner and internal-admin h1 must use gc-admin-page-title",
);

requireMatch(
  "legacy upload endpoint stays retired",
  files.legacyUpload,
  /status:\s*410/,
  "legacy upload route must keep returning HTTP 410",
);

requireMatch(
  "gallery comments use the configured Turnstile public key",
  files.albumGuestView,
  /NEXT_PUBLIC_TURNSTILE_SITE_KEY[\s\S]*NEXT_PUBLIC_CF_TURNSTILE_SITE_KEY/,
  "the gallery must use the same Turnstile key as the rest of the application while retaining the legacy alias",
);

requireAbsent(
  "gallery Turnstile widget uses only supported size options",
  files.albumGuestView,
  /size:\s*["']invisible["']/,
  "Turnstile invisible mode is configured in Cloudflare, not through an unsupported client-side size",
);

requireMatch(
  "gallery comments surface failed submissions",
  files.albumGuestView,
  /if \(!res\.ok\) throw new Error[\s\S]*setCommentError\(t\.commentFailed\)/,
  "a rejected comment request must not fail silently",
);

requireMatch(
  "legacy server ZIP endpoint stays retired",
  files.legacyDownload,
  /status:\s*410/,
  "server-side ZIP endpoint must not be re-enabled accidentally",
);

requireMatch(
  "Bunny S3 physical delete support exists",
  files.s3,
  /DeleteObjectCommand/,
  "Bunny S3 helper must support DeleteObjectCommand",
);

requireMatch(
  "ZIP downloader keeps Bunny S3 reads same-origin",
  files.downloadUrls,
  /url\.startsWith\("\/api\/bunny-s3-file\/"\)[\s\S]*download=1/,
  "browser ZIP downloads must request the Guestcam S3 streaming mode instead of following a cross-origin CDN redirect",
);

requireMatch(
  "ZIP save picker is requested during the initial user click",
  files.zipDownloader,
  /showSaveFilePicker[\s\S]*suggestedFilename[\s\S]*try \{[\s\S]*Fetch the list of file URLs/,
  "the browser save destination must be selected before network awaits consume the user gesture",
);

requireMatch(
  "ZIP fallback uses a connected DOM download anchor",
  files.zipDownloader,
  /document\.body\.appendChild\(fallbackAnchor\)[\s\S]*a\.isConnected[\s\S]*a\.click\(\)/,
  "Safari and hardened Chromium browsers can ignore detached synthetic download anchors",
);

requireMatch(
  "legacy ZIP photos recover full-size originals from Bunny S3",
  files.legacyRead,
  /res\.status === 404[\s\S]*isBunnyS3Configured\(\)[\s\S]*createBunnyS3PresignedRead[\s\S]*recovered legacy original from Bunny S3/,
  "legacy /api/img rows must fall back to the untouched S3 original instead of leaving ZIP files missing",
);

requireMatch(
  "Bunny S3 ZIP mode streams the original file",
  files.s3Read,
  /downloadOriginal[\s\S]*createBunnyS3PresignedRead\(key, 900\)[\s\S]*return new Response\(original\.body/,
  "S3 originals must be streamed through the same-origin route for ZIP creation",
);

requireMatch(
  "central media deletion handles Bunny S3",
  files.deleteMedia,
  /deleteBunnyS3Object/,
  "provider-aware deletion must include Bunny S3",
);

requireMatch(
  "album dashboard supports selecting and deleting multiple media items",
  files.albumAdminPanel,
  /action:\s*"delete_many"[\s\S]*copy\.chooseMany[\s\S]*copy\.selectAll[\s\S]*copy\.deleteSelected/,
  "owners must be able to select individual items or all visible media and request one bulk deletion",
);

requireMatch(
  "bulk media deletion requires a prominent irreversible warning",
  files.albumAdminPanel,
  /Pozor – trajni izbris[\s\S]*Izbrisane bodo vse izbrane slike in videoposnetki[\s\S]*ni mogoče razveljaviti ali obnoviti[\s\S]*Potrjujem, da želim trajno izbrisati vse izbrane slike in videoposnetke[\s\S]*Da, trajno izbriši vseh/,
  "the destructive confirmation must state exactly what is removed and that recovery is impossible",
);

requireMatch(
  "bulk media deletion removes storage objects before database rows",
  files.moderationRoute,
  /action === "delete_many"[\s\S]*deleteStoredMedia[\s\S]*db\.delete\(photos\)[\s\S]*GREATEST/,
  "bulk deletion must clean physical media, delete only successful rows and update album counters safely",
);

requireAbsent(
  "runtime startup does not run schema migrations",
  files.instrumentation,
  /runMigrations\s*\(/,
  "schema migrations must not execute during application startup",
);

requireMatch(
  "bank orders require album ownership",
  files.bankOrder,
  /checkAlbumOwnership/,
  "bank-order route must verify album owner/admin access",
);

requireMatch(
  "Free accounts allow only one active event",
  files.albumLimits,
  /activeFreeAlbum[\s\S]*allowed: false/,
  "creating albums must remain blocked while an active Free event exists",
);

requireMatch(
  "album creation gate matches recreated Clerk accounts by verified email",
  `${files.albumLimits}\n${files.newAlbumPage}\n${files.createAlbumAction}`,
  /albumOwnerWhere[\s\S]*lower\(\$\{albums\.ownerEmail\}\)[\s\S]*verifiedEmails\(clerkUser\)[\s\S]*verifiedEmails\(creator\)/,
  "the dashboard and creation action must use the same verified-email ownership fallback",
);

requireMatch(
  "historical admin account grants self-heal later Free galleries",
  files.albumLimits,
  /isAdminGrant[\s\S]*userPlanOverrides[\s\S]*stripeSessionId: accountGrant\.compTag \?\? `admin-override:\$\{userId\}`[\s\S]*eq\(albums\.plan, "free"\)/,
  "an explicit admin Premium account must not leave a later gallery on Free",
);

requireMatch(
  "admin account grants persist for future galleries",
  `${files.adminUserUpgrade}\n${files.createAlbumAction}\n${files.userUpgradeMenu}`,
  /persistent account-level ADMIN grant[\s\S]*\.insert\(userPlanOverrides\)[\s\S]*inheritedPlan\s*=\s*override\.plan[\s\S]*paket računa/,
  "admin-granted plans must remain attached to the account until explicitly set to Free",
);

requireAbsent(
  "new gallery creation does not consume an admin account grant",
  files.createAlbumAction,
  /db\.delete\(userPlanOverrides\)/,
  "a persistent admin account plan must not disappear after one gallery",
);

requireAbsent(
  "migrations do not delete active account grants",
  files.dbMigrations,
  /DELETE FROM user_plan_overrides o[\s\S]*SELECT 1 FROM albums/,
  "database maintenance must not erase persistent admin-granted plans",
);

requireMatch(
  "admin users counts Mollie upgrades as real paid plans",
  files.adminUsers,
  /isRealPaid[\s\S]*sid\.startsWith\("tr_"\)/,
  "Mollie-paid galleries must not be mislabeled as inherited or unpaid",
);

requireMatch(
  "Free events allow only one gallery",
  files.galleryLimits,
  /free:\s*1,/,
  "the server-side named-gallery limit for Free must be exactly one",
);

requireAbsent(
  "Free pricing no longer advertises two galleries",
  files.processOverride,
  /(?:do 2 galerij|do 2 galerije|bis zu 2 Galerien|up to 2 galleries|hasta 2 galerías)/,
  "all localized Free pricing cards must say one event and one gallery",
);

requireMatch(
  "admin revenue uses actual Mollie and paid bank records",
  files.adminOverview,
  /listAllPayments\(\)[\s\S]*bankOrders\.status, "paid"[\s\S]*summarizePaidPlanSales/,
  "the overview must derive paid packages from successful payment sources, not legacy processor IDs",
);

requireAbsent(
  "admin revenue no longer filters only legacy Stripe or Paddle IDs",
  files.adminOverview,
  /like\(albums\.stripeSessionId, "(?:txn|cs)_/,
  "Mollie tr_ payments and paid bank orders must not be excluded",
);

requireMatch(
  "admin overview separates Mollie and invoice revenue",
  files.adminOverview,
  /Mollie \(\{sales\.mollieCount\}\)[\s\S]*Predračuni \(\{sales\.bankCount\}\)/,
  "the owner must see how much revenue came from each payment source",
);

requireMatch(
  "Mollie admin reads the complete paginated payment history",
  files.mollie,
  /listAllPayments[\s\S]*limit: "250"[\s\S]*searchParams\.get\("from"\)/,
  "financial totals must not stop at the latest 50 Mollie transactions",
);

requireMatch(
  "package revenue excludes refunds and physical add-ons",
  files.adminSales,
  /amountRefunded[\s\S]*standsCents[\s\S]*shipCents[\s\S]*netCents - addOnCents/,
  "the package total must use the actual net package portion of each payment",
);

requireMatch(
  "Mollie payments screen shows complete history",
  files.adminPayments,
  /listAllPayments\(\)[\s\S]*Vseh \{enriched\.length\} transakcij iz Mollie/,
  "the payments screen must match the complete history used by the overview",
);

requireMatch(
  "protected video playback uses album request access",
  files.videoPlayback,
  /hasAlbumRequestAccess/,
  "video playback token issuance must use the shared album access gate",
);

requireAbsent(
  "video playback password is not read from query string",
  files.videoPlayback,
  /searchParams\.get\(["']pw["']\)/,
  "protected playback must use HttpOnly album-access cookies/headers, not ?pw=",
);

requireAbsent(
  "video client does not append album password to URLs",
  files.videoClient,
  /\.set\(["']pw["']/,
  "client video requests must not put album passwords into query parameters",
);

requireMatch(
  "public Bunny videos do not depend on broken external posters",
  `${files.albumPage}\n${files.albumGuestView}`,
  /compatibleBunnyPlayerUrl\(photo\.blobUrl\)[\s\S]*relative aspect-video[\s\S]*<iframe/,
  "the Stream player must remain visible even when Bunny's optional thumbnail file is unavailable",
);

requireMatch(
  "Bunny Stream videos use the proven direct player",
  `${files.albumPage}\n${files.albumGuestView}`,
  /photo\.cfStreamVideoId[\s\S]*compatibleBunnyPlayerUrl\(photo\.blobUrl\)[\s\S]*data-bunny-playback-checked="1"/,
  "gallery playback must not depend on optional Bunny thumbnail or MP4 fallback files",
);

requireMatch(
  "Bunny status-8 videos are treated as ready",
  `${files.bunny}\n${files.videoPlayback}`,
  /meta\.status === 4 \|\| meta\.status === 8[\s\S]*isBunnyStreamVideoReady\(meta\)/,
  "Bunny's newer/JIT-ready videos must not remain stuck behind HTTP 425",
);

requireMatch(
  "Bunny status-8 videos avoid unavailable MP4 fallback files",
  `${files.videoPlayback}\n${files.albumGuestView}`,
  /meta\.status === 8[\s\S]*playbackType:\s*"iframe"[\s\S]*data-bunny-playback-checked="1"/,
  "JIT/HLS-ready videos must use Bunny's player instead of a missing play_<resolution>.mp4 file",
);

requireMatch(
  "video cards poll while Bunny is still processing",
  files.albumGuestView,
  /response\.status === 425[\s\S]*Retry-After[\s\S]*setTimeout\(\(\) => void poll\(\)/,
  "fresh uploads should start automatically after Bunny finishes processing",
);

requireMatch(
  "mixed-aspect video cards keep their natural height",
  files.albumGuestView,
  /grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 items-start gap-4[\s\S]*h-fit self-start rounded-2xl overflow-hidden bg-gray-950/,
  "short landscape videos must not stretch to the height of a portrait video in the same grid row",
);

requireMatch(
  "new S3 media checks protected album guest access",
  files.s3Read,
  /hasAlbumRequestAccess/,
  "password-protected S3 reads must use the shared album access gate",
);

requireMatch(
  "new S3 media preserves owner access",
  files.s3Read,
  /checkAlbumOwnership/,
  "album owners must still be able to manage protected S3 media",
);

requireMatch(
  "legacy Bunny media checks protected album access",
  files.legacyRead,
  /hasAlbumRequestAccess/,
  "historical Bunny media must use the same protected album access model",
);

requireMatch(
  "legacy Bunny media preserves owner access",
  files.legacyRead,
  /checkAlbumOwnership/,
  "album owners must still be able to manage historical protected media",
);

requireMatch(
  "upload URL issuance uses HttpOnly album access",
  files.uploadUrl,
  /hasAlbumRequestAccess/,
  "upload-url must accept the protected album cookie instead of requiring raw client password props",
);

requireMatch(
  "upload finalization uses HttpOnly album access",
  files.saveUpload,
  /hasAlbumRequestAccess/,
  "save-upload must accept the protected album cookie instead of requiring raw client password props",
);

requireMatch(
  "legacy upload gateway uses HttpOnly album access",
  files.legacyGateway,
  /hasAlbumRequestAccess/,
  "legacy-compatible upload gateway must follow the same album access model",
);

requireAbsent(
  "album page does not serialize raw passwords to client props",
  files.albumPage,
  /providedPassword\s*=|\{\s*pw\s*,/,
  "the Server Component must never pass a raw album password into AlbumGuestView",
);

requireMatch(
  "album grid publishes responsive Bunny image candidates",
  files.albumGuestView,
  /srcSet=\{\[320, 480, 640, 800\][\s\S]*?sizes="\(max-width: 639px\)/,
  "mobile and desktop cards must not all download the same 800 px image",
);

requireMatch(
  "lightbox caps display assets and preloads only adjacent slides",
  files.albumGuestView,
  /LIGHTBOX_WIDTHS\s*=\s*\[640, 960, 1280, 1600, 2048\][\s\S]*LIGHTBOX_QUALITY\s*=\s*82[\s\S]*carousel=\{\{ preload: 1/,
  "the lightbox must not eagerly load five oversized 2400 px assets",
);

requireMatch(
  "lightbox immediately reuses a gallery preview",
  files.albumGuestView,
  /previewSrc:\s*bunnyDisplayUrl\(photo\.thumbnailUrl \?\? photo\.blobUrl, 640, LIGHTBOX_QUALITY\)[\s\S]*iconLoading:\s*\(\)\s*=>\s*null[\s\S]*slideContainer:[\s\S]*backgroundImage/,
  "the first tap must show the already-cached mobile gallery image while the sharper variant decodes",
);

requireMatch(
  "mobile lightbox uses tap navigation without arrows",
  `${files.albumGuestView}\n${files.globalStyles}`,
  /matchMedia\("\(max-width: 639px\)"\)\.matches[\s\S]*lightboxControllerRef\.current\?\.next\(\)[\s\S]*max-width:\s*639px[\s\S]*\.guestcam-lightbox \.yarl__navigation_prev,[\s\S]*\.guestcam-lightbox \.yarl__navigation_next\s*\{\s*display:\s*none/,
  "phone viewers must advance on photo taps without covering the image with arrows",
);

requireMatch(
  "desktop lightbox next arrow stays clear of the action rail",
  files.globalStyles,
  /min-width:\s*640px[\s\S]*\.guestcam-lightbox \.yarl__navigation_next\s*\{\s*right:\s*88px[\s\S]*\.guestcam-lightbox--panel \.yarl__navigation_next\s*\{\s*right:\s*360px/,
  "the like/comment/download rail must not cover the next-photo arrow",
);

requireMatch(
  "lightbox downloads still request untouched originals",
  files.albumGuestView,
  /download:\s*\{[\s\S]*?url:\s*bunnyOriginalUrl\(photo\.blobUrl\)/,
  "display optimization must not reduce explicit photo download quality",
);

requireMatch(
  "new Bunny S3 photos retain responsive display parameters",
  `${files.bunny}\n${files.s3Read}`,
  /pathname\.startsWith\("\/api\/bunny-s3-file\/"\)[\s\S]*withDisplayParams\(normalized, width, quality\)[\s\S]*DISPLAY_WIDTHS[\s\S]*BUNNY_S3_PUBLIC_CDN_ENABLED[\s\S]*privateDisplayVariant\(/,
  "S3-backed gallery photos must use display variants even when the public CDN is suspended",
);

requireMatch(
  "protected Bunny S3 photos are resized without a public cache",
  files.s3Read,
  /sharp\(input,[\s\S]*resize\(\{ width, withoutEnlargement: true \}\)[\s\S]*"Cache-Control": publicCache[\s\S]*"private, no-store"[\s\S]*album\.isPublished && !album\.password/,
  "password-protected galleries must not download originals or expose cached private variants",
);

requireMatch(
  "Bunny S3 HEIF/HEIC display variants convert to browser images",
  files.s3Read,
  /loadOrCreateHeifDisplayJpeg[\s\S]*webpDisplayVariant[\s\S]*downloadOriginal[\s\S]*return new Response\(original\.body/,
  "gallery HEIC reads must become cached JPEG/WebP while ZIP downloads keep the original file",
);

requireMatch(
  "HEIF display masters are decoded with libheif and cached as JPEG",
  await read("lib/storage/heif-display.ts"),
  /decodeHeic[\s\S]*getBunnyS3Object[\s\S]*putBunnyS3Object/,
  "HEIC conversion must decode once, store a JPEG master, and reuse it on later gallery views",
);

requireMatch(
  "Next image optimizer accepts every album variant",
  files.nextConfig,
  /deviceSizes:\s*\[320,[\s\S]*2048, 2400, 3840\][\s\S]*qualities:\s*\[30, 75, 78, 80, 82, 90\]/,
  "the optimizer must accept the responsive widths and qualities emitted by album views",
);

requireMatch(
  "Next image optimizer accepts local S3 proxy query parameters",
  files.nextConfig,
  /localPatterns:\s*\[[\s\S]*pathname:\s*"\/api\/bunny-s3-file\/\*\*"[\s\S]*\]/,
  "local album image routes with validated width and quality parameters must not be rejected by next/image",
);

requireMatch(
  "Next image optimizer accepts public website images",
  files.nextConfig,
  /localPatterns:\s*\[[\s\S]*pathname:\s*"\/hero\/\*\*"[\s\S]*pathname:\s*"\/events\/\*\*"[\s\S]*pathname:\s*"\/print\/\*\*"[\s\S]*\]/,
  "homepage hero, event and print images must not be rejected by next/image",
);

requireMatch(
  "Bunny Stream thumbnails always use an absolute URL",
  files.bunny,
  /bunnyStreamThumbnailUrl[\s\S]*const cdn = normalizedStreamCdn\(\)/,
  "a scheme-less Stream CDN hostname produced album and dashboard 404s",
);

requireAbsent(
  "album viewers do not display legacy 2400 px quality-90 assets",
  `${files.albumGuestView}\n${files.slideshow}`,
  /bunnyDisplayUrl\([^\n]*,\s*2400,\s*90\)/,
  "2400 px quality-90 variants caused multi-megabyte lightbox preloads and stuttering",
);

requireMatch(
  "album upload labels receive a stable server timestamp",
  `${files.albumPage}\n${files.albumGuestView}`,
  /const renderedAt = new Date\(\)\.toISOString\(\)[\s\S]*renderedAt=\{renderedAt\}[\s\S]*formatUploadTime\([^)]*renderedAt/,
  "relative timestamps must not cause a text hydration mismatch and full client rerender",
);

for (const endpoint of [files.uploadUrl, files.saveUpload]) {
  requireMatch(
    "photo duplicate checks are scoped to the same uploader",
    endpoint,
    /eq\(photos\.uploaderName, uploaderName\)/,
    "filename and byte size alone can falsely block a different guest's valid photo",
  );
  requireMatch(
    "rejected photos do not permanently block a fresh upload",
    endpoint,
    /ne\(photos\.status, "rejected"\)/,
    "a hidden rejected row must not keep reporting that the photo is already in the album",
  );
}

requireMatch(
  "duplicate upload responses preserve moderation status",
  `${files.uploadUrl}\n${files.uploadModal}`,
  /type: "duplicate", status: dup\.status[\s\S]*urlData\.status === "pending"[\s\S]*alreadyUploadedPending/,
  "guests must be told when an existing upload is waiting for owner approval",
);

requireMatch(
  "enabled moderation shows owners a prominent manual-approval warning",
  `${files.albumAdminPanel}\n${files.eventModeration}\n${files.moderationNotice}`,
  /moderationEnabled \? <ModerationEnabledNotice[\s\S]*Ročna odobritev je vključena[\s\S]*ne bodo vidni v albumu ali na Foto steni[\s\S]*tab=pending/,
  "both moderation controls must explain that uploads stay hidden and link to the approval queue",
);

requireOccurrences(
  "manual-approval warning appears beside both owner controls",
  `${files.albumAdminPanel}\n${files.eventModeration}`,
  /<ModerationEnabledNotice\s+albumSlug=/,
  2,
  "the Settings and Events moderation toggles must both show the same warning",
);

requireMatch(
  "guest upload success uses the moderation-specific notice",
  `${files.albumGuestView}\n${files.uploadModal}`,
  /moderationEnabled=\{album\.moderationEnabled\}[\s\S]*moderationEnabled[\s\S]*t\.moderationPendingNote/,
  "guests must not be told their upload will appear automatically when manual approval is enabled",
);

requireOccurrences(
  "manual-approval upload notice exists in every gallery language",
  files.translations,
  /moderationPendingNote:\s*"/,
  6,
  "Slovenian, Croatian, Serbian, English, German and Spanish all need the pending-approval message",
);

requireAbsent(
  "proxy never rewrites raw password back into query string",
  files.proxy,
  /searchParams\.set\(["']pw["']/,
  "decrypted album passwords must stay in a server-only request header",
);

requireMatch(
  "proxy strips untrusted internal password header",
  files.proxy,
  /delete\(["']x-album-access-password["']\)/,
  "browser-supplied internal password headers must be overwritten/removed",
);

requireMatch(
  "custom domains resolve and rewrite inside the proxy",
  files.proxy,
  /eq\(albums\.customDomain, bareHost\)[\s\S]*customAlbumSlug = customAlbum\.slug[\s\S]*NextResponse\.rewrite\(target, \{ request: \{ headers: requestHeaders \} \}\)/,
  "Next.js only supports the album rewrite in proxy.ts, not in an App Route Handler",
);

requireAbsent(
  "custom domains never rewrite through an App Route Handler",
  `${files.proxy}\n${files.resolveDomain}`,
  /NextResponse\.rewrite\([\s\S]*api\/resolve-domain|api\/resolve-domain[\s\S]*NextResponse\.rewrite\(/,
  "the unsupported route-handler rewrite causes HTTP 500 on custom domains",
);

requireAbsent(
  "retired domain resolver contains no unsupported rewrite",
  files.resolveDomain,
  /NextResponse\.rewrite\(/,
  "App Route Handlers cannot return NextResponse.rewrite() in Next.js 16",
);

requireMatch(
  "custom-domain albums preserve password-cookie access",
  files.proxy,
  /const albumSlug = customAlbumSlug \?\?[\s\S]*unsealAlbumPassword\(albumSlug, sealed\)[\s\S]*requestHeaders\.set\("x-album-access-password", internalAlbumPassword\)/,
  "password-protected albums must behave the same on custom and Guestcam URLs",
);

requireMatch(
  "guestcam.rs is an official Serbian routing host",
  files.siteDomains,
  /SERBIAN_GUESTCAM_ORIGIN\s*=\s*"https:\/\/www\.guestcam\.rs"[\s\S]*SERBIAN_ROUTING_HOSTS[\s\S]*guestcam\.rs[\s\S]*www\.guestcam\.rs/,
  "the Serbian country domain must not fall through to custom album-domain resolution",
);

requireMatch(
  "guestcam.es is an official Spanish routing host",
  files.siteDomains,
  /SPANISH_GUESTCAM_ORIGIN\s*=\s*"https:\/\/guestcam\.es"[\s\S]*SPANISH_ROUTING_HOSTS[\s\S]*guestcam\.es[\s\S]*www\.guestcam\.es/,
  "the Spanish country domain must never fall through to custom album-domain resolution",
);

requireAbsent(
  "country marketing domains are not Clerk satellites",
  `${files.siteDomains}\n${files.proxy}\n${files.clerkProvider}`,
  /isSpanishGuestcamSatelliteHost|isSerbianGuestcamSatelliteHost|\bisSatellite\b|satelliteAutoSync|domain=["']guestcam\.(?:rs|es)["']|domain:\s*["']guestcam\.(?:rs|es)["']/,
  "Serbian and Spanish marketing pages must use Clerk only after redirecting to www.guestcam.si",
);

requireMatch(
  "country-domain create CTAs open primary Clerk sign-up",
  files.proxy,
  /pathname === "\/dashboard\/new"[\s\S]*new URL\("\/sign-up", PRIMARY_GUESTCAM_ORIGIN\)[\s\S]*redirect_url[\s\S]*countryLocale && isPrimaryAccountPath\(pathname\)/,
  "create-album clicks from .rs and .es must open the existing Clerk sign-up on www.guestcam.si",
);

requireMatch(
  "country-domain account redirects preserve the authoritative checkout language",
  files.proxy,
  /primaryAccountRedirect\(req: NextRequest, countryLocale: "sr" \| "es"\)[\s\S]*searchParams\.set\("lang", countryLocale\)[\s\S]*returnParams\.set\("lang", countryLocale\)[\s\S]*primaryAccountRedirect\(req, countryLocale\)/,
  ".rs must enter account and checkout flows with sr, while .es must enter with es",
);

requireMatch(
  "new-gallery sign-in preserves the selected language",
  files.newAlbumPage,
  /initialDashboardLang[\s\S]*returnParams\.set\("lang", initialDashboardLang\)[\s\S]*sign-in\?redirect_url=/,
  "authentication must preserve the independent account-language choice",
);

requireMatch(
  "upgrade sign-in preserves checkout plan, discount and language",
  files.upgradePageRoute,
  /if \(sp\.plan\)[\s\S]*if \(sp\.discount\)[\s\S]*returnParams\.set\("lang", initialDashboardLang\)[\s\S]*sign-in\?redirect_url=/,
  "checkout state must survive the Clerk round-trip",
);

requireMatch(
  "owner dashboard language is independent from marketing domains",
  files.dashboardLanguage,
  /requested[\s\S]*saved[\s\S]*clerk[\s\S]*acceptLanguage[\s\S]*"en"/,
  "the account UI must prefer an explicit or saved choice, use Slovenian for Slovenian users, and otherwise default to English",
);

requireAbsent(
  "owner dashboard locale does not inspect the request hostname",
  `${files.dashboardLanguage}\n${files.dashboardPage}\n${files.albumDashboardPage}\n${files.newAlbumPage}\n${files.upgradePageRoute}`,
  /checkoutLangFromHostname|x-forwarded-host/,
  "account language must not change when the same user arrives from a country domain",
);

requireMatch(
  "owner dashboard exposes a persistent top language switcher",
  `${files.dashboardLanguageSwitcher}\n${files.dashboardNav}\n${files.albumAdminPanel}\n${files.upgradePage}`,
  /guestcam_dashboard_lang[\s\S]*LANGS\.map[\s\S]*DashboardLanguageSwitcher current=\{lang\}[\s\S]*sticky top-0[\s\S]*DashboardLanguageSwitcher[\s\S]*DashboardLanguageSwitcher/,
  "gallery lists, album management and checkout must all expose the same easy language control",
);

requireMatch(
  "owner dashboard auto-detects supported countries before browser language",
  `${files.dashboardLanguage}\n${files.dashboardPage}\n${files.albumDashboardPage}\n${files.newAlbumPage}\n${files.upgradePageRoute}`,
  /case "SI": return "sl"[\s\S]*case "HR": return "hr"[\s\S]*case "RS": return "sr"[\s\S]*case "ES": return "es"[\s\S]*x-vercel-ip-country/,
  "first-time owners in Slovenia, Croatia, Serbia and Spain must see the matching dashboard language; unsupported countries fall back through browser to English",
);

requireMatch(
  "manual dashboard language is saved to the signed-in account",
  `${files.dashboardLanguageSwitcher}\n${files.dashboardLanguagePreference}\n${files.dashboardLanguage}`,
  /api\/account\/language[\s\S]*dashboardLang:\s*lang[\s\S]*guestcam_dashboard_lang[\s\S]*explicitDashboardLang\(account\)/,
  "a manual language choice must persist across browsers and override geo detection",
);

for (const locale of ["sl", "hr", "sr", "en", "de", "es"]) {
  requireMatch(
    `owner dashboard has ${locale} copy`,
    files.dashboardLanguage,
    new RegExp(`\\n\\s{2}${locale}: \\{`),
    `DASHBOARD_COPY and ALBUM_ADMIN_COPY must define the ${locale} owner interface`,
  );
}

requireMatch(
  "unsupported owner languages default to English",
  files.dashboardLanguage,
  /browserDashboardLang\(acceptLanguage\) \?\?[\s\S]*"en"/,
  "the account UI must support all six site languages and use English as its safe fallback",
);

requireMatch(
  "sign-up detects the selected or local language and falls back to English",
  files.signUpPage,
  /resolveDashboardLang\([\s\S]*requested: requestedLang[\s\S]*x-vercel-ip-country[\s\S]*accept-language[\s\S]*localizedAfterAuth[\s\S]*forceRedirectUrl=\{localizedAfterAuth\}/,
  "registration must carry the resolved locale through Clerk and default to English when no locale is known",
);

requireMatch(
  "sign-in carries the resolved language through Clerk",
  files.signInPage,
  /resolveDashboardLang\([\s\S]*requested: requestedLang[\s\S]*x-vercel-ip-country[\s\S]*accept-language[\s\S]*afterAuthUrl\.searchParams\.set\("lang", lang\)/,
  "existing users must return to their dashboard in the same resolved language after signing in",
);

requireMatch(
  "first dashboard visit saves its detected language without replacing an existing preference",
  `${files.dashboardNav}\n${files.dashboardLanguagePreference}`,
  /initializeOnly:\s*true[\s\S]*savedCookieLang\s*\?\?\s*accountLang\s*\?\?\s*lang[\s\S]*dashboardLang:\s*preferredLang/,
  "the first detected locale must persist across dashboard navigation, while an existing manual preference remains intact",
);

requireMatch(
  "country-domain sign-up bridges its acquisition source to the primary domain",
  files.proxy,
  /buildSignupSourceSnapshot[\s\S]*SIGNUP_SOURCE_PARAM[\s\S]*serializeSignupSourceSnapshot/,
  ".rs and .es sign-ups must retain their source when Clerk opens on .si",
);

requireMatch(
  "Clerk receives the validated signup attribution snapshot",
  `${files.signUpPage}\n${files.signupAttribution}`,
  /parseSignupSourceParam[\s\S]*unsafeMetadata=\{\{ guestcamAttribution: signupSource \}\}[\s\S]*parseSignupSourceSnapshot/,
  "the user.created webhook must have source metadata before the first dashboard visit",
);

requireMatch(
  "new-user Telegram alerts include the acquisition source",
  `${files.clerkWebhook}\n${files.signupAttributionTelegram}\n${files.dashboardPage}`,
  /signupSourceTelegramLines\(signupSource\)[\s\S]*Vir prijave[\s\S]*signupSourceTelegramLines\(signupSource\)/,
  "both the Clerk webhook and dashboard fallback must report the signup source",
);

requireAbsent(
  "cross-domain signup source excludes advertising click IDs and full referrer URLs",
  files.signupAttribution.split(
    "export function buildSignupSourceSnapshot",
  )[1] ?? "",
  /gclid\s*:|fbclid\s*:|referrerUrl\s*:/,
  "the URL/Clerk bridge should carry only a compact non-sensitive attribution summary",
);

requireMatch(
  "country-domain attribution is persisted after first sign-in",
  `${files.dashboardPage}\n${files.signupAttributionRecord}`,
  /unsafeMetadata\?\.guestcamAttribution[\s\S]*recordSignupAttribution\(userId, clerkSignupSource\)[\s\S]*clerkSource \?\? cookieSource/,
  "the admin attribution record must preserve .rs/.es source metadata instead of becoming direct .si",
);

requireMatch(
  "country-domain demo links return to the local homepage modal",
  files.proxy,
  /countryLocale && pathname === "\/demo"[\s\S]*target\.pathname = "\/"[\s\S]*searchParams\.set\("demo", "1"\)/,
  "bookmarked .rs and .es demo links must not rewrite to missing locale routes",
);

requireMatch(
  "demo bridge is active and localized on every homepage",
  `${files.headerAuthButtons}\n${files.demoButton}`,
  /<DemoButton variant="bridge" lang=\{lang\}[\s\S]*MODAL_COPY/,
  "all languages must open the localized demo modal",
);

requireMatch(
  "country-domain demo modal uses the primary demo album",
  files.demoButton,
  /PRIMARY_GUESTCAM_ORIGIN[\s\S]*isCountryMarketingHost[\s\S]*demoOrigin = PRIMARY_GUESTCAM_ORIGIN/,
  "country marketing domains must never resolve the demo album as a locale page",
);

requireMatch(
  "demo album inherits the originating marketing language",
  files.demoButton,
  /const demoUrl = `\$\{demoOrigin\}\/\$\{DEMO_SLUG\}\?lang=\$\{encodeURIComponent\(lang\)\}`[\s\S]*encodeURIComponent\(demoUrl\)/,
  "the demo link and QR code must carry the current page language into the shared album",
);

requireMatch(
  "country marketing domains do not boot Clerk in the browser",
  files.clerkProvider,
  /isCountryMarketingHost\(host\)[\s\S]*return <>\{children\}<\/>/,
  "the Serbian and Spanish origins must render without a local Clerk frontend instance",
);

requireMatch(
  "public galleries do not boot Clerk or marketing-only client code",
  `${files.rootLayout}\n${files.clerkProvider}`,
  /disabled=\{isPrivateSurface\}[\s\S]*!isPrivateSurface && <GuestcamProcessHowOverride[\s\S]*if \(disabled\)[\s\S]*return <>\{children\}<\/>/,
  "guest albums and photo walls must not download account or homepage JavaScript",
);

requireMatch(
  "gallery data loads without duplicate or sequential database round trips",
  files.albumPage,
  /const getAlbumBySlug = cache\([\s\S]*getAlbumBySlug\(slug\)[\s\S]*Promise\.all\(\[[\s\S]*db\.query\.photos\.findMany[\s\S]*getAlbumFlags\(album\.id\)[\s\S]*db\.query\.moments\.findMany/,
  "metadata and page rendering must share the album lookup and load independent gallery data in parallel",
);

requireMatch(
  "Vercel functions run near Guestcam's European audience",
  files.vercelConfig,
  /"regions":\s*\["fra1"\]/,
  "the production function region must remain Frankfurt instead of the US default",
);

requireMatch(
  "country language links use clean ccTLD URLs",
  files.languageSwitcher,
  /sr:\s*`\$\{SERBIAN_GUESTCAM_ORIGIN\}\/`[\s\S]*es:\s*`\$\{SPANISH_GUESTCAM_ORIGIN\}\/`[\s\S]*SERBIAN_GUESTCAM_ORIGIN\}\/blog[\s\S]*SPANISH_GUESTCAM_ORIGIN\}\/blog/,
  "language switchers must send Serbian and Spanish visitors to clean country-domain paths",
);

requireMatch(
  "event-topic language links use absolute locale origins",
  files.eventTopicPage,
  /acc\[loc\] = localeAbsoluteUrl\(loc, `\/\$\{loc\}\/\$\{e\.slug\}`\)[\s\S]*localeAbsoluteUrl\(loc, loc === "sl" \? "\/" : `\/\$\{loc\}`\)/,
  "a relative /es or /sr switcher link would keep the current country host and render the wrong language",
);

requireMatch(
  "country domains recover foreign locale paths in the local language",
  `${files.siteDomains}\n${files.proxy}`,
  /slike-sa-vencanja[\s\S]*fotos-boda-invitados[\s\S]*equivalentCountryPublicPath[\s\S]*localizedCountryPath[\s\S]*NextResponse\.redirect\(target, 308\)/,
  "guestcam.rs/es/... and guestcam.es/sr/... must permanently redirect to the equivalent local-language URL",
);

requireMatch(
  "legacy locale prefixes permanently consolidate onto country domains",
  files.proxy,
  /pathname === "\/sr"[\s\S]*permanentCountryRedirect\(req, "sr"\)[\s\S]*pathname === "\/es"[\s\S]*permanentCountryRedirect\(req, "es"\)/,
  "old .si/sr, .si/es, .rs/sr and .es/es URLs must transfer signals with a 308",
);

requireMatch(
  "clean country URLs rewrite to internal locale routes",
  files.proxy,
  /internalCountryPath[\s\S]*`\/\$\{locale\}`[\s\S]*`\/\$\{locale\}\$\{pathname\}`[\s\S]*NextResponse\.rewrite/,
  "public country-domain paths must stay clean while reusing the localized App Router tree",
);

requireMatch(
  "country domains preserve public static asset paths",
  files.proxy,
  /isCountryRoutePassthrough[\s\S]*test\(pathname\)[\s\S]*internalCountryPath/,
  "images, fonts and other public files must not be rewritten under /sr or /es",
);

requireMatch(
  "Spanish and Serbian canonicals use their country domains",
  files.urls,
  /locale === "sr"[\s\S]*serbianGuestcamUrl[\s\S]*locale === "es"[\s\S]*spanishGuestcamUrl/,
  "locale canonical builders must not point Serbian or Spanish pages back to .si",
);

requireMatch(
  "country homepages use social images in their own language",
  `${files.srHomePage}\n${files.esHomePage}\n${files.og}`,
  /ogImage\([^\n]+"sr"\)[\s\S]*ogImage\([^\n]+"es"\)[\s\S]*og-image-sr\.jpg[\s\S]*og-image-es\.jpg/,
  "shared Serbian and Spanish links must not show the Slovenian social card",
);

requireAbsent(
  "country homepages do not reuse the Slovenian social image",
  `${files.srHomePage}\n${files.esHomePage}`,
  /SITE_URL\}\/og-image\.png/,
  "the .rs and .es homepage previews need their own localized image assets",
);

await Promise.all([
  fs.access(path.join(root, "public", "og-image-sr.jpg")),
  fs.access(path.join(root, "public", "og-image-es.jpg")),
]);
console.log("PASS: localized country social image files exist");

requireMatch(
  "request locale survives direct account visits and new tabs",
  `${files.proxy}\n${files.rootLayout}\n${files.urls}`,
  /requestLocale[\s\S]*x-guestcam-lang[\s\S]*trustedLocale[\s\S]*localizedAccountPath/,
  "marketing-to-account links must not depend on a Referer header for language",
);

requireMatch(
  "homepage process section uses the trusted request locale",
  `${files.rootLayout}\n${files.processOverride}`,
  /<GuestcamProcessHowOverride lang=\{lang\}[\s\S]*requestLang[\s\S]*pathLang \?\? requestLang/,
  "clean .es and .rs homepage roots must not fall back to Slovenian client copy",
);

requireAbsent(
  "Serbian process copy contains no Slovenian conjunction",
  files.processOverride,
  /bez aplikacije in prijave/,
  "Serbian copy must use 'i', not the Slovenian 'in'",
);

requireMatch(
  "contact language switcher stays on the equivalent contact page",
  `${files.languageSwitcher}\n${files.contactPage}`,
  /CONTACT_HREFLANG[\s\S]*SERBIAN_GUESTCAM_ORIGIN\}\/contact[\s\S]*SPANISH_GUESTCAM_ORIGIN\}\/contact[\s\S]*hreflang=\{CONTACT_HREFLANG\}/,
  "changing language on Contact must not send visitors to a homepage",
);

requireMatch(
  "legal language switcher stays on the equivalent document",
  files.legalPage,
  /legalAlternates\(kind\)[\s\S]*hreflang=\{languages\}/,
  "changing language on a legal page must keep the same document",
);

requireMatch(
  "legal in-content links keep the current language",
  files.legalPage,
  /localizedLegalHref[\s\S]*localePublicPath\(lang,[\s\S]*localizedLegalHref\(lang, block\.href\)/,
  "translated privacy pages must not link back to Slovenian cookies",
);

requireMatch(
  "blog header switches to the translated article",
  files.blogPostPage,
  /getTranslationMap\(post\.translationKey\)[\s\S]*hreflang=\{headerLanguages\}/,
  "the main language switcher must use the article translation cluster",
);

requireMatch(
  "film no-generation state is a normal response",
  files.filmStatus,
  /generation:\s*null/,
  "film status should represent 'no film yet' without an expected 404",
);

requireMatch(
  "published album guests can read only completed film output",
  files.filmStatus,
  /hasAlbumRequestAccess[\s\S]*album\.isPublished[\s\S]*filmGenerations\.status, "complete"[\s\S]*status: "complete"[\s\S]*videoUrl: completed\.videoUrl/,
  "the guest gallery must display completed films without exposing owner-only render state",
);

requireMatch(
  "env template separates legacy Bunny CDN from new S3 CDN",
  files.envExample,
  /BUNNY_CDN_URL=https:\/\/frfr1\.b-cdn\.net[\s\S]*BUNNY_S3_CDN_URL=https:\/\/guestcam-media\.b-cdn\.net/,
  "legacy and S3 pull zones must remain separate",
);

requireAbsent(
  "homepage does not reparent React-owned DOM",
  files.homePage,
  /MoveAfterHero/,
  "imperatively moving rendered nodes breaks every client-side navigation away from the homepage",
);

requireMatch(
  "homepage video is rendered directly after the hero",
  files.homeComponent,
  /<\/section>\s*<PromoVideo\s*\/>\s*<section className="border-y border-black\/10 bg-white"/,
  "the promo video must stay in the React tree immediately after the hero section",
);

requireAbsent(
  "expired Nina Badric homepage banner is removed",
  files.homeComponent,
  /nina-badric-maribox\.webp/,
  "the expired event banner must not appear on the homepage",
);

requireMatch(
  "album settings expose the default guest language",
  files.albumAdminPanel,
  /copy\.galleryLanguage[\s\S]*value=\{defaultLang\}[\s\S]*setDefaultLang/,
  "the owner must be able to choose the album and Photo Wall language",
);

requireAbsent(
  "retired custom domain settings are not offered to album owners",
  files.albumAdminPanel,
  /CustomDomainPanel|copy\.domainPlaceholder|copy\.dnsMissing/,
  "no plan may expose domain registration or its premium upsell in user settings",
);

requireMatch(
  "album settings save the default guest language",
  files.albumSettingsRoute,
  /defaultLang:\s*validDefaultLang/,
  "the settings PATCH route must persist the validated default language",
);

requireMatch(
  "album settings auto-save ordinary changes",
  files.albumAdminPanel,
  /setTimeout\(\(\) => \{[\s\S]*setAutoSaveStatus\("saving"\)[\s\S]*fetch\(`\/api\/albums\/\$\{album\.slug\}\/settings`[\s\S]*copy\.autosave/,
  "ordinary settings must auto-save and expose a visible save status",
);

requireMatch(
  "album settings expose all gallery header controls",
  files.albumAdminPanel,
  /copy\.header[\s\S]*checked=\{showTitle\}[\s\S]*checked=\{showEventType\}[\s\S]*checked=\{showEventDate\}/,
  "owners must be able to toggle the title, event type and event date separately",
);

requireMatch(
  "album settings persist event date changes",
  files.albumSettingsRoute,
  /weddingDate:\s*validWeddingDate/,
  "the settings PATCH route must write the validated event date",
);

requireMatch(
  "new albums accept an optional event start time",
  `${files.createEventWizard}\n${files.createAlbumAction}`,
  /name="eventTime"[\s\S]*setAlbumHeaderSettings\(newAlbumId, \{ eventTime \}\)/,
  "the create flow must collect and persist a valid optional HH:mm start time",
);

requireMatch(
  "album settings persist an optional event start time",
  `${files.albumAdminPanel}\n${files.albumSettingsRoute}\n${files.albumHeaderSettings}`,
  /type="time"[\s\S]*validEventTime[\s\S]*event_time[\s\S]*ON CONFLICT \(album_id\) DO UPDATE/,
  "owners must be able to add, edit or clear the event start time safely",
);

requireMatch(
  "album viewer keeps mobile actions above the photo",
  `${files.albumGuestView}\n${files.globalStyles}`,
  /Mobile\/tablet: keep actions in a horizontal top bar[\s\S]*left-16 right-16 top-3[\s\S]*flex-row[\s\S]*lg:top-1\/2[\s\S]*lg:flex-col[\s\S]*handleLightboxLike[\s\S]*openDiscussion[\s\S]*saveImageToDevice/,
  "mobile lightbox actions must stay in the top bar, clear the close button, and preserve the desktop right-side rail",
);

requireMatch(
  "album settings persist gallery header controls",
  files.albumSettingsRoute,
  /setAlbumHeaderSettings\(album\.id,[\s\S]*showTitle[\s\S]*showEventType[\s\S]*showEventDate/,
  "the settings PATCH route must persist all three header visibility flags",
);

requireMatch(
  "cover crop position is draggable, persisted and rendered publicly",
  `${files.coverPhotoSettings}\n${files.albumSettingsRoute}\n${files.albumHeaderSettings}\n${files.albumGuestView}\n${files.dbMigrations}`,
  /setPointerCapture[\s\S]*onPointerMove=\{currentCover \? handlePointerMove[\s\S]*coverPositionY[\s\S]*cover_position_y[\s\S]*objectPosition:\s*`50% \$\{coverPositionY\}%`/,
  "owners must be able to drag the cover vertically and keep the same crop in the public gallery",
);

requireMatch(
  "images sent through API routes fit the Vercel body limit",
  `${files.shrinkImage}\n${files.coverPhotoSettings}\n${files.photoWallCard}`,
  /MAX_FUNCTION_UPLOAD_BYTES = 4 \* 1024 \* 1024[\s\S]*shrinkImageForUpload\(file, 4800, 1600\)[\s\S]*shrinkImageForUpload\(file, 2560, 2560\)/,
  "Vercel rejects bodies over 4.5 MB, so large covers and sponsor images must be shrunk first",
);

requireMatch(
  "business albums may upload a cover",
  files.coverRoute,
  /PLANS_WITH_COVER_UPLOAD = new Set\(\["plus", "premium", "business"\]\)/,
  "the server gate must match the plans whose upload button is enabled",
);

requireMatch(
  "album covers are always resized and stored as WebP",
  `${files.coverRoute}\n${files.coverPhotoSettings}\n${files.albumAdminPanel}\n${files.albumGuestView}`,
  /COVER_MAX_WIDTH = 2400[\s\S]*COVER_MAX_HEIGHT = 800[\s\S]*\.resize\([\s\S]*width: COVER_MAX_WIDTH[\s\S]*height: COVER_MAX_HEIGHT[\s\S]*fit: "inside"[\s\S]*withoutEnlargement: true[\s\S]*\.webp\([\s\S]*cover-\$\{crypto\.randomUUID\(\)\}\.webp[\s\S]*method: "POST"[\s\S]*photoId: p\.id[\s\S]*setCoverPhoto\(photo\.id\)[\s\S]*bunnyDisplayUrl\(album\.coverImageUrl, 2400, 82\)[\s\S]*sizes="100vw"/,
  "both uploaded files and gallery selections must create a bounded WebP cover copy",
);

requireMatch(
  "album cover shows the complete image on every screen",
  files.albumGuestView,
  /className="object-cover scale-110 blur-xl"[\s\S]*className="object-contain"/,
  "the complete cover must stay visible over a blurred backdrop on every screen",
);

requireMatch(
  "cover drag and keyboard controls move in the expected direction",
  files.coverPhotoSettings,
  /startPositionY \+ \(draggedPixels \/ drag\.movementRangeY\) \* 100[\s\S]*event\.key === "ArrowUp" \? -5 : 5/,
  "dragging down must move the image down, while the up arrow must move it up",
);

requireMatch(
  "cover editor provides matching desktop and mobile safe previews",
  files.coverPhotoSettings,
  /copy\.desktopPreview[\s\S]*copy\.mobilePreview[\s\S]*aspect-\[4\/3\][\s\S]*object-contain[\s\S]*copy\.top[\s\S]*copy\.middle[\s\S]*copy\.bottom/,
  "owners must see the real phone framing and keep the full cover inside it",
);

requireAbsent(
  "cover crop no longer uses a slider",
  files.coverPhotoSettings,
  /type="range"/,
  "the cover editor must use direct manipulation instead of a percentage slider",
);

requireMatch(
  "gallery header settings are durable",
  files.albumHeaderSettings,
  /show_event_name[\s\S]*show_event_type[\s\S]*show_event_date[\s\S]*ON CONFLICT \(album_id\) DO UPDATE/,
  "header visibility flags must be stored per album with safe defaults",
);

requireMatch(
  "public album receives gallery header settings",
  files.albumPage,
  /getAlbumHeaderSettings\(album\.id\)[\s\S]*headerVisibility=\{headerSettings\}/,
  "the public gallery must receive the saved header settings",
);

requireMatch(
  "dashboard receives current gallery header settings",
  files.albumDashboardPage,
  /getAlbumHeaderSettings\(album\.id\)[\s\S]*headerSettings=\{headerSettings\}/,
  "the owner controls must initialize from persisted values",
);

requireMatch(
  "public gallery honors all header visibility controls",
  files.albumGuestView,
  /headerVisibility\?\.showTitle !== false[\s\S]*headerVisibility\?\.showEventType !== false[\s\S]*headerVisibility\?\.showEventDate !== false[\s\S]*showEventDate && \([\s\S]*CountdownTimer/,
  "the public gallery must hide the selected title, type and date content",
);

requireMatch(
  "localized feature footer anchors have a target",
  files.localizedHomeComponent,
  /<section id="features"/,
  "localized homepages must expose the #features section used by every localized footer",
);

requireMatch(
  "localized FAQ footer anchors have a target",
  files.localizedHomeComponent,
  /<section id="faq"/,
  "localized homepages must expose the #faq section used by every localized footer",
);

requireMatch(
  "affiliate applications have crawlable localized inlinks",
  files.seoFooter,
  /localePublicPath\(lang, lang === "sl" \? "\/affiliate\/apply" : `\/\$\{lang\}\/affiliate\/apply`\)/,
  "the footer must link to the application page in the current language",
);

requireMatch(
  "Slovenian homepage targets QR codes for all events",
  `${files.slHomePage}\n${files.homeComponent}`,
  /QR-koda za dogodke[\s\S]*Vse fotografije gostov z vašega dogodka/,
  "the Slovenian homepage must stay event-first while wedding-specific intent lives on /porocni-paket",
);

requireAbsent(
  "Slovenian homepage contains no known copy defects",
  files.homeComponent,
  /(?:Premium design predloge|QR upload|varen link|po skenu QR|\/kos|E-mail obvestila|Live galerija|WhatsApp kaosa)/i,
  "homepage copy must retain corrected Slovenian grammar, terminology and spacing",
);

requireMatch(
  "Slovenian duplicate wedding QR URL redirects to primary landing",
  files.nextConfig,
  /source:\s*"\/sl\/qr-koda-za-poroko"[\s\S]*destination:\s*"\/sl\/qr-koda-poroka"[\s\S]*permanent:\s*true/,
  "GSC-visible duplicate Slovenian wedding QR URLs must consolidate ranking signals",
);

requireMatch(
  "homepage links priority event cards to SEO landings",
  files.homeComponent,
  /\/sl\/qr-koda-poroka[\s\S]*\/sl\/slike-z-rojstnega-dne[\s\S]*\/sl\/baby-shower-slike[\s\S]*\/sl\/qr-koda-za-poslovne-dogodke/,
  "high-impression event landing pages should receive direct homepage internal links",
);

requireMatch(
  "homepage sitemap date reflects the latest meaningful edit",
  files.sitemap,
  /homepage:\s*"2026-10-19"/,
  "do not leave the homepage lastmod stale after a meaningful homepage update",
);

requireMatch(
  "each production host exposes only its own sitemap URLs",
  files.sitemap,
  /countryLocale[\s\S]*serbianPath[\s\S]*spanishPath[\s\S]*countryLocale === "sr"[\s\S]*countryLocale === "es"[\s\S]*!serbianPath && !spanishPath/,
  ".si, .rs and .es must each publish only their own canonical URLs",
);

requireMatch(
  "country robots files point to their own sitemap",
  files.robots,
  /isSerbianGuestcamHost\(requestHost\)[\s\S]*SERBIAN_GUESTCAM_ORIGIN[\s\S]*isSpanishGuestcamHost\(requestHost\)[\s\S]*SPANISH_GUESTCAM_ORIGIN[\s\S]*sitemap: `\$\{publicOrigin\}\/sitemap\.xml`/,
  "search crawlers on .rs and .es must discover the matching country sitemap",
);

requireMatch(
  "Croatian, Serbian and Spanish pages publish regional hreflang aliases",
  files.hreflang,
  /languages\.hr[\s\S]*localized\["hr-HR"\][\s\S]*languages\.sr[\s\S]*localized\["sr-RS"\][\s\S]*languages\.es[\s\S]*localized\["es-ES"\]/,
  "search engines should receive generic and language-region hreflang codes",
);

requireMatch(
  "former Slovenian wedding-photo URL redirects permanently",
  files.nextConfig,
  /source:\s*"\/slike-s-poroke"[\s\S]*destination:\s*"\/sl\/slike-s-poroke"[\s\S]*permanent:\s*true/,
  "old Slovenian search links must consolidate into the canonical /sl page",
);

requireMatch(
  "conventional Apple touch-icon URLs resolve",
  files.nextConfig,
  /source:\s*"\/apple-touch-icon\.png"[\s\S]*destination:\s*"\/apple-icon"[\s\S]*source:\s*"\/apple-touch-icon-precomposed\.png"/,
  "iOS and Safari must not receive a 404 for conventional touch-icon paths",
);

requireMatch(
  "conventional PNG favicon and well-known llms URLs resolve",
  files.nextConfig,
  /source:\s*"\/favicon\.png"[\s\S]*destination:\s*"\/icon"[\s\S]*source:\s*"\/\.well-known\/llms\.txt"[\s\S]*destination:\s*"\/llms\.txt"/,
  "browser icons and AI discovery requests must not end at a 404",
);

requireMatch(
  "duplicate Croatian QR guide redirects permanently",
  files.nextConfig,
  /source:\s*"\/hr\/qr-kod-za-vjencanje-kako"[\s\S]*destination:\s*"\/hr\/qr-kod-vjencanje"[\s\S]*permanent:\s*true/,
  "the duplicate Croatian guide must consolidate ranking signals into one canonical URL",
);

requireMatch(
  "duplicate Serbian QR guide redirects permanently",
  files.nextConfig,
  /source:\s*"\/sr\/qr-kod-za-vencanje-kako"[\s\S]*destination:\s*"\/sr\/qr-kod-vencanje"[\s\S]*permanent:\s*true/,
  "the duplicate Serbian guide must consolidate ranking signals into one canonical URL",
);

requireMatch(
  "retired Croatian video guide redirects permanently",
  files.nextConfig,
  /source:\s*"\/blog\/kako-prikupiti-video-snimke-gostiju-vencanje"[\s\S]*destination:\s*"\/hr\/blog\/kako-skupiti-fotografije-gostiju-na-vjencanju"[\s\S]*permanent:\s*true/,
  "old indexed Croatian links must resolve to the closest current guide",
);

requireMatch(
  "observed stale blog URLs redirect permanently",
  files.nextConfig,
  /source:\s*"\/blog\/muro-fotos-boda-en-directo"[\s\S]*destination:\s*"\/es\/blog\/como-recopilar-fotos-de-invitados-en-la-boda"[\s\S]*source:\s*"\/blog\/aplikacija-fotografije-vencanje-vs-google-photos"[\s\S]*destination:\s*"\/sr\/blog\/aplikacija-za-vencanje-fotografije-qr-kod"[\s\S]*source:\s*"\/blog\/null"[\s\S]*destination:\s*"\/blog"/,
  "production log URLs must preserve visitors and ranking signals instead of returning 404",
);

requireMatch(
  "duplicate regional guides stay out of SEO clusters",
  files.eventTopics,
  /key === "qr-koda-za-poroko" && \(loc === "sl" \|\| loc === "hr" \|\| loc === "sr"\)/,
  "sitemap and hreflang clusters must not include URLs that redirect",
);

requireAbsent(
  "regional SEO copy contains no unsupported internal statistics",
  `${files.eventTopics}\n${files.regionalBlogContent}`,
  /(?:Guestcam interni podaci|interna Guestcam analiza|67\s*%|95\s*%|65[–-]80\s*%|15[–-]25\s*%|50[–-]70\s*%|5[–-]10\s*%|11×|3×)/i,
  "unpublished statistics and fabricated case-study numbers must not be presented as facts",
);

requireAbsent(
  "regional content contains no known language defects",
  `${files.localizedHomeComponent}\n${files.hrGuide}\n${files.srGuide}\n${files.hrAlternatives}\n${files.srAlternatives}\n${files.regionalBlogContent}`,
  /(?:punoj kvalitetu|hrvaski|slovenaçki|njemçaki|besplatno zauvek|na voljo|postavitve|povezavo pa lahko)/i,
  "Croatian and Serbian pages must not leak Slovenian or malformed translations",
);

requireMatch(
  "regional homepage business copy is localized",
  files.localizedHomeComponent,
  /vlastiti vizualni identitet[\s\S]*prikupljanje kontakata uz privolu[\s\S]*sopstveni vizuelni identitet[\s\S]*prikupljanje kontakata uz saglasnost/,
  "Croatian and Serbian homepages must not expose English marketing jargon",
);

requireMatch(
  "Serbian pricing shows informative RSD equivalents",
  files.localizedHomeComponent,
  /39 €[\s\S]*≈ 4\.580 RSD[\s\S]*49 €[\s\S]*≈ 5\.750 RSD[\s\S]*Plaćanje se obračunava u EUR preko Mollie/,
  "the .rs pricing grid must show local context without presenting RSD as the charged currency",
);

requireMatch(
  "Serbian wedding offer uses the current verified price for its RSD estimate",
  await read("components/wedding/WeddingOfferPrice.tsx"),
  /lang === 'sr'[\s\S]*quote\?\.priceCents[\s\S]*117\.4[\s\S]*RSD/,
  "the limited offer must not retain the old fixed RSD price",
);

requireMatch(
  "Mollie checkout remains denominated in EUR",
  `${files.mollie}\n${files.checkout}`,
  /const currency = opts\.currency \?\? "EUR"[\s\S]*createPayment\(\{[\s\S]*amountCents: totalCents/,
  "RSD equivalents are informative only; Mollie, invoices and refunds must remain in EUR",
);

requireAbsent(
  "checkout never submits Serbian dinars to Mollie",
  files.checkout,
  /currency:\s*["']RSD["']/,
  "Mollie does not support RSD for this checkout",
);

for (const locale of ["sl", "hr", "sr", "en", "de", "es"]) {
  requireMatch(
    `upgrade checkout has ${locale} copy`,
    files.upgradeTranslations,
    new RegExp(`\\n\\s{2}${locale}: \\{`),
    `UPGRADE_COPY must define the complete ${locale} checkout`,
  );
  requireMatch(
    `invoice confirmation has ${locale} copy`,
    files.notifications,
    new RegExp(`\\n\\s{2}${locale}: \\{`),
    `bank-order confirmation must be localized for ${locale}`,
  );
}

requireMatch(
  "digital card checkout omits redundant customer address fields",
  files.upgradePage,
  /\(paymentMethod === "invoice" \|\| wantStands\)[\s\S]*billing: wantStands \? \{[\s\S]*\} : undefined/,
  "Mollie card payment must not require the bank-invoice form unless physical stands ship",
);

requireMatch(
  "card order confirmation explains Mollie redirect",
  files.upgradePage,
  /paymentMethod === "card" && !invoiceDone[\s\S]*u\.cardRedirectNotice[\s\S]*u\.ctaCard\(chosen\.name, grandTotalCents \/ 100\)/,
  "a buyer must see the redirect notice and the final amount before confirming",
);

requireMatch(
  "server records signed-in customer contact for no-form card checkout",
  files.checkout,
  /currentUser\(\)\.catch\(\(\) => null\)[\s\S]*clerkAccount\?\.primaryEmailAddress\?\.emailAddress[\s\S]*db\.insert\(cardBilling\)/,
  "admin payment and webhook notifications must retain the authenticated buyer's email",
);

requireMatch(
  "printed stands require a delivery address before creating a card payment",
  files.checkout,
  /if \(tableStands && \([\s\S]*shipping_details_required[\s\S]*createPayment\(\{/,
  "never charge a printed-stand order without a usable shipping address",
);

requireOccurrences(
  "card and invoice checkout requests both send the selected language",
  files.upgradePage,
  /locale:\s*lang,/,
  2,
  "both payment methods must carry the page language to their APIs",
);

requireMatch(
  "checkout falls back to the album language",
  `${files.checkout}\n${files.bankOrder}\n${files.upgradePageRoute}`,
  /normalizeCheckoutLang\(body\.locale\)[\s\S]*normalizeCheckoutLang\(album\.defaultLang\)[\s\S]*normalizeCheckoutLang\(album\.defaultLang\)/,
  "direct checkout links must use the album's configured language when no explicit language is present",
);

requireMatch(
  "shipping countries are localized in checkout",
  `${files.checkoutLocale}\n${files.upgradePage}`,
  /Intl\.DisplayNames[\s\S]*checkoutRegionName\(c\.code, lang, c\.name\)/,
  "the delivery-country picker must not remain Slovenian in every locale",
);

requireMatch(
  "Mollie receives a supported locale and a localized order description",
  `${files.checkoutLocale}\n${files.checkout}\n${files.mollie}`,
  /mollieLocaleForLang[\s\S]*"de_DE"[\s\S]*"es_ES"[\s\S]*checkoutPaymentDescription[\s\S]*locale:\s*mollieLocaleForLang\(checkoutLang\)[\s\S]*opts\.locale \? \{ locale: opts\.locale \}/,
  "the hosted payment page and line item must follow the checkout language",
);

requireMatch(
  "checkout language survives the Mollie return",
  `${files.checkout}\n${files.mollieReturn}`,
  /mollie-return\?slug=\$\{encodeURIComponent\(albumSlug\)\}&lang=\$\{checkoutLang\}[\s\S]*normalizeCheckoutLang\(req\.nextUrl\.searchParams\.get\("lang"\)\)[\s\S]*url\.searchParams\.set\("lang", lang\)/,
  "returning from payment must not reset the dashboard language",
);

requireMatch(
  "footer attribution is localized",
  files.seoFooter,
  /madeIn[\s\S]*\{t\.madeIn\}[\s\S]*Futurecode\.si/,
  "the footer must not show Slovenian attribution on every locale",
);

requireAbsent(
  "no expired promotion is rendered by the root layout",
  files.rootLayout,
  /<(?:DiscountBanner|ExitIntentPopup)\b/,
  "the Black Friday campaign ended; its banner and popup must stay removed",
);

for (const guide of [files.hrGuide, files.srGuide]) {
  requireMatch(
    "regional guide states the exact Free plan limits",
    guide,
    /1 događaj[\s\S]*1 galerij/,
    "Free must mean one event and one gallery in regional SEO content",
  );
  requireMatch(
    "regional guide has a current modification date",
    guide,
    /2026-10-19/,
    "structured article metadata must expose the current modification date",
  );
}

for (const lang of ["hr", "sr", "de", "en", "es"]) {
  for (const document of ["privacy", "terms", "gdpr", "cookies", "refund"]) {
    const legalPage = await read(`app/${lang}/${document}/page.tsx`);
    requireMatch(
      `${lang}/${document} has reciprocal hreflang metadata`,
      legalPage,
      new RegExp(`languages:\\s*legalAlternates\\("${document}"\\)`),
      "every translated legal page must publish the same reciprocal cluster as the sitemap",
    );
    if (lang === "hr" || lang === "sr") {
      requireMatch(
        `${lang}/${document} has a localized metadata description`,
        legalPage,
        /description:\s*"[^"\n]+"[\s\S]*openGraph:\s*\{[\s\S]*description:\s*"[^"\n]+"/,
        "regional legal pages must not inherit Slovenian search-result descriptions",
      );
    }
  }
}

console.log("\nAll Guestcam critical regression checks passed.");
