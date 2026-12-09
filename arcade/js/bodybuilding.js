// bodybuilding.js — GymTranning Arcade, Game 2: Bodybuilding Champion
// Canvas 2D timing / posing game. No external URLs, no fetches, no models,
// no audio files: sound comes from the AudioSynth instance passed in as
// hooks.audio (play(name) — only the existing names click/coin/rep/thud/
// success/fail are used). Coins go ONLY through economy.js.
// Save key (localStorage): ge_gym_bodybuilding (own stats/best only).
// The shell drives this game through the contract below; this module binds
// its OWN panel buttons in init() via document.getElementById, and works
// when the panel is hidden/shown by tab switching.
//
// SCORING (verified from the code — see GAME-REPORT.md §2 for the math):
//   Rep timing: marker pos is a triangle wave 0..1, centre 0.5,
//     d = |pos - 0.5|. Perfect (d <= perfectHalf) = +3 muscle points,
//     Good (d <= goodHalf) = +1, else Miss = +0 and the combo resets.
//     Combo = consecutive SCORING reps (perfect or good); a miss resets it.
//     (FIX vs PR #98: a Good rep used to leave the combo untouched, so a
//     Perfect-Good-Perfect run counted as combo 2. It now counts as 3,
//     matching Workout Challenge, where good also builds the combo.)
//   Set: 10 reps = 1 set. Set coins = 10 + min(combo at set end, 10).
//   Level = 1 + floor(totalPoints / 100).
//   Physique = round((sum of 5 stats + weakest stat) / 6) — the weakest
//     muscle counts DOUBLE, but ONLY in this Physique display score.
//     Pose scores do NOT double-count anything (see _finishPose).
//   Pose: score = round(avg(stat of the pose's 2 muscles) * stability),
//     0..100 per pose, 3 poses, total 0..300. Trophy needs total >= 150.
//   Rival: a deterministic opponent (scaled to the player's level) is
//     shown for comparison; beating the rival pays +25 coins on top of
//     the trophy/loser payout, but the 150-point trophy rule is unchanged.
//   Difficulty changes only the timing windows, sweep speed and pose
//     stability decay. Intermediate = the exact PR #98 constants.
// Scores are a game mechanic, not a real-world fitness tracker: the
// on-page copy says so, and nothing here claims real muscle growth.

import { loadCoins, addCoins } from './economy.js';

// AAA redesign (worker C builds this file in parallel): the shared 2D
// athlete (DESIGN.md §3 API). Loaded lazily via dynamic import — if the
// module is not there yet the import rejects and _drawFigure (the local
// layered vector athlete) is used instead, so the game never depends on
// worker C landing first. The ?v=12 query matches this round's versioning.
let _athlete2dPromise = null;
function _importAthlete2d() {
  if (!_athlete2dPromise) {
    _athlete2dPromise = import('./athlete2d.js?v=12').then(
      function (m) { return (m && typeof m.drawAthlete === 'function') ? m.drawAthlete : null; },
      function () { return null; }
    );
  }
  return _athlete2dPromise;
}

const SAVE_KEY = 'ge_gym_bodybuilding';
const REPS_PER_SET = 10;
const WIN_SCORE = 150;      // judges' total needed to win a competition
const POSE_HOLD_SECONDS = 3;

// Difficulty: intermediate is byte-for-byte the PR #98 tuning for the
// TIMING windows, so an old save (which has no difficulty field) plays
// exactly as before. AAA redesign: only the pose stability DECAY was
// rebalanced (beginner 0.07 -> 0.11, intermediate 0.10 -> 0.16, advanced
// 0.14 -> 0.20) — see _steadyTap: a hold now needs ~4-5 well-timed taps.
const DIFFICULTIES = {
  beginner:     { label: 'Beginner',     perfectHalf: 0.060, goodHalf: 0.220, sweep: 0.75, decay: 0.11 },
  intermediate: { label: 'Intermediate', perfectHalf: 0.045, goodHalf: 0.180, sweep: 1.00, decay: 0.16 },
  advanced:     { label: 'Advanced',     perfectHalf: 0.032, goodHalf: 0.140, sweep: 1.25, decay: 0.20 },
};
const DIFFICULTY_ORDER = ['beginner', 'intermediate', 'advanced'];

// Per-set weight choice (B3). Medium is the exact PR #98 tuning, so an
// old save (no weight field) plays exactly as before. Light widens the
// zones but pays fewer points; Heavy narrows them but pays more.
const WEIGHTS = {
  light:  { label: 'Light',  zone: 1.3,  perfectPts: 2, goodPts: 1 },
  medium: { label: 'Medium', zone: 1.0,  perfectPts: 3, goodPts: 1 },
  heavy:  { label: 'Heavy',  zone: 0.75, perfectPts: 4, goodPts: 2 },
};
const WEIGHT_ORDER = ['light', 'medium', 'heavy'];

// Rival palette (B1): distinct from the player's teal shorts + skin.
const RIVAL_PALETTE = { skin: '#c98d5f', skinDark: '#8a5f3a', hair: '#111827', shorts: '#7c3aed' };

const MUSCLES = [
  { id: 'chest', label: 'Chest', key: 'Digit1' },
  { id: 'back', label: 'Back', key: 'Digit2' },
  { id: 'legs', label: 'Legs', key: 'Digit3' },
  { id: 'arms', label: 'Arms', key: 'Digit4' },
  { id: 'shoulders', label: 'Shoulders', key: 'Digit5' },
];

const POSES = [
  { id: 'fdb', name: 'Front Double Biceps', muscles: ['arms', 'chest'] },
  { id: 'side', name: 'Side Chest', muscles: ['chest', 'shoulders'] },
  { id: 'lat', name: 'Back Lat Spread', muscles: ['back', 'shoulders'] },
];

