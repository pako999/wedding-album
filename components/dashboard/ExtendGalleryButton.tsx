"use client";

import { useState } from "react";

export function ExtendGalleryButton({ slug, lang, label, busyLabel, errorLabel }: {
  slug: string; lang: string; label: string; busyLabel: string; errorLabel: string;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function pay() {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch(`/api/albums/${encodeURIComponent(slug)}/extend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: lang }),
      });
      const data = await res.json() as { paymentUrl?: string };
      if (!res.ok || !data.paymentUrl) throw new Error(String(res.status));
      window.location.assign(data.paymentUrl);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={pay}
        disabled={busy}
        className="min-h-12 w-full rounded-xl bg-[#0F1729] px-6 py-3.5 text-base font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {busy ? busyLabel : label}
      </button>
      {failed && <p role="alert" className="mt-3 text-sm text-red-700">{errorLabel}</p>}
    </div>
  );
}
