#include "audio_core.h"

#include <algorithm>
#include <cmath>

namespace liner::audio {
namespace {

constexpr double kPi = 3.14159265358979323846;

double db_to_linear(double db) { return std::pow(10.0, db / 20.0); }

}  // namespace

void Engine::Biquad::configure(double sample_rate, double freq_hz, double gain_db) {
  // RBJ peaking EQ, Q = 1/sqrt(2) (maximally flat cascade behaviour).
  const double q = 0.7071067811865476;
  const double a = std::pow(10.0, gain_db / 40.0);
  const double w0 = 2.0 * kPi * freq_hz / sample_rate;
  const double cos_w0 = std::cos(w0);
  const double sin_w0 = std::sin(w0);
  const double alpha = sin_w0 / (2.0 * q);

  const double b0 = 1.0 + alpha * a;
  const double b1 = -2.0 * cos_w0;
  const double b2 = 1.0 - alpha * a;
  const double a0 = 1.0 + alpha / a;
  const double a1 = -2.0 * cos_w0;
  const double a2 = 1.0 - alpha / a;

  this->b0 = b0 / a0;
  this->b1 = b1 / a0;
  this->b2 = b2 / a0;
  this->a1 = a1 / a0;
  this->a2 = a2 / a0;
  // Keep filter state: changing a gain mid-stream should not click.
}

double Engine::Biquad::process(double x) {
  const double y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
  x2 = x1;
  x1 = x;
  y2 = y1;
  y1 = y;
  return y;
}

Engine::Engine(double sample_rate)
    : sample_rate_(sample_rate > 0 ? sample_rate : 48000.0),
      freqs_hz_({31.0, 62.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0}),
      bands_(freqs_hz_.size()) {
  for (std::size_t i = 0; i < bands_.size(); ++i) {
    bands_[i].configure(sample_rate_, freqs_hz_[i], 0.0);
  }
}

void Engine::setBandGain(std::size_t band, float gain_db) {
  if (band >= bands_.size()) return;
  const double clamped = std::clamp(static_cast<double>(gain_db), -12.0, 12.0);
  bands_[band].configure(sample_rate_, freqs_hz_[band], clamped);
}

void Engine::setVolume(float volume) {
  volume_ = std::clamp(volume, 0.0f, 1.0f);
}

void Engine::setPreamp(float preamp_db) { preamp_db_ = preamp_db; }

void Engine::process(float* samples, std::size_t count) {
  const double gain = db_to_linear(preamp_db_) * static_cast<double>(volume_);
  for (std::size_t i = 0; i < count; ++i) {
    double x = static_cast<double>(samples[i]);
    for (auto& band : bands_) {
      x = band.process(x);
    }
    samples[i] = static_cast<float>(x * gain);
  }
}

std::unique_ptr<Engine> create_engine(double sample_rate) {
  return std::unique_ptr<Engine>(new Engine(sample_rate));
}

void set_band_gain(Engine& engine, std::size_t band, float gain_db) {
  engine.setBandGain(band, gain_db);
}

void set_volume(Engine& engine, float volume) { engine.setVolume(volume); }

void set_preamp(Engine& engine, float preamp_db) { engine.setPreamp(preamp_db); }

void process_samples(Engine& engine, float* samples, std::size_t count) {
  engine.process(samples, count);
}

std::size_t band_count(const Engine& engine) { return engine.bandCount(); }

}  // namespace liner::audio
