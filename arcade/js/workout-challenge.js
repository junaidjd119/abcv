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
// good = +1, outside = miss (combo resets). A narrow red BONUS ×2 zone
// (random side each round, never overlapping perfect) pays +4. HIIT
// rounds pay double. Combo 10 starts POWER mode: the next 5 scoring
// reps pay double (a miss ends it; it never stacks/refreshes mid-mode).
// 3 misses in a row ends the round early ("gassed out") — 4 on easy,
// 3 on normal, 2 on hard. Every 3rd round is a HIIT round: 20 s,
// double points, faster sweep, narrower zones. Every 10-combo = +5
// bonus points. A finished round pays coins: floor(round points / 10)
// + 5. Practice mode has no timer, no gas-out and no coins, and its
// marker speed is adjustable (0.5x–1.5x). The exercise order is
// reshuffled every round. Kit colours (Teal/Gold/Crimson) are bought
// with coins and colour the figure. A brand-new player's first scoring
// rep pays a one-time +5 coin bonus (old saves skip onboarding).
//
// Scoring is DELIBERATELY unchanged from PR #98: perfect +2 (not +3 —
// the +3 figure in the per-game brief is wrong; the code, the overlay
// copy and the how-to all say +2). Any correction to scoring would
// need a verified bug; none was found.
//
// Frame-rate fairness: the marker position is derived from the wall
// clock (absolute sweep phase), never integrated per frame, so it
// tracks real time at 5 fps exactly as at 120 fps. Pause/resume and
// mid-round speed/difficulty changes re-anchor the sweep so the
// marker never jumps.

import { loadCoins, addCoins } from './economy.js';

const SAVE_KEY = 'ge_gym_challenge';

// W1 bonus zone: width ~40% of the perfect zone, placed at a random side
// each round with a gap from the perfect zone (never overlapping it).
// The gap is deliberately 0.05 in marker units: it keeps the bonus zone
// clear of the good-zone probe points the PR #99 harness uses (0.60/0.62)
// while staying inside the bar at every difficulty/round.
const BONUS_WIDTH_FRACTION = 0.4; // of the perfect zone's width
const BONUS_GAP = 0.05; // marker units between the bonus and perfect zones
const BONUS_POINTS = 4; // double perfect (+2), before the HIIT multiplier
// W2 power mode: at combo 10 (then 20, 30, …) the next 5 scoring reps pay
// double. It never stacks or refreshes mid-mode; a miss ends it at once.
const POWER_TRIGGER_COMBO = 10;
const POWER_REPS = 5;
// X3 onboarding: one-time bonus for a brand-new player's first scoring rep.
const FIRST_REP_BONUS_COINS = 5;
// X5 kit unlockables: Teal is the default; Gold/Crimson are bought with
// shared wallet coins (prices are the spec's, not invented here).
const KITS = [
  { id: 'teal', label: 'Teal', color: '#14b8a6', price: 0 },
  { id: 'gold', label: 'Gold', color: '#f59e0b', price: 300 },
  { id: 'crimson', label: 'Crimson', color: '#dc2626', price: 500 },
];

const EXERCISES = [
  { id: 'jumping-jacks', name: 'Jumping Jacks', short: 'Jumping Jacks', color: '#5eead4' },
  { id: 'push-ups', name: 'Push-ups', short: 'Push-ups', color: '#fb923c' },
  { id: 'squats', name: 'Squats', short: 'Squats', color: '#4ade80' },
  { id: 'burpees', name: 'Burpees', short: 'Burpees', color: '#f472b6' },
  { id: 'mountain-climbers', name: 'Mountain Climbers', short: 'Mountain Climbers', color: '#60a5fa' },
];

const ROUND_SECONDS = 30;

// AAA redesign: athlete2d pose per exercise (DESIGN.md §3). The
// per-exercise colour becomes the athlete's shirt; the kit colour
// becomes its band.
const WC_POSE = {
  'jumping-jacks': 'jump',
  'push-ups': 'bench',
  squats: 'squat',
  burpees: 'climb',
  'mountain-climbers': 'run',
};

const HIIT_SECONDS = 20;
const REST_SECONDS = 5;
const COINS_PER_ROUND = 5;
const COMBO_BONUS_EVERY = 10;
const COMBO_BONUS_POINTS = 5;
// One physical tap / press is one rep. A second doRep() inside this
// window is dropped (defence in depth: the shell already dedupes held
// keys and owns Space on focused buttons; this also covers a fast
// double-fire from touch pointerdown + click).
const REP_DEBOUNCE_MS = 60;
const PRACTICE_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];

// Round patterns. Every 3rd round is HIIT (pattern 'hiit'); the other
// rounds cycle steady / sprint / precision / sprint over the non-HIIT
// count, so no two back-to-back rounds feel the same and the tighter
// precision rounds are always compensated with a slower bar.
const PATTERNS = ['steady', 'sprint', 'precision', 'sprint'];
const PATTERN_SPEED = { steady: 1, sprint: 1.15, precision: 0.85, hiit: 1 };
const PATTERN_PERFECT = { steady: 1, sprint: 1, precision: 0.85, hiit: 1 };
const PATTERN_GOOD = { steady: 1, sprint: 1.15, precision: 1, hiit: 1 };
const PATTERN_LABEL = {
  steady: 'Steady',
  sprint: 'Sprint — faster bar, wider good zone',
  precision: 'Precision — slower bar, tighter perfect zone',
  hiit: 'HIIT Blitz — double points!',
};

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

function dayOfYear(d) {
  const dt = d || new Date();
  const start = new Date(dt.getFullYear(), 0, 0);
  return Math.floor((dt - start) / 86400000);
}

