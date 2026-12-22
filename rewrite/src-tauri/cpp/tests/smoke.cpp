#include "audio_core.h"

#include <cassert>
#include <cmath>
#include <cstdio>
#include <vector>

int main() {
  using namespace liner::audio;

  Engine engine(48000.0);
  assert(engine.bandCount() == 10);

  // Unity path: flat EQ + volume 0.5 halves a constant signal.
  engine.setVolume(0.5f);
  std::vector<float> buf(4800, 0.8f);
  engine.process(buf.data(), buf.size());
  const float steady = buf.back();
  std::printf("flat+0.5x steady=%.4f (expect ~0.4000)\n", steady);
  assert(std::abs(steady - 0.4f) < 0.01f);

  // Boosting the 1 kHz band must change a 1 kHz sine's level vs flat.
  Engine flat(48000.0);
  Engine boosted(48000.0);
  boosted.setBandGain(5, 12.0f);  // 1000 Hz band, +12 dB
  std::vector<float> a(4800), b(4800);
  for (std::size_t i = 0; i < a.size(); ++i) {
    const float s = static_cast<float>(std::sin(2.0 * 3.141592653589793 * 1000.0 *
                                                static_cast<double>(i) / 48000.0));
    a[i] = s;
    b[i] = s;
  }
  flat.process(a.data(), a.size());
  boosted.process(b.data(), b.size());
  auto peak = [](const std::vector<float>& v) {
    float m = 0.0f;
    for (float s : v) m = std::max(m, std::abs(s));
    return m;
  };
  std::printf("1kHz peak flat=%.3f boosted=%.3f\n", peak(a), peak(b));
  assert(peak(b) > peak(a) * 1.5f);

  // Volume 0 silences output.
  Engine silent(48000.0);
  silent.setVolume(0.0f);
  std::vector<float> z(256, 0.9f);
  silent.process(z.data(), z.size());
  assert(peak(z) == 0.0f);

  std::printf("audio_core smoke test PASS\n");
  return 0;
}
