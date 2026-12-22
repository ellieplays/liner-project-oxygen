//! Decode an audio file/array of bytes to interleaved f32 samples (Symphonia).
//! The decoded buffer is owned by the player state; the cpal callback in
//! main.rs streams it through the C++ DSP core (bridge.rs).

use std::io::Cursor;

use symphonia::core::audio::{SampleBuffer, SignalSpec};
use symphonia::core::codecs::{DecoderOptions, CODEC_TYPE_NULL};
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

pub struct Decoded {
    /// Interleaved f32 samples.
    pub samples: Vec<f32>,
    pub sample_rate: u32,
    pub channels: u16,
}

pub fn decode_to_f32(bytes: Vec<u8>) -> Result<Decoded, String> {
    let mss = MediaSourceStream::new(Box::new(Cursor::new(bytes)), Default::default());
    let hint = Hint::new();
    let probed = symphonia::default::get_probe()
        .format(
            &hint,
            mss,
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .map_err(|e| format!("probe: {e}"))?;
    let mut format = probed.format;

    let track = format
        .tracks()
        .iter()
        .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
        .ok_or_else(|| "no decodable track".to_string())?;
    let track_id = track.id;
    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &DecoderOptions::default())
        .map_err(|e| format!("decoder: {e}"))?;

    let mut out: Vec<f32> = Vec::new();
    let mut spec: Option<SignalSpec> = None;

    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(_) => break,
        };
        if packet.track_id() != track_id {
            continue;
        }
        match decoder.decode(&packet) {
            Ok(decoded) => {
                let this_spec = *decoded.spec();
                if spec.is_none() {
                    spec = Some(this_spec);
                }
                let mut sample_buf =
                    SampleBuffer::<f32>::new(decoded.frames() as u64, this_spec);
                sample_buf.copy_interleaved_ref(decoded);
                out.extend_from_slice(sample_buf.samples());
            }
            Err(_) => continue,
        }
    }

    let spec = spec.ok_or_else(|| "no audio decoded".to_string())?;
    if out.is_empty() {
        return Err("decoded zero samples".to_string());
    }
    Ok(Decoded {
        samples: out,
        sample_rate: spec.rate,
        channels: spec.channels.count() as u16,
    })
}