// Daily challenge target: deterministic from the date, 80/100/120/140.
// Same target for every player on the same day; no server needed.
function dailyTargetFor(d) {
  return 80 + ((dayOfYear(d) % 4) * 20);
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
    // Daily challenge (added 2026-12-09; old saves load without it).
    this.todayDate = '';
    this.todayPoints = 0;
    this.dailyTarget = dailyTargetFor();

    // Round-2 redesign (§3): bonus zone, power mode, kits, onboarding.
    this.bonusCount = 0; // bonus-zone reps this round
    this._bonusCenter = 0.5; // marker position of the bonus zone centre
    this._bonusHalf = 0.032; // half-width of the bonus zone (marker units)
    this._bonusSide = 'right'; // 'left' | 'right' — re-rolled every round
    this._powerLeft = 0; // scoring reps left in POWER mode (0 = off)
    this.kit = 'teal'; // equipped kit colour id
    this.kitsOwned = ['teal'];
    this.onboarded = false; // fresh players only — old saves skip (see _loadSave)
    this._halfCueFired = false; // W3 halfway cue fired this round
    this._lastFinalSecond = 0; // W3 final-5s cue: last second already clicked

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
    this._roundHadPractice = false; // true if the round ever ran in practice mode

    // Practice mode (no timer, no gas-out, no coins) + difficulty.
    this.practice = false;
    this.practiceSpeed = 1; // marker speed multiplier, practice only
    this.difficulty = 'normal';
    this._exerciseOrder = null; // shuffled per round (W4)
    this._orderRound = 0; // round the current _exerciseOrder was rolled for
    this._lastRolledId = null; // exercise id of the last roll (no-repeat guard)

    // Timing-bar sweep. The marker is derived from the WALL CLOCK:
    // _sweepPhase = (now - _sweepT0) / 1000 * _sweepRate (traversals),
    // folded into a ping-pong triangle wave each frame. No per-frame
    // integration, so the marker is frame-rate independent. _sweepT0 is
    // re-anchored whenever the rate changes or the game resumes, which
    // preserves the current marker position exactly.
    this._marker = 0;
    this._sweepPhase = 0;
    this._sweepT0 = 0;
    this._sweepRate = 0;

    // Figure animation + rep flash.
    this._figPhase = 0;
    this._repFlash = 0; // 1 just after a rep, decays to 0
    this._repFlashKind = ''; // 'perfect' | 'good' | 'miss'
    this._lastRepAt = -1e9; // ms clock of the last accepted rep (debounce)

    this._popups = []; // {x, y, text, color, life}
    this._particles = []; // {x, y, vx, vy, life, color, size}
    this._rings = []; // {x, y, r, maxR, life, color}
    // Rebuild 2026-12-09: _celebrateUntil was written and never read
    // (dead), and the per-rep _save() is now a 200 ms trailing save —
    // see _saveSoon(). The save timer is flushed on pause/end.
    this._saveTimer = 0;
    this._finalCount = 0; // final-5 s countdown digit (0 = not counting)
    this._bgGrad = null; // cached background gradient (rebuilt on resize)
    this._bgGradH = 0;
    this._comboMeasure = null; // {label, right, labelW, rightW} — cached measureText
    this._lastScoreShown = 0; // score at the last HUD sync (for the pop)

    this._keysDown = new Set();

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
    this._hudEl = null; // .wc-hud strip (measured so canvas bars clear it)
    this._reserveCache = 158; // px reserved at the canvas bottom (measured)
    this._reserveAt = -1e9; // ms clock of the last reserve measurement
    this._reserveWH = ''; // w/h the cached reserve was measured at
    this._speedLabel = null; // practice-speed <label> (created dynamically)
    this._speedSelect = null;
    this._kitBtns = null; // {kitId: button} — game-built kit buttons (X5)
    this._kitRow = null; // container div for the kit buttons
    this._drawAthleteFn = null; // drawAthlete from athlete2d.js (worker C) — null until loaded in init(); _drawFigure falls back locally
    this._bound = []; // {el, ev, fn} for dispose()
    this._hudLast = 0;
    this._hudCache = {};

    this._tick = this._tick.bind(this);
    this._onResize = this._onResize.bind(this);
  }

  // ---------- save / streak / daily ----------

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
      // New fields (2026-12-09): old saves simply lack them and fall
      // back to defaults — an old save must load cleanly.
      if (typeof s.practiceSpeed === 'number' && PRACTICE_SPEEDS.indexOf(s.practiceSpeed) !== -1) {
        this.practiceSpeed = s.practiceSpeed;
      }
      if (typeof s.todayDate === 'string') this.todayDate = s.todayDate;
      if (typeof s.todayPoints === 'number') this.todayPoints = Math.max(0, s.todayPoints);
      // Round-2 fields (additive; old saves lack them and fall back).
      if (typeof s.kit === 'string' && KITS.some((k) => k.id === s.kit)) this.kit = s.kit;
      if (Array.isArray(s.kitsOwned)) {
        this.kitsOwned = s.kitsOwned.filter((id) => KITS.some((k) => k.id === id));
      }
      if (this.kitsOwned.indexOf('teal') === -1) this.kitsOwned.unshift('teal');
      if (this.kitsOwned.indexOf(this.kit) === -1) this.kit = 'teal';
      // X3 onboarding: a save that exists but has no 'onboarded' key is an
      // OLD save — skip onboarding for it. A brand-new player has no save
      // at all, so this block never runs and onboarded stays false.
      if (typeof s.onboarded === 'boolean') this.onboarded = s.onboarded;
      else this.onboarded = true;
    }
    // New day → today's progress resets (target is date-derived).
    this.dailyTarget = dailyTargetFor();
    if (this.todayDate !== todayStr()) {
      this.todayDate = todayStr();
      this.todayPoints = 0;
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
      practiceSpeed: this.practiceSpeed,
      todayDate: this.todayDate,
      todayPoints: this.todayPoints,
      kit: this.kit,
      kitsOwned: this.kitsOwned.slice(),
      onboarded: this.onboarded,
    });
  }

  // Daily rollover + broken-streak reset: safe to run at load. A new
  // day resets today's points/target even before the first round, and
  // if the last play day is older than yesterday the streak is already
  // broken (the player missed at least a day), so it resets to 1 at
  // load. The +1 for playing today is NOT given here — only
  // _awardStreakForPlay (on the first completed real round) increments
  // the streak. A brand-new save (lastPlayed unset) is left alone:
  // streak starts at 0. Note _loadSave already normalises todayDate
  // to today, so the rollover branch below only fires on a live
  // midnight crossing — the streak branch is the one that matters at
  // load, and it keys on lastPlayed, not todayDate.
  _resetDailyIfNeeded() {
    const today = todayStr();
    let changed = false;
    if (this.todayDate !== today) {
      this.todayDate = today;
      this.todayPoints = 0;
      this.dailyTarget = dailyTargetFor();
      changed = true;
    }
    if (this.lastPlayed && this.lastPlayed !== today && this.lastPlayed !== yesterdayStr() && this.streak !== 1) {
      this.streak = 1;
      changed = true;
    }
    if (changed) this._save();
  }

  // Rebuild 2026-12-09: the streak used to be awarded for OPENING the
  // tab (this ran from init()). Now it is only awarded by
  // _awardStreakForPlay(), called on the first completed real round of
  // the day — a streak means "played", not "opened the tab".
  _updateStreak() {
    this._resetDailyIfNeeded();
    const today = todayStr();
    if (this.lastPlayed === today) return; // already counted today
    if (this.lastPlayed === yesterdayStr()) this.streak += 1;
    else this.streak = 1;
    if (this.streak > this.bestStreak) this.bestStreak = this.streak;
    this.lastPlayed = today;
    this._save();
  }

  // ---------- difficulty / patterns ----------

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

  // Round pattern: 'hiit' on every 3rd round, otherwise steady /
  // sprint / precision / sprint over the non-HIIT count.
  _pattern(round) {
    if (this._isHiit(round)) return 'hiit';
    const nonHiit = round - Math.floor(round / 3);
    return PATTERNS[(nonHiit - 1) % PATTERNS.length];
  }

  _patternLabel(round) { return PATTERN_LABEL[this._pattern(round)]; }

  // Traversals of the bar per second (ping-pong). Round 1 slow, faster later.
  _sweepSpeed(round) {
    let s = 0.55 + (round - 1) * 0.07;
    if (this._isHiit(round)) s *= 1.45;
    s *= this._difficultyFactor();
    return Math.min(s, 1.4);
  }

  // Effective sweep rate: base speed x pattern factor x practice speed
  // (practice speed applies ONLY in practice mode).
  _computeSweepRate(round) {
    let r = this._sweepSpeed(round) * PATTERN_SPEED[this._pattern(round)];
    if (this.practice) r *= this.practiceSpeed;
    return Math.min(r, 1.6);
  }

  _perfectHalf(round) {
    let h = Math.max(0.04, 0.08 - (round - 1) * 0.006);
    if (this._isHiit(round)) h *= 0.8;
    h *= this.difficulty === 'easy' ? 1.25 : this.difficulty === 'hard' ? 0.85 : 1;
    h *= PATTERN_PERFECT[this._pattern(round)];
    return h;
  }

  _goodHalf(round) {
    let h = Math.max(0.11, 0.18 - (round - 1) * 0.005);
    if (this._isHiit(round)) h *= 0.85;
    h *= this.difficulty === 'easy' ? 1.2 : this.difficulty === 'hard' ? 0.9 : 1;
    h *= PATTERN_GOOD[this._pattern(round)];
    return h;
  }

  // W1 bonus zone: half-width is 40% of the perfect zone's half-width,
  // so the zone itself is ~40% as wide as the perfect zone.
  // (Named _bonusHalfWidth — _bonusHalf is the stored half-width value.)
  // Rebuild 2026-12-09: floored at 0.02 marker units (~14 px at 390 px,
  // about one marker wide). Without the floor the zone collapsed to
  // ~8 px / a 17 ms window by round 10 on hard — below one 60 fps
  // frame, so aiming for red stopped being a skill and became luck.
  _bonusHalfWidth(round) {
    return Math.max(0.02, this._perfectHalf(round) * BONUS_WIDTH_FRACTION);
  }

  // Roll the bonus zone for a round: random side, a BONUS_GAP gap from
  // the perfect zone (never overlapping it), always inside the bar.
  // Rebuild 2026-12-09: the centre formula is UNCHANGED from the base
  // (ph + BONUS_GAP + bh) — an earlier draft clamped the centre so the
  // whole zone stays inside the good zone, but that moves the zone's
  // inner edge (round 1 normal: 0.630 → 0.616) and turns a "good"
  // position (0.12 from centre) into a bonus — a scoring-boundary
  // change, which this round does not make. The known wart stays: at
  // low rounds the zone's outer edge overhangs the good edge by ~0.014
  // (round 1 normal: outer 0.694 vs good 0.680), a red strip straddling
  // the teal edge. Cosmetic only — hitting the strip still pays the
  // bonus, since the strip itself is the target. The _bonusHalfWidth
  // floor above is the late-round fix; at round 10 the floored zone
  // still fits inside the good zone (outer 0.124 vs good 0.135).
  _rollBonusZone(round) {
    const ph = this._perfectHalf(round);
    const bh = this._bonusHalfWidth(round);
    const side = Math.random() < 0.5 ? -1 : 1;
    this._bonusSide = side < 0 ? 'left' : 'right';
    this._bonusCenter = 0.5 + side * (ph + BONUS_GAP + bh);
    this._bonusHalf = bh;
  }

  _exerciseForRound(round) {
    if (!this._exerciseOrder || this._orderRound !== round) {
      // W4: reshuffled at the start of EVERY round (not every 5-round
      // cycle), so no two rounds share an exercise order. Called for a
      // round the HUD is previewing during rest too — same round number
      // reuses the rolled order, a new round number re-rolls it.
      // Round-2 guard: the rolled pick must differ from the previous
      // roll's pick (tracked in _lastRolledId, which in real play is the
      // previous round's exercise — the preview roll and the round start
      // share it). Guarding on the last ROLL rather than this.exercise
      // keeps the guarantee when _exerciseForRound is called directly
      // (harness / preview) without a round starting in between.
      // Bounded re-rolls; no previous roll yet means unconstrained.
      const prevId = this._lastRolledId || null;
      let order = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        const cand = EXERCISES.slice();
        for (let i = cand.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = cand[i]; cand[i] = cand[j]; cand[j] = tmp;
        }
        order = cand;
        if (!prevId || order[(round - 1) % order.length].id !== prevId) break;
      }
      this._exerciseOrder = order;
      this._lastRolledId = order[(round - 1) % order.length].id;
      this._orderRound = round;
    }
    return this._exerciseOrder[(round - 1) % this._exerciseOrder.length];
  }

  // Re-anchor the absolute sweep so the marker stays exactly where it
  // is when the rate changes (difficulty / practice-speed change) or
  // the game resumes from pause.
  _reanchorSweep(now) {
    if (!this._sweepRate || this._sweepRate <= 0) return;
    this._sweepT0 = now - (this._sweepPhase / this._sweepRate) * 1000;
  }

  // ---------- init / DOM binding ----------

  async init() {
    this._loadSave();
    this._resetDailyIfNeeded();
    if (!this.canvas) throw new Error('Workout Challenge canvas not found.');
    this.ctx = this.canvas.getContext('2d');
    if (!this.ctx) throw new Error('Canvas 2D is not available in this browser.');
    this._bindPanel();
    // AAA redesign: layered 2D athlete (worker C, arcade/js/athlete2d.js).
    // Loaded lazily so the game still boots if the module is not there
    // yet — _drawFigure falls back to a local layered athlete. The
    // relative specifier resolves against this module's versioned URL;
    // worker S should add './arcade/js/athlete2d.js' to the import map
    // (?v=12) so the shared module is versioned like the rest.
    try {
      const m = await import('./athlete2d.js');
      if (m && typeof m.drawAthlete === 'function') this._drawAthleteFn = m.drawAthlete;
    } catch (e) { /* athlete2d not landed yet — local fallback draws */ }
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

  // Practice-speed control: the HTML has no element for it (HTML is
  // owned by the shell and must not be edited), so it is built here
  // and appended to the existing .wc-mode-row. It reuses the row's
  // existing label/select styling; css-snippet.css only adds the
  // small-screen rule. Hidden unless practice mode is on.
  _buildSpeedControl() {
    if (this._speedLabel) return;
    if (typeof document === 'undefined' || !document.createElement) return;
    // AAA redesign (P0, mirror of BB's stale-row cleanup): a previous
    // instance's label must never survive into this build — one
    // #wc-practice-speed, ever.
    try {
      const stale = document.getElementById && document.getElementById('wc-practice-speed');
      if (stale && stale.parentElement && stale.parentElement.parentElement) {
        stale.parentElement.parentElement.removeChild(stale.parentElement);
      }
    } catch (e) { /* ignore */ }
    const practiceBtn = this._els['wc-btn-practice'];
    const row = practiceBtn && practiceBtn.parentElement;
    if (!row || typeof row.appendChild !== 'function') return;
    const label = document.createElement('label');
    label.textContent = 'Practice speed ';
    const select = document.createElement('select');
    select.id = 'wc-practice-speed';
    select.setAttribute('aria-label', 'Practice marker speed');
    for (const v of PRACTICE_SPEEDS) {
      const opt = document.createElement('option');
      opt.value = String(v);
      opt.textContent = v + '×';
      select.appendChild(opt);
    }
    select.value = String(this.practiceSpeed);
    label.appendChild(select);
    row.appendChild(label);
    this._speedLabel = label;
    this._speedSelect = select;
    this._on(select, 'change', () => {
      const v = parseFloat(select.value);
      if (PRACTICE_SPEEDS.indexOf(v) !== -1) {
        this.practiceSpeed = v;
        this._save();
        // Live-apply: recompute the rate and re-anchor so the marker
        // does not jump when the speed changes mid-round.
        if (this.phase === 'playing' && this.practice) {
          this._sweepRate = this._computeSweepRate(this.round);
          this._reanchorSweep(this._clock || this._now());
        }
        this._updateHud(true);
      }
    });
  }

  // X5 kits: colour of the demonstrating figure (kit colour replaces
  // the per-exercise colour — the kit IS the figure's look).
  _kitColor() {
    for (const k of KITS) if (k.id === this.kit) return k.color;
    return KITS[0].color;
  }

  // Kit buttons: game-built (like BB's own buttons) and appended to the
  // existing .wc-mode-row under the canvas — no shell/HTML change.
  _buildKitButtons() {
    if (this._kitRow) return;
    if (typeof document === 'undefined' || !document.createElement) return;
    const practiceBtn = this._els['wc-btn-practice'];
    const row = practiceBtn && practiceBtn.parentElement;
    if (!row || typeof row.appendChild !== 'function') return;
    // AAA redesign (P0, mirror of BB's stale-row cleanup): drop a stale
    // kit row left by a previous instance before building a new one.
    try {
      const kids = row.children || [];
      for (let i = kids.length - 1; i >= 0; i--) {
        const k = kids[i];
        if (k && typeof k.className === 'string' && k.className.split(' ').indexOf('wc-kit-row') !== -1) {
          row.removeChild(k);
        }
      }
    } catch (e) { /* ignore */ }
    const div = document.createElement('div');
    div.className = 'wc-kit-row';
    this._kitBtns = {};
    for (const kit of KITS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = 'wc-kit-' + kit.id;
      b.className = 'wc-btn wc-kit-btn';
      const self = this;
      this._on(b, 'click', function () { self._onKitButton(kit.id); });
      div.appendChild(b);
      this._kitBtns[kit.id] = b;
    }
    row.appendChild(div);
    this._kitRow = div;
    this._refreshKitButtons();
  }

  _refreshKitButtons() {
    if (!this._kitBtns) return;
    for (const kit of KITS) {
      const b = this._kitBtns[kit.id];
      if (!b) continue;
      const owned = this.kitsOwned.indexOf(kit.id) !== -1;
      const equipped = this.kit === kit.id;
      b.textContent = 'Kit: ' + kit.label +
        (equipped ? ' ✓' : owned ? '' : ' — ' + kit.price + ' coins');
      if (typeof b.setAttribute === 'function') {
        b.setAttribute('aria-pressed', String(equipped));
      }
      // Rebuild 2026-12-09: the button shows the kit's colour as a
      // preview (border) — before, the button showed only a price, not
      // the colour being bought.
      try { b.style.borderColor = kit.color; } catch (e) { /* ignore */ }
    }
  }

  _onKitButton(id) {
    let kit = null;
    for (const k of KITS) if (k.id === id) kit = k;
    if (!kit) return;
    this._ensureAudio();
    this._sfx('click');
    if (this.kitsOwned.indexOf(id) === -1) {
      const coins = loadCoins();
      if (coins < kit.price) {
        // Unaffordable: the toast shows the price (spec X5).
        this.hooks.onToast(kit.label + ' kit costs ' + kit.price +
          ' coins — you have ' + coins + '.');
        return;
      }
      const total = addCoins(-kit.price);
      this.kitsOwned.push(id);
      this.kit = id;
      this._save();
      this.hooks.onCoins(total);
      this.hooks.onToast(kit.label + ' kit unlocked! −' + kit.price + ' coins.');
      this._sfx('success');
    } else if (this.kit !== id) {
      this.kit = id;
      this._save();
      this.hooks.onToast('Kit equipped: ' + kit.label + '.');
    } else {
      this.hooks.onToast('Kit already equipped: ' + kit.label + '.');
    }
    this._refreshKitButtons();
  }

  // X3 onboarding: pulse the REP button until the first scoring rep.
  _applyOnboardingPulse() {
    const b = this._els['wc-btn-rep'];
    if (!b || !b.classList) return;
    if (this.onboarded) b.classList.remove('pulse-hint');
    else b.classList.add('pulse-hint');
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
    // The HUD strip sits over the canvas; measure it so the canvas
    // timer bar is drawn below it instead of underneath it.
    try {
      const parent = this.canvas && this.canvas.parentElement;
      this._hudEl = parent && parent.querySelector
        ? parent.querySelector('.wc-hud') : null;
    } catch (e) { this._hudEl = null; }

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
      // A mode change mid-round RESTARTS the round fresh. This closes
      // the practice exploit: reps banked with no timer / no gas-out
      // used to survive a toggle-off and then pay coins when the round
      // completed. A practice round can now never pay coins or set a
      // best (see _endRound's _roundHadPractice guard).
      if (this.phase === 'playing') this._startRound(this.round);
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
          if (this.phase === 'playing') {
            this._sweepRate = this._computeSweepRate(this.round);
            this._reanchorSweep(this._clock || this._now());
          }
          this._updateHud(true);
        }
      });
    }
    this._buildSpeedControl();
    this._buildKitButtons();
    this._applyOnboardingPulse();
    this._refreshPracticeUI();
    // Tapping the canvas itself is also a rep (thumb play on mobile).
    // Rebuild 2026-12-09: ignore right-clicks (pointerdown has no
    // button check) and taps in the top HUD strip — the HUD is
    // pointer-events:none, so a tap aimed at the timer pill used to
    // fall through to the canvas and score a phantom rep.
    this._on(this.canvas, 'pointerdown', (e) => {
      if (e && e.button !== undefined && e.button !== 0) return;
      if (e && e.clientY !== undefined && this.canvas.getBoundingClientRect) {
        try {
          const rect = this.canvas.getBoundingClientRect();
          const hudH = (this._hudEl && this._hudEl.offsetHeight) || 40;
          if (e.clientY - rect.top < hudH + 8) return;
        } catch (err) { /* fall through to the rep */ }
      }
      this.doRep();
    });
    this._updateStartButton();
  }

  _refreshPracticeUI() {
    const b = this._els['wc-btn-practice'];
    if (!b) return;
    b.setAttribute('aria-pressed', String(this.practice));
    b.textContent = this.practice ? 'Practice mode: ON' : 'Practice mode';
    if (this._speedLabel) {
      // The select only makes sense while practising; hide it otherwise.
      this._speedLabel.hidden = !this.practice;
    }
    if (this._speedSelect) this._speedSelect.value = String(this.practiceSpeed);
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
    this._flushSave();
    this._updateStartButton();
    this._updateHud(true);
  }

  resume() {
    if (!this.running || !this._paused) return;
    const pausedMs = this._now() - (this._pausedAt || this._now());
    if (pausedMs > 0) {
      if (this._roundEndsAt) this._roundEndsAt += pausedMs;
      if (this._restEndsAt) this._restEndsAt += pausedMs;
      // The absolute sweep must shift by the same amount, or the
      // marker would jump forward by the paused duration.
      if (this._sweepT0) this._sweepT0 += pausedMs;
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
    // AAA redesign (P0, mirror of BB's dispose fix): dispose used to
    // remove the listeners but NEVER removed the DOM the game built —
    // the shell re-boots on every tab switch, so each WC visit stacked
    // another .wc-kit-row + a duplicate id="wc-practice-speed". Both
    // are removed here and the refs reset, so re-booting builds exactly
    // one of each.
    try {
      if (this._kitRow && this._kitRow.parentElement) this._kitRow.parentElement.removeChild(this._kitRow);
      if (this._speedLabel && this._speedLabel.parentElement) this._speedLabel.parentElement.removeChild(this._speedLabel);
    } catch (e) { /* ignore */ }
    this._kitRow = null;
    this._kitBtns = null;
    this._speedLabel = null;
    this._speedSelect = null;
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

  // The shell calls this on window blur so a key held across the blur
  // never stays stuck as "down" when the player comes back.
  clearKeys() {
    this._keysDown.clear();
  }

  // No joystick in this game; the shell may still call it — accept and ignore.
  setMoveVector(_x, _y) { /* not used: timing game, no movement */ }

  // ---------- session / rounds ----------

  startSession() {
    this.totalScore = 0;
    this.bestCombo = 0;
    // Fresh exercise order each session; W4 re-rolls it every round.
    this._exerciseOrder = null;
    this._orderRound = 0;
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
    this.bonusCount = 0;
    this._missStreak = 0;
    this._rollBonusZone(round); // W1: new random side every round
    this._powerLeft = 0; // W2: power never carries across rounds
    this._halfCueFired = false; // W3 cues reset for the new round
    this._lastFinalSecond = 0;
    // The marker starts at the LEFT EDGE (0), not dead centre: starting
    // at 0.5 used to hand the player a free perfect on the first tap.
    this._marker = 0;
    this._sweepPhase = 0;
    this._sweepRate = this._computeSweepRate(round);
    this._sweepT0 = now;
    this._repFlash = 0;
    this._particles = [];
    this._rings = [];
    this.phase = 'playing';
    this._roundHadPractice = this.practice;
    // Practice mode has no round timer (Infinity never ends the round).
    this._roundEndsAt = this.practice ? Infinity : now + this._roundSeconds(round) * 1000;
    this._restEndsAt = 0;
    this._roundCoins = 0;
    const hiit = this._isHiit(round);
    this.hooks.onExercise({ equipment: this.exercise.id, reps: 0, total: 0 });
    // Rebuild 2026-12-09: one toast per round start. This used to fire
    // two back-to-back (round/exercise/pattern, then 'Go!') and the shell
    // has a single toast element — the informative one lived ~0 ms and
    // the player only ever saw 'Go!'. One toast, one chirp.
    this.hooks.onToast(
      (hiit ? 'HIIT Round ' + round + ' — ' : 'Round ' + round + ' — ') +
      this.exercise.name + ' • ' + this._patternLabel(round) + ' — Go!'
    );
    this._sfx('success');
    this._refreshHint();
    this._updateStartButton();
    this._updateHud(true);
  }

  // Start the pending next round now (from rest, or the Start Round button).
  // No-op while a round is playing or before the first Play.
  // Rebuild 2026-12-09: refused while paused — before, pressing Start
  // Round during pause armed a 'playing' round whose RAF was cancelled,
  // so the player watched a round start and freeze until Resume.
  startNextRound() {
    if (this.phase !== 'rest' || this._paused) return false;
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

    // Daily challenge: every REAL round's points count towards today.
    // Rebuild 2026-12-09: practice rounds used to count too — practice
    // has no timer and no gas-out, so the daily target could be farmed
    // risk-free, contradicting the "practice pays nothing" promise the
    // game otherwise enforces twice. Only a round that never ran in
    // practice contributes.
    if (this.todayDate !== todayStr()) {
      this.todayDate = todayStr();
      this.todayPoints = 0;
      this.dailyTarget = dailyTargetFor();
    }
    if (completed && !this.practice && !this._roundHadPractice) {
      this.todayPoints += this.score;
    }

    let coins = 0;
    // Coins + bests ONLY for a real (never-practice) completed round.
    // A round that ever ran in practice mode pays nothing and sets no
    // best — this is the second half of the practice-exploit fix (the
    // first half is the restart-on-toggle in the practice handler).
    const countsForRewards = completed && !this.practice && !this._roundHadPractice;
    if (countsForRewards) {
      // Rebuild 2026-12-09: the day streak is awarded here — on the
      // first completed REAL round of the day — not for opening the tab.
      this._updateStreak();
      coins = Math.floor(this.score / 10) + COINS_PER_ROUND;
      this._roundCoins = coins;
      if (coins > 0) {
        const total = addCoins(coins);
        this.hooks.onCoins(total);
        this._addPopup('+ ' + coins + ' coins', '#fbbf24');
        this._sfx('coin');
      }
      if (this.score > this.bestRound) this.bestRound = this.score;
      if (this.totalScore > this.bestTotal) this.bestTotal = this.totalScore;
    } else {
      this._roundCoins = 0;
    }
    if (this.todayPoints >= this.dailyTarget) {
      this._checkAchievement('daily-goal', 'Daily goal smashed — ' + this.dailyTarget + ' pts!');
    }
    this._save();

    if (completed) {
      this._sfx('success');
      this._burst(this._w / 2, this._h * 0.42, 18, '#fbbf24');
      this.hooks.onToast(
        'Round ' + this.round + ' done: ' + this.score + ' pts' +
        (coins > 0 ? ' — +' + coins + ' coins' : '') +
        (this._roundHadPractice ? ' (practice — no coins)' : '')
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
  // produce one call, onKeyDown dedupes held keys, and a 60 ms debounce
  // drops any second call from a double-fired tap. Scoring (unchanged
  // from PR #98 except the round-2 bonus zone): perfect +2, good +1,
  // bonus zone +4, miss 0, HIIT doubles the points, every 10-combo +5,
  // POWER mode (from combo 10) doubles the next 5 scoring reps. A
  // finished round pays floor(score/10) + 5 coins.
  doRep() {
    if (this.phase !== 'playing' || this._paused) return null;
    const now = this._clock || this._now();
    if (now - this._lastRepAt < REP_DEBOUNCE_MS) {
      return { kind: 'debounced', gained: 0, bonus: 0, combo: this.combo, score: this.score };
    }
    this._lastRepAt = now;
    const perfectHalf = this._perfectHalf(this.round);
    const goodHalf = this._goodHalf(this.round);
    const d = Math.abs(this._marker - 0.5);
    const mult = this._multiplier(this.round);
    this.reps += 1;
    this.totalReps += 1;
    this._repFlash = 1;

    let kind;
    let gained = 0;
    // W1: the bonus zone is checked FIRST — it sits inside the good zone
    // (and never overlaps perfect), so without this it would score as good.
    if (Math.abs(this._marker - this._bonusCenter) <= this._bonusHalf) {
      kind = 'bonus';
      gained = BONUS_POINTS * mult;
      this.bonusCount += 1;
      this.combo += 1;
      this._missStreak = 0;
    } else if (d <= perfectHalf) {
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
      // Rebuild 2026-12-09: losing a big combo now says so — before,
      // the combo pill just flipped to 'Combo —' and a x9 loss read
      // the same as a x1 loss.
      if (this.combo >= 5) this._addPopup('Combo x' + this.combo + ' lost', '#ef4444');
      this.combo = 0;
      this._missStreak += 1;
      // W2: a miss ends POWER mode immediately.
      if (this._powerLeft > 0) {
        this._powerLeft = 0;
        this.hooks.onToast('Power mode ended — miss!');
      }
    }
    this._repFlashKind = kind;
    // W2: POWER mode doubles this scoring rep (perfect 2→4, good 1→2,
    // bonus 4→8; HIIT doubles again on top: perfect 4→8, bonus 4→16).
    // The rep that TRIGGERS power (combo 10) is not itself doubled —
    // power pays on the NEXT 5 scoring reps.
    let powerDoubled = false;
    if (kind !== 'miss' && this._powerLeft > 0) {
      gained *= 2;
      this._powerLeft -= 1;
      powerDoubled = true;
    }
    this.score += gained;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;

    // C1 juice (enhancement round): pop the combo pill when the combo
    // grows — a scale-pop adapted from the Phaser 3 scale+yoyo tween
    // pattern (see games.css). Scoring reps only; a miss resets the
    // combo and never pops. Class toggle only, no per-frame work.
    if (kind !== 'miss') this._popCombo();

    // Hit feedback at the marker: an expanding ring + particles.
    // Rebuild 2026-12-09: a bonus rep used to draw a RED ring — the
    // same red as a miss ring — so the first 100 ms of a bonus read as
    // a miss. Bonus now gets gold, matching its burst/coin language.
    const bar = this._barGeom();
    const mx = bar.x + this._marker * bar.w;
    const my = bar.y + bar.h / 2;
    this._rings.push({
      x: mx, y: my, r: 8, maxR: 42, life: 1,
      color: kind === 'perfect' ? '#2dd4bf' : kind === 'good' ? '#5eead4' : kind === 'bonus' ? '#fbbf24' : '#ef4444',
    });
    if (kind === 'perfect') this._burst(mx, my, 6, '#2dd4bf');
    // AAA redesign: the bonus burst is GOLD, not red — a +4 bonus must
    // never read as a miss. (The bonus ZONE on the bar stays red; it is
    // a distinct zone marker, not feedback.)
    if (kind === 'bonus') this._burst(mx, my, 10, '#fbbf24');

    // Combo bonus: every 10-combo = +5 points + celebration.
    let bonus = 0;
    if (kind !== 'miss' && this.combo > 0 && this.combo % COMBO_BONUS_EVERY === 0) {
      bonus = COMBO_BONUS_POINTS;
      this.score += bonus;
      this._addPopup('COMBO x' + this.combo + '! +' + bonus, '#fbbf24');
      this._burst(mx, my, 16, '#fbbf24');
      this.hooks.onToast('COMBO x' + this.combo + '! +' + bonus + ' bonus points');
      this._sfx('success');
    }
    // W2 trigger: combo hits a multiple of 10 with no miss since, and no
    // power mode running — the NEXT 5 scoring reps pay double. The
    // _powerLeft === 0 guard is what stops stacking/refreshing mid-mode.
    // Combined math: the trigger rep pays base + 5 (combo bonus, never
    // doubled); power reps pay base × 2 (HIIT: base × 2 × 2); the +5
    // combo bonus can never land on a power rep (power reps are combos
    // 11–15, 21–25, … — never a multiple of 10), so the two never overlap.
    if (kind !== 'miss' && this.combo > 0 && this.combo % POWER_TRIGGER_COMBO === 0 && this._powerLeft === 0) {
      this._powerLeft = POWER_REPS;
      this._addPopup('POWER ×2 — next 5 reps double!', '#fbbf24');
      this.hooks.onToast('POWER ×2 — next 5 reps pay double!');
      this._sfx('success');
    }
    // AAA redesign: the bonus popup is GOLD (#fbbf24), not red — a +4
    // bonus must never read as a miss. Miss popups stay red.
    if (kind === 'bonus') this._addPopup('BONUS ×2 +' + gained, '#fbbf24');
    else if (kind === 'perfect') this._addPopup('PERFECT +' + gained, '#2dd4bf');
    else if (kind === 'good') this._addPopup('Good +' + gained, '#5eead4');
    else this._addPopup('Miss', '#ef4444');

    // Rebuild 2026-12-09: a miss gets its own sound. doRep used to end
    // with an unconditional 'rep' for perfect, good, bonus AND miss
    // alike, so a player tapping by rhythm got no audible miss signal.
    // 'thud' is already in the synth — no new SFX name.
    if (kind === 'miss') this._sfx('thud');
    else this._sfx('rep');
    this.hooks.onExercise({ equipment: this.exercise.id, reps: this.reps, total: 0 });
    if (this.combo >= 20) this._checkAchievement('combo-20', 'Combo x20');
    if (this.combo >= 10) this._checkAchievement('combo-10', 'Combo x10');
    // X3 onboarding: a brand-new player's first scoring rep in a real
    // (never-practice) round pays a one-time +5 coin bonus via economy.
    // Practice reps never pay it — the practice-coin exploit stays closed
    // (a first rep in practice leaves onboarded false, so the bonus is
    // still owed on the first real scoring rep).
    if (!this.onboarded && kind !== 'miss' && !this.practice && !this._roundHadPractice) {
      this.onboarded = true;
      this._applyOnboardingPulse();
      const total = addCoins(FIRST_REP_BONUS_COINS);
      this.hooks.onCoins(total);
      this.hooks.onToast('First rep! +5 coins');
      this._sfx('coin');
    }
    this._refreshHint();
    this._updateHud(true);

    if (!this.practice && this._missStreak >= this._gasOutLimit()) {
      this._saveSoon();
      this._endRound(false, 'gassed');
      return { kind: kind, gained: gained, bonus: bonus, combo: 0, score: this.score, powerLeft: this._powerLeft, powerDoubled: powerDoubled };
    }
    this._saveSoon();
    return { kind: kind, gained: gained, bonus: bonus, combo: this.combo, score: this.score, powerLeft: this._powerLeft, powerDoubled: powerDoubled };
  }

  _checkAchievement(id, text) {
    if (this._achieved.has(id)) return;
    this._achieved.add(id);
    this._save();
    this.hooks.onAchievement(id, text);
  }

  // C1 juice: briefly scale-pop the combo pill (#wc-combo) when the
  // combo grows. Re-trigger by removing/re-adding the class with a
  // reflow in between, so rapid reps re-pop every time. Guarded for
  // the harness (no DOM) — _els['wc-combo'] is simply absent there.
  _popCombo() {
    const el = this._els['wc-combo'];
    if (!el || !el.classList) return;
    el.classList.remove('wc-pop');
    void el.offsetWidth; // reflow: re-adding the class restarts the animation
    el.classList.add('wc-pop');
  }

  _addPopup(text, color) {
    // Popups sit in the free band between the figure and the zone
    // label — NOT at the figure centre, where they collided with the
    // big PERFECT!/Good!/MISS flash word.
    // Rebuild 2026-12-09: each live popup gets its own vertical slot
    // (26 px per older popup) instead of one shared point — the combo
    // milestone and the power announcement used to draw exactly on top
    // of each other, and the round-end '+N coins' popup landed on the
    // last rep's popup.
    const L = this._layout();
    const slot = this._popups.length;
    this._popups.push({ x: this._w / 2, y: L.labelY - 24 - slot * 26, text: text, color: color, life: 1 });
    if (this._popups.length > 4) this._popups.shift();
  }

  _burst(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const sp = 60 + Math.random() * 140;
      this._particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        life: 1, color: color, size: 2 + Math.random() * 3,
      });
    }
    if (this._particles.length > 120) this._particles.splice(0, this._particles.length - 120);
  }

  // First-time contextual hints; each fades (and is remembered) after
  // the player has done what it describes.
  _refreshHint() {
    let hint = '';
    if (!this._hintsSeen.timing && this.phase === 'playing') {
      hint = 'Hit SPACE in the green zone!';
      if (this.perfectCount > 0 || this.bonusCount > 0) { this._hintsSeen.timing = true; this._save(); hint = ''; }
    }
    if (!hint && !this._hintsSeen.combo && this.phase === 'playing' && this.combo >= 3) {
      hint = 'Perfect reps build your combo — keep it going!';
      if (this.combo >= 5) { this._hintsSeen.combo = true; this._save(); hint = ''; }
    }
    const el = this._els['wc-hint'];
    if (el) el.textContent = hint;
  }

  // Trailing save (rebuild 2026-12-09): doRep used to serialise and
  // write the whole save on every rep — several times a second for a
  // fast tapper. Reps now schedule one write 200 ms after the last
  // rep; round-end / pause / achievements still save immediately, and
  // _flushSave() is called on pause so nothing is lost to a tab close.
  _saveSoon() {
    if (typeof setTimeout !== 'function') { this._save(); return; }
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this._saveTimer = 0;
      this._save();
    }, 200);
  }

  _flushSave() {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = 0;
    }
    this._save();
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
    // Score pill pop (rebuild 2026-12-09): the combo pill popped on a
    // scoring rep but the score itself — the number the player cares
    // about — updated as plain text. Same re-trigger pattern as
    // _popCombo(). The pop fires when the score grows, tracked here so
    // the throttled HUD still pops exactly once per increase.
    if (this.score > (this._lastScoreShown || 0)) this._popScore();
    this._lastScoreShown = this.score;
    // Mission target (rebuild 2026-12-09): the shell mission wc-score
    // ("Score 50 in one round") was never surfaced inside the panel.
    // The score pill now shows the live progress toward it.
    this._setText('wc-score', 'Score: ' + this.score + '  •  Total: ' + this.totalScore +
      (this.phase === 'playing' && this.score < 50 ? '  •  Mission: ' + this.score + '/50' : ''));
    // W2: the combo pill becomes the POWER meter while power is running.
    this._setText('wc-combo', this._powerLeft > 0
      ? 'POWER ×2 — ' + this._powerLeft + ' left'
      : this.combo > 1 ? 'Combo x' + this.combo : 'Combo —');
    this._setText('wc-timer', this.phase === 'playing'
      ? (this.practice ? 'Practice' : (this._isHiit(this.round) ? 'HIIT ' : '') + remaining + 's')
      : this.phase === 'rest' ? 'Rest: ' + remaining + 's' : '—');
    this._setText('wc-reps', 'Reps: ' + this.reps +
      '  •  Perfect: ' + this.perfectCount + '  •  Good: ' + this.goodCount);
    this._setText('wc-round', 'Round ' + Math.max(1, this.round) +
      ' — ' + this.exercise.name + (this._isHiit(this.round) ? ' (HIIT)' : ''));
    // Daily progress (rebuild 2026-12-09): 'Daily: X/Y pts' used to
    // live only in #wc-best-line, inside the instructions overlay —
    // hidden the moment a session starts. The streak pill carries it
    // now, so the player can see how close today is at all times.
    this._setText('wc-streak', 'Day streak: ' + this.streak +
      (this.bestStreak > this.streak ? '  •  Best: ' + this.bestStreak : '') +
      '  •  Daily: ' + this.todayPoints + '/' + this.dailyTarget);
    this._setText('wc-exercise', this.exercise.name);
    this._setText('wc-best-line',
      'Best round: ' + this.bestRound + ' pts  •  Best total: ' + this.bestTotal +
      ' pts  •  Day streak: ' + this.streak +
      '  •  Daily: ' + this.todayPoints + '/' + this.dailyTarget + ' pts');
    let status = '';
    if (this.phase === 'idle') status = 'Press Play — 30 seconds, hit the green zone!';
    else if (this.phase === 'playing') status = this.practice
      ? 'Practice mode — no timer, no coins • Speed ' + this.practiceSpeed + '×'
      : this._isHiit(this.round)
        ? 'HIIT round — double points, faster bar!'
        : 'Round ' + this.round + ' — ' + this.exercise.name + ' • ' + this._patternLabel(this.round);
    else if (this.phase === 'rest') {
      const counts = '  •  Perfect: ' + this.perfectCount + '  •  Good: ' + this.goodCount + '  •  Miss: ' + this.missCount;
      status = this._restReason === 'gassed'
        ? 'Gassed out! Round score ' + this._lastRoundScore + counts + ' — retry round ' + this._nextRound + '.'
        : 'Round ' + this.round + ' score: ' + this._lastRoundScore + counts +
          '  •  +' + this._roundCoins + ' coins  •  Next: ' +
          this._exerciseForRound(this._nextRound).name;
    }
    // W1: the bonus zone is labelled in the HUD status while playing.
    // Rebuild 2026-12-09: the 'Red BONUS ×2 zone pays +4.' suffix is
    // dropped — the canvas now labels the bonus zone itself (see
    // _render), and the suffix was the first thing cut off by the
    // pill's ellipsis at 390 px.
    this._setText('wc-status', status);
    this._updateStartButton();
  }

  // Score pill pop — same re-trigger pattern as _popCombo().
  _popScore() {
    const el = this._els['wc-score'];
    if (!el || !el.classList) return;
    el.classList.remove('wc-pop');
    void el.offsetWidth; // reflow: re-adding the class restarts the animation
    el.classList.add('wc-pop');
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

    // Sweep the marker from the WALL CLOCK (frame-rate independent):
    // phase = elapsed seconds x traversals/second, folded into a
    // ping-pong triangle wave. At 5 fps the marker is in exactly the
    // same place as at 120 fps.
    if (this.phase === 'playing') {
      this._sweepPhase = (now - this._sweepT0) / 1000 * this._sweepRate;
      const cyc = ((this._sweepPhase % 2) + 2) % 2;
      this._marker = cyc <= 1 ? cyc : 2 - cyc;
      this._figPhase += dt * (this._isHiit(this.round) ? 2.2 : 1.6);
      if (this._repFlash > 0) this._repFlash = Math.max(0, this._repFlash - dt * 2.5);
      // W3 beat cues (timed rounds only — practice has no timer).
      // Halfway (15 s of 30 s, 10 s of 20 s HIIT): "Half time!" + a
      // distinct blip. Final 5 s: one short click per second + a big
      // canvas countdown (see _render). Rebuild 2026-12-09: all three
      // cues used to share the same 'click' as every UI button, so a
      // half-time cue was indistinguishable by ear from tapping a
      // button; half-time now gets the distinct 'halfway' cue (AAA
      // redesign; worker A adds the synth case — AudioSynth.play()
      // no-ops unknown names via its default case, and _sfx() wraps
      // the call in try/catch, so this is safe before it lands) and
      // the last 5 s are visible.
      if (!this.practice) {
        const totalMs = this._roundSeconds(this.round) * 1000;
        const remainMs = this._roundEndsAt - now;
        if (!this._halfCueFired && remainMs <= totalMs / 2) {
          this._halfCueFired = true;
          this.hooks.onToast('Half time!');
          this._sfx('halfway');
        }
        const remainSec = Math.ceil(remainMs / 1000);
        this._finalCount = (remainSec >= 1 && remainSec <= 5) ? remainSec : 0;
        if (remainSec >= 1 && remainSec <= 5 && remainSec !== this._lastFinalSecond) {
          this._lastFinalSecond = remainSec;
          this._sfx('click');
        }
      } else {
        this._finalCount = 0;
      }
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

    // Rebuild 2026-12-09: in-place splice instead of per-frame
    // Array.filter (which allocated a fresh array every frame for each
    // of the three lists).
    for (let i = this._popups.length - 1; i >= 0; i--) {
      const p = this._popups[i];
      p.life -= dt * 0.8;
      if (p.life <= 0) this._popups.splice(i, 1);
    }
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const pt = this._particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
      pt.life -= dt * 1.4;
      if (pt.life <= 0) this._particles.splice(i, 1);
    }
    for (let i = this._rings.length - 1; i >= 0; i--) {
      const r = this._rings[i];
      r.r += (r.maxR - r.r) * dt * 8;
      r.life -= dt * 2.2;
      if (r.life <= 0) this._rings.splice(i, 1);
    }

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
    // Rebuild 2026-12-09: the background gradient is cached per resize
    // instead of created every frame.
    this._bgGrad = null;
    this._bgGradH = 0;
  }

  // ---------- layout ----------
  //
  // The DOM HUD strip (top) and the status/hint/reps pills + controls
  // (bottom ~158 px) are drawn OVER the canvas. The old fixed fractions
  // put the timing bar at 0.70h — at 390 px wide (frame 477 tall) that
  // is y≈334, directly underneath the status pill (bottom:122px), so the
  // pill covered the middle of the bar. The layout below is computed
  // from the measured HUD height and a reserved bottom zone, so every
  // canvas element clears the DOM overlays at any width.

  // Bottom reserve: distance from the canvas bottom to the top of the
  // highest DOM overlay (controls row + status/hint/reps pills), so no
  // canvas drawing ever sits underneath a DOM pill or button. Measured
  // from the live DOM (throttled to ~1 s + resize) because the pills
  // move: at <=480px the controls wrap to two rows and the pills sit
  // higher (see css-snippet.css). Falls back to 158 px when the DOM
  // cannot be measured (node harness, hidden panel).
  _measureReserve() {
    const now = this._clock || this._now();
    const wh = this._w + 'x' + this._h;
    if (wh === this._reserveWH && now - this._reserveAt < 1000) return this._reserveCache;
    let reserve = 158;
    try {
      const parent = this.canvas && this.canvas.parentElement;
      const cRect = this.canvas && this.canvas.getBoundingClientRect
        ? this.canvas.getBoundingClientRect() : null;
      if (parent && parent.querySelector && cRect && cRect.height > 0) {
        let top = Infinity;
        for (const sel of ['.wc-controls', '.wc-status', '.wc-hint', '.wc-reps']) {
          const el = parent.querySelector(sel);
          if (!el || el.offsetParent === null) continue; // hidden (e.g. empty hint)
          const r = el.getBoundingClientRect();
          if (!r || r.height === 0) continue;
          top = Math.min(top, r.top - cRect.top);
        }
        if (isFinite(top)) reserve = clamp(this._h - top + 8, 120, 320);
      }
    } catch (e) { reserve = 158; }
    this._reserveCache = reserve;
    this._reserveAt = now;
    this._reserveWH = wh;
    return reserve;
  }

  _layout() {
    const w = this._w;
    const h = this._h;
    const hudH = (this._hudEl && this._hudEl.offsetHeight) || 40;
    const timerY = hudH + 8;
    const timerH = 8;
    const comboRowY = timerY + timerH + 6; // combo label + bar row
    const contentTop = comboRowY + 18;
    const contentBottom = h - this._measureReserve(); // top edge of the DOM pill stack
    const barH = 18;
    const barY = contentBottom - barH - 11; // 5px combo bar + 6px gap below
    const comboBarY = barY + barH + 6;
    const labelY = barY - 8; // instruction text baseline, above the bar
    // Figure: centred in the free space between contentTop and labelY.
    const figAreaTop = contentTop;
    const figAreaBottom = labelY - 6;
    const figCy = (figAreaTop + figAreaBottom) / 2;
    const figS = clamp(
      Math.min(Math.min(w, h) * 0.30, (figAreaBottom - figAreaTop) / 1.15),
      40, 400
    );
    const restY = Math.min(figCy + figS * 0.55 + 20, labelY - 14);
    const margin = Math.max(16, w * 0.06);
    return {
      hudH: hudH, timerY: timerY, timerH: timerH,
      comboRowY: comboRowY, contentTop: contentTop,
      contentBottom: contentBottom, barY: barY, barH: barH,
      comboBarY: comboBarY, labelY: labelY,
      figCx: w / 2, figCy: figCy, figS: figS, restY: restY,
      barX: margin, barW: w - margin * 2,
    };
  }

  _barGeom(L) {
    // Rebuild 2026-12-09: _render used to call _layout() and then
    // _barGeom() called it again — twice per frame. Pass the layout
    // through when the caller already has it.
    const lay = L || this._layout();
    return { x: lay.barX, y: lay.barY, w: lay.barW, h: lay.barH };
  }

  // Centred canvas text that never clips: shrink the font (down to 9 px)
  // until the text fits maxW. Used for the instruction / rest / idle
  // lines, which used to be unwrapped fillText and were cut off at
  // 390 px (the 82-char instruction was ~515 px wide on a 390 px canvas).
  _drawFitText(g, text, cx, y, maxW, px, weight) {
    let size = px;
    g.font = weight + ' ' + size + 'px system-ui, sans-serif';
    while (size > 9 && g.measureText(text).width > maxW) {
      size -= 1;
      g.font = weight + ' ' + size + 'px system-ui, sans-serif';
    }
    g.fillText(text, cx, y);
  }

  // ---------- rendering (Canvas 2D paths only) ----------

  _render(now) {
    const g = this.ctx;
    if (!g) return;
    const w = this._w;
    const h = this._h;
    const L = this._layout();
    this._drawCalls = 0;
    const hiit = this.phase === 'playing' && this._isHiit(this.round);

    // Background: navy gradient + subtle floor under the figure.
    // Rebuild 2026-12-09: gradient cached per resize, not created
    // every frame.
    if (!this._bgGrad || this._bgGradH !== h) {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0a1628');
      grad.addColorStop(1, '#0f2240');
      this._bgGrad = grad;
      this._bgGradH = h;
    }
    g.fillStyle = this._bgGrad;
    g.fillRect(0, 0, w, h);
    this._drawCalls++;
    const floorY = L.figCy + L.figS * 0.58;
    g.fillStyle = '#12294d';
    g.fillRect(0, floorY, w, h - floorY);
    this._drawCalls++;
    g.strokeStyle = '#1e3a5f';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, floorY); g.lineTo(w, floorY); g.stroke();
    this._drawCalls++;
    // HIIT rounds get a faint warm tint so they read as different
    // the instant they start, before any text is read.
    if (hiit) {
      g.fillStyle = 'rgba(249, 115, 22, 0.07)';
      g.fillRect(0, 0, w, h);
      this._drawCalls++;
    }
    // AAA redesign: arena dressing (light beams, crowd dots, lane
    // lines) — drawn behind the figure, over the navy background.
    this._drawArena(g, L, hiit);

    // Countdown timer bar, drawn just below the measured DOM HUD strip.
    // (The remaining seconds themselves live in the DOM HUD timer pill
    // above — drawing them on the canvas too put the text on top of
    // the combo row below the bar.)
    const total = this._roundSeconds(Math.max(1, this.round)) * 1000;
    const remainMs = this.phase === 'playing'
      ? Math.max(0, this._roundEndsAt - now) : total;
    const frac = clamp(remainMs / total, 0, 1);
    g.fillStyle = '#1e3a5f';
    g.fillRect(16, L.timerY, w - 32, L.timerH);
    g.fillStyle = hiit ? '#f97316' : frac > 0.33 ? '#14b8a6' : '#ef4444';
    g.fillRect(16, L.timerY, (w - 32) * frac, L.timerH);
    this._drawCalls += 2;

    // Combo progress row: label, bar to the next +5 bonus, countdown.
    // W2: while POWER mode runs this row becomes the gold POWER meter
    // ("POWER ×2 — N reps left", bar = reps left / 5).
    const powerOn = this._powerLeft > 0;
    const toBonus = this.combo > 0 ? COMBO_BONUS_EVERY - (this.combo % COMBO_BONUS_EVERY) : COMBO_BONUS_EVERY;
    const comboFrac = powerOn ? this._powerLeft / POWER_REPS
      : this.combo > 0 ? (this.combo % COMBO_BONUS_EVERY) / COMBO_BONUS_EVERY : 0;
    g.textAlign = 'left';
    g.font = '700 11px system-ui, sans-serif';
    g.fillStyle = powerOn ? '#fbbf24' : this.combo > 1 ? '#2dd4bf' : '#94a3b8';
    const comboLabel = powerOn ? 'POWER ×2 — ' + this._powerLeft + ' left'
      : this.combo > 1 ? 'Combo x' + this.combo : 'Combo —';
    // Rebuild 2026-12-09: the two measureText calls ran every frame —
    // cached here and re-measured only when the text changes.
    const rightText = powerOn ? 'double points!'
      : toBonus === COMBO_BONUS_EVERY && this.combo === 0
        ? '10 reps to +5'
        : toBonus + ' to +5';
    let labelW;
    let rightW;
    if (this._comboMeasure && this._comboMeasure.label === comboLabel && this._comboMeasure.right === rightText) {
      labelW = this._comboMeasure.labelW;
      rightW = this._comboMeasure.rightW;
    } else {
      labelW = g.measureText(comboLabel).width;
      rightW = g.measureText(rightText).width;
      this._comboMeasure = { label: comboLabel, right: rightText, labelW: labelW, rightW: rightW };
    }
    g.fillText(comboLabel, 16, L.comboRowY + 11);
    g.textAlign = 'right';
    g.fillStyle = '#94a3b8';
    g.fillText(rightText, w - 16, L.comboRowY + 11);
    const cBarX = 16 + labelW + 10;
    const cBarW = Math.max(20, w - 32 - labelW - rightW - 20);
    g.fillStyle = '#1e3a5f';
    g.fillRect(cBarX, L.comboRowY + 4, cBarW, 5);
    g.fillStyle = '#fbbf24';
    g.fillRect(cBarX, L.comboRowY + 4, cBarW * comboFrac, 5);
    this._drawCalls += 4;

    // Animated demonstrating figure, centre stage.
    this._drawFigure(g, L.figCx, L.figCy, L.figS, this._figPhase);

    // Rep flash word over the figure.
    if (this._repFlash > 0) {
      g.globalAlpha = this._repFlash;
      g.textAlign = 'center';
      g.font = '800 ' + Math.max(20, Math.round(w * 0.05)) + 'px system-ui, sans-serif';
      g.fillStyle = this._repFlashKind === 'perfect' ? '#2dd4bf'
        : this._repFlashKind === 'good' ? '#5eead4' : '#ef4444';
      g.fillText(
        this._repFlashKind === 'perfect' ? 'PERFECT!'
          : this._repFlashKind === 'good' ? 'Good!'
          : this._repFlashKind === 'bonus' ? 'BONUS!' : 'MISS',
        w / 2, L.figCy
      );
      g.globalAlpha = 1;
      this._drawCalls++;
    }

    // Final-5 s countdown (rebuild 2026-12-09): the last 5 seconds get
    // a big gold digit over the figure (unless a rep flash word is
    // showing — the flash takes priority that frame). The clicks alone
    // were the only signal before.
    if (this.phase === 'playing' && !this.practice && this._finalCount > 0 && this._repFlash <= 0) {
      g.globalAlpha = 0.9;
      g.textAlign = 'center';
      g.font = '800 40px system-ui, sans-serif';
      g.fillStyle = '#fbbf24';
      g.fillText(String(this._finalCount), w / 2, L.figCy);
      g.globalAlpha = 1;
      this._drawCalls++;
    }

    // Hit rings + particles.
    for (const r of this._rings) {
      g.globalAlpha = clamp(r.life, 0, 1);
      g.strokeStyle = r.color;
      g.lineWidth = 3;
      g.beginPath(); g.arc(r.x, r.y, r.r, 0, Math.PI * 2); g.stroke();
      this._drawCalls++;
    }
    for (const pt of this._particles) {
      g.globalAlpha = clamp(pt.life, 0, 1);
      g.fillStyle = pt.color;
      g.beginPath(); g.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); g.fill();
      this._drawCalls++;
    }
    g.globalAlpha = 1;

    // Timing bar (only meaningful while playing; dimmed otherwise).
    const bar = this._barGeom(L);
    g.globalAlpha = this.phase === 'playing' ? 1 : 0.45;
    const goodHalf = this._goodHalf(Math.max(1, this.round));
    const perfectHalf = this._perfectHalf(Math.max(1, this.round));
    g.fillStyle = '#1e3a5f';
    g.fillRect(bar.x, bar.y, bar.w, bar.h);
    g.fillStyle = '#0d9488';
    g.fillRect(bar.x + (0.5 - goodHalf) * bar.w, bar.y, goodHalf * 2 * bar.w, bar.h);
    // The perfect zone pulses while the marker is inside it — a live
    // "hit it NOW" signal, not just a static green block.
    const inPerfect = this.phase === 'playing' && Math.abs(this._marker - 0.5) <= perfectHalf;
    const pulse = inPerfect ? 0.75 + 0.25 * Math.sin(now / 70) : 1;
    g.globalAlpha = (this.phase === 'playing' ? 1 : 0.45) * pulse;
    g.fillStyle = '#2dd4bf';
    g.fillRect(bar.x + (0.5 - perfectHalf) * bar.w, bar.y, perfectHalf * 2 * bar.w, bar.h);
    if (inPerfect) {
      g.globalAlpha = (this.phase === 'playing' ? 1 : 0.45) * (pulse - 0.6);
      g.fillRect(bar.x + (0.5 - perfectHalf) * bar.w - 3, bar.y - 3,
        perfectHalf * 2 * bar.w + 6, bar.h + 6);
    }
    g.globalAlpha = this.phase === 'playing' ? 1 : 0.45;
    this._drawCalls += 3;
    // W1: the narrow red BONUS ×2 zone, drawn over the good zone (it
    // sits inside it by construction — see _rollBonusZone's clamp) but
    // never over the perfect zone.
    g.fillStyle = '#dc2626';
    g.fillRect(bar.x + (this._bonusCenter - this._bonusHalf) * bar.w, bar.y,
      this._bonusHalf * 2 * bar.w, bar.h);
    this._drawCalls++;
    // Rebuild 2026-12-09: the red strip now carries its own label
    // ('BONUS ×2') above the bar at the zone's position — before, the
    // only explanations were the clipped canvas line and a status-pill
    // suffix that was the first thing cut off at 390 px.
    g.textAlign = 'center';
    g.font = '800 10px system-ui, sans-serif';
    g.fillStyle = '#fca5a5';
    g.fillText('BONUS ×2', bar.x + this._bonusCenter * bar.w, bar.y - 24);
    this._drawCalls++;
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
    // Zone labels. Rebuild 2026-12-09: the line is shortened and drawn
    // with _drawFitText (auto-shrink, never clips) — the old 82-char
    // line was ~515 px wide on a 390 px canvas and unreadable on a
    // phone. The bonus explanation lives on the bar label above.
    g.textAlign = 'center';
    g.font = '600 12px system-ui, sans-serif';
    g.fillStyle = '#94a3b8';
    this._drawFitText(g,
      hiit ? 'HIIT — double points! Tap REP in the green zone'
        : 'Tap REP (or SPACE) in the green zone',
      w / 2, L.labelY, w - 32, 12, '600'
    );
    this._drawCalls++;

    // Combo progress bar under the timing bar (thin gold fill).
    g.fillStyle = '#1e3a5f';
    g.fillRect(bar.x, L.comboBarY, bar.w, 5);
    g.fillStyle = '#fbbf24';
    g.fillRect(bar.x, L.comboBarY, bar.w * comboFrac, 5);
    this._drawCalls += 2;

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
    if (this.phase === 'rest') {
      const remain = Math.max(0, Math.ceil((this._restEndsAt - now) / 1000));
      g.textAlign = 'center';
      g.fillStyle = '#e2e8f0';
      g.font = '800 ' + Math.max(18, Math.round(w * 0.04)) + 'px system-ui, sans-serif';
      g.fillText(
        this._restReason === 'gassed'
          ? 'Gassed out! Rest up…'
          : 'Round ' + this.round + ' done: ' + this._lastRoundScore + ' pts',
        w / 2, L.restY
      );
      g.font = '600 14px system-ui, sans-serif';
      g.fillStyle = '#94a3b8';
      // Rebuild 2026-12-09: shortened + auto-fit — the old line
      // ('…in 5s (or tap Start Round)') was ~420 px and its tail was
      // cut at 390 px. The Start Round button is visible in the DOM
      // controls, so the parenthetical is dropped.
      this._drawFitText(g,
        'Next: ' + this._exerciseForRound(this._nextRound).name +
        '  •  Round ' + this._nextRound + ' in ' + remain + 's',
        w / 2, L.restY + 22, w - 32, 14, '600'
      );
      this._drawCalls += 2;
    } else if (this.phase === 'idle') {
      g.textAlign = 'center';
      g.fillStyle = '#94a3b8';
      g.font = '600 14px system-ui, sans-serif';
      this._drawFitText(g, 'Press Play, then hit SPACE / REP in the green zone.', w / 2, L.restY, w - 32, 14, '600');
      this._drawCalls++;
    }
    // First-time hint: shown in the DOM (#wc-hint) only, so it never
    // overlaps canvas text.
  }

  // AAA redesign: arena dressing — light beams from the top corners,
  // floor lane markings and a crowd-dots row at the back. Cheap static
  // shapes (no per-frame allocation, deterministic colours so nothing
  // flickers). The navy background is untouched; beams are cyan, gold
  // on HIIT rounds (which already carry the orange tint).
  _drawArena(g, L, hiit) {
    const w = this._w;
    const h = this._h;
    const floorY = L.figCy + L.figS * 0.58;
    const beam = hiit ? 'rgba(251, 191, 36, 0.10)' : 'rgba(34, 211, 238, 0.08)';
    const beamCore = hiit ? 'rgba(251, 191, 36, 0.07)' : 'rgba(34, 211, 238, 0.05)';
    // Light beams: wide soft triangles from the top corners converging
    // on the stage, with a narrower brighter core each.
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(w * 0.22, 0); g.lineTo(w * 0.42, floorY); g.lineTo(w * 0.28, floorY); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(w, 0); g.lineTo(w * 0.78, 0); g.lineTo(w * 0.58, floorY); g.lineTo(w * 0.72, floorY); g.closePath(); g.fill();
    g.fillStyle = beamCore;
    g.beginPath();
    g.moveTo(w * 0.06, 0); g.lineTo(w * 0.16, 0); g.lineTo(w * 0.38, floorY); g.lineTo(w * 0.32, floorY); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(w * 0.94, 0); g.lineTo(w * 0.84, 0); g.lineTo(w * 0.62, floorY); g.lineTo(w * 0.68, floorY); g.closePath(); g.fill();
    this._drawCalls += 4;
    // Crowd-dots row at the back: a dark stand band + one row of heads
    // just under the combo row. Colours cycle deterministically by index.
    const crowdY = L.contentTop + 6;
    if (crowdY > L.timerY + L.timerH + 14 && crowdY < floorY - 20) {
      g.fillStyle = '#0d1b33';
      g.fillRect(0, L.contentTop - 2, w, 16);
      const dots = ['#64748b', '#94a3b8', '#475569', '#fbbf24', '#22d3ee', '#94a3b8', '#64748b'];
      const gap = 16;
      const n = Math.floor((w - 32) / gap);
      for (let i = 0; i < n; i++) {
        const cx = 16 + i * gap + gap / 2;
        const r = 3 + ((i * 7) % 3);
        g.fillStyle = dots[(i * 5 + 1) % dots.length];
        g.beginPath(); g.arc(cx, crowdY, r, 0, Math.PI * 2); g.fill();
      }
      this._drawCalls += 1 + n;
    }
    // Floor markings: lane lines running down the floor + a mid-floor line.
    const lane = hiit ? 'rgba(251, 191, 36, 0.20)' : 'rgba(34, 211, 238, 0.16)';
    g.strokeStyle = lane;
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 1; i <= 4; i++) {
      const x = (w * i) / 5;
      g.moveTo(x, floorY + 2);
      g.lineTo(x, h - 2);
    }
    const midY = floorY + (h - floorY) * 0.55;
    g.moveTo(0, midY);
    g.lineTo(w, midY);
    g.stroke();
    this._drawCalls++;
  }

  // Animated demonstrating figure, centre stage — AAA redesign: the
  // stick figure is replaced by the shared layered athlete
  // (arcade/js/athlete2d.js, worker C; DESIGN.md §3 API). Pose per
  // exercise, per-exercise colour becomes the shirt, the equipped kit
  // colour becomes the band. If athlete2d is not loaded (worker C
  // still in flight, or the import failed), _drawAthleteFallback draws
  // a local layered athlete with the same pose/palette inputs — never
  // the old stick figure.
  // (cx, cy) = centre of the figure, s = overall size, t = phase.
  // A just-scored rep makes the figure pump slightly (scale 1 +
  // flash*0.06) and flex.
  _drawFigure(g, cx, cy, s, t) {
    const ex = this.exercise.id;
    const exDef = EXERCISES.filter(function (e) { return e.id === ex; })[0];
    const shirt = exDef ? exDef.color : '#5eead4';
    const pose = WC_POSE[ex] || 'idle';
    const pump = 1 + this._repFlash * 0.06;
    const u = (s * pump) / 100; // old figure unit: ~100u tall head-to-toe
    const feetY = cy + 52 * u;
    // NOTE (scale convention): DESIGN.md §3 says "s, px per body unit;
    // ~1 = ~90 px tall", which is self-contradictory — worker C's
    // athlete2d.js implements s as px per body unit with the figure
    // ~1.9 units tall (s ≈ 47 draws ~90 px). Code against the module
    // as built: scale = figure height / 1.9, keeping the old ~s-px
    // figure height.
    const scale = (s * pump) / 1.9;
    const phase = (((t / Math.PI) % 1) + 1) % 1; // one cycle per pi of figPhase
    const palette = {
      skin: '#e0ac69', skinDark: '#c98d5f', hair: '#1f2937',
      shirt: shirt, shorts: '#0f172a', shoes: '#f1f5f9',
      band: this._kitColor(),
    };
    const opts = {
      x: cx, y: feetY, s: scale, pose: pose, phase: phase,
      palette: palette, facing: 1,
      flex: this._repFlash, breathe: (Math.sin(t * 0.5) + 1) / 2,
    };
    if (this._drawAthleteFn) {
      try {
        this._drawAthleteFn(g, opts);
        this._drawCalls++;
        return;
      } catch (e) { /* fall through to the local athlete */ }
    }
    this._drawAthleteFallback(g, opts);
  }

  // Local layered athlete (fallback while athlete2d.js is not loaded).
  // Same inputs as drawAthlete: o = {x, y (feet), s, pose, phase,
  // palette, facing, flex, breathe}, with s = px per body unit per
  // athlete2d.js (s ≈ 47 draws ~90 px). The fallback's internal unit K
  // is 1 ≈ 90 px at o.s = 47, so both athletes scale identically.
  // Limbs are stroked capsules with joint circles, torso a filled
  // polygon, head + hair cap + band — the same layered look, just fewer
  // joints than the shared module.
  // Poses: jump/squat/climb/idle upright; bench/run side-view horizontal.
  _drawAthleteFallback(g, o) {
    const K = Math.max(0.2, (o.s || 47) / 47);
    const p = o.palette || {};
    const skin = p.skin || '#e0ac69';
    const shirt = p.shirt || '#5eead4';
    const shorts = p.shorts || '#0f172a';
    const shoes = p.shoes || '#f1f5f9';
    const band = p.band || '#14b8a6';
    const hair = p.hair || '#1f2937';
    const cyc = (o.phase || 0) * Math.PI * 2;
    const sw = Math.sin(cyc);
    const ab = Math.abs(sw);
    const x = o.x;
    const y = o.y;
    const dir = o.facing === -1 ? -1 : 1;
    const flex = clamp(o.flex || 0, 0, 1);
    // Ground shadow (drawAthlete draws its own; the fallback must too).
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(x, y + 2 * K, 24 * K, 4.5 * K, 0, 0, Math.PI * 2);
    g.fill();
    const seg = function (x1, y1, x2, y2, w, col) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    };
    const dot = function (cx, cy, r, col) {
      g.fillStyle = col;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    };
    const lw = Math.max(3.5, 6 * K);
    const pose = o.pose || 'idle';
    let head, neck, hip, handL, handR, elbowL, elbowR, footL, footR, kneeL, kneeR;
    const breathe = (o.breathe || 0) * 1.5 * K;
    if (pose === 'bench' || pose === 'run') {
      // Side view, horizontal body (push-ups / mountain climbers).
      const dip = pose === 'bench' ? ab * 6 * K : 0;
      head = { x: x + 30 * K, y: y - 16 * K - dip };
      neck = { x: x + 20 * K, y: y - 11 * K - dip };
      hip = { x: x - 12 * K, y: y - 9 * K - dip };
      elbowL = { x: x + 18 * K, y: y - 3 * K };
      elbowR = { x: x + 14 * K, y: y - 3 * K };
      handL = { x: x + 16 * K, y: y };
      handR = { x: x + 12 * K, y: y };
      if (pose === 'run') {
        kneeL = { x: x - 2 * K + sw * 6 * K, y: y - 4 * K };
        kneeR = { x: x - 20 * K - sw * 6 * K, y: y - 4 * K };
        footL = { x: x + 4 * K + sw * 8 * K, y: y - 1 * K };
        footR = { x: x - 28 * K - sw * 6 * K, y: y - 1 * K };
      } else {
        kneeL = { x: x - 22 * K, y: y - 5 * K };
        kneeR = { x: x - 22 * K, y: y - 5 * K };
        footL = { x: x - 32 * K, y: y - 2 * K };
        footR = { x: x - 32 * K, y: y - 2 * K };
      }
    } else {
      // Upright poses.
      const lift = pose === 'jump' ? ab * 10 * K
        : pose === 'climb' ? Math.max(0, sw) * 12 * K : 0;
      const crouch = pose === 'squat' ? ab * 12 * K
        : pose === 'climb' ? (1 - Math.max(0, sw)) * 9 * K : 0;
      hip = { x: x, y: y - 36 * K - lift + crouch };
      neck = { x: x, y: hip.y - 26 * K - breathe };
      head = { x: x, y: neck.y - 11 * K };
      if (pose === 'jump') {
        const spread = ab;
        handL = { x: x - (12 + spread * 16) * K, y: neck.y - (2 + spread * 16) * K };
        handR = { x: x + (12 + spread * 16) * K, y: neck.y - (2 + spread * 16) * K };
        elbowL = { x: x - (10 + spread * 8) * K, y: neck.y - (2 + spread * 8) * K };
        elbowR = { x: x + (10 + spread * 8) * K, y: neck.y - (2 + spread * 8) * K };
        kneeL = { x: x - (6 + spread * 8) * K, y: y - 18 * K - lift * 0.5 };
        kneeR = { x: x + (6 + spread * 8) * K, y: y - 18 * K - lift * 0.5 };
        footL = { x: x - (8 + spread * 12) * K, y: y - lift };
        footR = { x: x + (8 + spread * 12) * K, y: y - lift };
      } else if (pose === 'squat') {
        handL = { x: x + 18 * K * dir, y: neck.y + 6 * K };
        handR = { x: x + 16 * K * dir, y: neck.y + 12 * K };
        elbowL = { x: x + 10 * K * dir, y: neck.y + 2 * K };
        elbowR = { x: x + 9 * K * dir, y: neck.y + 7 * K };
        kneeL = { x: x - 8 * K, y: hip.y + 14 * K };
        kneeR = { x: x + 8 * K, y: hip.y + 14 * K };
        footL = { x: x - 12 * K, y: y };
        footR = { x: x + 12 * K, y: y };
      } else if (pose === 'climb') {
        const up = sw > 0;
        handL = up ? { x: x - 18 * K, y: neck.y - 14 * K } : { x: x - 15 * K, y: neck.y + 24 * K };
        handR = up ? { x: x + 18 * K, y: neck.y - 14 * K } : { x: x + 15 * K, y: neck.y + 24 * K };
        elbowL = { x: (neck.x + handL.x) / 2, y: (neck.y + handL.y) / 2 };
        elbowR = { x: (neck.x + handR.x) / 2, y: (neck.y + handR.y) / 2 };
        kneeL = { x: x - 9 * K, y: hip.y + 14 * K };
        kneeR = { x: x + 9 * K, y: hip.y + 14 * K };
        footL = { x: x - 12 * K, y: y - (up ? 8 * K : 0) };
        footR = { x: x + 12 * K, y: y - (up ? 8 * K : 0) };
      } else { // idle
        handL = { x: x - 13 * K, y: neck.y + 26 * K };
        handR = { x: x + 13 * K, y: neck.y + 26 * K };
        elbowL = { x: x - 12 * K, y: neck.y + 13 * K };
        elbowR = { x: x + 12 * K, y: neck.y + 13 * K };
        kneeL = { x: x - 7 * K, y: y - 18 * K };
        kneeR = { x: x + 7 * K, y: y - 18 * K };
        footL = { x: x - 7 * K, y: y };
        footR = { x: x + 7 * K, y: y };
      }
    }
    // Legs: thigh (shorts) + shin (skin) + shoe.
    seg(hip.x, hip.y, kneeL.x, kneeL.y, lw, shorts);
    seg(hip.x, hip.y, kneeR.x, kneeR.y, lw, shorts);
    seg(kneeL.x, kneeL.y, footL.x, footL.y, lw * 0.85, skin);
    seg(kneeR.x, kneeR.y, footR.x, footR.y, lw * 0.85, skin);
    dot(footL.x, footL.y, lw * 0.55, shoes);
    dot(footR.x, footR.y, lw * 0.55, shoes);
    // Torso: filled polygon (shirt), wider with flex.
    const tw = (11 + flex * 3) * K;
    g.fillStyle = shirt;
    g.beginPath();
    g.moveTo(neck.x - tw, neck.y + 2 * K);
    g.lineTo(neck.x + tw, neck.y + 2 * K);
    g.lineTo(hip.x + tw * 0.85, hip.y);
    g.lineTo(hip.x - tw * 0.85, hip.y);
    g.closePath(); g.fill();
    // Arms: upper (shirt) + forearm (skin) + hand.
    seg(neck.x, neck.y + 4 * K, elbowL.x, elbowL.y, lw * 0.9, shirt);
    seg(neck.x, neck.y + 4 * K, elbowR.x, elbowR.y, lw * 0.9, shirt);
    seg(elbowL.x, elbowL.y, handL.x, handL.y, lw * 0.8, skin);
    seg(elbowR.x, elbowR.y, handR.x, handR.y, lw * 0.8, skin);
    dot(handL.x, handL.y, lw * 0.45, skin);
    dot(handR.x, handR.y, lw * 0.45, skin);
    // Head: skin + hair cap + kit band.
    dot(head.x, head.y, 9 * K, skin);
    g.fillStyle = hair;
    g.beginPath();
    g.arc(head.x, head.y - 1.5 * K, 9 * K, Math.PI, 0);
    g.fill();
    seg(head.x - 8 * K, head.y - 3 * K, head.x + 8 * K, head.y - 3 * K, Math.max(2.5, 3.5 * K), band);
    this._drawCalls += 12;
  }

  _sfx(name) {
    const audio = this.hooks.audio;
    if (audio && typeof audio.play === 'function') {
      try { audio.play(name); } catch (e) { /* ignore */ }
    }
  }
}
