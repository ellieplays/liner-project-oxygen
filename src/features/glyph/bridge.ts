// Oxygen-side bridge for the vendored Glyph UI (glyph-ui, MIT / Apache-2.0,
// (c) 2026 Glyph contributors). Maps Glyph's wire types to Oxygen's player
// engine, catalog and library APIs, and streams state changes back as
// events. Server-only Glyph features (collab, profiles, taste, MCP,
// plugins) answer with empty/no-op results instead of failing.

import { usePlayerStore, playerEngine } from "@/features/player";
import { useWindowAnimationStore } from "@/shared/ui/WindowAnimationContainer";
import { useLyricsStore } from "@/features/lyrics";
import { useAppearanceStore } from "@/features/settings/store/appearanceStore";
import { useGlyphCustomizeStore } from "./customize-store";
import { useGlyphBackgroundsStore } from "./backgrounds-store";
import { api, toClientTrack, type ApiSearchItem } from "@/shared/api";

import {
  likedTracksSnapshot,
  subscribeLikedTracks,
  loadLikedTracks,
  setTrackLiked,
} from "@/features/library/hooks/useLikedTracks";
import type { GlyphBridgeMessage, GlyphBridgeRequest } from "./protocol";

import {
  fromGlyphTrack,
  glyphTrackList,
  isSoundCloudId,
  toGlyphTrack,
  type AnyRecord,
} from "./mapping";

function wire<T>(v: T): T {
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T);
}

/** The guest sends prepared backgrounds as raw base64 with no type; sniff the header bytes. */
function sniffBackground(data: string): { url: string; kind: "image" | "video" } {
  if (data.startsWith("data:")) {
    const mime = data.slice(5, data.indexOf(";"));
    return { url: data, kind: mime.startsWith("video") ? "video" : "image" };
  }
  const head = data.slice(0, 32);
  let mime = "image/png";
  let kind: "image" | "video" = "image";
  if (head.startsWith("/9j/")) mime = "image/jpeg";
  else if (head.startsWith("iVBOR")) mime = "image/png";
  else if (head.startsWith("R0lGOD")) mime = "image/gif";
  else if (head.startsWith("UklGR")) mime = "image/webp";
  else if (head.startsWith("GkXf")) {
    mime = "video/webm";
    kind = "video";
  } else if (head.slice(0, 16).includes("ZnR5c")) {
    mime = "video/mp4";
    kind = "video";
  }
  return { url: `data:${mime};base64,${data}`, kind };
}

function glyphConfig(): AnyRecord {
  const player = usePlayerStore.getState();
  const appearance = useAppearanceStore.getState();
  const backgrounds = useGlyphBackgroundsStore.getState();
  const glyphVisuals = useGlyphCustomizeStore.getState();
  return {
    server_url: "",
    language: "",
    keys: {},
    providers: {
      local_search: true,
      youtube_mode: "local",
      youtube_only: false,
      enabled: ["youtube", "soundcloud"],
      priority: ["youtube", "soundcloud"],
      extractor: "oxygen",
    },
    visuals: {
      intensity: 0.8,
      music_reactivity: 1,
      ascii_covers: false,
      startup_animation: glyphVisuals.startupAnimation,
      ascii_effects: glyphVisuals.asciiEffects,
      theme: "glyph",
      throttle_unfocused: glyphVisuals.throttleUnfocused,
      glow_shape: "",
      performance_mode: glyphVisuals.performanceMode,
      render_mode: "",
      gpu_blocked: false,
      bg_image: backgrounds.items.some((it) => it.id === backgrounds.selected)
        ? backgrounds.selected
        : appearance.customBackground || undefined,
      bg_dim: backgrounds.dim,
      bg_blur: backgrounds.blur,
      contrast: backgrounds.contrast || undefined,
    },
    updates: {
      repo: "glyphmusic/apps",
      check_on_start: false,
      auto_install: false,
      channel: "stable",
    },
    audio: {
      crossfade_s: 0,
      quality: String(player.audioQuality ?? "high"),
      download_quality: "high",
      download_parallelism: 3,
      download_adaptive: true,
      level: "normal",
      normalize: false,
      hide_explicit: false,
      channels: "stereo",
      eq_enabled: Boolean(player.isEqEnabled),
      eq_preset: "flat",
      eq_gains: [...(player.eqGains ?? [])],
      eq_user_presets: (player.eqCustomPresets ?? []).map((p) => ({
        name: p.name,
        gains: [...p.gains],
      })),
      eq_bass_db: 0,
      eq_headroom_db: 0,
      output_device: null,
    },
    storage: { cache_limit_mb: 2048, data_saver: false, download_dir: null },
    integrations: {
      discord_presence: false,
      discord_jam_invite: false,
      discord_client_id: "",
      discord_relay: true,
      discord_desktop_mode: "local",
      discord_mobile_mode: "relay",
      discord_sync_token: false,
    },
    sharing: {
      glyph_links: true,
      profile_sections: ["now", "playlists", "top", "recent", "artists"],
    },
    player: {
      volume: player.volume,
      shuffle: player.shuffle,
      repeat: player.repeat,
      show_queue: false,
      mini_on_top: false,
      mini_large: false,
    },
    playback: {
      shuffle: player.shuffle ? "random" : "off",
      skip_unplayable: true,
      patient_search: false,
    },
    lists: { sort: {} },
    stats: { enabled: true },
    taste: { enabled: true, server_collab: false, metadata_enrichment: false },
    mcp: { enabled: false, mode: "read", port: 0, token: "" },
    mpd: { enabled: false, address: "" },
    devices: { discovery: false },
    plugins: {
      auto_update: false,
      skip_install_warning: false,
      sort: "stars",
      disabled: [],
    },
    desktop: { autostart: false, start_in_tray: false },
    ui: {
      wheel_seek_s: 5,
      wheel_volume_pct: 5,
      np_download: false,
      np_lyrics: true,
      np_lyric_line: true,
      np_cover_color: true,
      np_cover_bg: true,
      np_bg: "cover",
      list_glow: true,
      shake_feedback: true,
      keys: {},
      reveal_downloads: false,
      text_scale: 1,
      recommendations: true,
      font: "inter",
      icon_style: "filled",
      sidebar_side: appearance.sidebarPosition === "right" ? "right" : "left",
      player_position:
        appearance.playerBarPosition === "top" ? "top" : "bottom",
      customize: useGlyphCustomizeStore.getState().customize,
    },
    local: { folders: [] },
  };
}

