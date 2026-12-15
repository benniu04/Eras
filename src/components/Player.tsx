"use client";

import { createContext, use, useCallback, useRef, useState, type ReactNode } from "react";

/* Minimal types for the parts of the Web Playback SDK this file uses. */
type SpotifyPlayer = {
  connect(): Promise<boolean>;
  disconnect(): void;
  activateElement(): Promise<void>;
  togglePlay(): Promise<void>;
  pause(): Promise<void>;
  addListener(event: string, cb: (arg: { device_id?: string; message?: string; paused?: boolean }) => void): void;
};
declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (opts: { name: string; getOAuthToken: (cb: (t: string) => void) => void; volume?: number }) => SpotifyPlayer;
    };
  }
}

type Status = "idle" | "connecting" | "playing" | "paused" | "unavailable";
type Ctx = {
  status: Status;
  trackId: string | null;
  message: string | null;
  play(trackId: string, previewUrl: string | null): Promise<void>;
  toggle(): Promise<void>;
};

const PlayerContext = createContext<Ctx | null>(null);

export function usePlayer(): Ctx {
  const ctx = use(PlayerContext);
  if (!ctx) throw new Error("usePlayer needs a PlayerProvider");
  return ctx;
}

/** An error that retrying won't fix (no Premium, unsupported browser), so full playback stays off. */
class PermanentPlaybackError extends Error {}

async function fetchToken(): Promise<string> {
  const res = await fetch("/api/player/token", { cache: "no-store" });
  if (!res.ok) throw new Error("Couldn't get a Spotify token. Sign in again.");
  return (await res.json()).token;
}

function loadSdk(): Promise<void> {
  if (window.Spotify) return Promise.resolve();
  return new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => resolve();
    const s = document.createElement("script");
    s.src = "https://sdk.scdn.co/spotify-player.js";
    s.onerror = () => reject(new Error("Couldn't load the Spotify player."));
    document.body.appendChild(s);
  });
}

/**
 * One Spotify player for the whole page, created on the first Play click (browsers
 * only allow audio after a click). It plays through the Web Playback SDK, which needs
 * Premium; without it, songs fall back to the 30-second preview when Spotify has one.
 */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("idle");
  const [trackId, setTrackId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const device = useRef<{ player: SpotifyPlayer; id: string } | null>(null);
  const sdkFailed = useRef(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  /** What is actually playing: the SDK device can exist while the preview is the active source. */
  const source = useRef<"sdk" | "preview" | null>(null);

  const connect = useCallback(async (): Promise<{ player: SpotifyPlayer; id: string }> => {
    if (device.current) return device.current;
    await loadSdk();
    const player = new window.Spotify!.Player({
      name: "Eras",
      getOAuthToken: (cb) => void fetchToken().then(cb, () => cb("")),
      volume: 0.7,
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ready = new Promise<string>((resolve, reject) => {
      player.addListener("ready", ({ device_id }) => resolve(device_id!));
      player.addListener("account_error", () =>
        reject(new PermanentPlaybackError("Playing in the browser needs Spotify Premium.")),
      );
      player.addListener("initialization_error", ({ message }) =>
        reject(new PermanentPlaybackError(message || "This browser can't run the Spotify player.")),
      );
      player.addListener("authentication_error", ({ message }) =>
        reject(new Error(message || "Spotify sign-in failed.")),
      );
      timer = setTimeout(() => reject(new Error("The Spotify player didn't start in time.")), 10_000);
    });
    player.addListener("player_state_changed", (state) => {
      if (state && source.current === "sdk") setStatus(state.paused ? "paused" : "playing");
    });
    try {
      await player.activateElement();
      await player.connect();
      device.current = { player, id: await ready };
      return device.current;
    } catch (err) {
      // Don't leave a half-connected player around; the next Play click starts a fresh one.
      player.disconnect();
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }, []);

  const playPreview = useCallback((id: string, previewUrl: string | null, reason: string) => {
    if (!previewUrl) {
      setStatus("unavailable");
      setMessage(`${reason} This song has no preview.`);
      return;
    }
    if (source.current === "sdk") void device.current?.player.pause();
    audio.current?.pause();
    source.current = "preview";
    audio.current = new Audio(previewUrl);
    audio.current.onended = () => setStatus("paused");
    void audio.current.play();
    setTrackId(id);
    setStatus("playing");
    setMessage(`${reason} Playing the 30-second preview.`);
  }, []);

  const play = useCallback(
    async (id: string, previewUrl: string | null) => {
      setTrackId(id);
      setMessage(null);
      if (sdkFailed.current) return playPreview(id, previewUrl, "Full playback isn't available.");
      setStatus("connecting");
      try {
        audio.current?.pause();
        const { id: deviceId } = await connect();
        const res = await fetch(`https://api.spotify.com/v1/me/player/play?device_id=${deviceId}`, {
          method: "PUT",
          headers: { Authorization: `Bearer ${await fetchToken()}`, "Content-Type": "application/json" },
          body: JSON.stringify({ uris: [`spotify:track:${id}`] }),
        });
        if (!res.ok) {
          if (res.status === 403) throw new PermanentPlaybackError("Playing in the browser needs Spotify Premium.");
          if (res.status === 404) {
            // Spotify lost track of our device; reconnect on the next click.
            device.current?.player.disconnect();
            device.current = null;
          }
          throw new Error(`Spotify couldn't play this right now (${res.status}).`);
        }
        source.current = "sdk";
        setStatus("playing");
      } catch (err) {
        if (err instanceof PermanentPlaybackError) sdkFailed.current = true;
        playPreview(id, previewUrl, err instanceof Error ? err.message : "Playback failed.");
      }
    },
    [connect, playPreview],
  );

  const toggle = useCallback(async () => {
    if (source.current === "sdk" && device.current) return device.current.player.togglePlay();
    const a = audio.current;
    if (!a) return;
    if (a.paused) {
      void a.play();
      setStatus("playing");
    } else {
      a.pause();
      setStatus("paused");
    }
  }, []);

  return <PlayerContext value={{ status, trackId, message, play, toggle }}>{children}</PlayerContext>;
}
