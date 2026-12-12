// Synthesised sound: every blip is built with WebAudio oscillators, so the
// game ships no audio files and plays with no network request.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let droneNodes = null;

  function ensureContext() {
    if (ctx) return ctx;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    ctx = new AudioContextClass();
    return ctx;
  }

  function tone(freq, duration, type, gainValue, when = 0, slideTo = null) {
    const ac = ensureContext();
    if (!ac || muted) return;
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(gainValue, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  return {
    unlock() {
      const ac = ensureContext();
      if (ac && ac.state === 'suspended') ac.resume();
    },
    toggleMute() {
      muted = !muted;
      if (muted) this.stopDrone();
      return muted;
    },
    isMuted() {
      return muted;
    },
    step() {
      tone(190, 0.07, 'sine', 0.05);
    },
    bump() {
      tone(90, 0.09, 'triangle', 0.06, 0, 60);
    },
    ember() {
      tone(880, 0.16, 'sine', 0.07);
      tone(1318, 0.22, 'sine', 0.05, 0.05);
    },
    hint() {
      tone(660, 0.12, 'sine', 0.05);
      tone(990, 0.18, 'sine', 0.04, 0.08);
    },
    levelClear() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.07, i * 0.09));
    },
    gameClear() {
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.34, 'triangle', 0.07, i * 0.11));
    },
    oilLow() {
      tone(440, 0.1, 'square', 0.03);
      tone(415, 0.14, 'square', 0.03, 0.12);
    },
    startDrone() {
      const ac = ensureContext();
      if (!ac || muted || droneNodes) return;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = 55;
      gain.gain.value = 0.018;
      const lfo = ac.createOscillator();
      const lfoGain = ac.createGain();
      lfo.frequency.value = 0.13;
      lfoGain.gain.value = 0.008;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      lfo.start();
      droneNodes = { osc, lfo, gain };
    },
    stopDrone() {
      if (!droneNodes) return;
      try {
        droneNodes.osc.stop();
        droneNodes.lfo.stop();
      } catch (e) { /* already stopped */ }
      droneNodes = null;
    },
  };
}
