import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { albums, cardBilling } from "@/lib/db/schema";
import { checkAlbumOwnership } from "@/lib/album-ownership";
import {
  EXTENSION_PLAN_ID,
  EXTENSION_PRICE_CENTS,
  extensionState,
  recordExtensionPayment,
} from "@/lib/album-extension";
import { createPayment, mollieConfigured } from "@/lib/mollie";
import { mollieLocaleForLang, normalizeCheckoutLang } from "@/lib/i18n/checkout-locale";
import { EXTENSION_COPY } from "@/lib/i18n/extension-copy";

export const runtime = "nodejs";

/**
 * Open the €10 checkout that keeps an expiring gallery for one more year.
 * Price and eligibility are decided here; discount and referral codes do not
 * apply to this product.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  if (!mollieConfigured()) {
    return NextResponse.json({ error: "Payments not configured" }, { status: 503 });
  }

  const { slug } = await params;
  const album = await db.query.albums.findFirst({ where: eq(albums.slug, slug) });
  const owner = await checkAlbumOwnership(album);
  if (!owner.ok) return NextResponse.json({ error: owner.error }, { status: owner.status });
  if (!album) return NextResponse.json({ error: "Album not found" }, { status: 404 });

  const state = extensionState(album);
  if (state !== "available") return NextResponse.json({ error: state }, { status: 409 });

  const body = await req.json().catch(() => null) as { locale?: unknown } | null;
  const lang = normalizeCheckoutLang(body?.locale) ?? normalizeCheckoutLang(album.defaultLang) ?? "sl";
  const origin = req.nextUrl.origin;

  try {
    const { id, checkoutUrl } = await createPayment({
      amountCents: EXTENSION_PRICE_CENTS,
      description: EXTENSION_COPY[lang].product,
      redirectUrl: `${origin}/api/mollie-return?slug=${encodeURIComponent(slug)}&lang=${lang}&product=${EXTENSION_PLAN_ID}`,
      webhookUrl: `${origin}/api/webhooks/mollie`,
      locale: mollieLocaleForLang(lang),
      metadata: { albumSlug: slug, albumId: album.id, planId: EXTENSION_PLAN_ID, locale: lang },
    });

    // Only the return page needs this row; the webhook works without it.
    await recordExtensionPayment(id, album.id)
      .catch((err) => console.error("[extend] could not record payment:", err));

    const buyer = await currentUser().catch(() => null);
    await db.insert(cardBilling).values({
      molliePaymentId: id,
      albumSlug: slug,
      name: [buyer?.firstName, buyer?.lastName].filter(Boolean).join(" ").trim() || null,
      email: buyer?.primaryEmailAddress?.emailAddress ?? album.ownerEmail ?? null,
    }).onConflictDoNothing().catch((err) => console.error("[extend] billing insert failed:", err));

    return NextResponse.json({ paymentUrl: checkoutUrl });
  } catch (err) {
    console.error("[extend] create payment failed:", err);
    return NextResponse.json({ error: "Checkout failed" }, { status: 502 });
  }
}
