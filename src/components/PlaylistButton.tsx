"use client";

import { useState } from "react";

type Saved = { url: string; stale: boolean };

/**
 * One era's Spotify playlist: "Save as playlist" until it exists, then a link to it, plus
 * "Update playlist" when the era has changed since the songs were saved.
 */
export function PlaylistButton({ startDate, initial }: { startDate: string; initial: Saved | null }) {
  const [saved, setSaved] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const link = "text-accent underline decoration-1 underline-offset-4 hover:decoration-2";

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/eras/${startDate}/playlist`, { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && body.url) setSaved({ url: body.url, stale: false });
      else setError(body.error ?? "Couldn't make the playlist. Try again.");
    } catch {
      setError("Couldn't reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const action = (label: string) => (
    <button type="button" onClick={save} disabled={saving} className={`${link} cursor-pointer disabled:cursor-wait disabled:opacity-60`}>
      {saving ? "Saving…" : label}
    </button>
  );

  return (
    <div className="flex flex-col items-start gap-2">
      {saved ? (
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
          <a href={saved.url} target="_blank" rel="noreferrer" className={link}>
            Open in Spotify ↗
          </a>
          {saved.stale ? action("Update playlist") : null}
        </div>
      ) : (
        action("Save as playlist")
      )}
      {saved?.stale && !error ? (
        <p className="text-soft text-[0.9375rem]">This era has changed since you saved it.</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-soft text-[0.9375rem]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
