/**
 * audio-synth.js — GymTranning Arcade, Game 1 (Gym Simulator)
 * Procedural WebAudio sound effects. Zero audio files, zero external URLs.
 *
 * Sounds: click, coin, rep, thud, success, fail, good, perfect, hurt, jump,
 * halfway, victory, failsting.
 * play(name, opts): opts.pitch multiplies the rep tone (the Gym rhythm
 * streak rises in pitch as it builds). Unknown names are a silent no-op.
 * Lazy AudioContext: created only on first user gesture via ensure().
 * Mute + volume persist in localStorage key `ge_gym_settings`
 * (JSON { muted, volume, quality, fpsMeter }) — this module reads/writes only
 * that one key and never touches any other storage key. Volume (0..1,
 * default 1) scales the master gain (base 0.5); volume 0 is silent.
 */

const SETTINGS_KEY = 'ge_gym_settings';

/* ---------- background music (round 2, X1) ----------
   One tiny 8-step loop per game, precomputed at load: no per-frame
   allocation, one oscillator per sounded step, scheduled with a 25 ms
   lookahead timer. Volume sits low (music bus 0.12) under the SFX, and
   everything routes through the master gain, so the mute toggle silences
   music + SFX together. Steps are 8th notes; `notes` holds a frequency
   per step, or null for a rest. Each tune also carries `notes2`, a second
   8-step pattern in the same key/BPM that alternates with `notes` every
   2 loops, so the music is less repetitive. */
function _notes(base, semis) {
  return semis.map(function (s) {
    return s === null ? null : base * Math.pow(2, s / 12);
  });
}
const MUSIC_TUNES = {
  // Plate Rush (2026-12-09): 112 BPM, C major, playful triangle.
  // startMusic() returns false for an unknown id, so the new games
  // need their own tunes here or they play silent.
  'plate-rush': {
    bpm: 112, type: 'triangle', base: 262,
    notes: _notes(262, [0, 4, 7, 12, null, 7, 4, 2]),
    notes2: _notes(262, [0, 7, 12, 9, 7, 4, 2, 4]),
  },
  // Move Master (2026-12-09): 128 BPM, driving square, root-heavy —
  // the music IS the beat the player taps on.
  'move-master': {
    bpm: 128, type: 'square', base: 220,
    notes: _notes(220, [0, 0, 7, 0, 10, 0, 7, 12]),
    notes2: _notes(220, [0, 7, 0, 10, 12, 10, 7, 0]),
  },
  // Skip Star (2026-12-10): 120 BPM, bouncy triangle — a skipping
  // rhythm the player jumps along with.
  'skip-star': {
    bpm: 120, type: 'triangle', base: 262,
    notes: _notes(262, [0, 7, 12, 7, 9, 7, 4, 2]),
    notes2: _notes(262, [0, 12, 9, 7, 4, 7, 9, 12]),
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
    const settings = readSettings();
    this._muted = Boolean(settings.muted);
    this._volume = Number.isFinite(settings.volume)
      ? Math.min(1, Math.max(0, settings.volume))
      : 1;
    this._music = null; // { gameId, tune, gain, timer, step, loop, nextTime, stepDur }
  }

  /** Effective master-gain level: 0 when muted (or volume 0), else 0.5 * volume. */
  _effectiveGain() {
    return this._muted ? 0 : 0.5 * this._volume;
  }

  /** Create (or resume) the AudioContext. Call from a user gesture only. */
  ensure() {
    if (!this._ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this._ctx = new AC();
      this._master = this._ctx.createGain();
      this._master.gain.value = this._effectiveGain();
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
        this._effectiveGain(),
        this._ctx.currentTime,
        0.01
      );
    }
  }

  /** Volume 0..1 (clamped, persisted to ge_gym_settings.volume).
      Applies to the master gain alongside mute; 0 is silent, same as muted.
      Safe to call before ensure() — the level is applied when the
      AudioContext is created. */
  setVolume(v) {
    const n = Number(v);
    this._volume = Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
    writeSettings({ volume: this._volume });
    if (this._master && this._ctx) {
      this._master.gain.setTargetAtTime(
        this._effectiveGain(),
        this._ctx.currentTime,
        0.01
      );
    }
  }

  getVolume() {
    return this._volume;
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
      loop: 0, // completed 8-step cycles; pattern swaps every 2 loops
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

  /** Schedule every step that falls inside the 0.12 s lookahead window.
      The pattern alternates every 2 loops (loops 0-1: notes, 2-3: notes2,
      4-5: notes, ...) so the loop is less repetitive. */
  _scheduleMusic() {
    const m = this._music;
    if (!m || !this._ctx) return;
    while (m.nextTime < this._ctx.currentTime + 0.12) {
      const pattern = (Math.floor(m.loop / 2) % 2 === 0)
        ? m.tune.notes
        : (m.tune.notes2 || m.tune.notes);
      const freq = pattern[m.step];
      if (freq) {
        this._musicNote(freq, m.nextTime, m.stepDur, m.tune.type, m.gain);
      }
      m.nextTime += m.stepDur;
      m.step = (m.step + 1) % 8;
      if (m.step === 0) m.loop++;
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
      case 'halfway':
        // Workout Challenge half-time cue: a soft triangle major-third
        // (E5 -> G#5), deliberately unlike the sine 'coin' chime so a
        // half-time cue is never mistaken for earning coins.
        this._tone({ type: 'triangle', freq: 659, dur: 0.18, vol: 0.35 });
        this._tone({ type: 'triangle', freq: 831, at: 0.12, dur: 0.22, vol: 0.35 });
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
      case 'victory':
        // Result-screen win sting: short 3-note ascending triangle,
        // distinct from the 4-note sine 'success' arpeggio.
        [523, 659, 784].forEach(function (f, i) {
          this._tone({ type: 'triangle', freq: f, at: i * 0.1, dur: 0.2, vol: 0.4 });
        }, this);
        break;
      case 'failsting':
        // Result-screen loss sting: two discrete descending sine notes,
        // distinct from the single square sweep of 'fail'.
        this._tone({ type: 'sine', freq: 392, dur: 0.18, vol: 0.35 });
        this._tone({ type: 'sine', freq: 311, at: 0.12, dur: 0.22, vol: 0.35 });
        break;
      case 'good':
        // Plate Rush correct catch: a soft mid blip, distinct from the
        // Perfect chime below and from the plain 'rep' pop. The pitch
        // rises with the combo streak (opts.pitch, E3) so a long streak
        // sounds rewarding, not identical to the first catch.
        this._tone({ type: 'sine', freq: 660 * pitch, dur: 0.1, vol: 0.35 });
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
