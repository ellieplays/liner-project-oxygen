//! liner-core: native helpers for the Electron main process.
//!
//! Invoked as a short-lived sidecar; every command prints one JSON
//! object per input path (JSON lines) on stdout and always exits 0
//! unless the command itself is unknown. Per-file failures are
//! reported inline as {"path": ..., "error": "..."} so the TS side
//! can fall back to its JS implementations per file.
//!
//! Commands:
//!   hash  <file>...   SHA-1 of contents, first 20 hex chars (the
//!                     same id the JS importer derives).
//!   probe <file>...   Audio tags via lofty: title, artists, album,
//!                     durationMs, embedded cover (base64).
//!   scan  <dir>...    Recursive audio-file listing for folders.

use base64::{engine::general_purpose::STANDARD, Engine as _};
use lofty::prelude::*;
use lofty::probe::Probe;
use serde::Serialize;
use sha1::{Digest, Sha1};
use std::io::{self, Read};
use std::path::Path;
use std::time::UNIX_EPOCH;
use walkdir::WalkDir;

const AUDIO_EXTENSIONS: &[&str] = &[
    "mp3", "flac", "m4a", "aac", "ogg", "opus", "wav", "webm",
];

#[derive(Serialize)]
struct HashResult {
    path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    sha1: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Serialize)]
struct ProbeResult {
    path: String,
    title: Option<String>,
    artists: Vec<String>,
    album: Option<String>,
    duration_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    cover_mime: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    cover_base64: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Serialize)]
struct ScanResult {
    path: String,
    size: u64,
    mtime_ms: u128,
}

fn is_audio(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| {
            AUDIO_EXTENSIONS
                .iter()
                .any(|known| ext.eq_ignore_ascii_case(known))
        })
        .unwrap_or(false)
}

fn hash_file(path: &Path) -> Result<String, String> {
    let mut file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha1::new();
    let mut buf = vec![0u8; 64 * 1024];
    loop {
        let read = file.read(&mut buf).map_err(|e| e.to_string())?;
        if read == 0 {
            break;
        }
        hasher.update(&buf[..read]);
    }
    let digest = hasher.finalize();
    let hex = digest.iter().map(|b| format!("{b:02x}")).collect::<String>();
    Ok(hex[..20].to_string())
}

fn mime_string(mime: &lofty::picture::MimeType) -> String {
    use lofty::picture::MimeType;
    match mime {
        MimeType::Jpeg => "image/jpeg".to_string(),
        MimeType::Png => "image/png".to_string(),
        MimeType::Gif => "image/gif".to_string(),
        MimeType::Tiff => "image/tiff".to_string(),
        MimeType::Bmp => "image/bmp".to_string(),
        MimeType::Unknown(inner) => inner.clone(),
        _ => "application/octet-stream".to_string(),
    }
}

fn probe_file(path: &Path) -> ProbeResult {
    let path_string = path.to_string_lossy().into_owned();
    let failed = |error: String| ProbeResult {
        path: path_string.clone(),
        title: None,
        artists: Vec::new(),
        album: None,
        duration_ms: 0,
        cover_mime: None,
        cover_base64: None,
        error: Some(error),
    };
    let tagged = match Probe::open(path) {
        Ok(probe) => match probe.read() {
            Ok(tagged) => tagged,
            Err(e) => return failed(e.to_string()),
        },
        Err(e) => return failed(e.to_string()),
    };
    let duration_ms = tagged.properties().duration().as_millis() as u64;
    let (title, artists, album, cover_mime, cover_base64) = match tagged.primary_tag() {
        Some(tag) => {
            let picture = tag.pictures().first();
            (
                tag.title().map(|s| s.to_string()),
                tag.artist()
                    .map(|s| vec![s.to_string()])
                    .unwrap_or_default(),
                tag.album().map(|s| s.to_string()),
                picture
                    .and_then(|pic| pic.mime_type())
                    .map(|mime| mime_string(mime)),
                picture.map(|pic| STANDARD.encode(pic.data())),
            )
        }
        None => (None, Vec::new(), None, None, None),
    };
    ProbeResult {
        path: path_string,
        title,
        artists,
        album,
        duration_ms,
        cover_mime,
        cover_base64,
        error: None,
    }
}

fn scan_paths(inputs: &[String]) -> Vec<ScanResult> {
    let mut out = Vec::new();
    for input in inputs {
        let root = Path::new(input);
        if root.is_file() {
            if is_audio(root) {
                if let Ok(meta) = root.metadata() {
                    // Hardlinked metadata mtime:
                    let mtime_ms = meta
                        .modified()
                        .ok()
                        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                        .map(|d| d.as_millis())
                        .unwrap_or(0);
                    out.push(ScanResult {
                        path: root.to_string_lossy().into_owned(),
                        size: meta.len(),
                        mtime_ms,
                    });
                }
            }
            continue;
        }
        for entry in WalkDir::new(root)
            .follow_links(false)
            .sort_by(|a, b| a.path().cmp(b.path()))
            .into_iter()
            .filter_map(|e| e.ok())
        {
            let path = entry.path();
            if !entry.file_type().is_file() || !is_audio(path) {
                continue;
            }
            if let Ok(meta) = entry.metadata() {
                let mtime_ms = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_millis())
                    .unwrap_or(0);
                out.push(ScanResult {
                    path: path.to_string_lossy().into_owned(),
                    size: meta.len(),
                    mtime_ms,
                });
            }
        }
    }
    out.sort_by(|a, b| a.path.cmp(&b.path));
    out
}

