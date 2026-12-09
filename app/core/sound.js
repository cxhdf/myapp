/** 音效（WebAudio 合成，无音频文件）与语音朗读（TTS） */

let ctx = null;
let enabled = true;

export function setSoundEnabled(value) {
  enabled = Boolean(value);
}

function audioContext() {
  if (!enabled) return null;
  if (ctx) return ctx;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  try { ctx = new Ctor(); } catch { return null; }
  return ctx;
}

function tone(freq, start, duration, { type = 'sine', gain = 0.08 } = {}) {
  const ac = audioContext();
  if (!ac) return;
  const osc = ac.createOscillator();
  const vol = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime + start);
  vol.gain.setValueAtTime(0, ac.currentTime + start);
  vol.gain.linearRampToValueAtTime(gain, ac.currentTime + start + 0.01);
  vol.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + duration);
  osc.connect(vol).connect(ac.destination);
  osc.start(ac.currentTime + start);
  osc.stop(ac.currentTime + start + duration + 0.02);
}

export function play(kind) {
  if (!enabled) return;
  const ac = audioContext();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  switch (kind) {
    case 'ok':
      tone(660, 0, 0.12, { type: 'triangle', gain: 0.06 });
      tone(990, 0.09, 0.16, { type: 'triangle', gain: 0.05 });
      break;
    case 'bad':
      tone(200, 0, 0.16, { type: 'sawtooth', gain: 0.05 });
      tone(150, 0.08, 0.2, { type: 'sawtooth', gain: 0.04 });
      break;
    case 'tap':
      tone(520, 0, 0.05, { gain: 0.03 });
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((freq, i) => tone(freq, i * 0.09, 0.18, { type: 'triangle', gain: 0.05 }));
      break;
    default:
      tone(440, 0, 0.06);
  }
}

export function canSpeak() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speak(text, lang = 'en-US') {
  if (!canSpeak() || !text) return Promise.resolve(false);
  return new Promise((resolve) => {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(text));
      utter.lang = lang;
      utter.rate = 0.88;
      utter.pitch = 1.02;
      utter.onend = () => resolve(true);
      utter.onerror = () => resolve(false);
      window.speechSynthesis.speak(utter);
    } catch {
      resolve(false);
    }
  });
}

export function stopSpeak() {
  if (canSpeak()) {
    try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
  }
}