function glyphPlayer(): AnyRecord {
  const s = usePlayerStore.getState();
  const current = s.currentTrack;
  return {
    status: s.status,
    current: current ? toGlyphTrack(current) : null,
    position: s.positionMs / 1000,
    duration: s.durationMs > 0 ? s.durationMs / 1000 : null,
    volume: s.volume,
    muted: s.volume === 0,
    shuffle: s.shuffle,
    repeat: s.repeat,
    source: current
      ? isSoundCloudId(current.id)
        ? "soundcloud"
        : "youtube"
      : null,
    preview: false,
    ...(s.error ? { error: s.error } : {}),
    audio_fx: {
      speed: s.playbackRate,
      pitch_st: s.pitchSemitones,
      link_speed_pitch: s.isPitchLinked,
      reverb_enabled: s.isReverbEnabled,
      reverb_mix: s.reverbLevel,
    },
  };
}

function glyphQueue(): AnyRecord {
  const s = usePlayerStore.getState();
  return {
    items: s.queue.map(toGlyphTrack),
    index: s.currentIndex >= 0 ? s.currentIndex : null,
    user: 0,
    context: s.playbackContext ?? null,
  };
}

function emptyLibrary(): AnyRecord {
  return {
    liked: [],
    recent: [],
    playlists: [],
    saved_albums: [],
    pinned: [],
    recent_lists: [],
    followed: [],
    downloads: [],
    search_history: [],
    hidden_sidebar: [],
  };
}

const SNAPSHOT_LIBRARY_BUDGET_MS = 4_000;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: () => T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => {
      window.setTimeout(() => resolve(fallback()), ms);
    }),
  ]);
}

async function buildLibrary(): Promise<AnyRecord> {
  const library = emptyLibrary();
  try {
    await withTimeout(loadLikedTracks(), SNAPSHOT_LIBRARY_BUDGET_MS, () => undefined);
    library.liked = likedTracksSnapshot().tracks.map(toGlyphTrack);
  } catch {
    library.liked = [];
  }
  try {
    const { items } = await withTimeout(
      api.listPlaylists(),
      SNAPSHOT_LIBRARY_BUDGET_MS,
      () => ({ items: [] }) as { items: never[] },
    );
    const deadline = Date.now() + SNAPSHOT_LIBRARY_BUDGET_MS;
    // Glyph renders playlist tracks straight from the library snapshot,
    // so fetch each playlist's items here instead of shipping empties.
    // Bounded: a stalled fetch must not hold the guest's first paint.
    library.playlists = await Promise.all(
      items.map(async (p) => {
        let tracks: AnyRecord[] = [];
        try {
          const remaining = Math.max(0, deadline - Date.now());
          const details = await withTimeout(
            api.readUserPlaylist(p.id, { limit: 1000 }),
            remaining,
            () => ({ notModified: true }) as never,
          );
          if (!("notModified" in details && details.notModified)) {
            const playlistItems = (details as AnyRecord).items as
              | AnyRecord[]
              | undefined;
            if (Array.isArray(playlistItems)) {
              tracks = playlistItems.map((item) =>
                toGlyphTrack(toClientTrack(item.track as never)),
              );
            }
          }
        } catch {
          tracks = [];
        }
        return {
          id: p.id,
          name: p.title,
          tracks,
          cover: p.coverUrls?.[0] ?? null,
          description: p.description ?? null,
          public: p.isPublic,
          created_at: p.createdAt ? Date.parse(p.createdAt) : undefined,
          owner: p.author?.displayName ?? p.author?.username ?? null,
        };
      }),
    );
  } catch {
    library.playlists = [];
  }
  return library;
}

function fallbackSnapshot(): AnyRecord {
  return {
    config: glyphConfig(),
    library: emptyLibrary(),
    queue: glyphQueue(),
    player: glyphPlayer(),
    backend: { kind: "ready", mode: "oxygen" },
    account: null,
    version: "0.20.5-oxygen",
    platform: "windows",
    first_run: false,
    output_devices: ["System default"],
    update: null,
  };
}

