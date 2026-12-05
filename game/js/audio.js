// Tiny WebAudio synth: engine hum, scan ping, discovery chime, dock clunk.
// No audio files — every sound is oscillators, so the game stays fully offline.

let context = null;
let engineNodes = null;

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, seconds, type, gain, slideTo) {
  const ctx = ensureContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + seconds);
}

export function playScanPing() {
  tone(880, 0.5, 'sine', 0.06, 1320);
  setTimeout(() => tone(1320, 0.4, 'sine', 0.035, 1760), 140);
}

export function playDiscoveryChime(isWonder) {
  const notes = isWonder ? [523, 659, 784, 1046] : [659, 880];
  notes.forEach((freq, i) => setTimeout(() => tone(freq, 0.55, 'triangle', 0.07), i * 110));
}

export function playDockClunk() {
  tone(120, 0.25, 'square', 0.05, 70);
  setTimeout(() => tone(240, 0.18, 'sine', 0.05), 90);
}

export function playAlarm() {
  tone(392, 0.22, 'square', 0.045);
  setTimeout(() => tone(392, 0.22, 'square', 0.045), 260);
}

export function setEngineHum(on, boosting) {
  const ctx = ensureContext();
  if (!ctx) return;
  if (on && !engineNodes) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = boosting ? 82 : 58;
    amp.gain.value = 0.018;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    osc.connect(filter).connect(amp).connect(ctx.destination);
    osc.start();
    engineNodes = { osc, amp };
  } else if (on && engineNodes) {
    engineNodes.osc.frequency.value = boosting ? 82 : 58;
  } else if (!on && engineNodes) {
    engineNodes.amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.15);
    const nodes = engineNodes;
    setTimeout(() => nodes.osc.stop(), 200);
    engineNodes = null;
  }
}