// Unlockable cosmetics. Ownership is derived from play (never bought,
// never paid): _refreshCosmetics() re-checks the conditions on every save
// and sync, so an old save unlocks anything it already earned. Cosmetics
// are drawn on the canvas figure — they are visible, not just a list.
const COSMETICS = [
  { id: 'headband', label: 'Headband', unlock: 'Reach 50 muscle points' },
  { id: 'gold-belt', label: 'Gold Belt', unlock: 'Win a competition' },
  { id: 'cape', label: 'Champion Cape', unlock: 'Reach Physique 70' },
  { id: 'wristbands', label: 'Wristbands', unlock: 'Best combo 15+' },
  { id: 'sunglasses', label: 'Sunglasses', unlock: 'Beat your rival once' },
];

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

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class BodybuildingGame {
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

    // Persistent state (key ge_gym_bodybuilding only).
    this.stats = { chest: 0, back: 0, legs: 0, arms: 0, shoulders: 0 };
    this.trained = { chest: false, back: false, legs: false, arms: false, shoulders: false };
    this.totalPoints = 0;
    this.bestScore = 0;
    this.bestWin = false;
    this.achievements = [];
    this.hints = {};
    this._achieved = new Set();
    // New persisted fields (all optional in an old save — see _loadSave).
    this.difficulty = 'intermediate';
    this.cosmetic = 'none'; // equipped cosmetic id, or 'none'
    this.cosmeticsOwned = [];
    this.opponentWins = 0;
    this.compWins = 0;
    this.perfectCount = 0;
    this.goodCount = 0;
    this.missCount = 0;
    this.bestCombo = 0;
    // Round-2 fields (B3 + X3): weight choice + onboarding flag.
    this.weight = 'medium';
    this._pendingWeight = null; // chosen mid-set, applies at the next set
    this.onboarded = false; // first-scoring-rep bonus paid (X3)

    // Session state.
    this.mode = 'train'; // 'train' | 'posing' | 'result'
    this.muscle = 'chest';
    this.reps = 0;
    this.combo = 0;
    this.setsDone = 0;
    this._phase = 0.25; // sweep phase 0..1; marker pos is a triangle wave of it
    // Wall-clock sweep (AAA redesign, WC pattern): the marker phase is
    // derived from performance.now(), never integrated per frame — see
    // _reanchorSweep / _tick. _sweepT0 is the wall-clock origin,
    // _sweepRate the traversals/second from _sweepSpeed(); _pausedAt is
    // set by pause() so resume() can shift _sweepT0 by the paused time.
    this._sweepT0 = 0;
    this._sweepRate = 0;
    this._pausedAt = 0;
    this._keysDown = new Set();

    // Posing state.
    this.poseIndex = 0;
    this.poseTime = 0;
    this.stability = 1;
    this.poseScores = [];
    this.result = null; // { total, win, beatRival, scores, opponent }
    this._resultTimer = 0;
    this.opponent = null; // { name, total, scores } for the current competition

    // Visuals.
    this._popups = [];   // { x, y, text, color, life, size }
    this._confetti = []; // { x, y, vx, vy, color, life }
    this._repAnim = null; // { muscle, t } — 1 on a rep, decays to 0
    this._animTime = 0;   // idle breathing / pulse clock
    this._shake = 0;      // screen shake (miss), decays to 0
    this._flash = null;   // { kind, t } — ring flash around the power bar
    this._trophyT = 0;    // trophy-bounce clock on the result screen
    // Round-2 visuals (B2 + B4): per-pose judge reactions + rep glow.
    this._judgeReactions = []; // per pose: 'nod' | 'shake' | 'tie'
    this._judgesDrawn = false; // set by _drawJudges (harness probe)
    this._rivalDrawn = false; // set per frame in _render (harness probe)
    this._glow = null;    // { kind: 'perfect'|'good', t } — radial glow

    // Loop / quality.
    this.quality = 'high';
    this._dprCap = 1.5;
    this._details = true;
    this.running = false;
    this._paused = false;
    this._rafId = 0;
    this._lastT = 0;
    this._ctx = null;
    this._cssW = 800;
    this._cssH = 450;
    // Rebuild 2026-12-09: steady-tap cooldown (mashing pins stability
    // at 1.0) + its per-tap needle pulse; cached background gradient
    // (rebuilt on resize, not per frame); pose crossfade state.
    this._steadyCooldown = 0;
    this._steadyPulse = 0;
    // AAA redesign: trailing-save timer (see _saveSoon) + shared-athlete
    // load state (see _loadAthlete2d) + DOM tally element (see _syncTally).
    this._saveTimer = 0;
    this._athlete2d = null; // drawAthlete fn once the shared module loads
    this._athlete2dTried = false;
    this._tallyEl = null;
    this._bgGrad = null;
    this._bgGradH = 0;
    this._glowGrad = null;
    this._glowGradKey = '';
    this._poseBlend = null; // { from, to, t } — 200 ms pose crossfade

    // FPS stats.
    this._frameTimes = [];
    this._frameTimeSum = 0; // running sum — no per-frame reduce()
    this._lastFrameMs = 16.7;
    this._calls = 0;
    this._lastCalls = 0;

    this._bound = false;
    this._extraBuilt = false;
    this._handlers = []; // { el, type, fn } for dispose()
    this._onResize = this._onResize.bind(this);
    this._tick = this._tick.bind(this);
  }

  // ---------- save / load ----------

  _loadSave() {
    const s = loadJSON(SAVE_KEY, null);
    if (s && typeof s === 'object') {
      for (const m of MUSCLES) {
        if (typeof s.stats === 'object' && s.stats && typeof s.stats[m.id] === 'number') {
          this.stats[m.id] = clamp(Math.round(s.stats[m.id]), 0, 100);
        }
        if (typeof s.trained === 'object' && s.trained) this.trained[m.id] = !!s.trained[m.id];
      }
      if (typeof s.totalPoints === 'number') this.totalPoints = Math.max(0, Math.floor(s.totalPoints));
      if (typeof s.bestScore === 'number') this.bestScore = Math.max(0, Math.floor(s.bestScore));
      if (typeof s.bestWin === 'boolean') this.bestWin = s.bestWin;
      if (Array.isArray(s.achievements)) this.achievements = s.achievements.filter(function (a) { return typeof a === 'string'; });
      if (s.hints && typeof s.hints === 'object') this.hints = s.hints;
      // New fields: an old (PR #98) save simply has none of these, and
      // every one defaults to the pre-upgrade behaviour.
      if (typeof s.difficulty === 'string' && DIFFICULTIES[s.difficulty]) this.difficulty = s.difficulty;
      if (typeof s.cosmetic === 'string' && (s.cosmetic === 'none' || COSMETICS.some(function (c) { return c.id === s.cosmetic; }))) {
        this.cosmetic = s.cosmetic;
      }
      if (Array.isArray(s.cosmeticsOwned)) {
        this.cosmeticsOwned = s.cosmeticsOwned.filter(function (id) {
          return COSMETICS.some(function (c) { return c.id === id; });
        });
      }
      if (typeof s.opponentWins === 'number') this.opponentWins = Math.max(0, Math.floor(s.opponentWins));
      if (typeof s.compWins === 'number') this.compWins = Math.max(0, Math.floor(s.compWins));
      if (typeof s.perfectCount === 'number') this.perfectCount = Math.max(0, Math.floor(s.perfectCount));
      if (typeof s.goodCount === 'number') this.goodCount = Math.max(0, Math.floor(s.goodCount));
      if (typeof s.missCount === 'number') this.missCount = Math.max(0, Math.floor(s.missCount));
      if (typeof s.bestCombo === 'number') this.bestCombo = Math.max(0, Math.floor(s.bestCombo));
      // Round-2 fields. An old save has neither: weight defaults to
      // Medium (the exact PR #98 tuning) and onboarding is SKIPPED for
      // an existing save (a returning player is not a first-time player);
      // only a brand-new save (no stored record at all) gets onboarding.
      if (typeof s.weight === 'string' && WEIGHTS[s.weight]) this.weight = s.weight;
      if (typeof s.onboarded === 'boolean') this.onboarded = s.onboarded;
      else this.onboarded = true;
    }
    this._achieved = new Set(this.achievements);
    this._refreshCosmetics();
  }

  _save() {
    this.achievements = Array.from(this._achieved);
    saveJSON(SAVE_KEY, {
      stats: this.stats,
      trained: this.trained,
      totalPoints: this.totalPoints,
      bestScore: this.bestScore,
      bestWin: this.bestWin,
      achievements: this.achievements,
      hints: this.hints,
      difficulty: this.difficulty,
      cosmetic: this.cosmetic,
      cosmeticsOwned: this.cosmeticsOwned,
      opponentWins: this.opponentWins,
      compWins: this.compWins,
      perfectCount: this.perfectCount,
      goodCount: this.goodCount,
      missCount: this.missCount,
      bestCombo: this.bestCombo,
      weight: this.weight,
      onboarded: this.onboarded,
    });
  }

  // Trailing save (AAA redesign, WC pattern): doRep used to serialise
  // and write the whole save on every rep — several times a second for a
  // fast tapper. Reps now schedule one write 200 ms after the last rep;
  // set-complete / competition end / pause / achievements still save
  // immediately, and _flushSave() is called on pause so nothing is lost
  // to a tab close. (WC: workout-challenge.js _saveSoon / _flushSave.)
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

  // ---------- derived values ----------

  get level() {
    return 1 + Math.floor(this.totalPoints / 100);
  }

  difficultyConfig() {
    return DIFFICULTIES[this.difficulty] || DIFFICULTIES.intermediate;
  }

  // Effective timing windows + point values for the current weight
  // (B3): difficulty windows scaled by the weight's zone factor, points
  // from the weight table. Medium is exactly the PR #98 math.
  weightConfig() {
    const cfg = this.difficultyConfig();
    const w = WEIGHTS[this.weight] || WEIGHTS.medium;
    return {
      perfectHalf: cfg.perfectHalf * w.zone,
      goodHalf: cfg.goodHalf * w.zone,
      perfectPts: w.perfectPts,
      goodPts: w.goodPts,
    };
  }

  weightLabel() {
    return (WEIGHTS[this.weight] || WEIGHTS.medium).label;
  }

  trainedCount() {
    let n = 0;
    for (const m of MUSCLES) if (this.trained[m.id]) n++;
    return n;
  }

  weakestMuscle() {
    let worst = MUSCLES[0].id;
    let min = 100;
    for (const m of MUSCLES) {
      if (this.stats[m.id] < min) { min = this.stats[m.id]; worst = m.id; }
    }
    return { id: worst, label: this._muscleLabel(worst), value: min };
  }

  physiqueScore() {
    // Average of the 5 stats, with the lowest stat counting double:
    // training everything matters, not just one muscle.
    // NOTE: this double-counting applies ONLY here (the Physique display
    // score). Pose scores use the plain average of their two muscles —
    // see _poseStat / _finishPose. That is deliberate and documented:
    // the "weakest counts double" hint is about the Physique score.
    let sum = 0;
    let min = 100;
    for (const m of MUSCLES) {
      sum += this.stats[m.id];
      if (this.stats[m.id] < min) min = this.stats[m.id];
    }
    return Math.round((sum + min) / 6);
  }

  physiqueTier() {
    const p = this.physiqueScore();
    if (p >= 75) return 'Elite Physique';
    if (p >= 55) return 'Chiselled';
    if (p >= 30) return 'Built';
    if (p >= 10) return 'Getting Started';
    return 'Novice';
  }

  _poseStat(pose) {
    let sum = 0;
    for (const id of pose.muscles) sum += this.stats[id];
    return sum / pose.muscles.length;
  }

  _markerPos() {
    const f = this._phase;
    return f < 0.5 ? f * 2 : 2 - f * 2;
  }

  _now() {
    if (typeof performance !== 'undefined' && performance.now) return performance.now();
    return Date.now();
  }

  // Re-anchor the absolute sweep so the marker stays exactly where it is
  // when the rate changes (difficulty / weight change, rep edge-reset) or
  // the game resumes from pause. WC pattern: workout-challenge.js
  // _reanchorSweep — same formula, same guarantee.
  _reanchorSweep(now) {
    if (!this._sweepRate || this._sweepRate <= 0) return;
    this._sweepT0 = now - (this._phase / this._sweepRate) * 1000;
  }

  // Recompute the sweep rate from the current combo/difficulty/weight and
  // re-anchor, so a rate change never jumps the marker.
  _updateSweepRate(now) {
    this._sweepRate = this._sweepSpeed();
    this._reanchorSweep(now === undefined ? this._now() : now);
  }

  _sweepSpeed() {
    // Marker gets a little faster as the combo grows; difficulty scales it.
    const raw = (0.85 + Math.min(this.combo, 20) * 0.02) * this.difficultyConfig().sweep;
    // Rebuild 2026-12-09: floor the Perfect window at ~1.5 frames of
    // travel (25 ms at 60 fps). At Advanced × Heavy the window was
    // 23 ms (combo 0) / 15 ms (combo 20) — below one frame, and the
    // marker travelled further per frame than the whole Perfect zone,
    // so a Perfect timed to the rendered marker could score Good/Miss
    // through no fault of the player. The cap only binds at the hard
    // extremes (Beginner × Light and Intermediate × Medium are
    // untouched); the hardest combination stays hard, it stops being
    // luck. Window = perfectWidth / (2 × sweep) ≥ 0.025 s, so
    // sweep ≤ perfectHalf × 40.
    return Math.min(raw, this.weightConfig().perfectHalf * 40);
  }

  // Deterministic rival, scaled to the player's level — never random per
  // attempt, so a rematch is a fair rematch and the rival can never be
  // rolled unbeatable. Formula (see GAME-REPORT.md §2):
  //   total = min(205, 118 + (level-1)*12 + (totalPoints % 5)*2)
  //   Level 1: 118–126 · Level 3: 142–150 · Level 5: 166–174 · cap 205.
  // A player who wins the trophy (150+) beats a level-1/2 rival outright
  // and must train up to outscore a higher-level one.
  _opponentFor() {
    const level = this.level;
    const total = Math.min(205, 118 + (level - 1) * 12 + (this.totalPoints % 5) * 2);
    const name = level >= 7 ? 'Champion Cole' : level >= 4 ? 'Iron Ivan' : level >= 2 ? 'Gym Rat Gary' : 'Rookie Rob';
    // Deterministic per-pose split (roughly 34/33/33, nudged by totalPoints).
    const nudge = this.totalPoints % 3;
    const s1 = Math.round(total * (0.34 + (nudge === 0 ? 0.02 : 0)));
    const s2 = Math.round(total * (0.33 + (nudge === 1 ? 0.02 : 0)));
    const s3 = total - s1 - s2;
    return { name: name, total: total, scores: [s1, s2, s3] };
  }

  // ---------- difficulty / cosmetics ----------

  setDifficulty(id) {
    if (!DIFFICULTIES[id]) return false;
    // Rebuild 2026-12-09: difficulty (and therefore pose stability
    // decay, read per-frame) could change mid-pose via the button while
    // KeyD was already blocked — keyboard and button now agree.
    if (this.mode === 'posing') return false;
    if (id === this.difficulty) return true;
    this.difficulty = id;
    this._updateSweepRate(); // wall-clock sweep: new rate, same marker pos
    this._save();
    this._syncUI();
    // Quote the COMBINED effective window (difficulty × weight), not
    // the difficulty alone — the player could not tell that
    // Intermediate × Heavy is Perfect ±3.4% while Beginner × Light is
    // ±7.8% without doing the multiplication.
    this.hooks.onToast('Difficulty: ' + DIFFICULTIES[id].label +
      ' — perfect zone ±' + (this.weightConfig().perfectHalf * 100).toFixed(1) + '% with ' +
      this.weightLabel() + ' weight');
    return true;
  }

  cycleDifficulty() {
    const i = DIFFICULTY_ORDER.indexOf(this.difficulty);
    return this.setDifficulty(DIFFICULTY_ORDER[(i + 1) % DIFFICULTY_ORDER.length]);
  }

  // ---------- weight choice (B3) ----------

  // A weight chosen mid-set applies to the NEXT set (the current set's
  // zones/points must not change under the player); with 0 reps done it
  // applies immediately. Returns false for an unknown id.
  setWeight(id) {
    if (!WEIGHTS[id]) return false;
    // Rebuild 2026-12-09: like difficulty, weight buttons stay live
    // during a pose — ignore the change (it would only become pending,
    // but the buttons must agree with the keyboard path).
    if (this.mode === 'posing') return false;
    if (id === this.weight && this._pendingWeight === null) return true;
    if (this.mode === 'train' && this.reps === 0 && this.combo === 0) {
      this.weight = id;
      this._pendingWeight = null;
      this._updateSweepRate(); // wall-clock sweep: new rate, same marker pos
    } else {
      this._pendingWeight = id;
    }
    const w = WEIGHTS[id];
    this._save();
    this._syncUI();
    this.hooks.onToast('Weight: ' + w.label + ' — perfect +' + w.perfectPts + ', good +' + w.goodPts +
      (this._pendingWeight ? ' (from the next set)' : ''));
    return true;
  }

  _applyPendingWeight() {
    if (this._pendingWeight) {
      this.weight = this._pendingWeight;
      this._pendingWeight = null;
      this._updateSweepRate(); // wall-clock sweep: new rate, same marker pos
    }
  }

  // Rival's physique for the canvas figure (B1): derived from the
  // rival's per-pose split, not a flat total/3 — a rival who is strong
  // in Front Double Biceps visibly has big arms, and one who wins the
  // Lat Spread has a wide back. Legs are in no pose, so they take the
  // rival's overall average. (Rebuild 2026-12-09: was flat total/3 for
  // every muscle, so the figure never reflected the per-pose split.)
  _rivalStats() {
    if (!this.opponent) return { chest: 0, back: 0, legs: 0, arms: 0, shoulders: 0 };
    const s = this.opponent.scores;
    const avg = Math.round((s[0] + s[1] + s[2]) / 3);
    return {
      chest: clamp(Math.round((s[0] + s[1]) / 2), 0, 100),
      back: clamp(s[2], 0, 100),
      legs: clamp(avg, 0, 100),
      arms: clamp(s[0], 0, 100),
      shoulders: clamp(Math.round((s[1] + s[2]) / 2), 0, 100),
    };
  }

  // Per-pose tally rows for the result table (B2). The existing result
  // text line stays the data source — this just re-reads it.
  tallyRows() {
    if (!this.result) return [];
    return POSES.map(function (p, i) {
      return {
        pose: p.name,
        you: this.result.scores[i] !== undefined ? this.result.scores[i] : null,
        rival: this.result.opponent ? this.result.opponent.scores[i] : null,
      };
    }, this);
  }

  // Judge reactions so far (B2): one entry per finished pose.
  judgeReactions() {
    return this._judgeReactions.slice();
  }

  // Glow radius factor behind the figure (B4): Perfect gold is larger
  // than Good teal; 0 when no glow is active. Harness probe.
  _glowRadiusFactor() {
    if (!this._glow) return 0;
    return this._glow.kind === 'perfect' ? 4.5 : 3.4;
  }

  _refreshCosmetics() {
    const earned = [];
    if (this.totalPoints >= 50) earned.push('headband');
    if (this.compWins >= 1) earned.push('gold-belt');
    if (this.physiqueScore() >= 70) earned.push('cape');
    if (this.bestCombo >= 15) earned.push('wristbands');
    if (this.opponentWins >= 1) earned.push('sunglasses');
    let changed = false;
    for (const id of earned) {
      if (this.cosmeticsOwned.indexOf(id) === -1) {
        this.cosmeticsOwned.push(id);
        changed = true;
        const c = COSMETICS.filter(function (x) { return x.id === id; })[0];
        if (c) this._checkAchievement('cosmetic-' + id, true, 'Unlocked: ' + c.label);
      }
    }
    if (this.cosmetic !== 'none' && this.cosmeticsOwned.indexOf(this.cosmetic) === -1) {
      this.cosmetic = 'none';
      changed = true;
    }
    return changed;
  }

  equipCosmetic(id) {
    if (id === 'none') {
      this.cosmetic = 'none';
      this._save();
      this._syncUI();
      return true;
    }
    if (this.cosmeticsOwned.indexOf(id) === -1) {
      const c = COSMETICS.filter(function (x) { return x.id === id; })[0];
      this.hooks.onToast(c ? c.label + ' is locked — ' + c.unlock : 'Cosmetic locked');
      return false;
    }
    this.cosmetic = id;
    this._sfx('click');
    this._save();
    this._syncUI();
    return true;
  }

  cycleCosmetic() {
    const options = ['none'].concat(this.cosmeticsOwned);
    const i = options.indexOf(this.cosmetic);
    const next = options[(i + 1) % options.length];
    this.equipCosmetic(next);
    const c = COSMETICS.filter(function (x) { return x.id === next; })[0];
    this.hooks.onToast(next === 'none' ? 'Look: Default' : 'Look: ' + (c ? c.label : next));
    return next;
  }

  // ---------- init / lifecycle ----------

  async init() {
    this._loadSave();
    if (!this.canvas) throw new Error('Bodybuilding canvas not found.');
    this._ctx = this.canvas.getContext('2d');
    if (!this._ctx) throw new Error('Canvas 2D is not available in this browser.');
    this._resize();
    this._bindButtons();
    this._buildExtraControls();
    this._loadAthlete2d(); // fire-and-forget: local figure until it lands
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', this._onResize);
    }
    this._syncUI();
    // Sync the shared HUD with the current coin balance.
    try { this.hooks.onCoins(loadCoins()); } catch (e) { /* ignore */ }
    if (!this.hints.space) {
      // Shown once via toast; the on-canvas hint keeps drawing until the
      // first perfect rep, when hints.space is set (see doRep).
      this.hooks.onToast('Press SPACE (or tap REP) when the marker is in the green zone!');
    }
    return this;
  }

  _bindButtons() {
    if (this._bound) return;
    this._bound = true;
    const on = (id, type, fn) => {
      const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
      if (!el) return;
      // Rebuild 2026-12-09: blur the button after its click. A focused
      // button owns Space/Enter (the shell returns early for them), so
      // after tapping REP / a muscle / Compete, the next Space press
      // re-triggered the button instead of doing a rep. The shell blurs
      // its Gym buttons the same way.
      const wrapped = function () {
        fn();
        try { el.blur(); } catch (e) { /* ignore */ }
      };
      el.addEventListener(type, wrapped);
      this._handlers.push({ el: el, type: type, fn: wrapped });
    };
    const self = this;
    on('btn-play-bodybuilding', 'click', function () {
      self._ensureAudio();
      self._sfx('click');
      self.start();
    });
    on('bb-btn-rep', 'click', function () {
      self._ensureAudio();
      self.doRep();
    });
    for (const m of MUSCLES) {
      on('bb-muscle-' + m.id, 'click', (function (id) {
        return function () {
          self._ensureAudio();
          self.selectMuscle(id);
        };
      })(m.id));
    }
    on('bb-btn-compete', 'click', function () {
      self._ensureAudio();
      self.startCompetition();
    });
    // Tapping the canvas itself counts as a rep / steady tap — big target.
    // AAA redesign (WC pattern): ignore right-clicks (pointerdown has no
    // button check) and taps in the top HUD strip — the canvas-drawn HUD
    // (Physique / centre line / weakest / projected, see _hudStripHeight)
    // is not a tap target, so a tap aimed at it must not score a phantom
    // rep. (WC: workout-challenge.js canvas pointerdown guard.)
    if (this.canvas && this.canvas.addEventListener) {
      const fn = function (e) {
        if (e && e.button !== undefined && e.button !== 0) return;
        if (e && e.clientY !== undefined && self.canvas.getBoundingClientRect) {
          try {
            const rect = self.canvas.getBoundingClientRect();
            if (e.clientY - rect.top < self._hudStripHeight()) return;
          } catch (err) { /* fall through to the rep */ }
        }
        self._ensureAudio();
        self.doRep();
      };
      this.canvas.addEventListener('pointerdown', fn);
      this._handlers.push({ el: this.canvas, type: 'pointerdown', fn: fn });
    }
  }

  // Difficulty + look controls. The HTML panel has no buttons for these
  // (this job may not edit the HTML), so they are created here from JS
  // and appended next to the REP button; if the panel DOM is not there
  // (harness / headless stub) they are simply skipped — the same actions
  // stay available on keys D (difficulty) and V (look).
  _buildExtraControls() {
    if (this._extraBuilt) return;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    let anchor = null;
    try {
      const rep = document.getElementById('bb-btn-rep');
      anchor = rep && rep.parentElement ? rep.parentElement : null;
      if (!anchor) {
        const m0 = document.getElementById('bb-muscle-chest');
        anchor = m0 && m0.parentElement && m0.parentElement.parentElement
          ? m0.parentElement.parentElement : null;
      }
    } catch (e) { anchor = null; }
    if (!anchor || typeof anchor.appendChild !== 'function') return;
    // Rebuild 2026-12-09: remove any stale rows a previous instance
    // left behind (belt-and-braces for the dispose fix below — a row
    // must never be appended twice with duplicate ids).
    try {
      const staleDiff = document.getElementById('bb-btn-difficulty');
      if (staleDiff && staleDiff.parentElement && staleDiff.parentElement.parentElement) {
        staleDiff.parentElement.parentElement.removeChild(staleDiff.parentElement);
      }
      const staleW = document.getElementById('bb-weight-light');
      if (staleW && staleW.parentElement && staleW.parentElement.parentElement) {
        staleW.parentElement.parentElement.removeChild(staleW.parentElement);
      }
    } catch (e) { /* ignore */ }
    this._extraBuilt = true;
    const self = this;
    const row = document.createElement('div');
    row.className = 'bb-extra-row';
    const mkBtn = function (id, text, fn) {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = id;
      b.className = 'btn-ghost bb-extra-btn';
      b.textContent = text;
      const wrapped = function () {
        self._ensureAudio();
        fn();
        try { b.blur(); } catch (e) { /* ignore */ } // see _bindButtons
      };
      b.addEventListener('click', wrapped);
      self._handlers.push({ el: b, type: 'click', fn: wrapped });
      return b;
    };
    row.appendChild(mkBtn('bb-btn-difficulty', 'Difficulty: ' + this.difficultyConfig().label + ' (D)', function () {
      self.cycleDifficulty();
    }));
    row.appendChild(mkBtn('bb-btn-cosmetic', 'Look: Default (V)', function () {
      self.cycleCosmetic();
    }));
    anchor.appendChild(row);
    // Weight row (B3): Light / Medium / Heavy, game-built like the D/V
    // buttons above. Appended to the same anchor (the REP button's
    // parent), i.e. next to the muscle row controls.
    const wrow = document.createElement('div');
    wrow.className = 'bb-extra-row bb-weight-row';
    this._weightBtns = {};
    for (const id of WEIGHT_ORDER) {
      const b = mkBtn('bb-weight-' + id, WEIGHTS[id].label, (function (wid) {
        return function () { self.setWeight(wid); };
      })(id));
      b.classList.add('bb-weight-btn');
      wrow.appendChild(b);
      this._weightBtns[id] = b;
    }
    anchor.appendChild(wrow);
    this._weightRow = wrow;
    this._extraRow = row;
    // Keep direct references: _syncUI updates these labels, and
    // getElementById is not the only way the buttons should be reachable.
    this._diffBtn = row.children[0] || null;
    this._cosBtn = row.children[1] || null;
    this._buildGoalsPanel();
    this._buildTallyPanel();
  }

  // Goals panel (rebuild 2026-12-09): the cosmetics' unlock conditions
  // and the achievement chase were only discoverable via refusal toasts
  // or the shell's progress section. This read-only block lists the five
  // cosmetics with owned/locked state and the next achievements with
  // live progress, updated by _syncGoals() on every _syncUI().
  _buildGoalsPanel() {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    try {
      const stale = document.getElementById('bb-goals');
      if (stale && stale.parentElement) stale.parentElement.removeChild(stale);
      const stats = document.querySelector('.bb-stats');
      if (!stats) return;
      const el = document.createElement('div');
      el.id = 'bb-goals';
      el.className = 'bb-goals';
      el.innerHTML = '<p class="bb-goals-title">Goals</p>' +
        '<ul class="bb-goals-list" id="bb-goals-cosmetics"></ul>' +
        '<ul class="bb-goals-list" id="bb-goals-achievements"></ul>';
      stats.appendChild(el);
      this._goalsEl = el;
    } catch (e) { /* goals panel is optional */ }
  }

  // Result tally DOM copy (AAA redesign): the canvas result clears after
  // 6 s, so the numbers also live in this game-built element under
  // #bb-last-rep's parent (.bb-stats) — it survives the auto-return and
  // is overwritten by the next competition. Built like _buildGoalsPanel;
  // it uses the existing 'bb-goals' class (worker S may add dedicated
  // .bb-result-tally styling) and minimal inline display toggling only.
  _buildTallyPanel() {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    try {
      const stale = document.getElementById('bb-result-tally');
      if (stale && stale.parentElement) stale.parentElement.removeChild(stale);
      const last = document.getElementById('bb-last-rep');
      const parent = last && last.parentElement ? last.parentElement : null;
      if (!parent || typeof parent.appendChild !== 'function') return;
      const el = document.createElement('div');
      el.id = 'bb-result-tally';
      el.className = 'bb-goals';
      el.style.display = 'none';
      parent.appendChild(el);
      this._tallyEl = el;
    } catch (e) { /* tally panel is optional */ }
  }

  // Fill the DOM tally from the finished competition result. Called once
  // per competition (not on every _syncUI) — the copy must outlive the
  // canvas result, so _toTrain() deliberately does NOT clear it.
  _syncTally() {
    const el = this._tallyEl || (typeof document !== 'undefined' ? document.getElementById('bb-result-tally') : null);
    if (!el || !this.result) return;
    const r = this.result;
    const rows = this.tallyRows();
    const reward = (r.win ? 50 : 10) + (r.beatRival ? 25 : 0);
    let html = '<p class="bb-goals-title">' + (r.win ? 'Competition won!' : 'Competition result') + '</p><ul class="bb-goals-list">';
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      html += '<li>' + row.pose + ': you ' + row.you + ' vs ' +
        (r.opponent ? r.opponent.name + ' ' : '') +
        (row.rival !== null && row.rival !== undefined ? row.rival : '—') + '</li>';
    }
    html += '</ul><p>Total: ' + r.total + ' / ' + WIN_SCORE + ' to win the trophy</p>';
    if (r.opponent) {
      html += '<p>Rival ' + r.opponent.name + ': ' + r.opponent.total + ' — ' +
        (r.beatRival ? 'you beat the rival! +25 coins' : 'rival beat you this time') + '</p>';
    }
    html += '<p>Coins: +' + reward + ' coins</p>';
    el.innerHTML = html;
    el.style.display = '';
  }

  _syncGoals() {
    if (typeof document === 'undefined') return;
    const cosEl = document.getElementById('bb-goals-cosmetics');
    if (cosEl) {
      const self = this;
      cosEl.innerHTML = COSMETICS.map(function (c) {
        const owned = self.cosmeticsOwned.indexOf(c.id) !== -1;
        const equipped = self.cosmetic === c.id;
        return '<li>' + (owned ? '✓ ' : '🔒 ') + c.label + ' — ' + c.unlock +
          (equipped ? ' (wearing)' : '') + '</li>';
      }).join('');
    }
    const achEl = document.getElementById('bb-goals-achievements');
    if (achEl) {
      const chase = [
        { id: 'points-100', label: '100 muscle points', cur: this.totalPoints, target: 100 },
        { id: 'perfect-50', label: '50 perfect reps', cur: this.perfectCount, target: 50 },
        { id: 'combo-20', label: 'Combo ×20', cur: this.bestCombo, target: 20 },
        { id: 'physique-80', label: 'Physique 80', cur: this.physiqueScore(), target: 80 },
        { id: 'trophy-3', label: '3 competition wins', cur: this.compWins, target: 3 },
      ];
      const todo = chase.filter(function (a) { return a.cur < a.target; }).slice(0, 3);
      achEl.innerHTML = todo.length
        ? todo.map(function (a) {
          return '<li>' + a.label + ': ' + a.cur + ' / ' + a.target + '</li>';
        }).join('')
        : '<li>All goals complete — champion!</li>';
    }
  }

  _ensureAudio() {
    const a = this.hooks.audio;
    if (a && typeof a.ensure === 'function') {
      try { a.ensure(); } catch (e) { /* ignore */ }
    }
  }

  // Shared 2D athlete (AAA redesign, DESIGN.md §3): resolve drawAthlete
  // once; a missing module leaves _athlete2d null and the local figure
  // is used. Never awaited in init() — the game must start even if the
  // module has not landed yet.
  _loadAthlete2d() {
    if (this._athlete2dTried) return;
    this._athlete2dTried = true;
    const self = this;
    _importAthlete2d().then(function (fn) {
      self._athlete2d = fn;
    });
  }

  // Canvas-drawn top HUD strip height (see _render): taps above this
  // line are not reps. Narrow canvases stack the HUD on two rows.
  _hudStripHeight() {
    return this._cssW < 520 ? 84 : 64;
  }

  start() {
    if (this.running && !this._paused) return;
    this._hideOverlay();
    this._resize();
    this.running = true;
    this._paused = false;
    this._lastT = this._now();
    // Wall-clock sweep: (re-)anchor the marker at its current phase, so
    // a resume never jumps it. pause()/resume() shift _sweepT0 by the
    // paused time first; re-anchoring here is consistent with that shift.
    this._updateSweepRate(this._lastT);
    if (typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(this._tick);
    }
  }

  pause() {
    this._paused = true;
    this.running = false;
    this._pausedAt = this._now();
    if (this._rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
    }
    this._rafId = 0;
    this._flushSave(); // trailing rep save lands now, not 200 ms later
  }

  resume() {
    if (!this._paused && this.running) return;
    // Shift the absolute sweep by the paused duration, or the marker
    // would jump forward by the paused time (WC pattern).
    const now = this._now();
    const pausedMs = this._pausedAt ? now - this._pausedAt : 0;
    if (pausedMs > 0 && this._sweepT0) this._sweepT0 += pausedMs;
    this._pausedAt = 0;
    this.start();
  }

  stop() {
    this.pause();
    if (typeof window !== 'undefined' && window.removeEventListener) {
      window.removeEventListener('resize', this._onResize);
    }
  }

  dispose() {
    this.stop();
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = 0;
    }
    for (const h of this._handlers) {
      try { h.el.removeEventListener(h.type, h.fn); } catch (e) { /* ignore */ }
    }
    this._handlers = [];
    // Rebuild 2026-12-09 (P0): dispose used to remove the listeners and
    // reset the flag but NEVER removed the DOM rows _buildExtraControls
    // created — the shell re-boots on every tab switch, so each BB visit
    // stacked another Difficulty/Look row and weight row with duplicate
    // ids and stale labels. The rows (and the goals panel) are removed
    // here, so one set of rows exists after any number of visits.
    try {
      if (this._extraRow && this._extraRow.parentElement) this._extraRow.parentElement.removeChild(this._extraRow);
      if (this._weightRow && this._weightRow.parentElement) this._weightRow.parentElement.removeChild(this._weightRow);
      if (this._goalsEl && this._goalsEl.parentElement) this._goalsEl.parentElement.removeChild(this._goalsEl);
      if (this._tallyEl && this._tallyEl.parentElement) this._tallyEl.parentElement.removeChild(this._tallyEl);
    } catch (e) { /* ignore */ }
    this._extraRow = null;
    this._weightRow = null;
    this._goalsEl = null;
    this._tallyEl = null;
    this._diffBtn = null;
    this._cosBtn = null;
    this._weightBtns = {};
    this._bound = false;
    this._extraBuilt = false;
    this._ctx = null;
  }

  setQuality(q) {
    const next = q === 'low' || q === 'medium' ? q : 'high';
    this.quality = next;
    this._dprCap = next === 'low' ? 1 : next === 'medium' ? 1.25 : 1.5;
    this._details = next !== 'low';
    this._resize();
  }

  getState() {
    return { level: this.level, difficulty: this.difficulty, physique: this.physiqueScore(), weight: this.weight, onboarded: this.onboarded };
  }

  // X3: pulse the REP button until the first scoring rep. The class is
  // defined in games.css by the cross-game agent; adding/removing it here
  // is a no-op if the stylesheet has not landed yet.
  _syncRepPulse() {
    if (typeof document === 'undefined') return;
    const rep = document.getElementById('bb-btn-rep');
    if (!rep || !rep.classList) return;
    if (this.onboarded) rep.classList.remove('pulse-hint');
    else rep.classList.add('pulse-hint');
  }

  _removeRepPulse() {
    if (typeof document === 'undefined') return;
    const rep = document.getElementById('bb-btn-rep');
    if (rep && rep.classList) rep.classList.remove('pulse-hint');
  }

  // C1 juice: briefly scale-pop the trained muscle's points counter
  // (#bb-statval-<muscle>) when it increases. Same remove/reflow/
  // re-add re-trigger as the Workout Challenge combo pop.
  _popPoints() {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('bb-statval-' + this.muscle);
    if (!el || !el.classList) return;
    el.classList.remove('bb-pop');
    void el.offsetWidth; // reflow: re-adding the class restarts the animation
    el.classList.add('bb-pop');
  }

  // C1 juice: brief gold flash over the frame on a Perfect rep — an
  // overlay on the timing-bar container (.bb-frame, the canvas's
  // parent), opacity-only, so it never moves layout or blocks taps.
  _flashPerfect() {
    const frame = this.canvas && this.canvas.parentElement;
    if (!frame || !frame.classList) return;
    frame.classList.remove('bb-perfect-flash');
    void frame.offsetWidth; // reflow: re-adding the class restarts the animation
    frame.classList.add('bb-perfect-flash');
  }

  clearKeys() {
    this._keysDown.clear();
  }

  // ---------- input (contract: shell forwards gameplay keys) ----------

  onKeyDown(code) {
    // Guard against key auto-repeat: one press = one action.
    if (this._keysDown.has(code)) return;
    this._keysDown.add(code);
    if (!this.running || this._paused) return;
    if (code === 'Space') {
      this.doRep();
    } else if (typeof code === 'string' && code.indexOf('Digit') === 0) {
      const n = Number(code.slice(5));
      if (n >= 1 && n <= MUSCLES.length) this.selectMuscle(MUSCLES[n - 1].id);
    } else if (code === 'KeyC') {
      this.startCompetition();
    } else if (code === 'KeyD' && this.mode !== 'posing') {
      this.cycleDifficulty();
    } else if (code === 'KeyV') {
      this.cycleCosmetic();
    } else if (code === 'KeyR') {
      if (this.mode === 'result') this.startCompetition(); // rematch the rival
      else if (this.mode === 'train') this.restartSet();
    } else if (code === 'Enter' && this.mode === 'result') {
      this._toTrain();
    }
  }

  onKeyUp(code) {
    this._keysDown.delete(code);
  }

  // ---------- gameplay ----------

  selectMuscle(id) {
    if (!this.stats.hasOwnProperty(id)) return;
    if (this.mode === 'posing') {
      this.hooks.onToast('Finish the pose first — no switching mid-competition');
      return;
    }
    // Rebuild 2026-12-09: switching on the result screen reset reps /
    // combo and toasted "Set reset" while the tally was still drawn.
    // The first SPACE/REP press returns to training; only then can the
    // muscle change.
    if (this.mode === 'result') {
      this.hooks.onToast('Result showing — press SPACE to keep training first');
      return;
    }
    if (id !== this.muscle) {
      // A set belongs to one muscle: switching starts a fresh set.
      if (this.reps > 0) {
        this.reps = 0;
        this.combo = 0;
        this._applyPendingWeight(); // B3: a fresh set uses the new weight
        this.hooks.onToast('Set reset — training ' + this._muscleLabel(id) + ' now');
      }
      this.muscle = id;
      this._sfx('click');
      this._syncUI();
    }
  }

  restartSet() {
    if (this.mode !== 'train') return;
    if (this.reps === 0 && this.combo === 0) return;
    this.reps = 0;
    this.combo = 0;
    this._applyPendingWeight(); // B3: a restarted set uses the new weight
    this.hooks.onToast('Set restarted — 0 / 10 reps');
    this._syncUI();
  }

  _muscleLabel(id) {
    for (const m of MUSCLES) if (m.id === id) return m.label;
    return id;
  }

  doRep() {
    if (!this.running || this._paused) return;
    if (this.mode === 'posing') {
      this._steadyTap();
      return;
    }
    if (this.mode === 'result') {
      this._toTrain();
      return;
    }
    if (this.mode !== 'train') return;

    const wc = this.weightConfig(); // B3: zones/points for the chosen weight
    const pos = this._markerPos();
    const d = Math.abs(pos - 0.5);
    let pts = 0;
    let kind = 'miss';
    // 1e-9 epsilon: the triangle-wave position is floating-point, so a
    // marker exactly on a zone edge (d = 0.04500000000000001) must still
    // count as inside the zone.
    if (d <= wc.perfectHalf + 1e-9) {
      pts = wc.perfectPts;
      kind = 'perfect';
      this.combo += 1;
      this.perfectCount += 1;
    } else if (d <= wc.goodHalf + 1e-9) {
      pts = wc.goodPts;
      kind = 'good';
      this.combo += 1; // FIX: good builds the combo too (was: left untouched)
      this.goodCount += 1;
    } else {
      this.combo = 0;
      this.missCount += 1;
    }
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    // Readable timing feedback: what the last rep scored and how far
    // the marker was from the centre of the zone.
    this._lastRep = { kind: kind, pts: pts, offset: d };

    // FIX: a muscle only counts as "trained" once it has scored a point.
    // Before, 10 misses (0 points) still unlocked the competition.
    if (pts > 0) this.trained[this.muscle] = true;
    this.reps += 1;
    if (pts > 0) {
      this.stats[this.muscle] = clamp(this.stats[this.muscle] + pts, 0, 100);
      this.totalPoints += pts;
    }
    // C1 juice (enhancement round): pop the trained muscle's points
    // counter on a points increase, and flash the frame on a Perfect —
    // both class toggles only (see games.css for the transform/
    // opacity-only animations). The canvas-drawn Perfect/Good glow is
    // untouched; the flash is only the brief panel wash on top of it.
    if (pts > 0) this._popPoints();
    if (kind === 'perfect') this._flashPerfect();
    // Distinct rep animation for the trained muscle (see _drawFigure).
    this._repAnim = { muscle: this.muscle, t: 1 };
    // Re-randomise the sweep so the next rep cannot be rhythm-tapped.
    // Rebuild 2026-12-09: was Math.random() over the whole sweep, so a
    // rep could start with the marker already inside (a free window) or
    // just past (a denied one), decided by the RNG with no telegraph.
    // Now the marker starts at an edge and approaches the zone: left
    // edge on even reps, right edge on odd reps — fair, readable, and
    // the approach direction alternates so it is not pure rhythm.
    // AAA redesign (wall-clock): the edge is set by re-anchoring the
    // sweep origin — the rate is recomputed first (the combo just
    // changed, and the rate depends on it), then _reanchorSweep makes
    // the next tick derive the edge phase from the wall clock.
    this._phase = (this.reps % 2 === 0) ? 0 : 0.5;
    this._updateSweepRate(this._now());

    if (kind === 'perfect') {
      this._sfx('perfect');
      this._popup('PERFECT +' + pts, '#fbbf24', 26);
      this._flash = { kind: kind, t: 1 };
      this._glow = { kind: 'perfect', t: 1 }; // B4: gold glow, larger
      // Small gold burst at the marker (Phaser explode-emitter pattern).
      const barX = this._cssW * 0.08;
      const barW = this._cssW * 0.84;
      this._spawnBurst(barX + pos * barW, this._cssH * 0.80 + 13, '#fbbf24', 10);
      if (this.combo > 0 && this.combo % 10 === 0) this._sfx('success'); // combo milestone fanfare
    } else if (kind === 'good') {
      this._sfx('good');
      this._popup('Good +' + pts, '#5eead4', 20);
      this._flash = { kind: kind, t: 1 };
      this._glow = { kind: 'good', t: 1 }; // B4: teal glow, smaller
    } else {
      this._sfx('fail');
      this._popup('MISS', '#ef4444', 18);
      this._shake = 1;
      this._flash = { kind: kind, t: 1 };
      this._glow = null;
    }

    // Rebuild 2026-12-09: the first-time canvas hint retires on the
    // first SCORING rep (Good or Perfect), not only on the first
    // Perfect — a Good-only beginner kept the starter hint forever.

    if (!this.hints.space && pts > 0) {
      this.hints.space = true; // first scoring rep: canvas hint retires
      this._saveSoon();
    }

    // X3 onboarding: the FIRST scoring rep pays a one-time +5 coin
    // "first rep" bonus via economy, then the REP pulse is removed and
    // the flag is persisted. Old saves skip this (onboarded=true on load).
    if (!this.onboarded && pts > 0) {
      this.onboarded = true;
      this._awardCoins(5);
      this.hooks.onToast('First rep! +5 coins bonus');
      this._removeRepPulse();
      this._saveSoon();
    }

    this._checkAchievement('points-100', this.totalPoints >= 100, 'First 100 muscle points');
    this._checkAchievement('perfect-50', this.perfectCount >= 50, '50 perfect reps');
    this._checkAchievement('combo-10', this.combo >= 10, 'Perfect 10 combo');
    this._checkAchievement('combo-20', this.combo >= 20, 'Combo x20 — unstoppable');
    this._checkAchievement('balanced', MUSCLES.every(function (m) { return this.stats[m.id] >= 50; }, this), 'Balanced physique — all muscles 50+');
    this._checkAchievement('physique-80', this.physiqueScore() >= 80, 'Physique 80 — elite');
    this._refreshCosmetics();

    if (this.reps >= REPS_PER_SET) this._completeSet();
    this._maybeSymmetryHint();
    this._saveSoon(); // trailing 200 ms save — never synchronous per rep
    this._syncUI();
  }

  _completeSet() {
    const bonus = Math.min(this.combo, 10);
    const reward = 10 + bonus;
    this.setsDone += 1;
    const total = this._awardCoins(reward);
    this._sfx('coin');
    this.hooks.onToast('Set complete: +' + reward + ' coins' + (bonus > 0 ? ' (combo bonus +' + bonus + ')' : ''));
    this._popup('+' + reward + ' COINS', '#fbbf24', 22);
    this.reps = 0;
    this._applyPendingWeight(); // B3: the next set uses the chosen weight
    // NOTE: the combo is deliberately NOT reset here (change vs PR #98,
    // which reset it). A combo is a scoring streak: it ends on a miss, a
    // muscle switch or a restart — not on finishing a set. Resetting it
    // every 10 reps would cap every combo at 10 and make the combo-20
    // achievement and the wristbands unlock (best combo 15+) unreachable.
    this._checkAchievement('first-set', true, 'First set complete');
    this._save();
    this._syncUI();
    return total;
  }

  _awardCoins(n) {
    let total = 0;
    try {
      total = addCoins(n);
    } catch (e) {
      total = loadCoins();
    }
    try { this.hooks.onCoins(total); } catch (e) { /* ignore */ }
    return total;
  }

  _steadyTap() {
    // AAA redesign: one accepted tap per 500 ms (was 400 ms), +0.14
    // steadiness (was +0.18), against decay 0.11–0.20/s (was 0.07–0.14/s).
    // A 3 s hold now needs ~4-5 well-timed taps instead of ~2: at
    // Intermediate decay 0.16/s the hold drains 0.48 over 3 s, so 4 taps
    // (+0.56) hold ~1.0 while 2 taps (+0.28) end near 0.8. Mashing still
    // cannot pin stability — the cooldown is the rate limit. Each
    // accepted tap pulses the needle so the player sees it land.
    if (this._steadyCooldown > 0) return;
    this._steadyCooldown = 0.5;
    this.stability = clamp(this.stability + 0.14, 0, 1);
    this._steadyPulse = 1;
    this._sfx('click');
  }

  // Small gold burst at (x, y) on the canvas — Phaser pattern:
  // game objects/particle emitter/explode emitter.js (emitter.explode).
  // Reuses the existing _confetti array, so no new system is needed.
  _spawnBurst(x, y, color, n) {
    for (let i = 0; i < (n || 10); i++) {
      this._confetti.push({
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * 260,
        vy: -40 - Math.random() * 140,
        color: color || '#fbbf24',
        life: 0.7 + Math.random() * 0.4,
      });
    }
  }

  startCompetition() {
    if (!this.running || this._paused) return false;
    if (this.mode === 'posing') return false;
    if (this.mode === 'result') {
      // Rematch from the result screen: fresh competition, same rival
      // rules (the rival is re-derived from the current level).
      this._toTrain();
    }
    if (this.trainedCount() < 3) {
      this._sfx('fail');
      this.hooks.onToast('Competition locked — train at least 3 muscle groups first (' + this.trainedCount() + '/3)');
      return false;
    }
    this.mode = 'posing';
    this.poseIndex = 0;
    this.poseTime = 0;
    this.stability = 1;
    this.poseScores = [];
    this.result = null;
    this._judgeReactions = []; // B2: fresh reactions per competition
    this.opponent = this._opponentFor();
    this._sfx('click');
    this.hooks.onToast('Pose 1/3: ' + POSES[0].name + ' — tap REP / SPACE to steady yourself! Rival: ' +
      this.opponent.name + ' (' + this.opponent.total + ' pts to beat)');
    this._syncUI();
    return true;
  }

  _finishPose() {
    const pose = POSES[this.poseIndex];
    const score = Math.round(this._poseStat(pose) * this.stability);
    this.poseScores.push(score);
    if (score >= 60) this._sfx('success');
    else this._sfx('fail');
    const rivalScore = this.opponent ? this.opponent.scores[this.poseIndex] : null;
    // B2: the judges react to this pose — nod when the player won it,
    // shake when the rival did, tie on equal scores.
    this._judgeReactions.push(rivalScore === null || rivalScore === undefined
      ? 'tie' : score > rivalScore ? 'nod' : score < rivalScore ? 'shake' : 'tie');
    this.hooks.onToast(pose.name + ': you ' + score + (rivalScore !== null && rivalScore !== undefined ? ' — ' + this.opponent.name + ' ' + rivalScore : '') + ' points');
    // Rebuild 2026-12-09: 200 ms crossfade into the next pose (Phaser
    // pattern: animation/chained animation.js — chained pose animations
    // with an on-complete step) instead of snapping the figure.
    if (this.poseIndex + 1 < POSES.length) {
      this._poseBlend = { from: POSES[this.poseIndex].id, to: POSES[this.poseIndex + 1].id, t: 0 };
    }
    this.poseIndex += 1;
    this.poseTime = 0;
    this.stability = 1;
    if (this.poseIndex >= POSES.length) {
      this._finishCompetition();
    } else {
      this.hooks.onToast('Pose ' + (this.poseIndex + 1) + '/3: ' + POSES[this.poseIndex].name + ' — hold steady!');
    }
    this._syncUI();
  }

  _finishCompetition() {
    let total = 0;
    for (const s of this.poseScores) total += s;
    const win = total >= WIN_SCORE;
    // Tie rule (documented, rebuild 2026-12-09): matching the rival's
    // total COUNTS as beating the rival — the player must reach the
    // rival's total to beat them, so a tie goes to the challenger.
    // A tied single pose is still a tie in the judge reaction (see
    // _finishPose) — the two are different things on purpose.
    const beatRival = this.opponent ? total >= this.opponent.total : false;
    if (total > this.bestScore) this.bestScore = total;
    if (win) { this.bestWin = true; this.compWins += 1; }
    if (beatRival) this.opponentWins += 1;
    // Trophy payout is unchanged (+50 win / +10 loss); beating the rival
    // adds +25 on top. Neither payout depends on the other.
    const reward = (win ? 50 : 10) + (beatRival ? 25 : 0);
    this._awardCoins(reward);
    this.mode = 'result';
    this.result = { total: total, win: win, beatRival: beatRival, scores: this.poseScores.slice(), opponent: this.opponent };
    this._resultTimer = 0;
    this._trophyT = 0;
    this._syncTally(); // DOM copy outlives the 6 s canvas auto-return
    if (win) {
      this._sfx('success');
      this._sfx('coin');
      this.hooks.onToast('🏆 You won the competition! +' + reward + ' coins' + (beatRival ? ' — you beat ' + this.opponent.name + ' too!' : ''));
      this._checkAchievement('comp-win', true, 'Competition won');
      if (this.compWins >= 3) this._checkAchievement('trophy-3', true, '3 competition wins');
      if (this._details) this._spawnConfetti();
    } else {
      this._sfx('fail');
      this.hooks.onToast('Total ' + total + ' — need ' + WIN_SCORE + ' to win. Train more and try again! +' + reward + ' coins');
    }
    if (beatRival) this._checkAchievement('rival-beaten', true, 'Beat your rival');
    this._refreshCosmetics();
    this._save();
    this._syncUI();
  }

  _toTrain() {
    this.mode = 'train';
    this.result = null;
    this.poseScores = [];
    this._syncUI();
  }

  _maybeSymmetryHint() {
    if (this.hints.symmetry) return;
    if (this.trainedCount() >= 3) {
      let min = 100;
      for (const m of MUSCLES) if (this.stats[m.id] < min) min = this.stats[m.id];
      if (min < 15) {
        this.hints.symmetry = true;
        this.hooks.onToast('Train all 5 groups for symmetry — your weakest muscle counts double in your Physique score!');
        this._save();
      }
    }
  }

  _checkAchievement(id, earned, text) {
    if (!earned || this._achieved.has(id)) return;
    this._achieved.add(id);
    this._save();
    try { this.hooks.onAchievement(id, text); } catch (e) { /* ignore */ }
  }

  // ---------- UI sync ----------

  _hideOverlay() {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('bb-overlay');
    if (el) el.classList.add('overlay-hidden');
  }

  _syncUI() {
    if (typeof document === 'undefined') return;
    const $ = function (id) { return document.getElementById(id); };
    for (const m of MUSCLES) {
      const btn = $('bb-muscle-' + m.id);
      if (btn) {
        btn.setAttribute('aria-pressed', String(this.muscle === m.id));
        if (this.muscle === m.id) btn.classList.add('bb-active');
        else btn.classList.remove('bb-active');
      }
      const val = $('bb-statval-' + m.id);
      if (val) val.textContent = String(this.stats[m.id]);
      const bar = $('bb-statbar-' + m.id);
      if (bar) {
        bar.style.width = this.stats[m.id] + '%';
        if (typeof bar.setAttribute === 'function') bar.setAttribute('aria-valuenow', String(this.stats[m.id]));
      }
      // The number on the muscle button itself, so the player sees the
      // value while choosing a group.
      const mv = $('bb-muscleval-' + m.id);
      if (mv) mv.textContent = String(this.stats[m.id]);
    }
    const comp = $('bb-btn-compete');
    if (comp) {
      comp.disabled = this.trainedCount() < 3 || this.mode === 'posing';
      comp.textContent = this.mode === 'posing'
        ? 'Posing… (' + (this.poseIndex + 1) + '/3)'
        : this.trainedCount() < 3
          ? 'Enter Competition (' + this.trainedCount() + '/3 trained)'
          : '🏆 Enter Competition';
    }
    const reps = $('bb-reps');
    if (reps) reps.textContent = 'Reps ' + this.reps + ' / ' + REPS_PER_SET;
    const combo = $('bb-combo');
    if (combo) combo.textContent = 'Combo ×' + this.combo;
    const phys = $('bb-physique');
    if (phys) phys.textContent = 'Physique ' + this.physiqueScore();
    const best = $('bb-best');
    if (best) best.textContent = 'Best ' + this.bestScore;
    const lvl = $('bb-level');
    if (lvl) lvl.textContent = 'Level ' + this.level;
    const last = $('bb-last-rep');
    if (last) {
      if (this._lastRep) {
        const lr = this._lastRep;
        const wc = this.weightConfig();
        // Rebuild 2026-12-09: the readout was a bare decimal ("0.07
        // from centre") with no scale — now it names the zones, so the
        // player learns how far off they were in actionable terms.
        const zone = 'Perfect ±' + wc.perfectHalf.toFixed(3) + ' · Good ±' + wc.goodHalf.toFixed(3);
        last.textContent =
          lr.kind === 'miss'
            ? 'Last rep: MISS — marker was ' + lr.offset.toFixed(2) + ' from centre (' + zone + ')'
            : 'Last rep: ' + lr.kind.toUpperCase() + ' +' + lr.pts + ' — ' +
              lr.offset.toFixed(2) + ' from centre (' + zone + ')';
      } else {
        last.textContent = '';
      }
    }
    const diffBtn = this._diffBtn || $('bb-btn-difficulty');
    if (diffBtn) {
      diffBtn.textContent = 'Difficulty: ' + this.difficultyConfig().label + ' (D)';
      // Rebuild 2026-12-09: the Difficulty / Look / weight buttons are
      // visibly disabled during a pose, matching the KeyD guard.
      diffBtn.disabled = this.mode === 'posing';
    }
    const cosBtn = this._cosBtn || $('bb-btn-cosmetic');
    if (cosBtn) {
      const c = COSMETICS.filter(function (x) { return x.id === this.cosmetic; }, this)[0];
      cosBtn.textContent = 'Look: ' + (c ? c.label : 'Default') + ' (V)';
      cosBtn.disabled = this.mode === 'posing';
    }
    // B3: weight buttons track the current weight + the pending choice.
    for (const id of WEIGHT_ORDER) {
      const b = (this._weightBtns && this._weightBtns[id]) || $('bb-weight-' + id);
      if (!b) continue;
      const isCurrent = this.weight === id && !this._pendingWeight;
      const isPending = this._pendingWeight === id;
      b.textContent = WEIGHTS[id].label + (isCurrent ? ' ✓' : isPending ? ' (next)' : '');
      if (b.classList) {
        if (isCurrent || isPending) b.classList.add('bb-active');
        else b.classList.remove('bb-active');
      }
      b.disabled = this.mode === 'posing';
    }
    this._syncGoals();
    this._syncRepPulse(); // X3
  }

  // ---------- stats ----------

  getStats() {
    const times = this._frameTimes;
    const avg = times.length ? this._frameTimeSum / times.length : 16.7;
    const worst = times.length ? Math.max.apply(null, times) : 16.7;
    return {
      fps: Math.round(1000 / Math.max(avg, 0.01)),
      fpsMin: Math.round(1000 / Math.max(worst, 0.01)),
      frameMs: Math.round(this._lastFrameMs * 10) / 10,
      calls: this._lastCalls,
      triangles: 0, // Canvas 2D: no triangles; draw-call count is reported instead.
    };
  }

  _sfx(name) {
    const audio = this.hooks.audio;
    if (audio && typeof audio.play === 'function') {
      try { audio.play(name); } catch (e) { /* ignore */ }
    }
  }

  // ---------- sizing ----------

  _onResize() {
    this._resize();
  }

  _resize() {
    if (!this.canvas) return;
    const w = this.canvas.clientWidth || (this.canvas.parentElement && this.canvas.parentElement.clientWidth) || 800;
    const h = this.canvas.clientHeight || (this.canvas.parentElement && this.canvas.parentElement.clientHeight) || 450;
    const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, this._dprCap);
    this._cssW = w;
    this._cssH = h;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    if (this._ctx) this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Rebuild 2026-12-09: cache the background gradient per resize
    // instead of creating it every frame (F-14).
    this._bgGrad = null;
    this._bgGradH = 0;
    this._glowGrad = null;
    this._glowGradKey = '';
  }

  // ---------- frame loop ----------

  _tick(t) {
    if (!this.running) return;
    if (typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(this._tick);
    }
    // rAF timestamps share performance.now()'s clock; fall back to _now()
    // when called without one (harness). `now` is also the wall-clock
    // input for the sweep derivation below.
    const now = (typeof t === 'number') ? t : this._now();
    const dtMs = clamp(now - this._lastT, 0.1, 50);
    this._lastT = now;
    const dt = dtMs / 1000;
    this._lastFrameMs = dtMs;
    this._frameTimes.push(dtMs);
    this._frameTimeSum += dtMs;
    while (this._frameTimes.length > 0 && this._frameTimeSum > 5000) {
      this._frameTimeSum -= this._frameTimes.shift();
    }
    this._animTime += dt;
    if (this._repAnim) {
      this._repAnim.t -= dt * 2.0;
      if (this._repAnim.t <= 0) this._repAnim = null;
    }
    if (this._shake > 0) this._shake = Math.max(0, this._shake - dt * 3);
    if (this._flash) {
      this._flash.t -= dt * 1.8;
      if (this._flash.t <= 0) this._flash = null;
    }
    if (this._glow) { // B4: glow fades over ~0.8 s
      this._glow.t -= dt * 1.2;
      if (this._glow.t <= 0) this._glow = null;
    }
    if (this._steadyCooldown > 0) this._steadyCooldown -= dt;
    if (this._steadyPulse > 0) this._steadyPulse = Math.max(0, this._steadyPulse - dt * 3);
    if (this._poseBlend) {
      this._poseBlend.t += dt / 0.2; // 200 ms crossfade
      if (this._poseBlend.t >= 1) this._poseBlend = null;
    }
    if (this.mode === 'result' && this.result && this.result.win) this._trophyT += dt;

    if (this.mode === 'train') {
      // Wall-clock sweep (WC pattern): phase = elapsed seconds x
      // traversals/second, folded 0..1 — identical at 5 fps and 120 fps.
      // The rate never changes mid-frame here; rate changes re-anchor
      // via _updateSweepRate (difficulty / weight / rep edge-reset).
      if (!this._sweepT0) {
        this._sweepRate = this._sweepSpeed();
        this._sweepT0 = now - (this._phase / this._sweepRate) * 1000;
      }
      this._phase = ((((now - this._sweepT0) / 1000 * this._sweepRate) % 1) + 1) % 1;
    } else if (this.mode === 'posing') {
      this.poseTime += dt;
      // The hold gets harder the longer it goes without a steady tap.
      // Decay is difficulty-scaled (beginner 0.11, intermediate 0.16,
      // advanced 0.20) plus a small per-pose increase.
      this.stability = clamp(this.stability - dt * (this.difficultyConfig().decay + this.poseIndex * 0.02) + (Math.random() - 0.5) * dt * 0.08, 0, 1);
      if (this.poseTime >= POSE_HOLD_SECONDS) this._finishPose();
    } else if (this.mode === 'result') {
      this._resultTimer += dt;
      if (this._resultTimer > 6) this._toTrain();
    }

    for (let i = this._popups.length - 1; i >= 0; i--) {
      const p = this._popups[i];
      p.life -= dt;
      p.y -= 28 * dt;
      if (p.life <= 0) this._popups.splice(i, 1);
    }
    for (let i = this._confetti.length - 1; i >= 0; i--) {
      const c = this._confetti[i];
      c.life -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 220 * dt;
      if (c.life <= 0 || c.y > this._cssH + 20) this._confetti.splice(i, 1);
    }

    this._render();
  }

  _popup(text, color, size) {
    this._popups.push({
      x: this._cssW / 2,
      y: this._cssH * 0.72,
      text: text,
      color: color,
      life: 1.1,
      size: size || 18,
    });
    if (this._popups.length > 6) this._popups.shift();
  }

  _spawnConfetti() {
    const colors = ['#14b8a6', '#fbbf24', '#5eead4', '#ffffff', '#f472b6'];
    for (let i = 0; i < 80; i++) {
      this._confetti.push({
        x: Math.random() * this._cssW,
        y: -10 - Math.random() * 60,
        vx: (Math.random() - 0.5) * 120,
        vy: 60 + Math.random() * 120,
        color: colors[i % colors.length],
        life: 3 + Math.random() * 2,
      });
    }
  }

  // ---------- rendering (all Canvas 2D paths, no image assets) ----------

  _render() {
    const g = this._ctx;
    if (!g) return;
    const w = this._cssW;
    const h = this._cssH;
    this._calls = 0;

    g.save();
    if (this._shake > 0) {
      // Miss shake: a few px, decaying with _shake.
      const s = this._shake * 5;
      g.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    // Background: navy gradient + floor (gradient cached per resize).
    if (!this._bgGrad || this._bgGradH !== h) {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0a1628');
      grad.addColorStop(1, '#0f2240');
      this._bgGrad = grad;
      this._bgGradH = h;
    }
    g.fillStyle = this._bgGrad;
    g.fillRect(-10, -10, w + 20, h + 20);
    this._calls++;
    if (this._details) {
      g.fillStyle = 'rgba(94, 234, 212, 0.05)';
      for (let i = 0; i < 24; i++) {
        const x = ((i * 97) % 100) / 100 * w;
        const y = ((i * 57) % 100) / 100 * h;
        g.fillRect(x, y, 3, 3);
        this._calls++;
      }
    }
    g.fillStyle = '#132a4a';
    g.fillRect(0, h * 0.68, w, h * 0.32);
    this._calls++;

    // Stage dressing (AAA redesign): gold spotlight cones from the top,
    // a gold stage-edge trim at the floor line, and an audience
    // silhouette row along the bottom — drawn under the figure and UI,
    // over the navy background + floor.
    this._drawStageDressing(g, w, h);

    // Physique figure — visibly bigger / more defined as stats grow.
    const pose = this.mode === 'posing' ? POSES[this.poseIndex].id : this.mode === 'result' && this.result && this.result.win ? 'win' : 'idle';
    const phys = this.physiqueScore();
    const u = Math.min(h * 0.52 / 7.2, w * 0.88 / 5.0) * (1 + phys / 100 * 0.10);
    const groundY = h * 0.68;
    const inComp = (this.mode === 'posing' || (this.mode === 'result' && this.result)) && this.opponent;
    this._rivalDrawn = !!inComp; // harness probe: rival drawn this frame
    const playerCx = inComp ? w * 0.30 : w / 2;
    // B4: radial glow behind the player figure — gold + larger on
    // Perfect, teal + smaller on Good, pulsing while it fades.
    if (this._glow) {
      const radius = u * this._glowRadiusFactor();
      const pulse = 0.75 + 0.25 * Math.sin(this._animTime * 8);
      const alpha = clamp(this._glow.t, 0, 1) * 0.55 * pulse;
      const col = this._glow.kind === 'perfect' ? '251, 191, 36' : '94, 234, 212';
      // Rebuild 2026-12-09: the radial gradient is cached per glow
      // (keyed on kind/centre/radius) and the fade is applied via
      // globalAlpha, instead of baking a new gradient every frame.
      const glowKey = this._glow.kind + '|' + playerCx + '|' + (groundY - 3.4 * u) + '|' + radius;
      if (!this._glowGrad || this._glowGradKey !== glowKey) {
        const grad = g.createRadialGradient(playerCx, groundY - 3.4 * u, u * 0.4, playerCx, groundY - 3.4 * u, radius);
        grad.addColorStop(0, 'rgba(' + col + ', 1)');
        grad.addColorStop(1, 'rgba(' + col + ', 0)');
        this._glowGrad = grad;
        this._glowGradKey = glowKey;
      }
      g.save();
      g.globalAlpha = alpha;
      g.fillStyle = this._glowGrad;
      g.fillRect(playerCx - radius, groundY - 3.4 * u - radius, radius * 2, radius * 2);
      g.restore();
      this._calls++;
    }
    if (inComp) {
      // B1: the rival stands opposite, mirrored, in the rival palette
      // with no cosmetics, performing the same pose — with a name tag.
      // Rebuild 2026-12-09: the rival figure is sized from the RIVAL's
      // total (was the player's Physique), so a 205-pt rival visibly
      // looks bigger than a 118-pt one.
      const rivalPhys = this.opponent ? Math.min(100, this.opponent.total / 2) : 0;
      const uRival = Math.min(h * 0.52 / 7.2, w * 0.88 / 5.0) * (1 + rivalPhys / 100 * 0.10);
      this._drawFigureWithBlend(g, playerCx, groundY, u, pose, this.stats);
      g.save();
      g.translate(2 * w * 0.70, 0);
      g.scale(-1, 1);
      this._drawFigureWithBlend(g, w * 0.70, groundY, uRival, pose, this._rivalStats(), { palette: RIVAL_PALETTE, noCosmetics: true });
      g.restore();
      g.font = '700 13px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#5eead4';
      g.fillText('YOU', playerCx, groundY - 7.4 * u);
      this._calls++;
      g.fillStyle = '#c4b5fd';
      g.fillText(this.opponent.name.toUpperCase(), w * 0.70, groundY - 7.4 * uRival);
      this._calls++;
      g.textAlign = 'left';
      this._drawJudges(g, w, h); // B2
    } else {
      this._drawFigureWithBlend(g, w / 2, groundY, u, pose, this.stats);
    }

    // Top HUD. On narrow canvases (<520px, phones) the three texts do not
    // fit on one line — they collided at 390px — so the centre line drops
    // to a second row and the font shrinks.
    const narrow = w < 520;
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.font = narrow ? '700 13px system-ui, sans-serif' : '700 15px system-ui, sans-serif';
    g.fillStyle = '#5eead4';
    g.fillText('Physique ' + phys + ' · ' + this.physiqueTier(), 12, 10);
    this._calls++;
    g.fillStyle = '#e2e8f0';
    g.textAlign = 'center';
    // Rebuild 2026-12-09: the centre line ("Shoulders • Set 0/10 •
    // Advanced • Heavy → Light") could exceed a 358 px canvas at 13 px
    // bold — drop segments from the right (pending weight, then weight,
    // then difficulty) until it fits, instead of clipping at the edges.
    const centreParts = [
      this._muscleLabel(this.muscle),
      'Set ' + this.reps + '/' + REPS_PER_SET,
      this.difficultyConfig().label,
      this.weightLabel() + (this._pendingWeight ? ' → ' + WEIGHTS[this._pendingWeight].label : ''),
    ];
    let centreLine = centreParts.join('  •  ');
    while (centreParts.length > 1 && g.measureText(centreLine).width > w - 24) {
      centreParts.pop();
      centreLine = centreParts.join('  •  ');
    }
    g.fillText(centreLine, w / 2, narrow ? 30 : 10);
    this._calls++;
    g.textAlign = 'right';
    g.fillStyle = this.combo >= 5 ? '#fbbf24' : '#94a3b8';
    g.fillText('Combo ×' + this.combo, w - 12, 10);
    this._calls++;
    g.textAlign = 'left';
    // Weakest-muscle note under the HUD (left): the rule is visible, not
    // just in a one-off toast. Rebuild 2026-12-09: shown in every mode
    // now (was train-only) — it is the "train this next" signal, and
    // the player needs it most while judging whether to keep training.
    const wk = this.weakestMuscle();
    if (wk.value < 100) {
      g.font = '600 12px system-ui, sans-serif';
      g.fillStyle = '#fbbf24';
      g.fillText('Weakest: ' + wk.label + ' ' + wk.value + ' — counts double in Physique', 12, narrow ? 48 : 30);
      this._calls++;
    }
    // Projected path to the trophy (rebuild 2026-12-09): the total the
    // three poses would score from the current stats at full steadiness,
    // so a training player can see how close they are to 150 without
    // doing the pose maths. Train mode only.
    if (this.mode === 'train') {
      let projected = 0;
      for (const p of POSES) projected += Math.round(this._poseStat(p) * 1);
      g.font = '600 12px system-ui, sans-serif';
      g.fillStyle = projected >= WIN_SCORE ? '#5eead4' : '#94a3b8';
      g.fillText('Projected poses ≈ ' + projected + ' / ' + WIN_SCORE + ' to win the trophy', 12, narrow ? 66 : 48);
      this._calls++;
    }
    // Rival line during a competition.
    if ((this.mode === 'posing' || (this.mode === 'result' && this.result)) && this.opponent) {
      g.font = '600 12px system-ui, sans-serif';
      g.fillStyle = '#fbbf24';
      g.textAlign = 'right';
      g.fillText('Rival: ' + this.opponent.name + ' · ' + this.opponent.total + ' pts', w - 12, narrow ? 48 : 30);
      this._calls++;
      g.textAlign = 'left';
    }

    if (this.mode === 'train') {
      this._drawPowerBar(g, w, h);
      if (!this.hints.space) {
        // First-time hint drawn under the bar until the first perfect rep.
        g.font = '600 14px system-ui, sans-serif';
        g.fillStyle = '#fbbf24';
        g.textAlign = 'center';
        g.fillText('Press SPACE in the green zone!', w / 2, h * 0.80 + 52);
        this._calls++;
        g.textAlign = 'left';
      }
    } else if (this.mode === 'posing') {
      this._drawStabilityMeter(g, w, h);
    } else if (this.mode === 'result' && this.result) {
      this._drawResult(g, w, h);
    }

    // Hit popups — size + colour + text differ per kind (see doRep):
    // PERFECT is biggest/gold, Good is mid/teal, MISS is small/red.
    g.textAlign = 'center';
    for (const p of this._popups) {
      g.globalAlpha = clamp(p.life, 0, 1);
      g.font = '800 ' + (p.size || 18) + 'px system-ui, sans-serif';
      g.fillStyle = p.color;
      g.fillText(p.text, p.x, p.y);
      this._calls++;
    }
    g.globalAlpha = 1;

    // Confetti.
    for (const c of this._confetti) {
      g.fillStyle = c.color;
      g.fillRect(c.x, c.y, 6, 9);
      this._calls++;
    }

    g.restore();
    this._lastCalls = this._calls;
  }

  // Gold spotlight cones + floor light pools, a gold stage-edge trim at
  // the floor line, and a dark audience silhouette row at the bottom.
  // Positions are deterministic (i-based), so the row never flickers.
  _drawStageDressing(g, w, h) {
    const groundY = h * 0.68;
    // Spotlight cones from the top (gold, translucent).
    g.fillStyle = 'rgba(251, 191, 36, 0.07)';
    for (const cx of [w * 0.22, w * 0.5, w * 0.78]) {
      g.beginPath();
      g.moveTo(cx - w * 0.015, 0);
      g.lineTo(cx + w * 0.015, 0);
      g.lineTo(cx + w * 0.11, groundY);
      g.lineTo(cx - w * 0.11, groundY);
      g.closePath();
      g.fill();
      this._calls++;
    }
    // Light pools where the cones hit the floor.
    g.fillStyle = 'rgba(251, 191, 36, 0.10)';
    for (const cx of [w * 0.22, w * 0.5, w * 0.78]) {
      g.beginPath();
      g.ellipse(cx, groundY + 2, w * 0.09, h * 0.02, 0, 0, Math.PI * 2);
      g.fill();
      this._calls++;
    }
    // Gold stage-edge trim at the floor line.
    g.fillStyle = 'rgba(251, 191, 36, 0.55)';
    g.fillRect(0, groundY - 2, w, 3);
    this._calls++;
    // Audience silhouette row along the bottom: dark head-shoulder
    // shapes, deterministic heights, drawn behind the UI.
    g.fillStyle = 'rgba(2, 6, 17, 0.85)';
    const n = Math.max(6, Math.floor(w / 64));
    for (let i = 0; i < n; i++) {
      const ax = ((i + 0.5) / n) * w;
      const ah = h * (0.045 + ((i * 37) % 10) / 10 * 0.03);
      g.beginPath();
      g.arc(ax, h - ah - h * 0.018, h * 0.018, 0, Math.PI * 2);
      g.fill();
      this._calls++;
      g.beginPath();
      g.ellipse(ax, h - h * 0.008, w * 0.035, ah, 0, Math.PI, Math.PI * 2);
      g.fill();
      this._calls++;
    }
  }

  // B2: three judge dots at the top of the canvas during a competition.
  // After each pose they react to that pose's winner: nod (bobbing,
  // green ring) when the player won it, shake (side-to-side, red ring)
  // when the rival did, grey + still while the pose is undecided.
  // Rebuild 2026-12-09: each judge now also shows the pose score under
  // its dot as it lands ("42–38"), so the player can read the running
  // tally without mental arithmetic — the DOM .bb-judges panel the CSS
  // promised never existed, so the canvas panel carries it.
  _drawJudges(g, w, h) {
    this._judgesDrawn = true;
    const y = 64;
    const labelY = y - 24;
    g.font = '700 11px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillStyle = '#94a3b8';
    g.fillText('JUDGES', w / 2, labelY);
    this._calls++;
    for (let i = 0; i < 3; i++) {
      const cx = w / 2 + (i - 1) * 44;
      const reaction = this._judgeReactions[i] || null;
      let dx = 0;
      let dy = 0;
      let ring = '#475569';
      if (reaction === 'nod') { dy = Math.sin(this._animTime * 6 + i) * 3; ring = '#22c55e'; }
      else if (reaction === 'shake') { dx = Math.sin(this._animTime * 8 + i) * 3; ring = '#ef4444'; }
      else if (reaction === 'tie') { ring = '#fbbf24'; }
      g.fillStyle = '#1e3a5f';
      g.beginPath();
      g.arc(cx + dx, y + dy, 15, 0, Math.PI * 2);
      g.fill();
      this._calls++;
      g.strokeStyle = ring;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(cx + dx, y + dy, 15, 0, Math.PI * 2);
      g.stroke();
      this._calls++;
      // Simple face: two eyes + a mouth that smiles (nod) / frowns (shake).
      g.fillStyle = '#e2e8f0';
      g.beginPath();
      g.arc(cx + dx - 4, y + dy - 3, 1.6, 0, Math.PI * 2);
      g.arc(cx + dx + 4, y + dy - 3, 1.6, 0, Math.PI * 2);
      g.fill();
      this._calls++;
      g.strokeStyle = '#e2e8f0';
      g.lineWidth = 1.5;
      g.beginPath();
      if (reaction === 'shake') g.arc(cx + dx, y + dy + 7, 4, 1.15 * Math.PI, 1.85 * Math.PI);
      else g.arc(cx + dx, y + dy + 2, 4, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
      this._calls++;
      // Per-pose score under the dot once the pose is judged.
      const you = this.poseScores[i];
      const rival = this.opponent ? this.opponent.scores[i] : null;
      g.font = '700 11px system-ui, sans-serif';
      g.textAlign = 'center';
      if (you === undefined || you === null) {
        g.fillStyle = '#64748b';
        g.fillText('P' + (i + 1), cx, y + 30);
      } else {
        g.fillStyle = rival === null || rival === undefined ? '#e2e8f0'
          : you > rival ? '#5eead4' : you < rival ? '#fbbf24' : '#e2e8f0';
        g.fillText(you + '–' + (rival === null || rival === undefined ? '—' : rival), cx, y + 30);
      }
      this._calls++;
    }
    g.textAlign = 'left';
  }

  _drawPowerBar(g, w, h) {
    const barX = w * 0.08;
    const barW = w * 0.84;
    const barY = h * 0.80;
    const barH = 26;
    const cfg = this.weightConfig(); // B3: zones follow the chosen weight
    const toX = function (p) { return barX + p * barW; };
    const pos = this._markerPos();
    // Rebuild 2026-12-09: same 1e-9 epsilon as doRep() (was missing
    // here, so a marker exactly on the edge could draw as inside the
    // zone and score as outside it).
    const d = Math.abs(pos - 0.5);
    const inPerfect = d <= cfg.perfectHalf + 1e-9;
    const inGood = d <= cfg.goodHalf + 1e-9;

    g.font = '600 13px system-ui, sans-serif';
    g.fillStyle = '#94a3b8';
    g.textAlign = 'left';
    g.fillText('POWER', barX, barY - 20);
    this._calls++;
    g.textAlign = 'right';
    g.fillStyle = inPerfect ? '#22c55e' : inGood ? '#5eead4' : '#5eead4';
    g.fillText(inPerfect ? (w < 520 ? '★ TAP NOW!' : '★ IN THE PERFECT ZONE — TAP NOW!')
      : (w < 520 ? 'Tap REP / SPACE' : 'Tap REP / SPACE to stop the marker'), barX + barW, barY - 20);
    this._calls++;
    g.textAlign = 'left';

    // Track.
    g.fillStyle = '#1e3a5f';
    this._rrect(g, barX, barY, barW, barH, 13);
    g.fill();
    this._calls++;
    // Good zone.
    g.fillStyle = '#0d9488';
    g.fillRect(toX(0.5 - cfg.goodHalf), barY, barW * cfg.goodHalf * 2, barH);
    this._calls++;
    // Perfect zone — pulses (grows brighter) while the marker is inside.
    const pulse = inPerfect ? 0.65 + 0.35 * Math.sin(this._animTime * 10) : 1;
    // B4: pulsing glow around the perfect zone while the marker is in it.
    if (inPerfect) {
      g.shadowColor = '#22c55e';
      g.shadowBlur = 14 + 8 * Math.sin(this._animTime * 10);
    }
    g.globalAlpha = pulse;
    g.fillStyle = '#22c55e';
    g.fillRect(toX(0.5 - cfg.perfectHalf), barY, barW * cfg.perfectHalf * 2, barH);
    g.globalAlpha = 1;
    g.shadowBlur = 0;
    this._calls++;
    g.font = '800 11px system-ui, sans-serif';
    g.fillStyle = '#04211d';
    g.textAlign = 'center';
    // Rebuild 2026-12-09: the PERFECT label is ~55 px wide but the zone
    // is only ~27 px at Intermediate × Medium on a 390 px canvas (and
    // ~14 px at Advanced × Heavy) — the text spilled across the Good
    // zone and implied a wider Perfect zone than the real one. Draw it
    // inside only when it fits, otherwise centred just above the bar.
    const perfectZonePx = barW * cfg.perfectHalf * 2;
    if (perfectZonePx >= 60) {
      g.fillText('PERFECT', toX(0.5), barY + barH / 2 + 4);
    } else {
      g.fillStyle = '#22c55e';
      g.fillText('PERFECT', toX(0.5), barY - 6);
    }
    this._calls++;
    // GOOD label in the Good zone (left segment), when it fits.
    const goodSegPx = barW * (cfg.goodHalf - cfg.perfectHalf);
    if (goodSegPx >= 36) {
      g.font = '700 10px system-ui, sans-serif';
      g.fillStyle = '#99f6e4';
      g.fillText('GOOD', toX(0.5 - (cfg.goodHalf + cfg.perfectHalf) / 2), barY + barH / 2 + 4);
      this._calls++;
    }
    g.textAlign = 'left';
    // Zone edge ticks.
    g.fillStyle = 'rgba(226, 232, 240, 0.7)';
    for (const e of [0.5 - cfg.goodHalf, 0.5 - cfg.perfectHalf, 0.5 + cfg.perfectHalf, 0.5 + cfg.goodHalf]) {
      g.fillRect(toX(e) - 1, barY - 3, 2, barH + 6);
      this._calls++;
    }

    // Hit flash ring around the bar (green perfect / teal good / red miss).
    if (this._flash) {
      g.strokeStyle = this._flash.kind === 'perfect' ? '#fbbf24' : this._flash.kind === 'good' ? '#5eead4' : '#ef4444';
      g.globalAlpha = clamp(this._flash.t, 0, 1);
      g.lineWidth = 3;
      this._rrect(g, barX - 4, barY - 4, barW + 8, barH + 8, 15);
      g.stroke();
      g.globalAlpha = 1;
      this._calls++;
    }

    // Sweeping marker + short fading trail (last positions).
    const mx = toX(pos);
    g.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (let i = 1; i <= 3; i++) {
      const trailPhase = (this._phase - i * 0.012 + 1) % 1;
      const trailPos = trailPhase < 0.5 ? trailPhase * 2 : 2 - trailPhase * 2;
      g.fillRect(toX(trailPos) - 1, barY - 2, 2, barH + 4);
      this._calls++;
    }
    g.fillStyle = inPerfect ? '#22c55e' : inGood ? '#5eead4' : '#ffffff';
    g.fillRect(mx - 2, barY - 6, 4, barH + 12);
    this._calls++;
    g.beginPath();
    g.moveTo(mx - 7, barY - 6);
    g.lineTo(mx + 7, barY - 6);
    g.lineTo(mx, barY - 14);
    g.closePath();
    g.fill();
    this._calls++;
  }

  _drawStabilityMeter(g, w, h) {
    const pose = POSES[this.poseIndex];
    const barX = w * 0.08;
    const barW = w * 0.84;
    const barY = h * 0.80;
    const barH = 26;
    const remain = Math.max(0, POSE_HOLD_SECONDS - this.poseTime);

    g.font = '700 16px system-ui, sans-serif';
    g.fillStyle = '#5eead4';
    g.textAlign = 'center';
    g.fillText('Pose ' + (this.poseIndex + 1) + '/3: ' + pose.name + '  •  ' + remain.toFixed(1) + 's', w / 2, barY - 44);
    this._calls++;
    g.font = '600 13px system-ui, sans-serif';
    g.fillStyle = '#94a3b8';
    g.fillText('Tap REP / SPACE to steady yourself!', w / 2, barY - 22);
    this._calls++;

    g.fillStyle = '#1e3a5f';
    this._rrect(g, barX, barY, barW, barH, 13);
    g.fill();
    this._calls++;
    // Steady zone (centre).
    g.fillStyle = '#22c55e';
    g.fillRect(barX + barW * 0.42, barY, barW * 0.16, barH);
    this._calls++;
    // Wobbling needle: near centre while steady, wild while shaky.
    const wobble = (1 - this.stability) * 0.42 * Math.sin(this.poseTime * 6.5);
    const nx = barX + barW * (0.5 + wobble);
    // Rebuild 2026-12-09: an accepted steady tap pulses the needle
    // (brighter + thicker for ~300 ms), so each tap is acknowledged.
    const pulse = this._steadyPulse > 0 ? this._steadyPulse : 0;
    g.fillStyle = pulse > 0 ? '#ffffff' : this.stability > 0.6 ? '#ffffff' : '#fbbf24';
    g.fillRect(nx - (2 + pulse * 2), barY - 6, 4 + pulse * 4, barH + 12);
    this._calls++;

    g.font = '700 14px system-ui, sans-serif';
    g.fillStyle = this.stability > 0.6 ? '#5eead4' : '#fbbf24';
    g.textAlign = 'center';
    g.fillText('Steadiness ' + Math.round(this.stability * 100) + '%', w / 2, barY + barH + 10);
    this._calls++;
    // Rival's score for this pose, revealed as the poses complete.
    if (this.opponent) {
      g.font = '600 13px system-ui, sans-serif';
      g.fillStyle = '#fbbf24';
      const done = this.poseScores.map(function (s, i) { return 'P' + (i + 1) + ' ' + s + ' vs ' + this.opponent.scores[i]; }, this).join('   ');
      g.fillText(this.opponent.name + ': ' + (done || 'waiting…') + '   •   target ' + this.opponent.total, w / 2, barY + barH + 30);
      this._calls++;
    }
    // Running total (rebuild 2026-12-09): during the contest the player
    // could only sum three transient toasts from memory — now the total
    // so far against 150 is on screen the whole time.
    let totalSoFar = 0;
    for (const s of this.poseScores) totalSoFar += s;
    g.font = '700 13px system-ui, sans-serif';
    g.fillStyle = totalSoFar >= WIN_SCORE ? '#5eead4' : '#e2e8f0';
    g.fillText('Total so far: ' + totalSoFar + ' / ' + WIN_SCORE +
      (this.opponent ? '  •  Rival ' + this.opponent.total : ''), w / 2, barY + barH + 48);
    this._calls++;
    g.textAlign = 'left';
  }

  _drawResult(g, w, h) {
    const r = this.result;
    // Tally table (B2) above the total: 3 pose rows + header need a
    // taller box, so it is anchored to the canvas bottom (y = h - boxH
    // - 8) instead of h*0.72 — at 16:10 (h=500) and 3:4 (h=520) every
    // line, including the "Press R" hint, stays on-canvas.
    const boxW = Math.min(w * 0.86, 440);
    const boxH = 182;
    const x = (w - boxW) / 2;
    const y = h - boxH - 8;
    // Trophy bounce: the box lifts and settles while _trophyT runs.
    const bounce = r.win ? Math.abs(Math.sin(this._trophyT * 4)) * 6 * Math.max(0, 1 - this._trophyT / 3) : 0;
    const by = y - bounce;
    g.fillStyle = 'rgba(5, 11, 20, 0.88)';
    this._rrect(g, x, by, boxW, boxH, 12);
    g.fill();
    this._calls++;
    g.strokeStyle = r.win ? '#fbbf24' : '#33507a';
    g.lineWidth = 2;
    this._rrect(g, x, by, boxW, boxH, 12);
    g.stroke();
    this._calls++;
    g.textAlign = 'center';
    g.font = '800 20px system-ui, sans-serif';
    g.fillStyle = r.win ? '#fbbf24' : '#e2e8f0';
    g.fillText(r.win ? '🏆 Competition Won!' : 'Not quite — total ' + r.total, w / 2, by + 22);
    this._calls++;
    // B2 tally table: one row per pose (you vs rival), above the total.
    // The "Poses: … = total" line below stays the table's data source.
    const rows = this.tallyRows();
    g.font = '700 12px system-ui, sans-serif';
    g.fillStyle = '#94a3b8';
    g.fillText('Pose — You vs ' + (r.opponent ? r.opponent.name : 'Rival'), w / 2, by + 44);
    this._calls++;
    g.font = '600 14px system-ui, sans-serif';
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const won = row.rival !== null && row.rival !== undefined && row.you > row.rival;
      const lost = row.rival !== null && row.rival !== undefined && row.you < row.rival;
      g.fillStyle = won ? '#5eead4' : lost ? '#fbbf24' : '#e2e8f0';
      g.fillText((i + 1) + '. ' + row.pose + ':  ' + row.you + '  vs  ' + (row.rival !== null && row.rival !== undefined ? row.rival : '—') +
        (won ? '  ✓' : lost ? '  ✗' : ''), w / 2, by + 62 + i * 16);
      this._calls++;
    }
    g.font = '600 15px system-ui, sans-serif';
    g.fillStyle = '#94a3b8';
    g.fillText('Poses: ' + r.scores.join('  •  ') + '   =   ' + r.total + ' / ' + WIN_SCORE + ' to win', w / 2, by + 112);
    this._calls++;
    if (r.opponent) {
      g.fillStyle = r.beatRival ? '#5eead4' : '#fbbf24';
      g.fillText('Rival ' + r.opponent.name + ': ' + r.opponent.total + ' — ' +
        (r.beatRival ? 'you beat the rival! +25 coins' : 'rival beat you this time'), w / 2, by + 132);
      this._calls++;
    }
    g.fillStyle = '#5eead4';
    g.fillText(r.win ? 'Best score: ' + this.bestScore + '   •   +' + ((r.win ? 50 : 10) + (r.beatRival ? 25 : 0)) + ' coins'
      : 'Keep training — best score: ' + this.bestScore + '   •   +' + (10 + (r.beatRival ? 25 : 0)) + ' coins', w / 2, by + 152);
    this._calls++;
    g.font = '600 13px system-ui, sans-serif';
    g.fillStyle = '#94a3b8';
    // Rebuild 2026-12-09: the result screen auto-returns to training
    // after 6 s with no countdown — a slow reader could lose the tally
    // mid-read. The countdown rides on the hint line (the box is full).
    const remain = Math.max(0, 6 - this._resultTimer);
    g.fillText('Press R to rematch the rival  •  SPACE to keep training  •  back in ' + Math.ceil(remain) + 's', w / 2, by + 172);
    this._calls++;
    if (r.win) {
      // Big bouncing trophy above the box.
      g.font = '800 ' + Math.round(34 + bounce) + 'px system-ui, sans-serif';
      g.fillText('🏆', w / 2, by - 8 - bounce);
      this._calls++;
    }
    g.textAlign = 'left';
  }

  // ---------- physique figure ----------

  // Pose crossfade (rebuild 2026-12-09): while a blend is active the
  // figure is drawn twice — the old pose fading out, the new pose fading
  // in — over 200 ms (Phaser pattern: animation/chained animation.js).
  // Outside a blend this is a plain figure draw. AAA redesign: the draw
  // routes through the shared athlete2d base figure when that module has
  // loaded, and through the local _drawFigure fallback otherwise.
  _drawFigureWithBlend(g, cx, groundY, u, pose, st, opts) {
    const blend = this.mode === 'posing' ? this._poseBlend : null;
    const draw = (gg, pp) => {
      if (this._athlete2d) this._drawFigureAthlete(gg, cx, groundY, u, pp, st, opts);
      else this._drawFigure(gg, cx, groundY, u, pp, st, opts);
    };
    if (!blend || blend.t >= 1) {
      draw(g, pose);
      return;
    }
    g.save();
    g.globalAlpha = 1 - blend.t;
    draw(g, blend.from);
    g.restore();
    g.save();
    g.globalAlpha = blend.t;
    draw(g, blend.to);
    g.restore();
  }

  // Base figure via the shared athlete2d module (DESIGN.md §3 API), with
  // the BB-only layers the API cannot express drawn on top: muscle-scaled
  // torso definition (pec/abs alpha by stat), lat flare, cosmetics, and
  // the cyan rim light. Pose map: fdb -> 'curl' (arms curled), side ->
  // 'idle' (the API has no profile pose — the local fallback keeps the
  // true narrow profile), lat -> 'victory' (arms wide), win -> 'victory',
  // idle -> 'idle'. The torso overlay geometry reuses _drawFigure's
  // formulas, so the definition sits where the local figure's torso is;
  // exact alignment with athlete2d's internal proportions needs a visual
  // check once worker C's module lands (see report). Wristbands and
  // sunglasses are NOT drawn on this path — their hand/eye anchor points
  // are internal to athlete2d, and a guessed position would float — they
  // remain on the local fallback.
  _drawFigureAthlete(g, cx, groundY, u, pose, st, opts) {
    const palette = (opts && opts.palette) || { skin: '#e2a878', skinDark: '#c98d5f', hair: '#1f2937', shorts: '#14b8a6' };
    const cosmetic = (opts && opts.noCosmetics) ? 'none' : this.cosmetic;
    const skin = palette.skin;
    const skinDark = palette.skinDark;
    const shorts = palette.shorts;

    const flex = this._repAnim ? Math.sin(this._repAnim.t * Math.PI * 0.5) : 0;
    const flexMuscle = this._repAnim ? this._repAnim.muscle : null;
    const poseFlex = pose === 'fdb' ? 0.35 : pose === 'side' ? 0.3 : pose === 'lat' ? 0.35 : pose === 'win' ? 0.3 : 0;
    const breathe = (Math.sin(this._animTime * 2.2) + 1) / 2;

    // Overlay geometry — same formulas as _drawFigure.
    const breatheMul = 1 + 0.02 * Math.sin(this._animTime * 2.2);
    const shoulderHalf = 1.12 * u * (1 + st.shoulders / 100 * 0.45) * breatheMul;
    const chestHalf = 0.92 * u * (1 + st.chest / 100 * 0.5) * breatheMul * (1 + (flexMuscle === 'chest' ? flex * 0.18 : 0) + (pose === 'side' ? poseFlex * 0.3 : 0));
    const waistHalf = 0.60 * u * (1 + st.back / 100 * 0.25);
    const narrow = pose === 'side' ? 0.6 : 1;
    const headR = 0.52 * u;
    const squat = flexMuscle === 'legs' ? flex * 0.55 * u : 0;
    const headY = groundY - 6.55 * u + squat;
    const shoulderY = groundY - 5.75 * u + squat;
    const chestY = groundY - 4.9 * u + squat;
    const waistY = groundY - 3.55 * u + squat;
    const def = function (stat) { return 0.25 + (stat / 100) * 0.75; };

    // Champion cape (behind everything) — cosmetic, visible when equipped.
    if (cosmetic === 'cape') {
      g.fillStyle = '#dc2626';
      g.beginPath();
      g.moveTo(cx - shoulderHalf * 0.8, shoulderY);
      g.lineTo(cx + shoulderHalf * 0.8, shoulderY);
      g.lineTo(cx + shoulderHalf * 1.15, groundY - 0.4 * u);
      g.lineTo(cx - shoulderHalf * 1.15, groundY - 0.4 * u);
      g.closePath();
      g.fill();
      this._calls++;
    }

    const poseMap = { idle: 'idle', fdb: 'curl', side: 'idle', lat: 'victory', win: 'victory' };
    this._athlete2d(g, {
      x: cx,
      y: groundY,
      s: u,
      pose: poseMap[pose] || 'idle',
      phase: pose === 'fdb' ? 0.5 : 0,
      palette: {
        skin: skin,
        skinDark: skinDark,
        hair: palette.hair,
        shirt: skin, // bare-chested bodybuilder: shirt = skin
        shorts: shorts,
        shoes: '#0f2240',
        band: cosmetic === 'headband' ? '#dc2626' : shorts,
      },
      facing: 1,
      flex: clamp(poseFlex + (flexMuscle ? flex * 0.5 : 0), 0, 1),
      breathe: breathe,
    });
    this._calls++;

    // Muscle definition overlays (same shapes/alpha as _drawFigure).
    if (pose === 'lat') {
      const flare = 1 + (flexMuscle === 'back' ? flex * 0.25 : 0) + poseFlex * 0.2;
      g.fillStyle = skinDark;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + s * waistHalf * 0.9, waistY);
        g.lineTo(cx + s * shoulderHalf * 1.08 * flare, shoulderY + 0.35 * u);
        g.lineTo(cx + s * shoulderHalf * 0.7, shoulderY + 0.1 * u);
        g.closePath();
        g.fill();
        this._calls++;
      }
      g.strokeStyle = skinDark;
      g.globalAlpha = def(st.back);
      g.lineWidth = Math.max(2, 0.05 * u);
      g.beginPath();
      g.moveTo(cx, shoulderY + 0.1 * u);
      g.lineTo(cx, waistY);
      g.stroke();
      g.globalAlpha = 1;
      this._calls++;
    } else {
      g.fillStyle = skinDark;
      g.globalAlpha = def(st.chest);
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(cx + s * chestHalf * 0.45 * narrow, chestY + 0.15 * u, chestHalf * 0.40 * narrow, 0, Math.PI * 2);
        g.fill();
        this._calls++;
      }
      g.globalAlpha = 1;
      g.strokeStyle = skinDark;
      g.globalAlpha = def(Math.max(st.chest, st.back));
      g.lineWidth = Math.max(2, 0.05 * u);
      g.beginPath();
      g.moveTo(cx - waistHalf * 0.5 * narrow, waistY - 0.55 * u);
      g.lineTo(cx + waistHalf * 0.5 * narrow, waistY - 0.55 * u);
      g.moveTo(cx, chestY + 0.5 * u);
      g.lineTo(cx, waistY - 0.15 * u);
      g.stroke();
      g.globalAlpha = 1;
      this._calls++;
    }

    // Gold belt + headband (positions known from the overlay geometry).
    if (cosmetic === 'gold-belt') {
      g.fillStyle = '#fbbf24';
      g.fillRect(cx - waistHalf * narrow - 0.18 * u, waistY - 0.15 * u, (waistHalf * narrow + 0.18 * u) * 2, 0.22 * u);
      this._calls++;
      g.fillStyle = '#92400e';
      g.fillRect(cx - 0.14 * u, waistY - 0.18 * u, 0.28 * u, 0.28 * u);
      this._calls++;
    }
    if (cosmetic === 'headband') {
      g.fillStyle = '#dc2626';
      g.fillRect(cx - headR * 0.95, headY - headR * 0.55, headR * 1.9, headR * 0.32);
      this._calls++;
    }

    // Cyan rim light (AAA redesign): same right-edge stroke as _drawFigure.
    g.strokeStyle = 'rgba(34, 211, 238, 0.55)';
    g.lineWidth = Math.max(2, 0.05 * u);
    g.beginPath();
    g.moveTo(cx + shoulderHalf * narrow, shoulderY);
    g.lineTo(cx + chestHalf * narrow, chestY);
    g.lineTo(cx + waistHalf * narrow, waistY);
    g.stroke();
    this._calls++;
  }

  _drawFigure(g, cx, groundY, u, pose, st, opts) {
    // B1: an optional palette override draws the rival (mirrored by the
    // caller) in rival colours with no cosmetics. Default = the player.
    const palette = (opts && opts.palette) || { skin: '#e2a878', skinDark: '#c98d5f', hair: '#1f2937', shorts: '#14b8a6' };
    const cosmetic = (opts && opts.noCosmetics) ? 'none' : this.cosmetic;
    const skin = palette.skin;
    const skinDark = palette.skinDark;
    const hair = palette.hair;
    const shorts = palette.shorts;

    // Rep animation: flex = 1 at the moment of a rep, decaying to 0.
    // Each muscle flexes differently (see below) — chest pushes, back
    // flares its lats, legs squat, arms curl, shoulders press overhead.
    const flex = this._repAnim ? Math.sin(this._repAnim.t * Math.PI * 0.5) : 0;
    const flexMuscle = this._repAnim ? this._repAnim.muscle : null;
    // Idle breathing: a slow, subtle chest swell so the figure is never
    // a frozen statue, even between reps.
    const breathe = 1 + 0.02 * Math.sin(this._animTime * 2.2);
    // Pose flex: in a pose the muscles the pose uses are tensed.
    const poseFlex = pose === 'fdb' ? 0.35 : pose === 'side' ? 0.3 : pose === 'lat' ? 0.35 : pose === 'win' ? 0.3 : 0;

    const shoulderHalf = 1.12 * u * (1 + st.shoulders / 100 * 0.45) * breathe;
    const chestHalf = 0.92 * u * (1 + st.chest / 100 * 0.5) * breathe * (1 + (flexMuscle === 'chest' ? flex * 0.18 : 0) + (pose === 'side' ? poseFlex * 0.3 : 0));
    const waistHalf = 0.60 * u * (1 + st.back / 100 * 0.25);
    const narrow = pose === 'side' ? 0.6 : 1; // profile view is narrower
    const headR = 0.52 * u;
    // Legs squat: the whole upper body drops while the feet stay planted.
    const squat = flexMuscle === 'legs' ? flex * 0.55 * u : 0;
    const headY = groundY - 6.55 * u + squat;
    const shoulderY = groundY - 5.75 * u + squat;
    const chestY = groundY - 4.9 * u + squat;
    const waistY = groundY - 3.55 * u + squat;
    const hipY = groundY - 3.0 * u + squat;
    const kneeY = groundY - 1.55 * u;
    const armW = Math.max(3, 0.17 * u * (1 + st.arms / 100 * 0.7));
    const legW = Math.max(3, 0.22 * u * (1 + st.legs / 100 * 0.7));
    const bicR = 0.20 * u * (1 + st.arms / 100 * 0.8) * (1 + (flexMuscle === 'arms' ? flex * 0.5 : 0) + (pose === 'fdb' ? poseFlex : 0));
    // Muscle definition: shading strength grows with the relevant stat,
    // so a 0-stat figure is smooth and a 90-stat figure is clearly cut.
    const def = function (stat) { return 0.25 + (stat / 100) * 0.75; };

    // Ground shadow.
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.beginPath();
    g.ellipse(cx, groundY + 2, 1.6 * u, 0.22 * u, 0, 0, Math.PI * 2);
    g.fill();
    this._calls++;

    // Champion cape (behind everything) — cosmetic, visible when equipped.
    if (cosmetic === 'cape') {
      g.fillStyle = '#dc2626';
      g.beginPath();
      g.moveTo(cx - shoulderHalf * 0.8, shoulderY);
      g.lineTo(cx + shoulderHalf * 0.8, shoulderY);
      g.lineTo(cx + shoulderHalf * 1.15, groundY - 0.4 * u);
      g.lineTo(cx - shoulderHalf * 1.15, groundY - 0.4 * u);
      g.closePath();
      g.fill();
      this._calls++;
    }

    // Legs (thigh + calf) with quad bulge.
    g.strokeStyle = skin;
    g.lineCap = 'round';
    g.lineWidth = legW;
    for (const s of [-1, 1]) {
      const hipX = cx + s * 0.32 * u;
      const kneeX = cx + s * (0.36 + (flexMuscle === 'legs' ? flex * 0.18 : 0)) * u;
      const ankX = cx + s * 0.34 * u;
      g.beginPath();
      g.moveTo(hipX, hipY);
      g.lineTo(kneeX, kneeY);
      g.lineTo(ankX, groundY - 0.12 * u);
      g.stroke();
      this._calls++;
      g.fillStyle = skin;
      g.beginPath();
      g.arc((hipX + kneeX) / 2, (hipY + kneeY) / 2, legW * 0.72, 0, Math.PI * 2);
      g.fill();
      this._calls++;
      // Quad definition line, stronger with a higher legs stat.
      g.globalAlpha = def(st.legs);
      g.strokeStyle = skinDark;
      g.lineWidth = Math.max(1.5, 0.04 * u);
      g.beginPath();
      g.moveTo(hipX, hipY + 0.2 * u);
      g.lineTo(kneeX, kneeY - 0.2 * u);
      g.stroke();
      g.globalAlpha = 1;
      this._calls++;
      // Shoe.
      g.fillStyle = '#0f2240';
      g.beginPath();
      g.ellipse(ankX + s * 0.08 * u, groundY - 0.06 * u, 0.30 * u, 0.12 * u, 0, 0, Math.PI * 2);
      g.fill();
      this._calls++;
    }

    // Torso.
    g.fillStyle = skin;
    g.beginPath();
    g.moveTo(cx - shoulderHalf * narrow, shoulderY);
    g.lineTo(cx - chestHalf * narrow, chestY);
    g.lineTo(cx - waistHalf * narrow, waistY);
    g.lineTo(cx + waistHalf * narrow, waistY);
    g.lineTo(cx + chestHalf * narrow, chestY);
    g.lineTo(cx + shoulderHalf * narrow, shoulderY);
    g.quadraticCurveTo(cx, shoulderY - 0.35 * u, cx - shoulderHalf * narrow, shoulderY);
    g.closePath();
    g.fill();
    this._calls++;

    // Cyan rim light (AAA redesign): a thin cyan edge on the figure's
    // right side, so the athlete reads against the navy stage.
    g.strokeStyle = 'rgba(34, 211, 238, 0.55)';
    g.lineWidth = Math.max(2, 0.05 * u);
    g.beginPath();
    g.moveTo(cx + shoulderHalf * narrow, shoulderY);
    g.lineTo(cx + chestHalf * narrow, chestY);
    g.lineTo(cx + waistHalf * narrow, waistY);
    g.stroke();
    this._calls++;

    if (pose === 'lat') {
      // Lat spread: wide triangles from waist to armpits, wider with back
      // stat — and wider still while a back rep is flexing.
      const flare = 1 + (flexMuscle === 'back' ? flex * 0.25 : 0) + poseFlex * 0.2;
      g.fillStyle = skinDark;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + s * waistHalf * 0.9, waistY);
        g.lineTo(cx + s * shoulderHalf * 1.08 * flare, shoulderY + 0.35 * u);
        g.lineTo(cx + s * shoulderHalf * 0.7, shoulderY + 0.1 * u);
        g.closePath();
        g.fill();
        this._calls++;
      }
      // Spine line.
      g.strokeStyle = skinDark;
      g.globalAlpha = def(st.back);
      g.lineWidth = Math.max(2, 0.05 * u);
      g.beginPath();
      g.moveTo(cx, shoulderY + 0.1 * u);
      g.lineTo(cx, waistY);
      g.stroke();
      g.globalAlpha = 1;
      this._calls++;
    } else {
      // Pecs + abs (front views). Definition strength follows the stats.
      g.fillStyle = skinDark;
      g.globalAlpha = def(st.chest);
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(cx + s * chestHalf * 0.45 * narrow, chestY + 0.15 * u, chestHalf * 0.40 * narrow, 0, Math.PI * 2);
        g.fill();
        this._calls++;
      }
      g.globalAlpha = 1;
      g.strokeStyle = skinDark;
      g.globalAlpha = def(Math.max(st.chest, st.back));
      g.lineWidth = Math.max(2, 0.05 * u);
      g.beginPath();
      g.moveTo(cx - waistHalf * 0.5 * narrow, waistY - 0.55 * u);
      g.lineTo(cx + waistHalf * 0.5 * narrow, waistY - 0.55 * u);
      g.moveTo(cx, chestY + 0.5 * u);
      g.lineTo(cx, waistY - 0.15 * u);
      g.stroke();
      g.globalAlpha = 1;
      this._calls++;
    }

    // Shorts.
    g.fillStyle = shorts;
    this._rrect(g, cx - waistHalf * narrow - 0.18 * u, waistY - 0.15 * u, (waistHalf * narrow + 0.18 * u) * 2, 1.05 * u, 0.18 * u);
    g.fill();
    this._calls++;
    // Gold belt — cosmetic, visible when equipped.
    if (cosmetic === 'gold-belt') {
      g.fillStyle = '#fbbf24';
      g.fillRect(cx - waistHalf * narrow - 0.18 * u, waistY - 0.15 * u, (waistHalf * narrow + 0.18 * u) * 2, 0.22 * u);
      this._calls++;
      g.fillStyle = '#92400e';
      g.fillRect(cx - 0.14 * u, waistY - 0.18 * u, 0.28 * u, 0.28 * u);
      this._calls++;
    }

    // Head.
    g.fillStyle = skin;
    g.beginPath();
    g.arc(cx, headY, headR, 0, Math.PI * 2);
    g.fill();
    this._calls++;
    g.fillStyle = hair;
    g.beginPath();
    g.arc(cx, headY - 0.08 * u, headR * 0.98, Math.PI, Math.PI * 2);
    g.fill();
    this._calls++;
    if (cosmetic === 'headband') {
      g.fillStyle = '#dc2626';
      g.fillRect(cx - headR * 0.95, headY - headR * 0.55, headR * 1.9, headR * 0.32);
      this._calls++;
    }
    if (pose !== 'lat') {
      if (cosmetic === 'sunglasses') {
        g.fillStyle = '#0f172a';
        for (const s of [-1, 1]) {
          this._rrect(g, cx + s * headR * 0.36 - headR * 0.3, headY - headR * 0.22, headR * 0.6, headR * 0.34, 0.08 * u);
          g.fill();
          this._calls++;
        }
      } else {
        g.fillStyle = '#0f172a';
        for (const s of [-1, 1]) {
          g.beginPath();
          g.arc(cx + s * headR * 0.36, headY - 0.05 * u, Math.max(1.5, 0.05 * u), 0, Math.PI * 2);
          g.fill();
          this._calls++;
        }
      }
      g.strokeStyle = '#0f172a';
      g.lineWidth = Math.max(1.5, 0.04 * u);
      g.beginPath();
      g.arc(cx, headY + 0.12 * u, headR * 0.4, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
      this._calls++;
    }

    // Arms — per-pose joint offsets (dx, dy from shoulder; hand from elbow).
    // Rep flex changes them per muscle: chest pushes forward, arms curl
    // the forearm up, shoulders press overhead, back pulls the elbows down.
    const armPose = {
      idle: { elbow: [0.5, 0.95], hand: [-0.18, 0.9] },
      fdb: { elbow: [1.05, 0.05], hand: [0.05, -1.05] },
      side: { elbow: [0.72, 0.6], hand: [-0.05, -0.9] },
      lat: { elbow: [1.2, 0.4], hand: [0.3, 0.8] },
      win: { elbow: [0.55, -1.0], hand: [0.2, -0.95] },
    };
    const ap = armPose[pose] || armPose.idle;
    const flexElbow = [0, 0];
    const flexHand = [0, 0];
    if (flexMuscle === 'chest') { flexElbow[0] = flex * 0.45; flexHand[0] = flex * 0.5; }
    else if (flexMuscle === 'arms') { flexHand[1] = -flex * 0.85; flexElbow[1] = -flex * 0.25; }
    else if (flexMuscle === 'shoulders') { flexElbow[1] = -flex * 1.0; flexHand[1] = -flex * 0.9; }
    else if (flexMuscle === 'back') { flexElbow[1] = flex * 0.4; flexHand[1] = flex * 0.3; }
    const drawArm = (s, color) => {
      const shX = cx + s * shoulderHalf * 0.92 * narrow;
      const shY = shoulderY + 0.12 * u;
      const elX = shX + s * (ap.elbow[0] + flexElbow[0]) * u;
      const elY = shY + (ap.elbow[1] + flexElbow[1]) * u;
      const haX = elX + s * (ap.hand[0] + flexHand[0]) * u;
      const haY = elY + (ap.hand[1] + flexHand[1]) * u;
      g.strokeStyle = color;
      g.lineCap = 'round';
      g.lineWidth = armW;
      g.beginPath();
      g.moveTo(shX, shY);
      g.lineTo(elX, elY);
      g.lineTo(haX, haY);
      g.stroke();
      this._calls++;
      // Biceps bulge at the upper-arm midpoint.
      g.fillStyle = color;
      g.beginPath();
      g.arc((shX + elX) / 2, (shY + elY) / 2, bicR, 0, Math.PI * 2);
      g.fill();
      this._calls++;
      // Fist.
      g.beginPath();
      g.arc(haX, haY, armW * 0.62, 0, Math.PI * 2);
      g.fill();
      this._calls++;
      // Wristbands — cosmetic, visible when equipped.
      if (cosmetic === 'wristbands') {
        g.fillStyle = '#14b8a6';
        g.beginPath();
        g.arc(haX, haY - armW * 0.4, armW * 0.55, 0, Math.PI * 2);
        g.fill();
        this._calls++;
      }
    };
    if (pose === 'side') {
      // Far arm first (darker), both arms forward (+x).
      const shX = cx - 0.1 * u;
      const shY = shoulderY + 0.12 * u;
      g.strokeStyle = skinDark;
      g.lineCap = 'round';
      g.lineWidth = armW;
      g.beginPath();
      g.moveTo(shX, shY);
      g.lineTo(shX + 0.6 * u, shY + 0.55 * u);
      g.lineTo(shX + 0.5 * u, shY - 0.3 * u);
      g.stroke();
      this._calls++;
      drawArm(1, skin);
    } else if (pose === 'win') {
      // Victory: both arms raised.
      drawArm(-1, skin);
      drawArm(1, skin);
    } else {
      drawArm(-1, skin);
      drawArm(1, skin);
    }
  }

  _rrect(g, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
  }
}
