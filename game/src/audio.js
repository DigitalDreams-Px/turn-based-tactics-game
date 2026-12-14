// Synthesised WebAudio sound effects and a quiet battlefield drone.
// No audio files, no network: every sound is built from oscillators.

let ctx = null;
let muted = false;
let droneNodes = null;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, { type = "sine", gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain = 0.08, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 900;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, { type: "triangle", gain: 0.06 }),
  move: () => { tone(220, 0.09, { type: "triangle", gain: 0.05 }); tone(294, 0.09, { type: "triangle", gain: 0.05, delay: 0.07 }); },
  sword: () => { noiseBurst(0.14, 0.1); tone(1180, 0.12, { type: "square", gain: 0.03, slide: -700 }); },
  bow: () => { tone(420, 0.16, { type: "sawtooth", gain: 0.04, slide: 500 }); noiseBurst(0.08, 0.05, 0.05); },
  fire: () => { noiseBurst(0.35, 0.12); tone(140, 0.35, { type: "sawtooth", gain: 0.06, slide: -60 }); },
  heal: () => [523, 659, 784].forEach((f, i) => tone(f, 0.22, { type: "sine", gain: 0.07, delay: i * 0.09 })),
  hurt: () => tone(180, 0.16, { type: "square", gain: 0.06, slide: -80 }),
  fall: () => tone(320, 0.5, { type: "triangle", gain: 0.09, slide: -220 }),
  levelUp: () => [440, 554, 659, 880].forEach((f, i) => tone(f, 0.24, { type: "triangle", gain: 0.08, delay: i * 0.1 })),
  horn: () => { tone(196, 0.4, { type: "sawtooth", gain: 0.06 }); tone(294, 0.4, { type: "sawtooth", gain: 0.05, delay: 0.05 }); },
  victory: () => [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, { type: "triangle", gain: 0.09, delay: i * 0.13 })),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, { type: "triangle", gain: 0.08, delay: i * 0.16 })),
  turn: () => tone(494, 0.12, { type: "triangle", gain: 0.06 }),
  error: () => tone(140, 0.14, { type: "square", gain: 0.05 }),
};

// A low two-oscillator drone under the battle; started on first input.
export function startDrone() {
  if (muted || droneNodes) return;
  const ac = ensureContext();
  if (!ac) return;
  const amp = ac.createGain();
  amp.gain.value = 0.016;
  const a = ac.createOscillator(); a.type = "sine"; a.frequency.value = 98;
  const b = ac.createOscillator(); b.type = "sine"; b.frequency.value = 147;
  const lfo = ac.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ac.createGain(); lfoGain.gain.value = 0.008;
  lfo.connect(lfoGain).connect(amp.gain);
  a.connect(amp); b.connect(amp); amp.connect(ac.destination);
  a.start(); b.start(); lfo.start();
  droneNodes = { a, b, lfo, amp };
}
