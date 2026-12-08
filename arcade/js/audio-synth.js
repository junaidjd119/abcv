/**
 * audio-synth.js — GymTranning Arcade, Game 1 (Gym Simulator)
 * Procedural WebAudio sound effects. Zero audio files, zero external URLs.
 *
 * Sounds: click, coin, rep, thud, success, fail.
 * Lazy AudioContext: created only on first user gesture via ensure().
 * Mute state persists in localStorage key `ge_gym_settings`
 * (JSON { muted, quality, fpsMeter }) — this module reads/writes only
 * that one key and never touches any other storage key.
 */

const SETTINGS_KEY = 'ge_gym_settings';

function readSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_e) {
    return {};
  }
}

function writeSettings(patch) {
  try {
    const next = Object.assign({}, readSettings(), patch);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch (_e) {
    // Storage unavailable (private mode etc.) — mute still applies in-memory.
  }
}

export class AudioSynth {
  constructor() {
    this._ctx = null;
    this._master = null;
    this._noiseBuffer = null;
    this._muted = Boolean(readSettings().muted);
  }

  /** Create (or resume) the AudioContext. Call from a user gesture only. */
  ensure() {
    if (!this._ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this._ctx = new AC();
      this._master = this._ctx.createGain();
      this._master.gain.value = this._muted ? 0 : 0.5;
      this._master.connect(this._ctx.destination);
    }
    if (this._ctx.state === 'suspended') {
      const p = this._ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    }
    return true;
  }

  get muted() {
    return this._muted;
  }

  setMuted(m) {
    this._muted = Boolean(m);
    writeSettings({ muted: this._muted });
    if (this._master && this._ctx) {
      this._master.gain.setTargetAtTime(
        this._muted ? 0 : 0.5,
        this._ctx.currentTime,
        0.01
      );
    }
  }

  /** One shared ~2 s white-noise buffer, built lazily for noise sounds. */
  _noise() {
    if (!this._noiseBuffer) {
      const len = Math.floor(this._ctx.sampleRate * 2);
      const buf = this._ctx.createBuffer(1, len, this._ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this._noiseBuffer = buf;
    }
    return this._noiseBuffer;
  }

  _tone(opts) {
    // opts: { type, freq, freqEnd, at, dur, vol, attack }
    const ctx = this._ctx;
    const t0 = ctx.currentTime + (opts.at || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.freqEnd), t0 + opts.dur);
    }
    const attack = opts.attack || 0.005;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(opts.vol || 0.5, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    osc.connect(gain);
    gain.connect(this._master);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.05);
  }

  _noiseHit(opts) {
    // opts: { at, dur, vol, filterType, freq, freqEnd }
    const ctx = this._ctx;
    const t0 = ctx.currentTime + (opts.at || 0);
    const src = ctx.createBufferSource();
    src.buffer = this._noise();
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'lowpass';
    filter.frequency.setValueAtTime(opts.freq || 800, t0);
    if (opts.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(10, opts.freqEnd), t0 + opts.dur);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(opts.vol || 0.4, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._master);
    src.start(t0);
    src.stop(t0 + opts.dur + 0.05);
  }

  play(name) {
    if (this._muted) return;
    if (!this._ctx) return; // ensure() must be called from a user gesture first.
    if (this._ctx.state === 'suspended') {
      const p = this._ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(function () {});
      return;
    }
    switch (name) {
      case 'click':
        this._tone({ type: 'square', freq: 880, dur: 0.05, vol: 0.18 });
        break;
      case 'coin':
        this._tone({ type: 'sine', freq: 988, dur: 0.09, vol: 0.4 });
        this._tone({ type: 'sine', freq: 1319, at: 0.08, dur: 0.16, vol: 0.4 });
        break;
      case 'rep':
        // Short effort "pop": triangle sweep up + a soft noise puff. No grunts.
        this._tone({ type: 'triangle', freq: 180, freqEnd: 320, dur: 0.12, vol: 0.45 });
        this._noiseHit({ dur: 0.08, vol: 0.12, filterType: 'bandpass', freq: 500 });
        break;
      case 'thud':
        this._tone({ type: 'sine', freq: 90, freqEnd: 45, dur: 0.18, vol: 0.6 });
        this._noiseHit({ dur: 0.14, vol: 0.35, filterType: 'lowpass', freq: 400, freqEnd: 120 });
        break;
      case 'success':
        [523, 659, 784, 1047].forEach(function (f, i) {
          this._tone({ type: 'sine', freq: f, at: i * 0.09, dur: 0.22, vol: 0.4 });
        }, this);
        break;
      case 'fail':
        this._tone({ type: 'square', freq: 300, freqEnd: 140, dur: 0.3, vol: 0.22 });
        break;
      default:
        break;
    }
  }
}
