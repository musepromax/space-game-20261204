// Synthesised sound effects with WebAudio — no audio files, no network.

let ctx = null;
let muted = false;
let thrustNodes = null;

function ensure() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function toggleMute() {
  muted = !muted;
  if (muted) stopThrust();
  return muted;
}

function tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
  if (muted) return;
  const c = ensure();
  if (!c) return;
  try {
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch { /* audio is decoration; never break the game */ }
}

export function sfxScan() { tone(880, 0.35, 'sine', 0.10, 1760); tone(1320, 0.25, 'sine', 0.05, 1980); }
export function sfxDock() { tone(180, 0.18, 'triangle', 0.16); tone(120, 0.25, 'triangle', 0.12, 90); }
export function sfxCollect() { tone(523, 0.12, 'sine', 0.12); setTimeout(() => tone(784, 0.16, 'sine', 0.12), 90); setTimeout(() => tone(1047, 0.22, 'sine', 0.10), 180); }
export function sfxRelic() { tone(392, 0.15, 'sine', 0.12); setTimeout(() => tone(587, 0.15, 'sine', 0.12), 120); setTimeout(() => tone(880, 0.3, 'sine', 0.12), 240); }
export function sfxBump() { tone(90, 0.2, 'square', 0.14, 55); }
export function sfxAlarm() { tone(660, 0.14, 'square', 0.07, 440); setTimeout(() => tone(660, 0.14, 'square', 0.07, 440), 200); }
export function sfxWin() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.11), i * 140)); }
export function sfxLose() { tone(330, 0.5, 'sine', 0.10, 165); setTimeout(() => tone(220, 0.7, 'sine', 0.09, 110), 300); }
export function sfxClick() { tone(1200, 0.05, 'sine', 0.06); }

export function startThrust() {
  if (muted || thrustNodes) return;
  const c = ensure();
  if (!c) return;
  try {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    gain.gain.value = 0.0;
    gain.gain.linearRampToValueAtTime(0.045, c.currentTime + 0.15);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 320;
    osc.connect(filter).connect(gain).connect(c.destination);
    osc.start();
    thrustNodes = { osc, gain };
  } catch { thrustNodes = null; }
}

export function stopThrust() {
  if (!thrustNodes || !ctx) return;
  try {
    const { osc, gain } = thrustNodes;
    gain.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 0.12);
    setTimeout(() => { try { osc.stop(); } catch { /* already stopped */ } }, 200);
  } catch { /* ignore */ }
  thrustNodes = null;
}