async function buildSnapshot(): Promise<AnyRecord> {
  // The guest awaits exactly this before its first paint (no timeout on
  // its side for non-Tauri backends). Never let a slow library fetch
  // strand it on a blank page: bound the whole build, then fill the
  // library in via the normal "library" event once it lands.
  const library = await withTimeout(
    buildLibrary(),
    SNAPSHOT_LIBRARY_BUDGET_MS * 2,
    () => emptyLibrary(),
  );
  const snapshot = {
    config: glyphConfig(),
    library,
    queue: glyphQueue(),
    player: glyphPlayer(),
    backend: { kind: "ready", mode: "oxygen" } as AnyRecord,
    account: null,
    version: "0.20.5-oxygen",
    platform: "windows",
    first_run: false,
    output_devices: ["System default"],
    update: null,
  };
  if (library.playlists?.length === 0 && library.liked?.length === 0) {
    void buildLibrary().then((full) =>
      postLibraryEvent(full),
    );
  }
  return snapshot;
}

let libraryEventPoster: ((payload: unknown) => void) | null = null;
let playerEventPoster: (() => void) | null = null;
function postLibraryEvent(payload: unknown) {
  libraryEventPoster?.(payload);
}

function glyphLyricsFromStore(): AnyRecord {
  const s = useLyricsStore.getState();
  const lines = (s.syncedLines ?? []).map((line: any) => ({
    time_ms: line.timeMs ?? null,
    text: line.text ?? "",
    end_ms:
      typeof line.timeMs === "number" && typeof line.durationMs === "number"
        ? line.timeMs + line.durationMs
        : null,
    ...(Array.isArray(line.words) && line.words.length
      ? {
          words: line.words.map((w: any) => ({
            time_ms: w.timeMs ?? 0,
            end_ms: w.endMs ?? w.timeMs ?? 0,
            text: w.text ?? "",
          })),
        }
      : {}),
  }));
  const synced = lines.some((l: any) => l.time_ms !== null);
  return {
    synced,
    word_synced: lines.some(
      (l: any) => Array.isArray(l.words) && l.words.length > 1,
    ),
    lines,
    score: s.lyricsQuality ? Math.min(1, s.lyricsQuality / 100) : undefined,
    source: s.activeProvider ?? undefined,
    offset_ms: s.offsetMs,
  };
}

