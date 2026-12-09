// workout-challenge.js — GymTranning Arcade, Game 3: Extreme Workout Challenge
// Canvas 2D timing game. ES module. No external URLs, no fetches, no models,
// no audio files: sound comes from the AudioSynth instance passed in as
// hooks.audio (play(name): click, coin, rep, thud, success, fail).
// Coins go ONLY through arcade/js/economy.js (loadCoins / addCoins).
// This game's own best/stats live ONLY under localStorage key
// 'ge_gym_challenge'. It never reads/writes the shared coins key directly.
//
// How it plays: each round is timed (30 s, or 20 s on HIIT rounds). One
// exercise is shown at a time with an animated 2D figure demonstrating it.
// A marker sweeps across a timing bar; press Space or tap REP while the
// marker is in the green (perfect) or teal (good) zone. Perfect = +2,
// good = +1, outside = miss (combo resets). 3 misses in a row ends the
// round early ("gassed out"). Every 3rd round is a HIIT round: 20 s,
// double points, faster sweep, narrower zones.

import { loadCoins, addCoins } from './economy.js';

const SAVE_KEY = 'ge_gym_challenge';

const EXERCISES = [
  { id: 'jumping-jacks', name: 'Jumping Jacks', short: 'Jumping Jacks' },
  { id: 'push-ups', name: 'Push-ups', short: 'Push-ups' },
  { id: 'squats', name: 'Squats', short: 'Squats' },
  { id: 'burpees', name: 'Burpees', short: 'Burpees' },
  { id: 'mountain-climbers', name: 'Mountain Climbers', short: 'Mountain Climbers' },
];

const ROUND_SECONDS = 30;
const HIIT_SECONDS = 20;
const REST_SECONDS = 5;
const COINS_PER_ROUND = 5;

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const v = JSON.parse(raw);
    return v === null || v === undefined ? fallback : v;
  } catch (e) {
    return fallback;
  }
}

function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage blocked: game continues in memory */ }
}

function todayStr(d) {
  const dt = d || new Date();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return dt.getFullYear() + '-' + m + '-' + day;
}

