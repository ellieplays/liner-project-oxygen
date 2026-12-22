#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio;
mod bridge;

use bridge::ffi;
use cxx::UniquePtr;
use serde::Serialize;
use std::collections::HashMap;
use std::pin::Pin;
use std::sync::{Arc, Mutex};
use tauri::State;

const DEMO_DURATION_MS: i64 = 184_000;
const BAND_COUNT: usize = 10;

// cpal::Stream contains a raw pointer on this platform (!Send). The stream
// is only created/dropped while holding the state Mutex, and playback runs
// on cpal's own audio thread, so sending the handle between command threads
// under the lock is safe in practice.
struct SendStream {
    stream: Option<cpal::Stream>,
}

unsafe impl Send for SendStream {}

struct Inner {
    status: String,
    position_ms: i64,
    duration_ms: i64,
    volume: f64,
    eq_gains: Vec<f32>,
    engine: UniquePtr<ffi::Engine>,
    // Decoded audio (interleaved f32) for the current track, if any.
    buffer: Vec<f32>,
    sample_rate: u32,
    channels: u32,
    played_frames: u64,
    stream: SendStream,
    track_title: String,
    track_artist: String,
    lyrics_cache: HashMap<String, LyricsEntry>,
}

struct AppState(Arc<Mutex<Inner>>);

#[derive(Clone, Serialize)]
struct PlayerState {
    status: String,
    position_ms: i64,
    duration_ms: i64,
    volume: f64,
    eq_gains: Vec<f32>,
    title: String,
    artist: String,
}

#[derive(Clone, Default)]
struct LyricsEntry {
    synced: Option<String>,
    plain: Option<String>,
}

#[derive(Clone, Serialize)]
struct LyricsResult {
    key: String,
    synced: Option<String>,
    plain: Option<String>,
}

fn lyrics_key(title: &str, artist: &str) -> String {
    format!(
        "{}|{}",
        title.trim().to_lowercase(),
        artist.trim().to_lowercase()
    )
}

impl Inner {
    fn new() -> Self {
        Self {
            status: "idle".to_string(),
            position_ms: 0,
            duration_ms: DEMO_DURATION_MS,
            volume: 0.8,
            eq_gains: vec![0.0; BAND_COUNT],
            engine: ffi::create_engine(48_000.0),
            buffer: Vec::new(),
            sample_rate: 48_000,
            channels: 2,
            played_frames: 0,
            stream: SendStream { stream: None },
            track_title: "Demo Track".to_string(),
            track_artist: "Liner Audio Core Test".to_string(),
            lyrics_cache: HashMap::new(),
        }
    }

    fn snapshot(&self) -> PlayerState {
        let position_ms = if !self.buffer.is_empty() && self.sample_rate > 0 {
            (self.played_frames * 1000 / self.sample_rate as u64) as i64
        } else {
            self.position_ms
        };
        PlayerState {
            status: self.status.clone(),
            position_ms,
            duration_ms: self.duration_ms,
            volume: self.volume,
            eq_gains: self.eq_gains.clone(),
            title: self.track_title.clone(),
            artist: self.track_artist.clone(),
        }
    }

    fn engine_pinned(&mut self) -> Pin<&mut ffi::Engine> {
        self.engine.as_mut().expect("audio engine")
    }

    fn reset_playback(&mut self) {
        if self.status == "ended" {
            self.played_frames = 0;
            self.position_ms = 0;
        }
    }
}

fn clamp_volume(v: f64) -> f64 {
    v.clamp(0.0, 1.0)
}

fn clamp_gain_db(g: f32) -> f32 {
    g.clamp(-12.0, 12.0)
}

