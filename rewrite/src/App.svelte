<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { api, BANDS_HZ, formatMs, type PlayerState } from "./lib/api";

  const DEMO = {
    title: "Demo Track",
    artist: "Liner Audio Core Test",
    durationMs: 184_000,
  };

  let state = $state<PlayerState>({
    status: "idle",
    position_ms: 0,
    duration_ms: DEMO.durationMs,
    volume: 0.8,
    eq_gains: Array(10).fill(0),
    title: DEMO.title,
    artist: DEMO.artist,
  });
  let version = $state("");
  let dspResult = $state("");
  let lyricsText = $state("");
  let lyricsForKey = $state("");
  let urlText = $state("");
  let playError = $state("");
  let view = $state<"home" | "search" | "library" | "settings">("home");
  let timer: ReturnType<typeof setInterval> | undefined;

  const isPlaying = $derived(state.status === "playing");

  async function refresh() {
    try {
      state = await api.getState();
    } catch {
      // Backend not ready yet (e.g. plain browser preview).
    }
  }

  onMount(async () => {
    version = await api.getVersion().catch(() => "");
    await refresh();
    timer = setInterval(refresh, 250);
  });

  onDestroy(() => {
    if (timer) clearInterval(timer);
  });

  // Lyrics are keyed by title|artist end to end: a response only applies
  // when its key still matches the current track, so a skip or track end
  // can never leave the previous song's words on screen.
  $effect(() => {
    const t = state.title;
    const a = state.artist;
    if (!t) return;
    const key = `${t.trim().toLowerCase()}|${a.trim().toLowerCase()}`;
    if (key === lyricsForKey) return;
    lyricsForKey = key;
    lyricsText = "";
    void api
      .getLyrics(t, a)
      .then((r) => {
        if (r.key !== key) return;
        const nowKey = `${state.title.trim().toLowerCase()}|${state.artist.trim().toLowerCase()}`;
        if (r.key !== nowKey) return;
        lyricsText = r.synced ?? r.plain ?? "";
      })
      .catch(() => {});
  });

  async function onToggle() {
    state = await api.toggle();
  }

  async function onSeek(e: Event) {
    const target = e.currentTarget as HTMLInputElement;
    state = await api.seek(Number(target.value));
  }

  async function onVolume(e: Event) {
    const target = e.currentTarget as HTMLInputElement;
    state = await api.setVolume(Number(target.value) / 100);
  }

  async function onEqBand(band: number, e: Event) {
    const target = e.currentTarget as HTMLInputElement;
    state = await api.setEqBand(band, Number(target.value));
  }

  async function onDspSmoke() {
    dspResult = await api.dspSmoke().catch((err) => `error: ${String(err)}`);
  }

  async function onPlayUrl() {
    playError = "";
    try {
      state = await api.playUrl(urlText.trim(), DEMO.durationMs, DEMO.title, DEMO.artist);
    } catch (err) {
      playError = String(err);
    }
  }
</script>

<header class="titlebar" data-tauri-drag-region>
  <div class="brand">Liner</div>
  <div class="version">{version ? `rewrite v${version}` : ""}</div>
</header>

<div class="layout">
  <aside class="sidebar">
    <button class="nav-btn" class:active={view === "home"} onclick={() => (view = "home")}>Home</button>
    <button class="nav-btn" class:active={view === "search"} onclick={() => (view = "search")}>Search</button>
    <button class="nav-btn" class:active={view === "library"} onclick={() => (view = "library")}>Library</button>
    <button class="nav-btn" class:active={view === "settings"} onclick={() => (view = "settings")}>Settings</button>
  </aside>

  <div class="main">
    <div class="content">
      {#if view === "home"}
        <section class="card">
          <h2>{DEMO.title}</h2>
          <p>{DEMO.artist} · demo metadata until the API client lands</p>
          <p class="status-line" style="margin-top:10px;">status: {state.status}</p>
          {#if lyricsText}
            <pre style="margin-top:16px; white-space:pre-wrap; color:#c9c9d4; font:inherit; font-size:13px; max-height:220px; overflow:auto;">{lyricsText}</pre>
          {/if}

          <div style="margin-top:14px; display:flex; gap:8px; max-width:640px;">
            <input
              type="url"
              placeholder="Paste an audio URL (mp3 / flac / wav / ogg) and press Play URL"
              bind:value={urlText}
              style="flex:1; padding:8px 10px; border-radius:8px; background:#1e1e26; border:1px solid #323244; color:#f2f2f5;"
            />
            <button class="smoke-btn" style="margin-top:0;" onclick={onPlayUrl}>Play URL</button>
          </div>
          {#if playError}
            <p style="color:#ff7a7a; margin-top:8px;">{playError}</p>
          {/if}

          <h3 style="margin:22px 0 0;">Equalizer (C++ core)</h3>
          <div class="eq-grid">
            {#each BANDS_HZ as hz, i}
              <label class="eq-band">
                <span>{hz >= 1000 ? `${hz / 1000}k` : hz} Hz</span>
                <input
                  type="range"
                  min="-12"
                  max="12"
                  step="0.5"
                  value={state.eq_gains[i] ?? 0}
                  oninput={(e) => onEqBand(i, e)}
                />
                <span>{(state.eq_gains[i] ?? 0).toFixed(1)} dB</span>
              </label>
            {/each}
          </div>

          <button class="smoke-btn" onclick={onDspSmoke}>Run DSP smoke test</button>
          {#if dspResult}
            <p style="margin-top:10px;">{dspResult}</p>
          {/if}
        </section>
      {:else}
        <section class="card">
          <h2>{view[0].toUpperCase() + view.slice(1)}</h2>
          <p>Coming in the next milestone.</p>
        </section>
      {/if}
    </div>

    <footer class="transport">
      <div class="seek-row">
        <span>{formatMs(state.position_ms)}</span>
        <input
          type="range"
          min="0"
          max={state.duration_ms}
          step="100"
          value={state.position_ms}
          onchange={onSeek}
        />
        <span>{formatMs(state.duration_ms)}</span>
      </div>
      <div class="controls-row">
        <button
          class="transport-btn"
          title="Restart"
          onclick={async () => (state = await api.seek(0))}
        >
          {"|◀"}
        </button>
        <button class="transport-btn play-btn" title="Play/Pause" onclick={onToggle}>
          {isPlaying ? "❚❚" : "▶"}
        </button>
        <button
          class="transport-btn"
          title="End"
          onclick={async () => (state = await api.seek(state.duration_ms))}
        >
          {"▶|"}
        </button>
        <div class="volume-wrap">
          <span>Volume</span>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={Math.round(state.volume * 100)}
            oninput={onVolume}
          />
        </div>
      </div>
    </footer>
  </div>
</div>
