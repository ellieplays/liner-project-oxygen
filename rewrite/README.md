# Liner — Rust + C++ + Svelte rewrite

New desktop app replacing the Electron/React build (last Electron release:
2.2.1). Stack:

- **Shell:** Tauri 2 (Rust backend, native webviews)
- **Frontend:** Svelte 5 + Vite + TypeScript (`src/`)
- **Audio DSP core:** C++17 (`src-tauri/cpp/`) — 10-band peaking biquad EQ,
  preamp, master volume — bridged into Rust with `cxx`
  (`src-tauri/src/bridge.rs`, `src-tauri/build.rs`)

## Layout

```
rewrite/
  src/                 Svelte UI (App.svelte, lib/api.ts invoke wrappers)
  src-tauri/
    src/main.rs        Tauri commands + player state
    src/bridge.rs      cxx bridge to the C++ core
    cpp/
      include/audio_core.h
      src/audio_core.cpp
      tests/smoke.cpp  standalone DSP smoke test (CMake/CTest)
    tauri.conf.json
    capabilities/
```

## Run / build

Prereqs: Rust (cargo), CMake, Node + pnpm, platform webview runtime
(WebView2 on Windows), MSVC/build tools for linking.

```sh
# C++ core standalone test (no Rust needed)
cmake -S src-tauri/cpp -B src-tauri/cpp/build
cmake --build src-tauri/cpp/build
ctest --test-dir src-tauri/cpp/build

# Frontend deps + production bundle (needed before cargo check/build)
pnpm install
pnpm build

# Rust check
cargo check --manifest-path src-tauri/Cargo.toml

# Dev app
pnpm tauri dev
```

## Status / next milestones

- [x] Tauri 2 + Svelte shell, window controls via Tauri commands
- [x] C++ DSP core (EQ/preamp/volume) wired through cxx, UI EQ sliders call it
- [x] Player state machine commands (play/pause/seek/volume) + DSP smoke test
- [x] Real audio output: cpal stream fed through the C++ core, decode via
      Symphonia (Rust). Paste an audio URL in the UI and press Play URL.
      Whole-track decode into memory (no streaming/resampling yet)
- [ ] API client against api.tryliner.fun (library/search/home), auth session
- [ ] Queue, playlists, liked songs, settings, updater
- [ ] App icons + bundling (Windows NSIS/MSI, macOS .app/.pkg, Linux deb/rpm)

Notes / decisions:

- The old v0.2.11 React UI is **not** ported; the Glyph-style Svelte UI is
  the UI going forward.
- Per-channel DSP state (stereo) is a known follow-up: the core currently
  processes interleaved samples through one filter cascade.
- Version here starts at 0.1.0 independently of the Electron line.
