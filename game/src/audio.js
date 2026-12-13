// Ashen Banner — tiny WebAudio synth. No audio files, everything is oscillators and noise.
// The context is created lazily on the first user gesture, as browsers require.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}
export function unlockAudio() { if (!muted) ensure(); }

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (muted) return;
  const ac = ensure(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.1, freq = 1200, delay = 0, q = 0.8 } = {}) {
  if (muted) return;
  const ac = ensure(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buffer;
  const filter = ac.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = q;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, { type: 'triangle', gain: 0.07 }); tone(990, 0.09, { type: 'triangle', gain: 0.05, delay: 0.04 }); },
  move() { noise(0.08, { gain: 0.05, freq: 500 }); },
  step() { noise(0.05, { gain: 0.035, freq: 380 }); },
  cancel() { tone(330, 0.09, { type: 'triangle', gain: 0.06, slide: -120 }); },
  sword() { noise(0.14, { gain: 0.13, freq: 2600, q: 1.6 }); tone(190, 0.12, { type: 'square', gain: 0.05, slide: -90 }); },
  bow() { noise(0.1, { gain: 0.09, freq: 1800 }); tone(520, 0.14, { type: 'sine', gain: 0.06, slide: 500 }); },
  magic() { tone(880, 0.28, { type: 'sawtooth', gain: 0.045, slide: -520 }); noise(0.3, { gain: 0.08, freq: 900 }); },
  fireball() { noise(0.5, { gain: 0.2, freq: 420, q: 0.5 }); tone(120, 0.45, { type: 'sine', gain: 0.16, slide: -60 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, { type: 'sine', gain: 0.07, delay: i * 0.09 })); },
  hurt() { tone(160, 0.14, { type: 'square', gain: 0.07, slide: -60 }); },
  crit() { noise(0.2, { gain: 0.18, freq: 3200, q: 1.2 }); tone(1046, 0.2, { type: 'triangle', gain: 0.1 }); },
  miss() { noise(0.12, { gain: 0.06, freq: 2200 }); },
  death() { tone(392, 0.4, { type: 'triangle', gain: 0.09, slide: -240 }); },
  levelup() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.24, { type: 'triangle', gain: 0.09, delay: i * 0.1 })); },
  coin() { tone(1318, 0.09, { type: 'square', gain: 0.045 }); tone(1760, 0.16, { type: 'square', gain: 0.045, delay: 0.07 }); },
  horn() { tone(196, 0.5, { type: 'sawtooth', gain: 0.06 }); tone(294, 0.5, { type: 'sawtooth', gain: 0.05, delay: 0.02 }); },
  enemyHorn() { tone(147, 0.55, { type: 'sawtooth', gain: 0.06 }); tone(156, 0.55, { type: 'sawtooth', gain: 0.05, delay: 0.02 }); },
  victory() { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.1, delay: i * 0.14 })); },
  defeat() { [392, 370, 349, 262].forEach((f, i) => tone(f, 0.55, { type: 'triangle', gain: 0.09, delay: i * 0.2 })); },
};
