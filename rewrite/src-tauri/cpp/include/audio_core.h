#pragma once

#include <cstddef>
#include <memory>
#include <vector>

namespace liner::audio {

// DSP core for Liner: a 10-band peaking biquad cascade plus preamp and
// master volume. Processing is sample-by-sample over interleaved float
// samples; per-channel filter state is a follow-up (see README).
class Engine {
 public:
  explicit Engine(double sample_rate);

  void setBandGain(std::size_t band, float gain_db);
  void setVolume(float volume);
  void setPreamp(float preamp_db);
  void process(float* samples, std::size_t count);
  std::size_t bandCount() const { return bands_.size(); }

 private:
  struct Biquad {
    double b0 = 1.0, b1 = 0.0, b2 = 0.0;
    double a1 = 0.0, a2 = 0.0;
    double x1 = 0.0, x2 = 0.0, y1 = 0.0, y2 = 0.0;

    void configure(double sample_rate, double freq_hz, double gain_db);
    double process(double x);
  };

  double sample_rate_;
  std::vector<double> freqs_hz_;
  std::vector<Biquad> bands_;
  float volume_ = 1.0f;
  float preamp_db_ = 0.0f;
};

// C ABI used by the cxx bridge (src-tauri/src/bridge.rs).
std::unique_ptr<Engine> create_engine(double sample_rate);
void set_band_gain(Engine& engine, std::size_t band, float gain_db);
void set_volume(Engine& engine, float volume);
void set_preamp(Engine& engine, float preamp_db);
void process_samples(Engine& engine, float* samples, std::size_t count);
std::size_t band_count(const Engine& engine);

}  // namespace liner::audio
