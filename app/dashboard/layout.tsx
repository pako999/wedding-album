import { auth } from "@clerk/nextjs/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { HideCookiebot } from "@/components/HideCookiebot";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
};

/**
 * Dashboard-wide auth + chrome.
 *
 * Keep auth here instead of Clerk middleware `auth.protect()`. In production
 * the middleware protection could issue Clerk's internal protect rewrite and
 * Next's root /[slug] route would then interpret that internal path as an
 * album slug, turning /dashboard into a 404. Server-side protection keeps all
 * /dashboard/* routes private without changing the requested pathname.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth();
  if (!userId) {
    // Links in emails open a specific gallery page. Carry it through sign-in;
    // the sign-in page only accepts the paths safeAccountReturnPath allows.
    const h = await headers();
    const path = h.get("x-pathname") ?? "/dashboard";
    redirect(`/sign-in?redirect_url=${encodeURIComponent(path + (h.get("x-search") ?? ""))}`);
  }

  return (
    <div className="gc-admin-ui min-h-screen">
      <HideCookiebot />
      {children}
    </div>
  );
}
