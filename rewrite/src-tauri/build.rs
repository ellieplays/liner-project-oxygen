fn main() {
    // Compile the C++ audio core and expose it to Rust via cxx.
    cxx_build::bridge("src/bridge.rs")
        .file("cpp/src/audio_core.cpp")
        .include("cpp/include")
        .std("c++17")
        .compile("liner_audio_core");
    println!("cargo:rerun-if-changed=cpp/src/audio_core.cpp");
    println!("cargo:rerun-if-changed=cpp/include/audio_core.h");
    println!("cargo:rerun-if-changed=src/bridge.rs");

    tauri_build::build()
}