function yesterdayStr() {
  const dt = new Date();
  dt.setDate(dt.getDate() - 1);
  return todayStr(dt);
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export class WorkoutChallengeGame {
  constructor(canvas, hooks) {
    this.canvas = canvas;
    this.hooks = Object.assign({
      audio: null,
      onCoins: function () {},
      onToast: function () {},
      onPrompt: function () {},
      onExercise: function () {},
      onAchievement: function () {},
    }, hooks || {});

    this.quality = 'high';
    this._dprCap = 1.5;
    this.running = false;
    this._paused = false;
    this._rafId = 0;
    this._lastT = 0;
    this._clock = 0; // ms, last tick timestamp (testable clock)

    // Save data (key ge_gym_challenge only).
    this.bestTotal = 0;
    this.bestRound = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.lastPlayed = '';
    this.totalRounds = 0;
    this.totalReps = 0;
    this._achieved = new Set();
    this._hintsSeen = {};

    // Session / round state.
    // phase: 'idle' | 'playing' | 'rest'
    this.phase = 'idle';
    this.round = 0;
    this.exercise = EXERCISES[0];
    this.score = 0;       // points this round
    this.totalScore = 0;  // points this session
    this.combo = 0;
    this.bestCombo = 0;
    this.reps = 0;
    this.perfectCount = 0;
    this.goodCount = 0;
    this.missCount = 0;
    this._missStreak = 0;
    this._roundEndsAt = 0;
    this._restEndsAt = 0;
    this._restReason = ''; // 'complete' | 'gassed'
    this._nextRound = 1;
    this._roundCoins = 0;
    this._lastRoundScore = 0;
    this._pausedAt = 0;

    // Practice mode (no timer, no gas-out, no coins) + difficulty.
    this.practice = false;
    this.difficulty = 'normal';
    this._exerciseOrder = null; // shuffled per session

    // Timing-bar sweep. _marker is 0..1; _sweepPhase advances and is
    // folded into a ping-pong triangle wave each frame.
    this._marker = 0.5;
    this._sweepPhase = 0;
    this._sweepDir = 1;

    // Figure animation + rep flash.
    this._figPhase = 0;
    this._repFlash = 0; // 1 just after a rep, decays to 0
    this._repFlashKind = ''; // 'perfect' | 'good' | 'miss'

    this._popups = []; // {x, y, text, color, life}
    this._celebrateUntil = 0; // ms clock until combo celebration ends

    this._keysDown = new Set();
    this._hint = ''; // current contextual hint text ('' = none)

    // FPS stats.
    this._frameTimes = [];
    this._frameTimeSum = 0; // running sum — no per-frame reduce()
    this._lastFrameMs = 16.7;
    this._drawCalls = 0;

    // DOM.
    this.ctx = null;
    this._w = 800;
    this._h = 450;
    this._els = {};
    this._bound = []; // {el, ev, fn} for dispose()
    this._hudLast = 0;
    this._hudCache = {};

    this._tick = this._tick.bind(this);
    this._onResize = this._onResize.bind(this);
  }

  // ---------- save / streak ----------

  _loadSave() {
    const s = loadJSON(SAVE_KEY, null);
    if (s && typeof s === 'object') {
      if (typeof s.bestTotal === 'number') this.bestTotal = s.bestTotal;
      if (typeof s.bestRound === 'number') this.bestRound = s.bestRound;
      if (typeof s.streak === 'number') this.streak = s.streak;
      if (typeof s.bestStreak === 'number') this.bestStreak = s.bestStreak;
      if (typeof s.lastPlayed === 'string') this.lastPlayed = s.lastPlayed;
      if (typeof s.totalRounds === 'number') this.totalRounds = s.totalRounds;
      if (typeof s.totalReps === 'number') this.totalReps = s.totalReps;
      if (Array.isArray(s.achievements)) this._achieved = new Set(s.achievements);
      if (s.hintsSeen && typeof s.hintsSeen === 'object') this._hintsSeen = s.hintsSeen;
      if (typeof s.practice === 'boolean') this.practice = s.practice;
      if (s.difficulty === 'easy' || s.difficulty === 'normal' || s.difficulty === 'hard') this.difficulty = s.difficulty;
    }
  }

  _save() {
    saveJSON(SAVE_KEY, {
      bestTotal: this.bestTotal,
      bestRound: this.bestRound,
      streak: this.streak,
      bestStreak: this.bestStreak,
      lastPlayed: this.lastPlayed,
      totalRounds: this.totalRounds,
      totalReps: this.totalReps,
      achievements: Array.from(this._achieved),
      hintsSeen: this._hintsSeen,
      practice: this.practice,
      difficulty: this.difficulty,
    });
  }

  _updateStreak() {
    const today = todayStr();
    if (this.lastPlayed === today) return; // already counted today
    if (this.lastPlayed === yesterdayStr()) this.streak += 1;
    else this.streak = 1;
    if (this.streak > this.bestStreak) this.bestStreak = this.streak;
    this.lastPlayed = today;
    this._save();
  }

  // ---------- difficulty ----------

  _isHiit(round) { return round % 3 === 0; }

  _roundSeconds(round) { return this._isHiit(round) ? HIIT_SECONDS : ROUND_SECONDS; }

  _multiplier(round) { return this._isHiit(round) ? 2 : 1; }

  // Practice + difficulty (persisted in the save).
  _difficultyFactor() {
    return this.difficulty === 'easy' ? 0.8 : this.difficulty === 'hard' ? 1.2 : 1;
  }

  _gasOutLimit() {
    return this.difficulty === 'easy' ? 4 : this.difficulty === 'hard' ? 2 : 3;
  }

  // Traversals of the bar per second (ping-pong). Round 1 slow, faster later.
  _sweepSpeed(round) {
    let s = 0.55 + (round - 1) * 0.07;
    if (this._isHiit(round)) s *= 1.45;
    s *= this._difficultyFactor();
    return Math.min(s, 1.4);
  }

  _perfectHalf(round) {
    let h = Math.max(0.04, 0.08 - (round - 1) * 0.006);
    if (this._isHiit(round)) h *= 0.8;
    h *= this.difficulty === 'easy' ? 1.25 : this.difficulty === 'hard' ? 0.85 : 1;
    return h;
  }

  _goodHalf(round) {
    let h = Math.max(0.11, 0.18 - (round - 1) * 0.005);
    if (this._isHiit(round)) h *= 0.85;
    h *= this.difficulty === 'easy' ? 1.2 : this.difficulty === 'hard' ? 0.9 : 1;
    return h;
  }

  _exerciseForRound(round) {
    if (!this._exerciseOrder) this._exerciseOrder = EXERCISES.slice();
    return this._exerciseOrder[(round - 1) % this._exerciseOrder.length];
  }

  // ---------- init / DOM binding ----------

  async init() {
    this._loadSave();
    this._updateStreak();
    if (!this.canvas) throw new Error('Workout Challenge canvas not found.');
    this.ctx = this.canvas.getContext('2d');
    if (!this.ctx) throw new Error('Canvas 2D is not available in this browser.');
    this._bindPanel();
    this._resize();
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', this._onResize);
    }
    this._updateHud(true);
    this._showOverlay(true);
    return this;
  }

  _el(id) {
    if (typeof document === 'undefined' || !document.getElementById) return null;
    return document.getElementById(id);
  }

  _on(el, ev, fn) {
    if (!el || typeof el.addEventListener !== 'function') return;
    el.addEventListener(ev, fn);
    this._bound.push({ el: el, ev: ev, fn: fn });
  }

  _bindPanel() {
    const ids = [
      'btn-play-workout-challenge', 'wc-btn-rep', 'wc-btn-start-round',
      'wc-btn-pause', 'wc-btn-practice', 'wc-difficulty',
      'wc-score', 'wc-combo', 'wc-timer', 'wc-reps',
      'wc-round', 'wc-streak', 'wc-status', 'wc-hint', 'wc-exercise',
      'wc-overlay', 'wc-best-line',
    ];
    for (const id of ids) this._els[id] = this._el(id);

    // Play: start the RAF loop (if needed) and begin round 1.
    this._on(this._els['btn-play-workout-challenge'], 'click', () => {
      this._sfx('click');
      this._ensureAudio();
      this.startSession();
    });
    // REP: the big tap target. Click only (not pointerdown) so one tap
    // is exactly one rep — touch produces a single click.
    this._on(this._els['wc-btn-rep'], 'click', () => { this.doRep(); });
    // Start Round: skip the rest early, or retry after gassing out.
    this._on(this._els['wc-btn-start-round'], 'click', () => {
      this._sfx('click');
      this.startNextRound();
    });
    // Pause / resume toggle (shell Esc does the same via pause()/resume()).
    this._on(this._els['wc-btn-pause'], 'click', () => {
      if (this._paused) this.resume();
      else this.pause();
    });
    // Practice mode: no timer, no gas-out, no coins. Difficulty: sweep
    // speed, zone widths and the gas-out limit.
    this._on(this._els['wc-btn-practice'], 'click', () => {
      this.practice = !this.practice;
      this._save();
      // Toggling mid-round: practice on clears the timer; off restarts it.
      if (this.phase === 'playing') {
        this._roundEndsAt = this.practice
          ? Infinity
          : this._now() + this._roundSeconds(this.round) * 1000;
      }
      this._refreshPracticeUI();
      this._updateHud(true);
    });
    const diff = this._els['wc-difficulty'];
    if (diff) {
      diff.value = this.difficulty;
      this._on(diff, 'change', () => {
        if (diff.value === 'easy' || diff.value === 'normal' || diff.value === 'hard') {
          this.difficulty = diff.value;
          this._save();
          this._updateHud(true);
        }
      });
    }
    this._refreshPracticeUI();
    // Tapping the canvas itself is also a rep (thumb play on mobile).
    this._on(this.canvas, 'pointerdown', () => { this.doRep(); });
    this._updateStartButton();
  }

  _refreshPracticeUI() {
    const b = this._els['wc-btn-practice'];
    if (!b) return;
    b.setAttribute('aria-pressed', String(this.practice));
    b.textContent = this.practice ? 'Practice mode: ON' : 'Practice mode';
  }

  _ensureAudio() {
    const a = this.hooks.audio;
    if (a && typeof a.ensure === 'function') {
      try { a.ensure(); } catch (e) { /* ignore */ }
    }
  }

  _showOverlay(show) {
    const ov = this._els['wc-overlay'];
    if (!ov || !ov.classList) return;
    if (show) ov.classList.remove('overlay-hidden');
    else ov.classList.add('overlay-hidden');
  }

  _updateStartButton() {
    const b = this._els['wc-btn-start-round'];
    if (!b) return;
    if (this.phase === 'rest') {
      b.disabled = false;
      b.textContent = this._restReason === 'gassed'
        ? 'Retry Round ' + this._nextRound
        : 'Start Round ' + this._nextRound + ' Now';
    } else {
      b.disabled = true;
      b.textContent = 'Start Round';
    }
    const p = this._els['wc-btn-pause'];
    if (p) p.textContent = this._paused ? 'Resume' : 'Pause';
  }

  // ---------- lifecycle (shell contract) ----------

  start() {
    if (this.running || !this.ctx) return;
    this.running = true;
    this._paused = false;
    this._lastT = this._now();
    this._clock = this._lastT;
    this._rafId = requestAnimationFrame(this._tick);
  }

  pause() {
    if (!this.running || this._paused) return;
    this._paused = true;
    this._pausedAt = this._now();
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = 0;
    this._updateStartButton();
    this._updateHud(true);
  }

  resume() {
    if (!this.running || !this._paused) return;
    const pausedMs = this._now() - (this._pausedAt || this._now());
    if (pausedMs > 0) {
      if (this._roundEndsAt) this._roundEndsAt += pausedMs;
      if (this._restEndsAt) this._restEndsAt += pausedMs;
    }
    this._paused = false;
    this._lastT = this._now();
    this._clock = this._lastT;
    this._rafId = requestAnimationFrame(this._tick);
    this._updateStartButton();
    this._updateHud(true);
  }

  stop() {
    this.running = false;
    this._paused = false;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = 0;
    if (typeof window !== 'undefined' && window.removeEventListener) {
      window.removeEventListener('resize', this._onResize);
    }
  }

  dispose() {
    this.stop();
    for (const b of this._bound) {
      try {
        if (b.el && typeof b.el.removeEventListener === 'function') {
          b.el.removeEventListener(b.ev, b.fn);
        }
      } catch (e) { /* ignore */ }
    }
    this._bound = [];
    this.ctx = null;
  }

  setQuality(q) {
    const next = q === 'low' || q === 'medium' ? q : 'high';
    this.quality = next;
    this._dprCap = next === 'low' ? 1 : next === 'medium' ? 1.25 : 1.5;
    this._resize();
  }

  getState() {
    return {
      level: Math.max(1, this.round),
      round: this.round,
      score: this.totalScore,
      phase: this.phase,
    };
  }

  getStats() {
    const times = this._frameTimes;
    const avg = times.length ? this._frameTimeSum / times.length : 16.7;
    const worst = times.length ? Math.max.apply(null, times) : 16.7;
    return {
      fps: Math.round(1000 / Math.max(avg, 0.01)),
      fpsMin: Math.round(1000 / Math.max(worst, 0.01)),
      frameMs: Math.round(this._lastFrameMs * 10) / 10,
      calls: this._drawCalls,
      triangles: 0,
    };
  }

  // Shell forwards gameplay keys (NOT Esc/F — the shell owns those).
  onKeyDown(code) {
    if (!code) return;
    if (this._keysDown.has(code)) return; // held key / repeat: exactly one rep per press
    this._keysDown.add(code);
    if (code === 'Space' || code === 'Enter') {
      if (this.phase === 'playing') this.doRep();
      else if (this.phase === 'rest') this.startNextRound();
      else if (this.phase === 'idle') this.startSession();
    }
  }

  onKeyUp(code) {
    if (code) this._keysDown.delete(code);
  }

  // No joystick in this game; the shell may still call it — accept and ignore.
  setMoveVector(_x, _y) { /* not used: timing game, no movement */ }

  // ---------- session / rounds ----------

  startSession() {
    this.totalScore = 0;
    this.bestCombo = 0;
    // Fresh exercise order each session, so rounds do not repeat the
    // same fixed rotation.
    const order = EXERCISES.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }
    this._exerciseOrder = order;
    this._showOverlay(false);
    this._startRound(1);
    this.start(); // starts the RAF loop if not already running
    this._updateHud(true);
  }

  _startRound(round) {
    const now = this._now();
    this._clock = now;
    this.round = round;
    this.exercise = this._exerciseForRound(round);
    this.score = 0;
    this.combo = 0;
    this.reps = 0;
    this.perfectCount = 0;
    this.goodCount = 0;
    this.missCount = 0;
    this._missStreak = 0;
    this._marker = 0.5;
    this._sweepPhase = 0;
    this._sweepDir = 1;
    this._repFlash = 0;
    this.phase = 'playing';
    // Practice mode has no round timer (Infinity never ends the round).
    this._roundEndsAt = this.practice ? Infinity : now + this._roundSeconds(round) * 1000;
    this._restEndsAt = 0;
    this._roundCoins = 0;
    const hiit = this._isHiit(round);
    this.hooks.onExercise({ equipment: this.exercise.id, reps: 0, total: 0 });
    this.hooks.onToast(
      (hiit ? 'HIIT Round ' + round + ' — ' : 'Round ' + round + ' — ') +
      this.exercise.name + (hiit ? ' (double points!)' : '')
    );
    this._sfx('click');
    this._refreshHint();
    this._updateStartButton();
    this._updateHud(true);
  }

  // Start the pending next round now (from rest, or the Start Round button).
  // No-op while a round is playing or before the first Play.
  startNextRound() {
    if (this.phase !== 'rest') return false;
    this._startRound(this._nextRound);
    this.start();
    return true;
  }

  _endRound(completed, reason) {
    if (this.phase !== 'playing') return;
    const now = this._clock || this._now();
    this._lastRoundScore = this.score;
    this.totalScore += this.score;
    this.totalRounds += 1;
    this._restReason = completed ? 'complete' : 'gassed';
    this._nextRound = completed ? this.round + 1 : this.round;

    let coins = 0;
    if (completed) {
      coins = Math.floor(this.score / 10) + COINS_PER_ROUND;
      this._roundCoins = coins;
      if (coins > 0) {
        const total = addCoins(coins);
        this.hooks.onCoins(total);
        this._addPopup('+ ' + coins + ' coins', '#fbbf24');
        this._sfx('coin');
      }
    }
    if (this.score > this.bestRound) this.bestRound = this.score;
    if (this.totalScore > this.bestTotal) this.bestTotal = this.totalScore;
    this._save();

    if (completed) {
      this._sfx('success');
      this.hooks.onToast(
        'Round ' + this.round + ' done: ' + this.score + ' pts' +
        (coins > 0 ? ' — +' + coins + ' coins' : '')
      );
      if (this._isHiit(this.round)) this._checkAchievement('hiit-survivor', 'HIIT survivor');
      if (this.score >= 50) this._checkAchievement('first-50-round', 'First 50-point round');
    } else {
      this._sfx('fail');
      this.hooks.onToast('Gassed out! ' + this._gasOutLimit() + ' misses in a row — retry the round.');
    }
    this.hooks.onExercise(null);
    this.phase = 'rest';
    this._restEndsAt = now + REST_SECONDS * 1000;
    this._updateStartButton();
    this._updateHud(true);
  }

  // ---------- reps / scoring ----------

  // The rep the player just attempted. Reads the current marker position.
  // Exactly one rep per call; callers (button, canvas tap, Space) each
  // produce one call, and onKeyDown dedupes held keys.
  doRep() {
    if (this.phase !== 'playing' || this._paused) return null;
    const now = this._clock || this._now();
    const perfectHalf = this._perfectHalf(this.round);
    const goodHalf = this._goodHalf(this.round);
    const d = Math.abs(this._marker - 0.5);
    const mult = this._multiplier(this.round);
    this.reps += 1;
    this.totalReps += 1;
    this._repFlash = 1;

    let kind;
    let gained = 0;
    if (d <= perfectHalf) {
      kind = 'perfect';
      gained = 2 * mult;
      this.perfectCount += 1;
      this.combo += 1;
      this._missStreak = 0;
    } else if (d <= goodHalf) {
      kind = 'good';
      gained = 1 * mult;
      this.goodCount += 1;
      this.combo += 1;
      this._missStreak = 0;
    } else {
      kind = 'miss';
      this.missCount += 1;
      this.combo = 0;
      this._missStreak += 1;
    }
    this._repFlashKind = kind;
    this.score += gained;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;

    // Combo bonus: every 10-combo = +5 points + celebration.
    let bonus = 0;
    if (kind !== 'miss' && this.combo > 0 && this.combo % 10 === 0) {
      bonus = 5;
      this.score += bonus;
      this._celebrateUntil = now + 1200;
      this._addPopup('COMBO x' + this.combo + '! +' + bonus, '#fbbf24');
      this.hooks.onToast('COMBO x' + this.combo + '! +' + bonus + ' bonus points');
      this._sfx('success');
    }
    if (kind === 'perfect') this._addPopup('PERFECT +' + gained, '#2dd4bf');
    else if (kind === 'good') this._addPopup('Good +' + gained, '#5eead4');
    else this._addPopup('Miss', '#ef4444');

    this._sfx('rep');
    this.hooks.onExercise({ equipment: this.exercise.id, reps: this.reps, total: 0 });
    if (this.combo >= 20) this._checkAchievement('combo-20', 'Combo x20');
    if (this.combo >= 10) this._checkAchievement('combo-10', 'Combo x10');
    this._refreshHint();
    this._updateHud(true);

    if (!this.practice && this._missStreak >= this._gasOutLimit()) {
      this._save();
      this._endRound(false, 'gassed');
      return { kind: kind, gained: gained, bonus: bonus, combo: 0, score: this.score };
    }
    this._save();
    return { kind: kind, gained: gained, bonus: bonus, combo: this.combo, score: this.score };
  }

  _checkAchievement(id, text) {
    if (this._achieved.has(id)) return;
    this._achieved.add(id);
    this._save();
    this.hooks.onAchievement(id, text);
  }

  _addPopup(text, color) {
    this._popups.push({ x: this._w / 2, y: this._h * 0.42, text: text, color: color, life: 1 });
    if (this._popups.length > 4) this._popups.shift();
  }

  // First-time contextual hints; each fades (and is remembered) after
  // the player has done what it describes.
  _refreshHint() {
    let hint = '';
    if (!this._hintsSeen.timing && this.phase === 'playing') {
      hint = 'Hit SPACE in the green zone!';
      if (this.perfectCount > 0) { this._hintsSeen.timing = true; this._save(); hint = ''; }
    }
    if (!hint && !this._hintsSeen.combo && this.phase === 'playing' && this.combo >= 3) {
      hint = 'Perfect reps build your combo — keep it going!';
      if (this.combo >= 5) { this._hintsSeen.combo = true; this._save(); hint = ''; }
    }
    this._hint = hint;
    const el = this._els['wc-hint'];
    if (el) el.textContent = hint;
  }

  // ---------- HUD (DOM, throttled — never per-frame writes) ----------

  _setText(id, value) {
    const el = this._els[id];
    if (!el) return;
    if (this._hudCache[id] !== value) {
      this._hudCache[id] = value;
      el.textContent = value;
    }
  }

  _updateHud(force) {
    const now = this._clock || this._now();
    if (!force && now - this._hudLast < 100) return;
    this._hudLast = now;
    const remaining = this.phase === 'playing'
      ? Math.max(0, Math.ceil((this._roundEndsAt - now) / 1000))
      : this.phase === 'rest'
        ? Math.max(0, Math.ceil((this._restEndsAt - now) / 1000))
        : 0;
    this._setText('wc-score', 'Score: ' + this.score + '  •  Total: ' + this.totalScore);
    this._setText('wc-combo', this.combo > 1 ? 'Combo x' + this.combo : 'Combo —');
    this._setText('wc-timer', this.phase === 'playing'
      ? (this.practice ? 'Practice' : (this._isHiit(this.round) ? 'HIIT ' : '') + remaining + 's')
      : this.phase === 'rest' ? 'Rest: ' + remaining + 's' : '—');
    this._setText('wc-reps', 'Reps: ' + this.reps +
      '  •  Perfect: ' + this.perfectCount + '  •  Good: ' + this.goodCount);
    this._setText('wc-round', 'Round ' + Math.max(1, this.round) +
      ' — ' + this.exercise.name + (this._isHiit(this.round) ? ' (HIIT)' : ''));
    this._setText('wc-streak', 'Day streak: ' + this.streak +
      (this.bestStreak > this.streak ? '  •  Best: ' + this.bestStreak : ''));
    this._setText('wc-exercise', this.exercise.name);
    this._setText('wc-best-line',
      'Best round: ' + this.bestRound + ' pts  •  Best total: ' + this.bestTotal +
      ' pts  •  Day streak: ' + this.streak);
    let status = '';
    if (this.phase === 'idle') status = 'Press Play — 30 seconds, hit the green zone!';
    else if (this.phase === 'playing') status = this.practice
      ? 'Practice mode — no timer, no coins'
      : this._isHiit(this.round)
        ? 'HIIT round — double points, faster bar!'
        : 'Round ' + this.round + ' — ' + this.exercise.name;
    else if (this.phase === 'rest') {
      const counts = '  •  Perfect: ' + this.perfectCount + '  •  Good: ' + this.goodCount + '  •  Miss: ' + this.missCount;
      status = this._restReason === 'gassed'
        ? 'Gassed out! Round score ' + this._lastRoundScore + counts + ' — retry round ' + this._nextRound + '.'
        : 'Round ' + this.round + ' score: ' + this._lastRoundScore + counts +
          '  •  +' + this._roundCoins + ' coins  •  Next: ' +
          this._exerciseForRound(this._nextRound).name;
    }
    this._setText('wc-status', status);
    this._updateStartButton();
  }

  // ---------- frame loop ----------

  _now() {
    if (typeof performance !== 'undefined' && performance.now) return performance.now();
    return Date.now();
  }

  _tick(t) {
    if (!this.running || this._paused) return;
    this._rafId = requestAnimationFrame(this._tick);
    const now = typeof t === 'number' ? t : this._now();
    const dtMs = clamp(now - (this._lastT || now), 0.1, 50);
    this._lastT = now;
    this._clock = now;
    const dt = dtMs / 1000;
    this._lastFrameMs = dtMs;
    this._frameTimes.push(dtMs);
    this._frameTimeSum += dtMs;
    while (this._frameTimes.length && this._frameTimeSum > 5000) {
      this._frameTimeSum -= this._frameTimes.shift();
    }

    // Sweep the marker (ping-pong triangle wave).
    if (this.phase === 'playing') {
      this._sweepPhase += this._sweepSpeed(this.round) * dt;
      const cyc = this._sweepPhase % 2;
      this._marker = cyc <= 1 ? cyc : 2 - cyc;
      this._figPhase += dt * (this._isHiit(this.round) ? 2.2 : 1.6);
      if (this._repFlash > 0) this._repFlash = Math.max(0, this._repFlash - dt * 2.5);
      // Round timer (practice mode has no timer — the round never ends).
      if (!this.practice && now >= this._roundEndsAt) {
        this._endRound(true, 'complete');
      }
    } else if (this.phase === 'rest') {
      this._figPhase += dt * 0.8;
      if (this._repFlash > 0) this._repFlash = Math.max(0, this._repFlash - dt * 2.5);
      if (now >= this._restEndsAt) this._startRound(this._nextRound);
    } else {
      this._figPhase += dt * 0.8; // idle demo figure keeps moving
    }

    for (const p of this._popups) p.life -= dt * 0.8;
    this._popups = this._popups.filter((p) => p.life > 0);

    this._updateHud(false);
    this._render(now);
  }

  // ---------- sizing ----------

  _onResize() { this._resize(); }

  _resize() {
    if (!this.canvas || !this.ctx) return;
    const parent = this.canvas.parentElement;
    const cssW = this.canvas.clientWidth || (parent && parent.clientWidth) || 800;
    const cssH = this.canvas.clientHeight || (parent && parent.clientHeight) || 450;
    const dpr = Math.min(
      (typeof window !== 'undefined' && window.devicePixelRatio) || 1,
      this._dprCap
    );
    this._w = cssW;
    this._h = cssH;
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---------- rendering (Canvas 2D paths only) ----------

  _render(now) {
    const g = this.ctx;
    if (!g) return;
    const w = this._w;
    const h = this._h;
    this._drawCalls = 0;

    // Background: navy gradient + subtle floor.
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a1628');
    bg.addColorStop(1, '#0f2240');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    this._drawCalls++;
    g.fillStyle = '#12294d';
    g.fillRect(0, h * 0.62, w, h * 0.38);
    this._drawCalls++;
    g.strokeStyle = '#1e3a5f';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, h * 0.62); g.lineTo(w, h * 0.62); g.stroke();
    this._drawCalls++;

    // Header info (round, exercise, score, combo, timer, reps, streak)
    // lives in the DOM HUD above the canvas — the canvas does not draw
    // it again, so nothing overlaps at 390px wide.

    // Countdown timer bar, just below the DOM HUD strip (y 46 clears it).
    const total = this._roundSeconds(Math.max(1, this.round)) * 1000;
    const remainMs = this.phase === 'playing'
      ? Math.max(0, this._roundEndsAt - now) : total;
    const frac = clamp(remainMs / total, 0, 1);
    g.fillStyle = '#1e3a5f';
    g.fillRect(16, 46, w - 32, 8);
    g.fillStyle = frac > 0.33 ? '#14b8a6' : '#ef4444';
    g.fillRect(16, 46, (w - 32) * frac, 8);
    this._drawCalls += 2;

    // Animated demonstrating figure, centre stage.
    this._drawFigure(g, w / 2, h * 0.42, Math.min(w, h) * 0.30, this._figPhase);

    // Rep flash word over the figure.
    if (this._repFlash > 0) {
      g.globalAlpha = this._repFlash;
      g.textAlign = 'center';
      g.font = '800 ' + Math.max(20, Math.round(w * 0.05)) + 'px system-ui, sans-serif';
      g.fillStyle = this._repFlashKind === 'perfect' ? '#2dd4bf'
        : this._repFlashKind === 'good' ? '#5eead4' : '#ef4444';
      g.fillText(
        this._repFlashKind === 'perfect' ? 'PERFECT!'
          : this._repFlashKind === 'good' ? 'Good!' : 'MISS',
        w / 2, h * 0.20
      );
      g.globalAlpha = 1;
      this._drawCalls++;
    }

    // Timing bar (only meaningful while playing; dimmed otherwise).
    const bar = this._barGeom();
    g.globalAlpha = this.phase === 'playing' ? 1 : 0.45;
    const goodHalf = this._goodHalf(Math.max(1, this.round));
    const perfectHalf = this._perfectHalf(Math.max(1, this.round));
    g.fillStyle = '#1e3a5f';
    g.fillRect(bar.x, bar.y, bar.w, bar.h);
    g.fillStyle = '#0d9488';
    g.fillRect(bar.x + (0.5 - goodHalf) * bar.w, bar.y, goodHalf * 2 * bar.w, bar.h);
    g.fillStyle = '#2dd4bf';
    g.fillRect(bar.x + (0.5 - perfectHalf) * bar.w, bar.y, perfectHalf * 2 * bar.w, bar.h);
    this._drawCalls += 3;
    // Marker.
    const mx = bar.x + this._marker * bar.w;
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#04211d';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(mx, bar.y - 8);
    g.lineTo(mx + 7, bar.y + bar.h / 2);
    g.lineTo(mx, bar.y + bar.h + 8);
    g.lineTo(mx - 7, bar.y + bar.h / 2);
    g.closePath();
    g.fill(); g.stroke();
    this._drawCalls += 2;
    g.globalAlpha = 1;
    // Zone labels.
    g.textAlign = 'center';
    g.font = '600 12px system-ui, sans-serif';
    g.fillStyle = '#94a3b8';
    g.fillText('Tap REP (or SPACE) when the marker is in the green zone', w / 2, bar.y + bar.h + 26);
    this._drawCalls++;

    // Coin popups.
    for (const p of this._popups) {
      g.globalAlpha = clamp(p.life, 0, 1);
      g.textAlign = 'center';
      g.font = '800 18px system-ui, sans-serif';
      g.fillStyle = p.color;
      g.fillText(p.text, p.x, p.y - (1 - p.life) * 40);
      this._drawCalls++;
    }
    g.globalAlpha = 1;

    // Rest / idle messages on canvas (DOM status line mirrors these).
    // Placed just below the figure, above the timing bar — clear of the
    // DOM status lines and controls at the bottom of the frame.
    if (this.phase === 'rest') {
      const remain = Math.max(0, Math.ceil((this._restEndsAt - now) / 1000));
      g.textAlign = 'center';
      g.fillStyle = '#e2e8f0';
      g.font = '800 ' + Math.max(18, Math.round(w * 0.04)) + 'px system-ui, sans-serif';
      g.fillText(
        this._restReason === 'gassed'
          ? 'Gassed out! Rest up…'
          : 'Round ' + this.round + ' done: ' + this._lastRoundScore + ' pts',
        w / 2, h * 0.58
      );
      g.font = '600 14px system-ui, sans-serif';
      g.fillStyle = '#94a3b8';
      g.fillText(
        'Next: ' + this._exerciseForRound(this._nextRound).name +
        '  •  Round ' + this._nextRound + ' in ' + remain + 's (or tap Start Round)',
        w / 2, h * 0.58 + 22
      );
      this._drawCalls += 2;
    } else if (this.phase === 'idle') {
      g.textAlign = 'center';
      g.fillStyle = '#94a3b8';
      g.font = '600 14px system-ui, sans-serif';
      g.fillText('Press Play, then hit SPACE / REP in the green zone.', w / 2, h * 0.58);
      this._drawCalls++;
    }
    // First-time hint: shown in the DOM (#wc-hint) only, so it never
    // overlaps canvas text.
  }

  _barGeom() {
    const w = this._w;
    const h = this._h;
    const margin = Math.max(16, w * 0.06);
    return { x: margin, y: h * 0.70, w: w - margin * 2, h: 18 };
  }

  // Simple animated stick figure, one pose cycle per exercise.
  // (cx, cy) = centre of the figure, s = overall size, t = phase (radians-ish).
  _drawFigure(g, cx, cy, s, t) {
    const flash = this._repFlash;
    const ex = this.exercise.id;
    const u = s / 100; // unit
    const bob = Math.sin(t * 2) * 2 * u;
    // Ground shadow.
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(cx, cy + 52 * u, 26 * u, 5 * u, 0, 0, Math.PI * 2);
    g.fill();
    this._drawCalls++;

    g.strokeStyle = '#5eead4';
    g.fillStyle = '#5eead4';
    g.lineWidth = Math.max(4, 6 * u);
    g.lineCap = 'round';
    g.lineJoin = 'round';

    const head = { x: cx, y: cy - 38 * u + bob };
    const hip = { x: cx, y: cy + 2 * u + bob * 0.5 };

    if (ex === 'push-ups') {
      // Horizontal body, bobbing up/down.
      const y = cy + 6 * u + Math.sin(t * 2) * 7 * u;
      const x0 = cx - 34 * u, x1 = cx + 34 * u;
      g.beginPath(); g.arc(x1, y - 6 * u, 9 * u, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(x1 - 6 * u, y - 2 * u); g.lineTo(x0 + 8 * u, y); g.stroke();
      g.beginPath(); g.moveTo(x0 + 8 * u, y); g.lineTo(x0, y + 16 * u); g.stroke();
      g.beginPath(); g.moveTo(x0 + 14 * u, y); g.lineTo(x0 + 4 * u, y + 18 * u); g.stroke();
      g.beginPath(); g.moveTo(x0, y + 16 * u); g.lineTo(x0 - 12 * u, y + 16 * u); g.stroke();
      this._drawCalls += 5;
      return;
    }

    // Head.
    g.beginPath(); g.arc(head.x, head.y, 10 * u, 0, Math.PI * 2); g.fill();
    this._drawCalls++;

    if (ex === 'jumping-jacks') {
      const spread = Math.abs(Math.sin(t * 2)); // 0..1
      const armY = head.y + 8 * u - spread * 22 * u;
      const armX = 26 * u * spread + 6 * u;
      const legX = 20 * u * spread + 4 * u;
      const legY = hip.y + 34 * u;
      g.beginPath(); g.moveTo(cx, head.y + 10 * u); g.lineTo(hip.x, hip.y); g.stroke();
      g.beginPath(); g.moveTo(cx, head.y + 14 * u); g.lineTo(cx - armX, armY); g.stroke();
      g.beginPath(); g.moveTo(cx, head.y + 14 * u); g.lineTo(cx + armX, armY); g.stroke();
      g.beginPath(); g.moveTo(hip.x, hip.y); g.lineTo(cx - legX, legY - spread * 8 * u); g.stroke();
      g.beginPath(); g.moveTo(hip.x, hip.y); g.lineTo(cx + legX, legY - spread * 8 * u); g.stroke();
      this._drawCalls += 5;
    } else if (ex === 'squats') {
      const dip = Math.abs(Math.sin(t * 2)) * 16 * u; // squat depth
      const hy = hip.y + dip;
      g.beginPath(); g.moveTo(cx, head.y + 10 * u); g.lineTo(cx, hy); g.stroke();
      g.beginPath(); g.moveTo(cx, head.y + 14 * u); g.lineTo(cx - 18 * u, head.y + 22 * u); g.stroke();
      g.beginPath(); g.moveTo(cx, head.y + 14 * u); g.lineTo(cx + 18 * u, head.y + 22 * u); g.stroke();
      g.beginPath(); g.moveTo(cx, hy); g.lineTo(cx - 14 * u, hy + 18 * u); g.lineTo(cx - 14 * u, hip.y + 36 * u); g.stroke();
      g.beginPath(); g.moveTo(cx, hy); g.lineTo(cx + 14 * u, hy + 18 * u); g.lineTo(cx + 14 * u, hip.y + 36 * u); g.stroke();
      this._drawCalls += 5;
    } else if (ex === 'burpees') {
      // Crouch -> jump cycle.
      const cyc = (Math.sin(t * 2) + 1) / 2; // 0 crouch, 1 jump
      const jump = cyc * 14 * u;
      const hy = hip.y - jump + (1 - cyc) * 10 * u;
      g.beginPath(); g.moveTo(cx, head.y + 10 * u - jump); g.lineTo(cx, hy); g.stroke();
      g.beginPath(); g.moveTo(cx, head.y + 14 * u - jump); g.lineTo(cx - 16 * u, head.y + 30 * u - jump); g.stroke();
      g.beginPath(); g.moveTo(cx, head.y + 14 * u - jump); g.lineTo(cx + 16 * u, head.y + 30 * u - jump); g.stroke();
      g.beginPath(); g.moveTo(cx, hy); g.lineTo(cx - 12 * u, hip.y + 36 * u); g.stroke();
      g.beginPath(); g.moveTo(cx, hy); g.lineTo(cx + 12 * u, hip.y + 36 * u); g.stroke();
      this._drawCalls += 5;
    } else { // mountain-climbers
      const alt = Math.sin(t * 4);
      const y = cy + 6 * u;
      const x0 = cx - 30 * u, x1 = cx + 30 * u;
      g.beginPath(); g.arc(x1, y - 6 * u, 9 * u, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(x1 - 6 * u, y - 2 * u); g.lineTo(x0 + 10 * u, y); g.stroke();
      g.beginPath(); g.moveTo(x0 + 10 * u, y); g.lineTo(x0, y + 14 * u); g.stroke();
      // Alternating knees driving forward.
      g.beginPath(); g.moveTo(x0 + 10 * u, y); g.lineTo(x0 + 22 * u + alt * 8 * u, y + 16 * u); g.stroke();
      g.beginPath(); g.moveTo(x0 + 10 * u, y); g.lineTo(x0 + 22 * u - alt * 8 * u, y + 16 * u); g.stroke();
      this._drawCalls += 5;
    }
    void flash;
  }

  _sfx(name) {
    const audio = this.hooks.audio;
    if (audio && typeof audio.play === 'function') {
      try { audio.play(name); } catch (e) { /* ignore */ }
    }
  }
}