/// Build and start the cpal output stream for the currently loaded buffer.
/// The callback copies decoded samples, runs them through the C++ DSP core,
/// and advances the played-frame counter (which drives displayed position).
fn start_stream(arc: &Arc<Mutex<Inner>>) -> Result<cpal::Stream, String> {
    use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};

    let (sample_rate, channels) = {
        let inner = arc.lock().unwrap();
        (inner.sample_rate, inner.channels.max(1))
    };

    let device = cpal::default_host()
        .default_output_device()
        .ok_or_else(|| "no audio output device".to_string())?;
    let config = cpal::StreamConfig {
        channels: channels as u16,
        sample_rate: cpal::SampleRate(sample_rate),
        buffer_size: cpal::BufferSize::Default,
    };

    let arc_cb = arc.clone();
    let stream = device
        .build_output_stream(
            &config,
            move |data: &mut [f32], _: &cpal::OutputCallbackInfo| {
                let mut inner = match arc_cb.lock() {
                    Ok(g) => g,
                    Err(poisoned) => poisoned.into_inner(),
                };
                let ch = inner.channels.max(1) as usize;
                let total_frames = inner.buffer.len() / ch;
                if inner.status == "playing" && total_frames > 0 {
                    let start = (inner.played_frames as usize).saturating_mul(ch);
                    let avail = inner.buffer.len().saturating_sub(start);
                    let n = avail.min(data.len());
                    if n > 0 {
                        data[..n].copy_from_slice(&inner.buffer[start..start + n]);
                    }
                    for s in &mut data[n..] {
                        *s = 0.0;
                    }
                    let frames_out = n / ch;
                    if frames_out > 0 {
                        let engine = inner.engine_pinned();
                        unsafe {
                            ffi::process_samples(engine, data.as_mut_ptr(), data.len());
                        }
                        inner.played_frames += frames_out as u64;
                        if inner.sample_rate > 0 {
                            inner.position_ms =
                                (inner.played_frames * 1000 / inner.sample_rate as u64) as i64;
                        }
                    }
                    if inner.played_frames as usize >= total_frames {
                        inner.status = "ended".to_string();
                    }
                } else {
                    for s in data.iter_mut() {
                        *s = 0.0;
                    }
                }
            },
            |err| eprintln!("audio output error: {err}"),
            None,
        )
        .map_err(|e| format!("build stream: {e}"))?;
    stream.play().map_err(|e| format!("play stream: {e}"))?;
    Ok(stream)
}

#[tauri::command]
fn get_state(state: State<AppState>) -> PlayerState {
    state.0.lock().unwrap().snapshot()
}

#[tauri::command]
fn toggle(state: State<AppState>) -> PlayerState {
    let mut inner = state.0.lock().unwrap();
    if inner.status == "playing" {
        inner.status = "paused".to_string();
    } else {
        inner.reset_playback();
        inner.status = "playing".to_string();
    }
    inner.snapshot()
}

#[tauri::command]
fn pause(state: State<AppState>) -> PlayerState {
    let mut inner = state.0.lock().unwrap();
    if inner.status == "playing" {
        inner.status = "paused".to_string();
    }
    inner.snapshot()
}

#[tauri::command]
fn resume(state: State<AppState>) -> PlayerState {
    let mut inner = state.0.lock().unwrap();
    inner.reset_playback();
    inner.status = "playing".to_string();
    inner.snapshot()
}

#[tauri::command]
fn seek(state: State<AppState>, position_ms: i64) -> PlayerState {
    let mut inner = state.0.lock().unwrap();
    let clamped = position_ms.clamp(0, inner.duration_ms);
    inner.position_ms = clamped;
    inner.played_frames = (clamped.max(0) as u64 * inner.sample_rate as u64) / 1000;
    if inner.status == "ended" && clamped < inner.duration_ms {
        inner.status = "paused".to_string();
    }
    inner.snapshot()
}

#[tauri::command]
fn set_volume(state: State<AppState>, volume: f64) -> PlayerState {
    let mut inner = state.0.lock().unwrap();
    let v = clamp_volume(volume);
    inner.volume = v;
    let engine = inner.engine_pinned();
    ffi::set_volume(engine, v as f32);
    inner.snapshot()
}

#[tauri::command]
fn set_eq_band(state: State<AppState>, band: usize, gain_db: f32) -> PlayerState {
    let mut inner = state.0.lock().unwrap();
    if band < BAND_COUNT {
        let g = clamp_gain_db(gain_db);
        inner.eq_gains[band] = g;
        let engine = inner.engine_pinned();
        ffi::set_band_gain(engine, band, g);
    }
    inner.snapshot()
}

