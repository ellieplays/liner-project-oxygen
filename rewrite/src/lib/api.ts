import { invoke } from "@tauri-apps/api/core";

export interface PlayerState {
  status: string;
  position_ms: number;
  duration_ms: number;
  volume: number;
  eq_gains: number[];
  title: string;
  artist: string;
}

export interface LyricsResult {
  key: string;
  synced: string | null;
  plain: string | null;
}

export const BANDS_HZ = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export const api = {
  getState: () => invoke<PlayerState>("get_state"),
  toggle: () => invoke<PlayerState>("toggle"),
  pause: () => invoke<PlayerState>("pause"),
  resume: () => invoke<PlayerState>("resume"),
  seek: (positionMs: number) => invoke<PlayerState>("seek", { positionMs }),
  setVolume: (volume: number) => invoke<PlayerState>("set_volume", { volume }),
  setEqBand: (band: number, gainDb: number) =>
    invoke<PlayerState>("set_eq_band", { band, gainDb }),
  getVersion: () => invoke<string>("get_version"),
  dspSmoke: () => invoke<string>("dsp_smoke"),
  playUrl: (url: string, durationMs: number, title?: string, artist?: string) =>
    invoke<PlayerState>("play_url", {
      url,
      durationMs,
      title: title ?? null,
      artist: artist ?? null,
    }),
  getLyrics: (title: string, artist: string) =>
    invoke<LyricsResult>("get_lyrics", { title, artist }),
};

export function formatMs(ms: number): string {
  if (!ms || ms < 0) return "0:00";
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, "0")}`;
}
