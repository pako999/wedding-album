import { SITE_URL } from "@/lib/urls";
import { suiteEnabled } from "@/lib/wedding-suite/server";
import { NextRequest, NextResponse } from "next/server";
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { albums } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";

/** The encoded link changes when the wedding suite is toggled and the card
 *  text is editable, so a day-old cached copy could be printed by mistake. */
const QR_CACHE_CONTROL = "private, no-cache";

/** Per-event default headline/subtitle for the designed card. */
function cardDefaults(eventType: string): { headline: string; subtitle: string } {
  switch (eventType) {
    case "birthday":    return { headline: "Delite fotografije", subtitle: "Skenirajte QR kodo in dodajte svoje utrinke" };
    case "baby_shower": return { headline: "Delite fotografije", subtitle: "Skenirajte QR kodo in dodajte svoje utrinke" };
    case "business":    return { headline: "Delite fotografije", subtitle: "Skenirajte QR kodo z dogodka" };
    default:            return { headline: "Delite naše fotografije", subtitle: "Skenirajte QR kodo in dodajte svoje utrinke" };
  }
}

/**
 * Compose the printable "QR z designom" card via next/og (satori).
 *
 * IMPORTANT: satori renders text with fonts WE bundle (Liberation Sans,
 * SIL OFL, committed next to this route). The previous sharp+SVG
 * approach depended on SYSTEM fonts, which Vercel's serverless runtime
 * doesn't have — every text node rendered as tofu boxes in production
 * while looking fine locally. Never go back to system-font SVG text.
 * The fonts are loaded via import.meta.url so Next's file tracing
 * bundles them into the serverless function.
 */
async function renderDesignedCard(opts: {
  albumUrl: string;
  coupleName: string;
  headline: string;
  subtitle: string;
  slug: string;
}): Promise<ImageResponse> {
  const [fontRegular, fontBold, qrPng] = await Promise.all([
    readFile(new URL("./fonts/LiberationSans-Regular.ttf", import.meta.url)),
    readFile(new URL("./fonts/LiberationSans-Bold.ttf", import.meta.url)),
    QRCode.toDataURL(opts.albumUrl, {
      width: 480,
      margin: 1,
      color: { dark: "#0F1729", light: "#FFFFFF" },
      errorCorrectionLevel: "M",
    }),
  ]);

  // The card has a fixed height, so long names/custom text must get smaller
  // (and, when everything is long, the QR too) or the lines overlap.
  const link = opts.albumUrl.replace(/^https?:\/\//, "");
  const nameLen = opts.coupleName.length;
  const nameSize = nameLen > 75 ? 34 : nameLen > 40 ? 44 : 58;
  const headlineSize = opts.headline.length > 60 ? 24 : 38;
  const subtitleSize = opts.subtitle.length > 100 ? 18 : 26;
  const linkSize = link.length > 55 ? 16 : 24;
  const qrSize = nameLen + opts.headline.length + opts.subtitle.length > 200 ? 360 : 460;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          backgroundColor: "#FFFDF7",
          fontFamily: "Liberation Sans",
          padding: 40,
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            border: "3px solid #FFC94D",
            borderRadius: 26,
            paddingTop: 70,
            paddingBottom: 50,
          }}
        >
          <div style={{ display: "flex", fontSize: 30, fontWeight: 700, letterSpacing: 6, color: "#C9820A" }}>
            GUESTCAM
          </div>
          <div style={{ display: "flex", flexShrink: 0, marginTop: 46, fontSize: nameSize, fontWeight: 700, color: "#0F1729", textAlign: "center", maxWidth: 740 }}>
            {opts.coupleName}
          </div>
          <div style={{ display: "flex", flexShrink: 0, marginTop: 26, fontSize: headlineSize, fontWeight: 700, color: "#0F1729", textAlign: "center", maxWidth: 720 }}>
            {opts.headline}
          </div>
          <div style={{ display: "flex", flexShrink: 0, marginTop: 20, fontSize: subtitleSize, color: "#64748B", textAlign: "center", maxWidth: 700 }}>
            {opts.subtitle}
          </div>

          <div
            style={{
              display: "flex",
              flexShrink: 0,
              marginTop: 44,
              padding: 24,
              backgroundColor: "#FFFFFF",
              border: "2px solid #F1E7CC",
              borderRadius: 24,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrPng} width={qrSize} height={qrSize} alt="" />
          </div>

          <div style={{ display: "flex", marginTop: 56, fontSize: 26, fontWeight: 700, letterSpacing: 3, color: "#C9820A" }}>
            SKENIRAJ · NALOŽI · DELI
          </div>
          <div style={{ display: "flex", marginTop: 18, fontSize: linkSize, color: "#94A3B8" }}>
            {link}
          </div>
        </div>
      </div>
    ),
    {
      width: 900,
      height: 1260,
      fonts: [
        { name: "Liberation Sans", data: fontRegular, weight: 400, style: "normal" },
        { name: "Liberation Sans", data: fontBold, weight: 700, style: "normal" },
      ],
      headers: {
        "Content-Disposition": `attachment; filename="qr-kartica-${opts.slug}.png"`,
        "Cache-Control": QR_CACHE_CONTROL,
      },
    },
  );
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  const album = await db.query.albums.findFirst({
    where: eq(albums.slug, slug),
  });

  if (!album) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Deliberately public: the QR only encodes the gallery link guests already
  // have. An owner-only check here never stopped signed-out visitors, but it
  // did 403 platform admins and email-matched owners, breaking the download.

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL;
  const albumUrl = `${appUrl}/${slug}${await suiteEnabled(album) ? "/celebrate" : ""}`;

  // Generate QR as SVG
  const svg = await QRCode.toString(albumUrl, {
    type: "svg",
    margin: 2,
    color: {
      dark: "#0F1729",
      light: "#F2F4F8",
    },
  });

  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") ?? "svg";
  const design = searchParams.get("design") === "1";

  // "Prenesi QR kodo z designom" → composed printable card (was
  // previously ignored, so this button produced the same plain QR as
  // "samo QR kodo").
  if (format === "png" && design) {
    const defaults = cardDefaults(album.eventType ?? "wedding");
    // ImageResponse IS the response (headers incl. attachment set inside).
    return renderDesignedCard({
      albumUrl,
      coupleName: album.coupleName,
      headline: album.cardHeadline?.trim() || defaults.headline,
      subtitle: album.cardSubtitle?.trim() || defaults.subtitle,
      slug,
    });
  }

  if (format === "png") {
    const png = await QRCode.toBuffer(albumUrl, {
      type: "png",
      // Large enough to print sharply (~10 cm at 300 dpi), on pure white so
      // it doesn't leave a grey box on paper.
      width: 1200,
      margin: 2,
      color: { dark: "#0F1729", light: "#FFFFFF" },
    });
    return new NextResponse(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `attachment; filename="album-qr-${slug}.png"`,
        "Cache-Control": QR_CACHE_CONTROL,
      },
    });
  }

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": QR_CACHE_CONTROL,
    },
  });
}