#[tauri::command]
fn get_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// Download + decode an audio URL and start playing it through the C++ core.
#[tauri::command]
fn play_url(
    state: State<AppState>,
    url: String,
    duration_ms: i64,
    title: Option<String>,
    artist: Option<String>,
) -> Result<PlayerState, String> {
    let bytes = reqwest::blocking::get(&url)
        .map_err(|e| format!("download: {e}"))?
        .bytes()
        .map_err(|e| format!("read body: {e}"))?;
    let decoded = audio::decode_to_f32(bytes.to_vec())?;

    let arc = state.0.clone();
    {
        let mut inner = arc.lock().unwrap();
        inner.stream.stream = None; // stop previous stream before swapping buffers
        inner.buffer = decoded.samples;
        inner.sample_rate = decoded.sample_rate;
        inner.channels = decoded.channels as u32;
        inner.played_frames = 0;
        inner.position_ms = 0;
        if duration_ms > 0 {
            inner.duration_ms = duration_ms;
        }
        if let Some(t) = title.filter(|t| !t.trim().is_empty()) {
            inner.track_title = t;
        }
        if let Some(a) = artist.filter(|a| !a.trim().is_empty()) {
            inner.track_artist = a;
        }
    }
    let stream = start_stream(&arc)?;
    let mut inner = arc.lock().unwrap();
    inner.stream = SendStream { stream: Some(stream) };
    inner.status = "playing".to_string();
    Ok(inner.snapshot())
}

/// Lyrics for exactly the requested title/artist (LRCLIB), cached by
/// guest-style key. Results are keyed by the request, so another track's
/// words can never be returned for this one; the UI also drops responses
/// whose key no longer matches the current track.
#[tauri::command]
fn get_lyrics(state: State<AppState>, title: String, artist: String) -> LyricsResult {
    let key = lyrics_key(&title, &artist);
    {
        let inner = state.0.lock().unwrap();
        if let Some(hit) = inner.lyrics_cache.get(&key) {
            return LyricsResult {
                key: key.clone(),
                synced: hit.synced.clone(),
                plain: hit.plain.clone(),
            };
        }
    }
    let mut url = reqwest::Url::parse("https://lrclib.net/api/get").expect("static url");
    url.query_pairs_mut()
        .append_pair("track_name", &title)
        .append_pair("artist_name", &artist);
    let entry = reqwest::blocking::get(url)
        .ok()
        .filter(|r| r.status().is_success())
        .and_then(|r| r.json::<serde_json::Value>().ok())
        .map(|v| LyricsEntry {
            synced: v
                .get("syncedLyrics")
                .and_then(|x| x.as_str())
                .filter(|s| !s.is_empty())
                .map(str::to_string),
            plain: v
                .get("plainLyrics")
                .and_then(|x| x.as_str())
                .filter(|s| !s.is_empty())
                .map(str::to_string),
        })
        .unwrap_or_default();
    let mut inner = state.0.lock().unwrap();
    inner.lyrics_cache.insert(key.clone(), entry.clone());
    LyricsResult {
        key,
        synced: entry.synced,
        plain: entry.plain,
    }
}

/// Push a constant buffer through the C++ DSP core and report peak levels.
/// Proves the Rust <-> C++ FFI path end to end from the UI.
#[tauri::command]
fn dsp_smoke(state: State<AppState>) -> String {
    let mut inner = state.0.lock().unwrap();
    let bands = {
        let engine = inner.engine.as_ref().expect("audio engine");
        ffi::band_count(engine)
    };
    let mut buf = vec![0.8f32; 480];
    let before = buf.iter().fold(0.0f32, |m, s| m.max(s.abs()));
    let engine = inner.engine_pinned();
    unsafe {
        ffi::process_samples(engine, buf.as_mut_ptr(), buf.len());
    }
    let after = buf.iter().fold(0.0f32, |m, s| m.max(s.abs()));
    format!("C++ DSP peak before {before:.3} -> after {after:.3} (bands={bands})")
}

fn main() {
    tauri::Builder::default()
        .manage(AppState(Arc::new(Mutex::new(Inner::new()))))
        .invoke_handler(tauri::generate_handler![
            get_state,
            toggle,
            pause,
            resume,
            seek,
            set_volume,
            set_eq_band,
            get_version,
            dsp_smoke,
            play_url,
            get_lyrics
        ])
        .run(tauri::generate_context!())
        .expect("error while running Liner rewrite");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clamps_volume_and_gain() {
        assert_eq!(clamp_volume(2.0), 1.0);
        assert_eq!(clamp_volume(-1.0), 0.0);
        assert_eq!(clamp_gain_db(99.0), 12.0);
        assert_eq!(clamp_gain_db(-99.0), -12.0);
    }
}
