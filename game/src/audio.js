// Synthesised sound effects: no audio files, no network. Everything is a
// short WebAudio oscillator or noise burst, created lazily on the first user
// gesture (browsers block audio before one) and silent when that fails.
let ctx = null;
let muted = false;

function audio() {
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
  const c = audio();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function setMuted(value) { muted = value; }
// M toggles the sound: one key to hush the dojo, the same key to bring
// it back — the old binding only ever muted, never unmuted.
export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function tone(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const c = audio();
  if (!c) return;
  try {
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch { /* sound is decoration; never break the game */ }
}

function noise(dur, gain, lowpass) {
  if (muted) return;
  const c = audio();
  if (!c) return;
  try {
    const t = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(c.destination);
    src.start(t);
  } catch { /* sound is decoration; never break the game */ }
}

export const sfx = {
  jab() { noise(0.09, 0.5, 1400); tone(180, 0.08, 'square', 0.18, 90); },
  kick() { noise(0.14, 0.65, 900); tone(120, 0.12, 'square', 0.22, 55); },
  block() { tone(420, 0.07, 'triangle', 0.25, 300); noise(0.05, 0.25, 3200); },
  bolt() { tone(520, 0.22, 'sawtooth', 0.16, 180); noise(0.18, 0.2, 2400); },
  jump() { tone(240, 0.12, 'sine', 0.12, 420); },
  ko() { noise(0.5, 0.8, 500); tone(90, 0.5, 'sawtooth', 0.3, 38); },
  bell() { tone(880, 0.5, 'sine', 0.25); tone(1318, 0.4, 'sine', 0.15); },
  round() { tone(660, 0.16, 'square', 0.2); tone(990, 0.3, 'square', 0.2); },
  clash() { tone(700, 0.1, 'square', 0.2, 240); noise(0.12, 0.4, 2600); },
};