export async function handleGlyphCall(
  cmd: string,
  args: AnyRecord,
): Promise<unknown> {
  const player = usePlayerStore.getState();

  switch (cmd) {
    // ---- playback ----
    case "play": {
      const tracks = glyphTrackList(args.tracks);
      const index = typeof args.index === "number" ? args.index : 0;
      if (tracks.length === 0) {
        // Nothing mapped: resync so the guest drops its optimistic
        // loading state instead of spinning forever.
        playerEventPoster?.();
        return undefined;
      }
      const clamped = Math.max(0, Math.min(index, tracks.length - 1));
      await playerEngine.playTrack(
        tracks[clamped],
        tracks,
        typeof args.context === "string" ? args.context : null,
        undefined,
        clamped,
      );
      playerEventPoster?.();
      return undefined;
    }
    case "play_shuffled": {
      const tracks = glyphTrackList(args.tracks);
      if (tracks.length === 0) {
        playerEventPoster?.();
        return undefined;
      }
      const index = Math.floor(Math.random() * tracks.length);
      await playerEngine.playTrack(
        tracks[index],
        tracks,
        typeof args.context === "string" ? args.context : null,
        undefined,
        index,
      );
      playerEventPoster?.();
      return undefined;
    }
    case "play_recent": {
      const { tracks } = likedTracksSnapshot();
      if (tracks.length === 0) return undefined;
      await playerEngine.playTrack(
        tracks[0],
        tracks,
        "Liked Songs",
        undefined,
        0,
      );
      return undefined;
    }
    case "toggle_play":
      playerEngine.togglePlayPause();
      return undefined;
    case "pause":
      playerEngine.pause();
      return undefined;
    case "resume":
      playerEngine.resume();
      return undefined;
    case "next":
      void playerEngine.skipNext();
      return undefined;
    case "previous":
      void playerEngine.skipPrevious();
      return undefined;
    case "previous_song":
      void playerEngine.skipPrevious();
      return undefined;
    case "seek": {
      const position = typeof args.position === "number" ? args.position : 0;
      playerEngine.seek(Math.round(position * 1000));
      return undefined;
    }
    case "set_volume": {
      const volume =
        typeof args.volume === "number" ? args.volume : player.volume;
      playerEngine.setVolume(volume);
      return undefined;
    }
    case "toggle_mute": {
      const s = usePlayerStore.getState();
      playerEngine.setVolume(s.volume === 0 ? 0.8 : 0);
      return undefined;
    }
    case "set_shuffle":
      playerEngine.setShuffle(Boolean(args.on));
      return undefined;
    case "set_repeat": {
      const mode = args.mode;
      if (mode === "off" || mode === "all" || mode === "one") {
        playerEngine.setRepeat(mode);
      }
      return undefined;
    }
    case "set_loop":
      return undefined;
    case "set_audio_fx": {
      const fx = (args.fx ?? args) as AnyRecord;
      if (typeof fx.speed === "number") playerEngine.setPlaybackRate(fx.speed);
      if (typeof fx.pitch_st === "number")
        playerEngine.setPitchSemitones(fx.pitch_st);
      if (typeof fx.link_speed_pitch === "boolean") {
        playerEngine.setIsPitchLinked(fx.link_speed_pitch);
      }
      if (typeof fx.reverb_enabled === "boolean") {
        playerEngine.setIsReverbEnabled(fx.reverb_enabled);
      }
      if (typeof fx.reverb_mix === "number")
        playerEngine.setReverbLevel(fx.reverb_mix);
      return undefined;
    }
    case "set_eq_live": {
      if (typeof args.enabled === "boolean")
        playerEngine.setIsEqEnabled(args.enabled);
      if (Array.isArray(args.gains))
        playerEngine.setEqGains(args.gains as number[]);
      return undefined;
    }
    case "queue_add": {
      const tracks = glyphTrackList(args.tracks);
      const next = Boolean(args.next);
      if (next) {
        // insert after current
        const s = usePlayerStore.getState();
        if (s.queue.length === 0) {
          if (tracks[0]) void playerEngine.playTrack(tracks[0], tracks);
        } else {
          for (const t of [...tracks].reverse()) playerEngine.playNext(t);
        }
      } else {
        for (const t of tracks) playerEngine.addToQueue(t);
      }
      return undefined;
    }
    case "queue_remove": {
      const index = typeof args.index === "number" ? args.index : -1;
      if (index >= 0) playerEngine.removeFromQueue(index);
      return undefined;
    }
    case "queue_move": {
      const from = typeof args.from === "number" ? args.from : -1;
      const to = typeof args.to === "number" ? args.to : -1;
      if (from >= 0 && to >= 0) playerEngine.reorderQueue(from, to);
      return undefined;
    }
    case "queue_jump": {
      const index = typeof args.index === "number" ? args.index : -1;
      const s = usePlayerStore.getState();
      const track = s.queue[index];
      if (track) {
        void playerEngine.playTrack(
          track,
          s.queue,
          s.playbackContext,
          s.playbackContextCover,
          index,
          true,
        );
      }
      return undefined;
    }
    case "queue_clear":
      playerEngine.clearQueue();
      return undefined;
    case "queue_undo":
      return false;
    case "set_playing_from":
      return undefined;
    case "set_radio":
    case "drift_control":
      return null;
    case "artist_radio":
    case "song_radio":
    case "list_radio": {
      const seed =
        (typeof args.artist === "string" && args.artist) ||
        (args.track as AnyRecord | undefined)?.id ||
        (args.list as AnyRecord | undefined)?.id ||
        "";
      if (!seed) return undefined;
      try {
        const radio = await api.getRadio(seed, { k: 20 });
        const tracks = (radio.items ?? []).map(toClientTrack);
        if (tracks.length > 0) {
          await playerEngine.playTrack(
            tracks[0],
            tracks,
            `radio:${seed}`,
            undefined,
            0,
          );
        }
      } catch {
        return undefined;
      }
      return undefined;
    }

    // ---- library: likes ----
    case "like": {
      const track = fromGlyphTrack(args.track as AnyRecord);
      if (track) await setTrackLiked(track.id, Boolean(args.on));
      return undefined;
    }
    case "like_many": {
      const tracks = glyphTrackList(args.tracks);
      for (const t of tracks) await setTrackLiked(t.id, Boolean(args.on));
      return undefined;
    }
    case "clear_liked": {
      const { tracks } = likedTracksSnapshot();
      for (const t of tracks) await setTrackLiked(t.id, false);
      return undefined;
    }

    // ---- library: playlists ----
    case "playlist_create": {
      const name =
        typeof args.name === "string" && args.name.trim()
          ? args.name.trim()
          : "Untitled playlist";
      const created = await api.createPlaylist({
        title: name,
        description: args.description ?? null,
      } as never);
      const ids = glyphTrackList(args.tracks).map((t) => t.id);
      if (ids.length > 0) await api.addPlaylistTracks(created.id, ids);
      return created.id;
    }
    case "playlist_rename": {
      const id = String(args.id ?? "");
      if (id)
        await api.updatePlaylist(id, {
          title: String(args.name ?? ""),
        } as never);
      return undefined;
    }
    case "playlist_delete": {
      const id = String(args.id ?? "");
      if (id) await api.deletePlaylist(id);
      return undefined;
    }
    case "playlist_add": {
      const id = String(args.id ?? "");
      const ids = glyphTrackList(args.tracks).map((t) => t.id);
      if (id && ids.length > 0) await api.addPlaylistTracks(id, ids);
      return undefined;
    }
    case "playlist_remove":
    case "playlist_remove_many": {
      const id = String(args.id ?? "");
      const indices = Array.isArray(args.indices)
        ? (args.indices as number[])
        : typeof args.index === "number"
          ? [args.index]
          : [];
      if (!id || indices.length === 0) return undefined;
      const details = await api.readUserPlaylist(id, { limit: 1000 });
      if ("notModified" in details && details.notModified) return undefined;
      const items = (details as AnyRecord).items as AnyRecord[] | undefined;
      if (!Array.isArray(items)) return undefined;
      const sorted = [...indices].sort((a, b) => b - a);
      for (const index of sorted) {
        const item = items[index];
        if (item?.id) await api.removePlaylistItem(id, String(item.id));
      }
      return undefined;
    }
    case "playlist_move": {
      const id = String(args.id ?? "");
      const from = typeof args.from === "number" ? args.from : -1;
      const to = typeof args.to === "number" ? args.to : -1;
      if (!id || from < 0 || to < 0) return undefined;
      const details = await api.readUserPlaylist(id, { limit: 1000 });
      if ("notModified" in details && details.notModified) return undefined;
      const items = (details as AnyRecord).items as AnyRecord[] | undefined;
      const item = items?.[from];
      if (!item?.id) return undefined;
      const before = to < items!.length ? items![to] : null;
      await api.movePlaylistItem(
        id,
        String(item.id),
        before?.id ? String(before.id) : null,
        0,
      );
      return undefined;
    }

    // ---- catalog ----
    case "search": {
      const query = String(args.query ?? "");
      if (!query.trim()) {
        return {
          query,
          tracks: [],
          artists: [],
          albums: [],
          suggestions: [],
          lyric_hits: [],
          loading: false,
          more: false,
          errors: [],
        };
      }
      const res = await api.search(query, "all");
      const tracks: AnyRecord[] = [];
      const artists: AnyRecord[] = [];
      const albums: AnyRecord[] = [];
      for (const item of res.items as ApiSearchItem[]) {
        if (item.type === "track") {
          tracks.push(toGlyphTrack(toClientTrack(item as never)));
        } else if (item.type === "artist") {
          const artist = item as AnyRecord;
          artists.push({
            name: String(artist.name ?? ""),
            track: null,
            fans: null,
          });
        } else if (item.type === "album") {
          const album = item as AnyRecord;
          albums.push({
            id: String(album.id ?? ""),
            title: String(album.title ?? ""),
            artist: ((album.artists as AnyRecord[] | undefined) ?? [])
              .map((a) => a.name)
              .join(", "),
            kind: "album",
            year: typeof album.year === "number" ? album.year : null,
            cover_url: (album.cover as AnyRecord | undefined)?.url ?? null,
            tracks:
              typeof album.trackCount === "number" ? album.trackCount : null,
          });
        }
      }
      return {
        query,
        tracks,
        artists,
        albums,
        suggestions: tracks.slice(0, 6).map((t) => `${t.artist} - ${t.title}`),
        lyric_hits: [],
        loading: false,
        more: false,
        errors: [],
      };
    }
    case "search_more": {
      // No pagination in the Oxygen catalog; repeat the first page.
      return handleGlyphCall("search", args);
    }
    case "artist": {
      const name = String(args.name ?? args.artist ?? "");
      if (!name)
        return {
          name,
          tracks: [],
          loading: false,
          info: null,
          similar: [],
          releases: [],
        };
      try {
        const found = await api.search(name, "artist");
        const hit = (found.items as AnyRecord[]).find(
          (i) => i.type === "artist",
        );
        const artistId = hit?.id ? String(hit.id) : null;
        if (!artistId)
          return {
            name,
            tracks: [],
            loading: false,
            info: null,
            similar: [],
            releases: [],
          };
        const details = (await api.getArtist(artistId)) as AnyRecord;
        const tracks = ((details.tracks as any[] | undefined) ?? []).map((t) =>
          toGlyphTrack(toClientTrack(t)),
        );
        const releases = [
          ...((details.albums as any[] | undefined) ?? []).map((a) => ({
            id: String(a.id ?? ""),
            title: String(a.title ?? ""),
            artist: name,
            kind: "album" as const,
            year: typeof a.year === "number" ? a.year : null,
            cover_url: (a.cover as AnyRecord | undefined)?.url ?? null,
            tracks: typeof a.trackCount === "number" ? a.trackCount : null,
          })),
          ...((details.singles as any[] | undefined) ?? []).map((a: any) => ({
            id: String(a.id ?? ""),
            title: String(a.title ?? ""),
            artist: name,
            kind: (a.releaseType === "ep" ? "ep" : "single") as "ep" | "single",
            year: typeof a.year === "number" ? a.year : null,
            cover_url: (a.cover as AnyRecord | undefined)?.url ?? null,
            tracks: typeof a.trackCount === "number" ? a.trackCount : null,
          })),
        ];
        return {
          name: String(details.name ?? name),
          tracks,
          loading: false,
          info: {
            name: String(details.name ?? name),
            bio: typeof details.bio === "string" ? details.bio : null,
            photo: (details.cover as AnyRecord | undefined)?.url ?? null,
            fans:
              typeof details.followers === "number" ? details.followers : null,
            verified: Boolean(details.verified),
            tags: [],
          },
          similar: [],
          releases,
        };
      } catch {
        return {
          name,
          tracks: [],
          loading: false,
          info: null,
          similar: [],
          releases: [],
        };
      }
    }
    case "album": {
      const title = String(args.title ?? "");
      const artist = String(args.artist ?? "");
      const requestedId =
        typeof args.id === "string" && args.id ? args.id : null;
      const query = `${artist} ${title}`.trim();
      if (!requestedId && !query) return [];
      try {
        // Glyph opens albums by title+artist, not catalog id. Resolve
        // the real album first (search type "album" carries the id),
        // then read its tracklist by id via getAlbum. Falling back to
        // a text search filtered by exact album name misses whenever
        // the catalog names the album differently, which is the norm.
        let albumId = requestedId;
        if (!albumId) {
          const found = await api.search(query, "album");
          const hit = (found.items as ApiSearchItem[]).find(
            (i) => i.type === "album",
          ) as AnyRecord | undefined;
          albumId = hit?.id ? String(hit.id) : null;
        }
        if (albumId) {
          const details = (await api.getAlbum(albumId)) as AnyRecord;
          const tracks = ((details.tracks as any[] | undefined) ?? []).map(
            (t) => toGlyphTrack(toClientTrack(t)),
          );
          if (tracks.length > 0) return tracks;
        }
        // Fallback only when no album page resolved: unfiltered search.
        if (!query) return [];
        const res = await api.search(query, "track");
        return (res.items as ApiSearchItem[])
          .filter((i) => i.type === "track")
          .map((i) => toGlyphTrack(toClientTrack(i as never)));
      } catch {
        return [];
      }
    }
    case "home": {
      const { tracks } = likedTracksSnapshot();
      const glyphTracks = tracks.map(toGlyphTrack);
      return {
        recs: glyphTracks.slice(0, 20),
        trending: glyphTracks.slice(0, 20),
        new_releases: [],
        mixes: [],
        loading: false,
      };
    }
    case "deezer_playlists":
      return [];
    case "release_search":
      return [];

    // ---- lyrics ----
    case "lyrics": {
      // Never restart playback from a lyrics read, and never hand back
      // another track's lyrics: the guest keys lyrics by title|artist, so
      // returning the previous track's store lyrics here left it showing
      // the old song's words for the new one. The host engine fetches
      // lyrics automatically on track change; the store listener pushes
      // them under the guest key once they land.
      const track = fromGlyphTrack(args.track as AnyRecord);
      const store = useLyricsStore.getState();
      if (!track || store.currentLyricsTrackId !== track.id) return null;
      return glyphLyricsFromStore();
    }
    case "lyrics_offset": {
      const offset = typeof args.offset_ms === "number" ? args.offset_ms : 0;
      const store = useLyricsStore.getState();
      if (typeof store.setOffset === "function") store.setOffset(offset);
      return glyphLyricsFromStore();
    }
    case "lyrics_pick":
      return glyphLyricsFromStore();
    case "lyrics_save":
      return glyphLyricsFromStore();

    // ---- config ----
    case "set_config": {
      const config = args.config as AnyRecord | undefined;
      const ui = config?.ui as AnyRecord | undefined;
      if (ui && "customize" in ui) {
        useGlyphCustomizeStore.getState().setCustomize(ui.customize);
      }
      const visuals = config?.visuals as AnyRecord | undefined;
      if (visuals && typeof visuals === "object") {
        const gv = useGlyphCustomizeStore.getState();
        if (typeof visuals.performance_mode === "boolean") {
          gv.setGlyphVisuals({ performanceMode: visuals.performance_mode });
          const electron = (
            window as unknown as {
              linerElectron?: {
                setGamingMode?: (enabled: boolean) => Promise<boolean>;
              };
            }
          ).linerElectron;
          void electron?.setGamingMode?.(visuals.performance_mode);
        }
        if (typeof visuals.ascii_effects === "boolean")
          gv.setGlyphVisuals({ asciiEffects: visuals.ascii_effects });
        if (typeof visuals.startup_animation === "boolean")
          gv.setGlyphVisuals({ startupAnimation: visuals.startup_animation });
        if (typeof visuals.throttle_unfocused === "boolean")
          gv.setGlyphVisuals({ throttleUnfocused: visuals.throttle_unfocused });
        const bg = useGlyphBackgroundsStore.getState();
        if (typeof visuals.bg_image === "string") bg.setSelected(visuals.bg_image);
        if (typeof visuals.bg_dim === "number") bg.setDim(visuals.bg_dim);
        if (typeof visuals.bg_blur === "number") bg.setBlur(visuals.bg_blur);
        if (typeof visuals.contrast === "string") bg.setContrast(visuals.contrast);
      }
      if (config?.audio && typeof config.audio === "object") {
        const audio = config.audio as AnyRecord;
        if (typeof audio.eq_enabled === "boolean")
          playerEngine.setIsEqEnabled(audio.eq_enabled);
        if (Array.isArray(audio.eq_gains))
          playerEngine.setEqGains(audio.eq_gains as number[]);
      }
      if (config?.player && typeof config.player === "object") {
        const p = config.player as AnyRecord;
        if (typeof p.volume === "number") playerEngine.setVolume(p.volume);
        if (typeof p.shuffle === "boolean") playerEngine.setShuffle(p.shuffle);
        if (p.repeat === "off" || p.repeat === "all" || p.repeat === "one") {
          playerEngine.setRepeat(p.repeat);
        }
      }
      return undefined;
    }

    // ---- backgrounds (own pictures, Background.svelte) ----
    case "backgrounds_list":
      return { items: useGlyphBackgroundsStore.getState().items };
    case "background_add": {
      const data = String(args.data ?? "");
      if (!data) throw new Error("background_add: empty data");
      const { url, kind } = sniffBackground(data);
      const id = useGlyphBackgroundsStore.getState().addItem(url, kind);
      if (!id) throw new Error("background_add: storage full");
      return id;
    }
    case "background_remove": {
      useGlyphBackgroundsStore.getState().removeItem(String(args.id ?? ""));
      return undefined;
    }

    // ---- misc ----
    case "copy_text": {
      const text = String(args.text ?? "");
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        /* clipboard unavailable in this context */
      }
      return undefined;
    }
    case "open_url": {
      const url = String(args.url ?? "");
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      return undefined;
    }
    case "share": {
      const track = fromGlyphTrack(args.track as AnyRecord);
      const link = track ? `https://music.youtube.com/watch?v=${track.id}` : "";
      if (args.copy !== false && link) {
        try {
          await navigator.clipboard.writeText(link);
        } catch {
          /* ignore */
        }
      }
      return link;
    }
    case "share_system":
    case "share_open":
    case "share_save":
    case "share_save_list":
      return undefined;
    case "download":
    case "download_cancel":
    case "download_remove":
    case "download_on_device":
      return undefined;
    case "local_play":
      return undefined;
    case "import_text":
    case "import_playlist_file":
      return undefined;
    case "cover_path": {
      const track = fromGlyphTrack(args.track as AnyRecord);
      return track?.coverUrl ?? null;
    }
    case "prefetch_hover":
      return undefined;
    case "oxygen_exit":
      useAppearanceStore.getState().setGlyphEnabled(false);
      return undefined;

    // ---- window controls (Glyph titlebar pill, forwarded by the guest) ----
    case "window_close":
      useWindowAnimationStore.getState().triggerClose();
      return undefined;
    case "window_minimize":
      useWindowAnimationStore.getState().triggerMinimize();
      return undefined;
    case "window_toggle_maximize": {
      await window.linerElectron?.toggleMaximize?.();
      return await window.linerElectron?.isMaximized?.();
    }
    case "window_drag_start":
      window.linerElectron?.dragStart?.();
      return undefined;
    case "window_drag_move": {
      const deltaX = typeof args.deltaX === "number" ? args.deltaX : 0;
      const deltaY = typeof args.deltaY === "number" ? args.deltaY : 0;
      window.linerElectron?.dragMove?.(deltaX, deltaY);
      return undefined;
    }
    case "window_drag_end":
      window.linerElectron?.dragEnd?.();
      return undefined;

    case "plugins_state": {
      const plugins = window.linerElectron?.glyphPlugins;
      if (plugins) return await plugins.state();
      return {
        installed: [],
        unfit: [],
        ui: {
          hidden: [],
          sections: [],
          pages: [],
          strings: {},
          looks: [],
          menus: [],
          commands: [],
          views: [],
          songs: { rules: [], marks: {} },
          icons: {},
        },
        can_pin_icon: false,
      };
    }
    case "plugins_catalog": {
      const plugins = window.linerElectron?.glyphPlugins;
      if (!plugins) return { checked: [], community: [], partial: true };
      try {
        return await plugins.catalog(Boolean(args.force));
      } catch {
        return { checked: [], community: [], partial: true };
      }
    }
    case "plugin_install": {
      const plugins = window.linerElectron?.glyphPlugins;
      if (!plugins) return undefined;
      await plugins.install({
        id: String(args.id ?? ""),
        repo: args.repo,
        path: args.path,
        rev: args.rev,
      });
      return undefined;
    }
    case "plugin_uninstall": {
      const plugins = window.linerElectron?.glyphPlugins;
      if (plugins) await plugins.uninstall(String(args.id ?? ""));
      return undefined;
    }
    case "plugin_enable": {
      const plugins = window.linerElectron?.glyphPlugins;
      if (plugins)
        await plugins.setEnabled({
          id: String(args.id ?? ""),
          on: Boolean(args.on),
        });
      return undefined;
    }
    case "plugins_reload":
      return undefined;
    case "plugin_set_local_only": {
      const plugins = window.linerElectron?.glyphPlugins;
      if (plugins)
        await plugins.setLocalOnly({
          id: String(args.id ?? ""),
          localOnly: Boolean(args.local_only),
        });
      return undefined;
    }
    case "plugin_prefer": {
      const plugins = window.linerElectron?.glyphPlugins;
      if (plugins)
        await plugins.prefer({
          id: String(args.id ?? ""),
          over: String(args.over ?? ""),
        });
      return undefined;
    }
    case "plugin_set_value": {
      const plugins = window.linerElectron?.glyphPlugins;
      if (!plugins) return null;
      return await plugins.setValue({
        plugin: String(args.plugin ?? ""),
        item: String(args.item ?? ""),
        value: args.value ?? null,
      });
    }
    case "plugin_check_zip": {
      const plugins = window.linerElectron?.glyphPlugins;
      if (!plugins) throw new Error("plugin installs are unavailable");
      return await plugins.checkZip(String(args.data ?? ""));
    }
    case "plugin_install_zip": {
      const plugins = window.linerElectron?.glyphPlugins;
      if (!plugins) throw new Error("plugin installs are unavailable");
      await plugins.installZip(String(args.data ?? ""));
      return undefined;
    }
    default:
      // Server-only or not-yet-wired commands (collab, profiles, taste,
      // plugins, MCP, folders, storage, updates...): answer empty so the
      // UI renders its empty states instead of breaking.
      return undefined;
  }
}

