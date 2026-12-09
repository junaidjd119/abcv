/**
 * audio-synth.js — GymTranning Arcade, Game 1 (Gym Simulator)
 * Procedural WebAudio sound effects. Zero audio files, zero external URLs.
 *
 * Sounds: click, coin, rep, thud, success, fail, good, perfect, hurt, jump.
 * play(name, opts): opts.pitch multiplies the rep tone (the Gym rhythm
 * streak rises in pitch as it builds). Lazy AudioContext: created only
 * on first user gesture via ensure().
 * Mute state persists in localStorage key `ge_gym_settings`
 * (JSON { muted, quality, fpsMeter }) — this module reads/writes only
 * that one key and never touches any other storage key.
 */

const SETTINGS_KEY = 'ge_gym_settings';

/* ---------- background music (round 2, X1) ----------
   One tiny 8-step loop per game, precomputed at load: no per-frame
   allocation, one oscillator per sounded step, scheduled with a 25 ms
   lookahead timer. Volume sits low (music bus 0.12) under the SFX, and
   everything routes through the master gain, so the mute toggle silences
   music + SFX together. Steps are 8th notes; `notes` holds a frequency
   per step, or null for a rest. */
function _notes(base, semis) {
  return semis.map(function (s) {
    return s === null ? null : base * Math.pow(2, s / 12);
  });
}
const MUSIC_TUNES = {
  // Gym Simulator: 100 BPM, A major, warm triangle.
  'gym-simulator': {
    bpm: 100, type: 'triangle', base: 220,
    notes: _notes(220, [0, 4, 7, 12, null, 7, 4, 2]),
  },
  // Bodybuilding Champion: 90 BPM, G minor, slow sine.
  bodybuilding: {
    bpm: 90, type: 'sine', base: 196,
    notes: _notes(196, [0, 3, 7, 10, 7, 3, 5, null]),
  },
  // Extreme Workout Challenge: 128 BPM, driving square, root-heavy.
  'workout-challenge': {
    bpm: 128, type: 'square', base: 220,
    notes: _notes(220, [0, 0, 7, 0, 10, 0, 7, 12]),
  },
  // Fitness Adventure: 132 BPM, C major, upbeat triangle.
  'fitness-adventure': {
    bpm: 132, type: 'triangle', base: 262,
    notes: _notes(262, [0, 4, 7, 9, 12, 9, 7, 4]),
  },
};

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
    this._music = null; // { gameId, tune, gain, timer, step, nextTime, stepDur }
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

  /** Start the per-game background loop. No-op (false) when there is no
      AudioContext yet — the shell calls ensure() from a user gesture
      before starting a game — or when the game has no tune. */
  startMusic(gameId) {
    const tune = MUSIC_TUNES[gameId];
    if (!tune) return false;
    this.stopMusic();
    if (!this._ctx) return false;
    if (this._ctx.state === 'suspended') {
      const p = this._ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    }
    const gain = this._ctx.createGain();
    gain.gain.value = 0.12;
    gain.connect(this._master);
    const stepDur = 60 / tune.bpm / 2; // 8th notes
    this._music = {
      gameId: gameId,
      tune: tune,
      gain: gain,
      step: 0,
      nextTime: this._ctx.currentTime + 0.05,
      stepDur: stepDur,
      timer: null,
    };
    this._music.timer = setInterval(
      function () { this._scheduleMusic(); }.bind(this),
      25
    );
    this._scheduleMusic();
    return true;
  }

  /** Stop the loop and fade its bus out. Safe to call when idle. */
  stopMusic() {
    if (!this._music) return;
    const m = this._music;
    this._music = null;
    if (m.timer) clearInterval(m.timer);
    try {
      if (this._ctx) {
        m.gain.gain.setTargetAtTime(0, this._ctx.currentTime, 0.02);
      }
    } catch (_e) {
      /* fade is best-effort */
    }
    const gain = m.gain;
    setTimeout(function () {
      try { gain.disconnect(); } catch (_e) { /* already gone */ }
    }, 200);
  }

  isMusicPlaying() {
    return Boolean(this._music);
  }

  getMusicGame() {
    return this._music ? this._music.gameId : null;
  }

  /** Schedule every step that falls inside the 0.12 s lookahead window. */
  _scheduleMusic() {
    const m = this._music;
    if (!m || !this._ctx) return;
    while (m.nextTime < this._ctx.currentTime + 0.12) {
      const freq = m.tune.notes[m.step];
      if (freq) {
        this._musicNote(freq, m.nextTime, m.stepDur, m.tune.type, m.gain);
      }
      m.nextTime += m.stepDur;
      m.step = (m.step + 1) % 8;
    }
  }

  /** One oscillator per sounded step, short envelope, into the music bus. */
  _musicNote(freq, t0, dur, type, musicGain) {
    const ctx = this._ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(1, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.05, dur * 0.9));
    osc.connect(gain);
    gain.connect(musicGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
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

  play(name, opts) {
    if (this._muted) return;
    if (!this._ctx) return; // ensure() must be called from a user gesture first.
    if (this._ctx.state === 'suspended') {
      const p = this._ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(function () {});
      return;
    }
    // Optional pitch multiplier (the Gym rep tone rises with the rhythm
    // streak so a steady rhythm sounds rewarding, not identical).
    const pitch = opts && Number.isFinite(opts.pitch) && opts.pitch > 0 ? opts.pitch : 1;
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
        this._tone({ type: 'triangle', freq: 180 * pitch, freqEnd: 320 * pitch, dur: 0.12, vol: 0.45 });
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
      case 'good':
        // Bodybuilding Good rep: a soft mid blip, distinct from the
        // Perfect chime below and from the plain 'rep' pop.
        this._tone({ type: 'sine', freq: 660, dur: 0.1, vol: 0.35 });
        break;
      case 'perfect':
        // Bodybuilding Perfect rep / Fitness Adventure power-up: a bright
        // two-note chime, clearly better than 'good'.
        this._tone({ type: 'sine', freq: 1047, dur: 0.1, vol: 0.4 });
        this._tone({ type: 'sine', freq: 1568, at: 0.07, dur: 0.18, vol: 0.4 });
        break;
      case 'hurt':
        // Fitness Adventure hit: a descending square + low thud, distinct
        // from the landing 'thud' (which is only a low sine + noise).
        this._tone({ type: 'square', freq: 220, freqEnd: 70, dur: 0.22, vol: 0.35 });
        this._noiseHit({ dur: 0.16, vol: 0.3, filterType: 'lowpass', freq: 300, freqEnd: 80 });
        break;
      case 'jump':
        // Fitness Adventure jump: a short airy whoosh up, distinct from
        // the landing 'thud'.
        this._noiseHit({ dur: 0.14, vol: 0.2, filterType: 'bandpass', freq: 400, freqEnd: 1400 });
        break;
      default:
        break;
    }
  }
}