fn print_json<T: Serialize>(value: &T) {
    match serde_json::to_string(value) {
        Ok(line) => println!("{line}"),
        Err(e) => eprintln!("liner-core: serialize failed: {e}"),
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let Some(command) = args.first().map(|s| s.as_str()) else {
        eprintln!("usage: liner-core <hash|probe|scan> <path>...");
        std::process::exit(2);
    };
    let paths = &args[1..];
    match command {
        "hash" => {
            for path in paths {
                let result = match hash_file(Path::new(path)) {
                    Ok(sha1) => HashResult {
                        path: path.clone(),
                        sha1: Some(sha1),
                        error: None,
                    },
                    Err(error) => HashResult {
                        path: path.clone(),
                        sha1: None,
                        error: Some(error),
                    },
                };
                print_json(&result);
            }
        }
        "probe" => {
            for path in paths {
                print_json(&probe_file(Path::new(path)));
            }
        }
        "scan" => {
            for result in scan_paths(paths) {
                print_json(&result);
            }
        }
        "--version" | "-V" | "version" => {
            println!("liner-core {}", env!("CARGO_PKG_VERSION"));
        }
        other => {
            eprintln!("liner-core: unknown command '{other}'");
            std::process::exit(2);
        }
    }
    let _ = io::Write::flush(&mut io::stdout());
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tempdir(tag: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "liner-core-test-{}-{tag}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("tempdir");
        dir
    }

    #[test]
    fn hash_matches_js_sha1_prefix() {
        // sha1("abc") = a9993e364706816aba3e25717850c26c9cd0d89d
        let dir = tempdir("hash");
        let file = dir.join("abc.bin");
        std::fs::write(&file, b"abc").expect("write");
        assert_eq!(hash_file(&file).expect("hash"), "a9993e364706816aba3e");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn hash_empty_file() {
        // sha1("") = da39a3ee5e6b4b0d3255bfef95601890afd80709
        let dir = tempdir("empty");
        let file = dir.join("empty.bin");
        std::fs::write(&file, b"").expect("write");
        assert_eq!(hash_file(&file).expect("hash"), "da39a3ee5e6b4b0d3255");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn scan_filters_audio_extensions_recursively() {
        let dir = tempdir("scan");
        std::fs::create_dir_all(dir.join("sub")).expect("subdir");
        std::fs::write(dir.join("a.mp3"), b"x").expect("mp3");
        std::fs::write(dir.join("b.txt"), b"x").expect("txt");
        std::fs::write(dir.join("sub/c.FLAC"), b"yz").expect("flac");
        std::fs::write(dir.join("sub/d.wav"), b"").expect("wav");
        let results = scan_paths(&[dir.to_string_lossy().into_owned()]);
        let names: Vec<String> = results
            .iter()
            .map(|r| Path::new(&r.path).file_name().unwrap().to_string_lossy().into_owned())
            .collect();
        assert_eq!(names, vec!["a.mp3", "c.FLAC", "d.wav"]);
        assert!(results.iter().all(|r| r.mtime_ms > 0));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn probe_missing_file_reports_error() {
        let result = probe_file(Path::new("definitely-not-here-12345.mp3"));
        assert!(result.error.is_some());
        assert_eq!(result.duration_ms, 0);
    }

    #[test]
    fn probe_reads_wav_duration() {
        // Minimal WAV: 44-byte header + 0.5s of silence at 44100 Hz mono 16-bit.
        let dir = tempdir("probe");
        let file = dir.join("tone.wav");
        let samples = 22050u32;
        let data_len = samples * 2;
        let mut bytes: Vec<u8> = Vec::new();
        fn w_str(bytes: &mut Vec<u8>, s: &str) {
            bytes.extend_from_slice(s.as_bytes());
        }
        fn w_u32(bytes: &mut Vec<u8>, v: u32) {
            bytes.extend_from_slice(&v.to_le_bytes());
        }
        fn w_u16(bytes: &mut Vec<u8>, v: u16) {
            bytes.extend_from_slice(&v.to_le_bytes());
        }
        w_str(&mut bytes, "RIFF");
        w_u32(&mut bytes, 36 + data_len);
        w_str(&mut bytes, "WAVEfmt ");
        w_u32(&mut bytes, 16);
        w_u16(&mut bytes, 1);
        w_u16(&mut bytes, 1);
        w_u32(&mut bytes, 44100);
        w_u32(&mut bytes, 44100 * 2);
        w_u16(&mut bytes, 2);
        w_u16(&mut bytes, 16);
        w_str(&mut bytes, "data");
        w_u32(&mut bytes, data_len);
        bytes.extend(vec![0u8; data_len as usize]);
        std::fs::write(&file, &bytes).expect("write wav");
        let result = probe_file(&file);
        assert!(result.error.is_none(), "probe error: {:?}", result.error);
        assert!(
            (450..=550).contains(&result.duration_ms),
            "duration {}ms out of expected range",
            result.duration_ms
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
