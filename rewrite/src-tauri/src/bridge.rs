#[cxx::bridge(namespace = "liner::audio")]
pub mod ffi {
    unsafe extern "C++" {
        include!("audio_core.h");

        type Engine;

        fn create_engine(sample_rate: f64) -> UniquePtr<Engine>;
        fn set_band_gain(engine: Pin<&mut Engine>, band: usize, gain_db: f32);
        fn set_volume(engine: Pin<&mut Engine>, volume: f32);
        fn set_preamp(engine: Pin<&mut Engine>, preamp_db: f32);
        unsafe fn process_samples(engine: Pin<&mut Engine>, samples: *mut f32, count: usize);
        fn band_count(engine: &Engine) -> usize;
    }
}

// The engine is only ever touched behind a Mutex in AppState, but cxx opaque
// types are not auto Send/Sync; assert the same contract the Mutex enforces.
unsafe impl Send for ffi::Engine {}
unsafe impl Sync for ffi::Engine {}