export function attachGlyphBridge(getTarget: () => Window | null): () => void {
  let disposed = false;
  let unsubPlayer = () => {};
  let unsubLyrics = () => {};
  let unsubLikes = () => {};
  let unsubAppearance = () => {};

  const post = (msg: GlyphBridgeMessage) => {
    const target = getTarget();
    if (!target || disposed) return;
    target.postMessage(wire(msg), "*");
  };

  const emitEvent = (ev: string, payload: unknown) => {
    post({
      channel: "oxygen-glyph-bridge-v1",
      kind: "event",
      ev,
      payload: wire(payload),
    });
  };

  const onMessage = async (event: MessageEvent) => {
    const data = event.data as GlyphBridgeMessage | undefined;
    if (!data || data.channel !== "oxygen-glyph-bridge-v1") return;
    if (data.kind === "snapshot") {
      try {
        const value = await buildSnapshot();
        post({
          channel: "oxygen-glyph-bridge-v1",
          kind: "snapshot-result",
          id: data.id,
          ok: true,
          value: wire(value),
        });
      } catch (error) {
        post({
          channel: "oxygen-glyph-bridge-v1",
          kind: "snapshot-result",
          id: data.id,
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      return;
    }
    if (data.kind !== "call") return;
    const request = data as GlyphBridgeRequest;
    try {
      const value = await handleGlyphCall(request.cmd, request.args ?? {});
      post({
        channel: "oxygen-glyph-bridge-v1",
        kind: "result",
        id: request.id,
        ok: true,
        value: wire(value),
      });
    } catch (error) {
      post({
        channel: "oxygen-glyph-bridge-v1",
        kind: "result",
        id: request.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  window.addEventListener("message", onMessage);
  libraryEventPoster = (payload) => emitEvent("library", payload);
  playerEventPoster = () => {
    emitEvent("player", glyphPlayer());
    emitEvent("queue", glyphQueue());
  };

  // Escape hatch: the settings toggle is unreachable while Glyph owns
  // the shell, so Escape (and a dedicated call from the guest) exits.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      useAppearanceStore.getState().setGlyphEnabled(false);
    }
  };
  window.addEventListener("keydown", onKeyDown);

  let lastPlayerSig = "";
  let lastQueueSig = "";
  unsubPlayer = usePlayerStore.subscribe((state) => {
    const playerPayload = glyphPlayer();
    const sig = JSON.stringify([
      state.status,
      state.currentTrack?.id ?? null,
      state.repeat,
      state.shuffle,
      state.volume,
      state.durationMs,
      state.error,
      state.playbackRate,
      state.pitchSemitones,
      state.isPitchLinked,
      state.isReverbEnabled,
      state.reverbLevel,
      state.isEqEnabled,
      state.eqGains,
    ]);
    if (sig !== lastPlayerSig) {
      lastPlayerSig = sig;
      emitEvent("player", playerPayload);
    }
    const queuePayload = glyphQueue();
    const queueSig = JSON.stringify([
      state.queue.map((t) => t.id),
      state.currentIndex,
      state.playbackContext,
    ]);
    if (queueSig !== lastQueueSig) {
      lastQueueSig = queueSig;
      emitEvent("queue", queuePayload);
    }
  });

  let lastLyricsSig = "";
  unsubLyrics = useLyricsStore.subscribe((state) => {
    const key = state.currentLyricsTrackId ?? "";
    const payload = glyphLyricsFromStore();
    const sig = JSON.stringify([
      key,
      state.lyricsLoading,
      payload.lines.length,
      state.offsetMs,
      state.activeProvider,
    ]);
    if (sig === lastLyricsSig) return;
    lastLyricsSig = sig;
    // The guest keys lyrics by its own trackKey (title|artist), not by
    // host track id, and only accepts updates matching its current key.
    // Emit under the current track's guest key, and only carry payload
    // lyrics once they belong to that track.
    const current = usePlayerStore.getState().currentTrack;
    const guestKey = current
      ? `${current.title.trim().toLowerCase()}|${(current.artists ?? "").trim().toLowerCase()}`
      : key;
    const freshForCurrent =
      current !== null && state.currentLyricsTrackId === current.id;
    emitEvent("lyrics", {
      key: guestKey,
      lyrics: state.lyricsLoading || !freshForCurrent ? null : payload,
      loading: state.lyricsLoading,
    });
  });

  let libraryTimer = 0;
  unsubLikes = subscribeLikedTracks(() => {
    window.clearTimeout(libraryTimer);
    libraryTimer = window.setTimeout(() => {
      void buildLibrary().then((library) => emitEvent("library", library));
    }, 150);
  });

  unsubAppearance = useAppearanceStore.subscribe(() => {
    emitEvent("config", glyphConfig());
  });

  // Position ticks: throttle to ~4/s so the seek bar stays smooth without
  // flooding postMessage.
  let lastPosSent = 0;
  const posTimer = window.setInterval(() => {
    const s = usePlayerStore.getState();
    const pos = s.positionMs / 1000;
    if (Math.abs(pos - lastPosSent) < 0.25) return;
    lastPosSent = pos;
    emitEvent("player", { position: pos });
  }, 250);

  void loadLikedTracks();

  return () => {
    disposed = true;
    libraryEventPoster = null;
    playerEventPoster = null;
    window.removeEventListener("message", onMessage);
    window.removeEventListener("keydown", onKeyDown);
    unsubPlayer();
    unsubLyrics();
    unsubLikes();
    unsubAppearance();
    window.clearInterval(posTimer);
    window.clearTimeout(libraryTimer);
  };
}

// Exported for tests / reuse.
export { glyphConfig, glyphPlayer, glyphQueue, toGlyphTrack, fromGlyphTrack };
