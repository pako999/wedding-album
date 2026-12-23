import { auth, currentUser } from "@clerk/nextjs/server";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { ExtendGalleryButton } from "@/components/dashboard/ExtendGalleryButton";
import { GuestcamLogo } from "@/components/GuestcamLogo";
import { extendedExpiry, extensionDate, extensionState } from "@/lib/album-extension";
import { checkAlbumOwnership } from "@/lib/album-ownership";
import { db } from "@/lib/db";
import { albums } from "@/lib/db/schema";
import { DASHBOARD_LANG_COOKIE, resolveDashboardLang } from "@/lib/i18n/dashboard-language";
import { EXTENSION_COPY } from "@/lib/i18n/extension-copy";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lang?: string; payment?: string }>;
}

export default async function ExtendGalleryPage({ params, searchParams }: Props) {
  const [{ slug }, sp, h, cookieStore] = await Promise.all([params, searchParams, headers(), cookies()]);
  const { userId } = await auth();
  const user = userId ? await currentUser().catch(() => null) : null;
  const metadata = user?.publicMetadata as Record<string, unknown> | undefined;
  const lang = resolveDashboardLang({
    requested: sp.lang,
    saved: cookieStore.get(DASHBOARD_LANG_COOKIE)?.value,
    account: metadata?.dashboardLang,
    country: h.get("x-vercel-ip-country"),
    clerk: metadata?.lang,
    acceptLanguage: h.get("accept-language"),
  });
  if (!userId) {
    const returnTo = `/dashboard/${encodeURIComponent(slug)}/extend?lang=${lang}`;
    redirect(`/sign-in?redirect_url=${encodeURIComponent(returnTo)}`);
  }

  const album = await db.query.albums.findFirst({ where: eq(albums.slug, slug) });
  if (!album || !(await checkAlbumOwnership(album)).ok) redirect("/dashboard");

  const t = EXTENSION_COPY[lang];
  const now = new Date();
  const state = extensionState(album, now);
  const expiry = album.expiresAt ? extensionDate(album.expiresAt, lang) : "";
  // The gallery's own expiry decides what is shown; the query parameter alone
  // must not be able to claim a successful extension.
  const paid = sp.payment === "paid" && state === "too_early";
  const pending = sp.payment === "pending" && state === "available";

  let message: string;
  if (paid) message = t.paid(expiry);
  else if (pending) message = t.pending;
  else if (state === "never_expires") message = t.neverExpires;
  else if (state === "too_early") message = t.tooEarly(expiry);
  else if (state === "not_paid_plan") message = t.freePlan;
  else if (state === "media_gone") message = t.mediaGone;
  else message = album.expiresAt! <= now ? t.expired(expiry) : t.expires(expiry);

  return (
    <main className="flex min-h-screen flex-col items-center bg-[#F5F5F7] px-4 py-10 text-[#0F1729]">
      <GuestcamLogo />
      <section className="mt-8 w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 sm:p-8">
        <p className="text-sm font-semibold text-gray-500">{album.coupleName}</p>
        <h1 className="gc-admin-page-title mt-1">{t.title}</h1>
        {sp.payment === "failed" && state === "available" && (
          <p role="status" className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{t.notCompleted}</p>
        )}
        <p role={paid || pending ? "status" : undefined} className={`mt-5 text-base leading-relaxed ${paid ? "rounded-xl bg-green-50 px-4 py-3 text-green-800" : "text-gray-700"}`}>
          {message}
        </p>
        {state === "available" && !pending && (
          <>
            <p className="mt-3 text-base font-semibold leading-relaxed">
              {t.offer(extensionDate(extendedExpiry(album.expiresAt!, now), lang))}
            </p>
            <ul className="mb-6 mt-5 list-disc space-y-2 pl-5 text-sm text-gray-600">
              {t.points.map((point) => <li key={point}>{point}</li>)}
            </ul>
            <ExtendGalleryButton slug={slug} lang={lang} label={t.pay} busyLabel={t.opening} errorLabel={t.failed} />
          </>
        )}
        {state === "not_paid_plan" && (
          <Link href={`/dashboard/${slug}/upgrade`} className="mt-6 block rounded-xl bg-[#0F1729] px-6 py-3.5 text-center font-bold text-white">
            {t.upgrade}
          </Link>
        )}
        <Link href={`/dashboard/${slug}`} className="mt-5 block text-center text-sm font-semibold text-gray-600 underline underline-offset-4">
          {t.back}
        </Link>
      </section>
    </main>
  );
}
