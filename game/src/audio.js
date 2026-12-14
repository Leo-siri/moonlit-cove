// Moonlit Cove — tiny WebAudio synth for splashes, bites and coins.
// No audio files; everything is oscillators and filtered noise. The context
// is created lazily on the first user gesture, per browser autoplay rules.
window.MC = window.MC || {};

MC.audio = (function makeAudio() {
  let ctx = null;
  let muted = false;

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function tone(freq, dur, type, gain, slideTo, delay) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(gain || 0.12, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, filterFreq, delay) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 900;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain || 0.15, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start(t0);
  }

  const CUES = {
    cast() { noise(0.28, 0.05, 2400); tone(520, 0.22, 'sine', 0.03, 880); },
    splash() { noise(0.32, 0.16, 1100); },
    bite() { tone(1180, 0.12, 'square', 0.05); tone(1560, 0.16, 'square', 0.05, null, 0.1); },
    hook() { tone(340, 0.18, 'triangle', 0.14, 620); noise(0.2, 0.12, 1400); },
    surge() { tone(180, 0.3, 'sawtooth', 0.05, 120); },
    catch() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.24, 'triangle', 0.11, null, i * 0.09));
      noise(0.4, 0.1, 1200);
    },
    lost() { tone(392, 0.3, 'sine', 0.09, 262); },
    snap() { noise(0.12, 0.2, 3200); tone(880, 0.25, 'sine', 0.08, 220, 0.03); },
    coin() { tone(988, 0.12, 'square', 0.05); tone(1319, 0.3, 'square', 0.05, null, 0.09); },
    buy() { tone(784, 0.14, 'triangle', 0.1); tone(1046, 0.22, 'triangle', 0.1, null, 0.08); },
    deny() { tone(196, 0.22, 'square', 0.06); },
    click() { tone(660, 0.07, 'triangle', 0.06); },
  };

  return {
    unlock,
    play(name) { if (CUES[name]) CUES[name](); },
    toggleMute() { muted = !muted; return muted; },
    isMuted() { return muted; },
  };
}());
