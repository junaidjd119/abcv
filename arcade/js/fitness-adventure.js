// fitness-adventure.js — GymTranning Fitness Adventure (Game 4)
// Side-scrolling auto-runner: run through a park / gym street / track /
// city, jump obstacles, slide under barriers, grab coins and protein
// shakes. Canvas 2D, no WebGL, no image assets, no external URLs,
// no fetches.
// Sound comes from the AudioSynth instance passed in as hooks.audio.
// Coins go through the shared wallet ONLY via economy.js.
// Own save (best distance, achievements, hints, quality, characters)
// lives under localStorage key 'ge_gym_adventure'; the top-5 leaderboard
// lives under the additive key 'ge_gym_fa_leaderboard' (round 2, F3).
//
// Jump physics (time-based, NOT speed-based — speed changes never break
// the jump): GRAVITY 2400 px/s^2, JUMP_VELOCITY 880 px/s, so air time is
// 2*880/2400 = 0.733 s and apex is 880^2/(2*2400) = 161 px at scale 1.
// Jump range = speed * 0.733 s: 198 px at BASE_SPEED, 396 px at MAX_SPEED.
// Single jump only — no double jump (enforced in jump()).
// Slide (AAA redesign, 2026-12-09): Down/S or the SLIDE button crouches
// for 0.5 s (SLIDE_MS) with a low hitbox. The 'barrier' obstacle is
// SLIDE-ONLY: its collision band spans the full jump arc (apex 161 px
// + player 58 px, see _obstacleBox), so jumping into it always collides
// — only sliding under the 40 px gap clears it. Standing into it also
// collides (the gap is shorter than the standing hitbox).
// All spawn gaps are derived from the jump range, so no obstacle
// combination is ever impossible: a double pair always leaves a landing
// gap of (jump range + 60 px) between the two obstacles, and consecutive
// spawns are always >= 0.75 s of travel apart.

import { loadCoins, addCoins } from './economy.js';

const SAVE_KEY = 'ge_gym_adventure';
const LEADERBOARD_KEY = 'ge_gym_fa_leaderboard'; // top 5 runs (additive, round 2)
const LEADERBOARD_MAX = 5;
const POWERUP_AFTER_M = 200; // power-ups only after 200 m (was 300 m —
// the PR #103 live test's best run was 148 m, so a 300 m gate made the
// guaranteed first power-up unreachable in a typical run)
const POWERUP_CHANCE = 0.125; // ~1 in 8 coin-arc spawns
const MAGNET_MS = 8000;
const DOUBLE_MS = 10000;
const MAGNET_RADIUS_PX = 150; // CSS px (× layout scale) around the runner
const MAGNET_PULL_PX_S = 420;
const ONBOARDING_BONUS = 5; // one-time first-jump/first-coin bonus (round 2, X3)
const PX_PER_METRE = 50; // world pixels per metre of distance
const MAX_HEARTS = 3;
const BASE_SPEED = 270; // px/s at the start (before scale)
const MAX_SPEED = 540; // px/s cap
const MILESTONE_EVERY = 250; // metres between theme shifts + toasts
const GRAVITY = 2400;
const JUMP_VELOCITY = 880;
const JUMP_AIR_TIME = (2 * JUMP_VELOCITY) / GRAVITY; // 0.733 s, speed-independent
const JUMP_HEIGHT = (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY); // 161 px at scale 1
const INVULN_MS = 1200;
const SHAKE_GLOW_MS = 3000;
const MAX_PARTICLES = 140;
const DOUBLE_LANDING_MARGIN = 60; // px of landing room beyond the jump range
const JUMP_BUFFER_MS = 120; // a jump pressed this long before landing still fires on touchdown
const COYOTE_MS = 80; // (reserved — the runner never leaves the ground except by jumping, so the buffer covers the real case)
const MIN_SPAWN_INTERVAL_S = 0.75; // seconds of travel between spawns, min
// AAA redesign (2026-12-09): slide crouch duration, and the clear gap
// under a barrier's bar (px at scale 1). The standing hitbox is
// 58*s - 6*s = 52*s tall; the sliding hitbox is ~26*s tall, so a 40 px
// gap clears a slide with ~12 px to spare and blocks a stand.
const SLIDE_MS = 500;
const BARRIER_GAP_PX = 40;
// AAA redesign (2026-12-09): power-up disc diameter (was 32*s — too
// small to read at a glance, see AUDIT.md §5).
const POWERUP_DISC_PX = 44;
const ENDGAME_AT_M = 2000; // past here the spawn interval tightens one more step (see _nextSpawnDelay)

// Course themes, cycled every 250 m: park -> gym street -> track -> city.
const THEMES = [
  {
    name: 'Park',
    skyTop: '#6ec1e8', skyBottom: '#dff3fa',
    sun: '#ffd94d', far: '#7fb069', near: '#4c9a52',
    ground: '#57a773', groundTop: '#8fce9b', line: '#e9f5ec',
  },
  {
    name: 'Gym Street',
    skyTop: '#f2a65a', skyBottom: '#fde8c8',
    sun: '#ff9f1c', far: '#5b6b7f', near: '#334155',
    ground: '#3d4b5c', groundTop: '#5b6b7f', line: '#2dd4bf',
  },
  {
    name: 'Track',
    skyTop: '#7cc7f0', skyBottom: '#e8f6ff',
    sun: '#fff3a3', far: '#94a3b8', near: '#64748b',
    ground: '#b45309', groundTop: '#d97706', line: '#ffffff',
  },
  {
    // AAA redesign (2026-12-09): 4th theme — dusk city. Indigo sky over
    // a warm horizon, dark skyline silhouettes with lit windows (far
    // layer), street + lamps (near layer), asphalt ground with amber
    // centre dashes. Same cycle: every 250 m, Park -> Gym Street ->
    // Track -> City -> Park ...
    name: 'City',
    skyTop: '#1e2a4a', skyBottom: '#f7b267',
    sun: '#ffd166', far: '#232f4d', near: '#121826',
    ground: '#2b3242', groundTop: '#3d465c', line: '#fbbf24',
  },
];

// Difficulty stages, tied to distance run (not to the save's best).
// Each stage unlocks harder obstacle patterns; spawn timing stays fair
// at every stage (see _spawnPattern / _nextSpawnDelay).
const STAGES = [
  { name: 'Warm-up', min: 0, doubles: false, hardTypes: false, interval: 1.0 },
  { name: 'Steady Pace', min: 250, doubles: false, hardTypes: true, interval: 0.95 },
  { name: 'Tempo', min: 750, doubles: true, hardTypes: true, interval: 0.85 },
  { name: 'Sprint Finish', min: 1500, doubles: true, hardTypes: true, interval: 0.75 },
  // Rebuild 2026-12-09 (F-10): the curve was flat past 1500 m — a 2000 m+
  // run (needed to unlock Iron) played identically to a 1500 m run.
  // Iron Pace tightens the spawn interval one more step (via
  // _nextSpawnDelay's endgame factor) so the endgame keeps escalating.
  { name: 'Iron Pace', min: 2500, doubles: true, hardTypes: true, interval: 0.75 },
];

// Unlockable runners — cosmetic only (no speed/stat advantage, so a
// new player is never at a disadvantage). Persisted in the save.
// skinDark + hair feed the athlete2d palette (DESIGN.md §3); the old
// five fields are unchanged.
const CHARACTERS = [
  { id: 'rookie', name: 'Rookie', unlock: 0,
    shirt: '#14b8a6', shorts: '#1e3a5f', skin: '#f1c27d', skinDark: '#d9a05b', hair: '#0f172a', band: '#14b8a6', shoes: '#f8fafc' },
  { id: 'sprinter', name: 'Blaze', unlock: 500,
    shirt: '#f43f5e', shorts: '#111827', skin: '#e8b07d', skinDark: '#c98d5f', hair: '#1f2937', band: '#fbbf24', shoes: '#fde68a' },
  { id: 'trail', name: 'Summit', unlock: 1000,
    shirt: '#8b5cf6', shorts: '#1e293b', skin: '#c98d64', skinDark: '#a06b45', hair: '#111827', band: '#a78bfa', shoes: '#ede9fe' },
  { id: 'iron', name: 'Iron', unlock: 2000,
    shirt: '#f59e0b', shorts: '#78350f', skin: '#8d5a3b', skinDark: '#6b4226', hair: '#000000', band: '#fbbf24', shoes: '#fef3c7' },
];
const CHARACTER_IDS = CHARACTERS.map((c) => c.id);

// Round 2 power-ups (F1): kind 'powerup', type shield | magnet | double.
// Shield absorbs one hit; magnet pulls coins; double pays ×2 per coin.
const POWERUP_TYPES = ['shield', 'magnet', 'double'];
const POWERUP_ICON = { shield: '🛡', magnet: '🧲', double: '×2' };
const POWERUP_COLOR = { shield: '#38bdf8', magnet: '#f43f5e', double: '#f59e0b' };
// Round 2 enhancement: text label drawn under a power-up disc so its
// type reads without guessing the icon (SHIELD / MAGNET / ×2).
const POWERUP_LABEL = { shield: 'SHIELD', magnet: 'MAGNET', double: '×2' };
// `inset` is the fraction of width/height trimmed from the collision box
// so the box matches the VISIBLE shape (a puddle is an ellipse, a hurdle
// is two thin posts + a bar — their corners are empty air).
// 'barrier' (AAA redesign, 2026-12-09) is slide-only: a tall thin gantry
// whose bar hangs BARRIER_GAP_PX above the ground. Its hitbox is NOT the
// inset rect — _obstacleBox special-cases it into a band spanning the
// full jump arc (top of the bar down to the gap), so jumping into it
// always collides and only a slide clears it. h = 230 px at scale 1:
// jump apex 161 px + player 58 px = 219 px, plus margin, so no point of
// the jump arc ever clears the band.
const OBSTACLE_TYPES = {
  cone:     { w: 46, h: 36, label: 'Traffic cone', insetX: 0.08, insetY: 0.05 },
  bench:    { w: 78, h: 50, label: 'Bench', insetX: 0.03, insetY: 0.05 },
  puddle:   { w: 96, h: 16, label: 'Puddle', insetX: 0.14, insetY: 0.10 },
  rack:     { w: 66, h: 66, label: 'Dumbbell rack', insetX: 0.05, insetY: 0.03 },
  hurdle:   { w: 30, h: 78, label: 'Hurdle', insetX: 0.10, insetY: 0.02 },
  kettlebell: { w: 54, h: 30, label: 'Kettlebell', insetX: 0.08, insetY: 0.08 },
  barrier:  { w: 34, h: 230, label: 'Slide barrier', insetX: 0.15, insetY: 0.03 },
};
const OBSTACLE_KEYS = ['cone', 'bench', 'puddle', 'rack', 'hurdle', 'kettlebell', 'barrier'];
const HARD_TYPES = ['hurdle', 'rack', 'barrier']; // only appear from stage 1 up

function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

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

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function rand(lo, hi) { return lo + Math.random() * (hi - lo); }

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

export class FitnessAdventureGame {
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

    this.quality = 'medium';
    this.save = {
      best: 0, totalRuns: 0, totalCoinsEarned: 0,
      achievements: [], hintsSeen: {}, quality: 'medium', lastRun: null,
      bestRunToday: null, // {distance, date} — best run of the day, for the daily "run 250 m" mission (round 2 enhancement)
      unlockedCharacters: ['rookie'], selectedCharacter: 'rookie',
      onboarded: false, // round 2 (X3): true once the first-jump/first-coin bonus is paid
    };

    // Run state
    this.state = 'idle'; // 'idle' | 'running' | 'over'
    this.running = false; // RAF loop active
    this.paused = false;
    this.distance = 0; // metres
    this.coinsRun = 0;
    this.shakesRun = 0;
    this.hearts = MAX_HEARTS;
    this.speed = BASE_SPEED;
    this.score = 0;
    this.stageIndex = 0;

    // Player physics (CSS px, scaled by this._s)
    this.player = { x: 0, y: 0, w: 40, h: 58, vy: 0, grounded: true, runPhase: 0 };
    this._invulnUntil = 0;
    this._glowUntil = 0;
    this._landAt = -10000; // timestamp of the last landing (squash anim)
    this._groundY = 0; // feet y
    this._s = 1; // layout scale from canvas height

    this._entities = []; // obstacles + pickups, {kind, type, x, y, w, h, taken, hit}
    this._particles = [];
    this._nextSpawn = 500;
    this._nextMilestone = MILESTONE_EVERY;
    this._themeIndex = 0;
    this._shakeHintShown = false;
    this._achieved = new Set();
    this._hintJumpActive = false;
    this._hintShakeActive = false;
    this._banner = null; // { text, sub, until } — milestone celebration
    this._runResolved = false; // this run's results already saved (once only)
    this._lastRunWasBest = false;
    this._disposed = false;
    // Round 2 (F1): power-up run state. Shield persists until it absorbs
    // a hit; magnet/double are timed (timestamps, same clock as the shake).
    this._shield = false;
    this._magnetUntil = 0;
    this._doubleUntil = 0;
    // Round 2 enhancement: the first power-up of a run is guaranteed —
    // the first coin-arc spawn after 200 m is a power-up, not coins
    // (see _spawnPattern). Reset per run in _resetRun.
    this._powerUpGiven = false;
    // Rebuild 2026-12-09 (F-01): jump input buffer — timestamp of the
    // last jump press, fired on landing if it arrived within
    // JUMP_BUFFER_MS. 0 = no press buffered.
    this._jumpBufferAt = 0;
    // AAA redesign (2026-12-09): slide state — timestamp the slide ends
    // (0 = not sliding). _isSliding() also requires grounded, so a jump
    // started mid-slide cancels the crouch (see _doJump).
    this._slideUntil = 0;
    // AAA redesign (2026-12-09): shared athlete2d draw function, loaded
    // lazily by _loadAthlete2d() (worker C's module). null until it
    // loads — _drawPlayer uses the local fallback meanwhile, so the
    // game never blocks on worker C.
    this._athlete2dDraw = null;
    this._athlete2dTried = false;
    // Rebuild 2026-12-09 (F-10): set when a shield absorbs a hit — the
    // 'shield-save' achievement reads it at run end.
    this._shieldSaved = false;
    // Rebuild 2026-12-09 (D-05): cached sky gradient, rebuilt only when
    // the theme or the canvas height changes (was one allocation/frame).
    this._bgGrad = null;
    this._bgGradKey = '';

    // Reused scratch boxes — no per-frame allocation in the hot loop.
    this._pbox = { x: 0, y: 0, w: 0, h: 0 };
    this._obox = { x: 0, y: 0, w: 0, h: 0 };

    // Loop / stats (ring counters — no per-frame array shift/reduce).
    this._rafId = 0;
    this._lastT = 0;
    this._frameCount = 0;
    this._frameSumMs = 0;
    this._worstMs = 16.7;
    this._lastFrameMs = 16.7;
    this._calls = 0; // canvas draw ops in the last frame
    this._lastDrawCalls = 0;
    this._now = 0;

    // DOM (bound in init; every lookup is null-guarded)
    this._els = {};
    // Button handlers bound in _bindPanel (Play / Run again / JUMP).
    // Tracked so dispose() can remove them: without this, a re-init after
    // Restart/Quit (shell creates a fresh instance) would leave the old
    // instance's Play listener attached and both instances would start.
    this._btnHandlers = [];

    // Keyboard is owned by the shell (single owner): this game only
    // exposes onKeyDown/onKeyUp. No window key listeners here.
    this._onResize = this._onResize.bind(this);
    this._onCanvasPointer = this._onCanvasPointer.bind(this);
    this._tick = this._tick.bind(this);
  }

  // ---------- save ----------

  _loadSave() {
    const st = loadJSON(SAVE_KEY, null);
    if (st && typeof st === 'object') {
      if (typeof st.best === 'number') this.save.best = Math.max(0, st.best);
      if (typeof st.totalRuns === 'number') this.save.totalRuns = st.totalRuns;
      if (typeof st.totalCoinsEarned === 'number') this.save.totalCoinsEarned = st.totalCoinsEarned;
      if (Array.isArray(st.achievements)) this.save.achievements = st.achievements;
      if (st.hintsSeen && typeof st.hintsSeen === 'object') this.save.hintsSeen = st.hintsSeen;
      if (st.quality === 'low' || st.quality === 'medium' || st.quality === 'high') this.save.quality = st.quality;
      if (st.lastRun && typeof st.lastRun === 'object') this.save.lastRun = st.lastRun;
      // Round 2 enhancement: best run of the day — restore only a
      // well-formed {distance, date} record; anything else stays null.
      if (st.bestRunToday && typeof st.bestRunToday === 'object' &&
          Number.isFinite(st.bestRunToday.distance) && typeof st.bestRunToday.date === 'string') {
        this.save.bestRunToday = { distance: Math.floor(st.bestRunToday.distance), date: st.bestRunToday.date };
      }
      // New fields (absent in old saves): default, then auto-unlock from
      // the loaded best so a returning player keeps what they earned.
      if (Array.isArray(st.unlockedCharacters)) {
        this.save.unlockedCharacters = st.unlockedCharacters.filter((id) => CHARACTER_IDS.indexOf(id) >= 0);
      }
      if (typeof st.selectedCharacter === 'string' && CHARACTER_IDS.indexOf(st.selectedCharacter) >= 0) {
        this.save.selectedCharacter = st.selectedCharacter;
      }
      // Round 2 (X3): old saves have no 'onboarded' field — they skip the
      // onboarding (returning players are not first-timers). A fresh save
      // (no record at all) keeps the default false, so onboarding runs.
      if (typeof st.onboarded === 'boolean') this.save.onboarded = st.onboarded;
      else this.save.onboarded = true;
    }
    if (this.save.unlockedCharacters.indexOf('rookie') < 0) this.save.unlockedCharacters.unshift('rookie');
    if (this.save.unlockedCharacters.indexOf(this.save.selectedCharacter) < 0) {
      this.save.selectedCharacter = 'rookie';
    }
    this._achieved = new Set(this.save.achievements);
    this.quality = this.save.quality;
    // Silent auto-unlock on load (no toast: the player did not just earn it).
    this._checkUnlocks(false);
  }

  _saveAll() {
    this.save.achievements = Array.from(this._achieved);
    this.save.quality = this.quality;
    saveJSON(SAVE_KEY, this.save);
  }

  // ---------- leaderboard (round 2, F3) ----------
  // Top 5 runs, additive key 'ge_gym_fa_leaderboard', sorted by distance
  // desc (coins desc on a tie), capped at 5. Old saves start empty.

  _loadLeaderboard() {
    const raw = loadJSON(LEADERBOARD_KEY, null);
    if (!Array.isArray(raw)) return [];
    return raw.filter((e) => e && typeof e === 'object' &&
      Number.isFinite(e.distance) && Number.isFinite(e.coins) &&
      typeof e.date === 'string');
  }

  _saveLeaderboard(list) {
    saveJSON(LEADERBOARD_KEY, list.slice(0, LEADERBOARD_MAX));
  }

  getLeaderboard() {
    return this._loadLeaderboard().map((e) => ({
      distance: e.distance, coins: e.coins, date: e.date,
    }));
  }

  _recordLeaderboard(distance, coins) {
    const list = this._loadLeaderboard();
    list.push({ distance: Math.floor(distance), coins: Math.floor(coins), date: todayStr() });
    list.sort((a, b) => (b.distance - a.distance) || (b.coins - a.coins));
    this._saveLeaderboard(list.slice(0, LEADERBOARD_MAX));
  }

  // Fill <ol id="fa-go-leaderboard"> in the game-over overlay (added by
  // the cross-game agent; guard for its absence so stub-DOM tests pass).
  // Empty state: plain text, no list items.
  _fillLeaderboard() {
    const el = this._els['fa-go-leaderboard'];
    if (!el) return;
    const list = this._loadLeaderboard();
    if (list.length === 0) {
      el.innerHTML = '';
      el.textContent = 'No runs yet — finish a run to set your best!';
      return;
    }
    el.textContent = '';
    el.innerHTML = list.map((e, i) =>
      '<li>#' + (i + 1) + ' — ' + e.distance + ' m · ' + e.coins +
      (e.coins === 1 ? ' coin' : ' coins') + ' · ' + e.date + '</li>').join('');
  }

  // ---------- onboarding (round 2, X3) ----------
  // Pulse the JUMP button until the first jump over an obstacle or the
  // first coin; that first success pays a one-time +5 via the economy.
  // Old saves skip it (see _loadSave).

  _updateOnboardingPulse() {
    const btn = this._els['btn-fa-jump'];
    if (!btn || !btn.classList) return;
    if (this.save.onboarded) btn.classList.remove('pulse-hint');
    else btn.classList.add('pulse-hint');
  }

  _onboardingSuccess(kind) {
    if (this.save.onboarded) return false;
    this.save.onboarded = true;
    this._updateOnboardingPulse();
    this.coinsRun += ONBOARDING_BONUS;
    this.save.totalCoinsEarned += ONBOARDING_BONUS;
    const total = addCoins(ONBOARDING_BONUS);
    this.hooks.onCoins(total);
    this._sfx('success');
    this._toast(kind === 'jump'
      ? 'First jump cleared! +' + ONBOARDING_BONUS + ' coins'
      : 'First coin! +' + ONBOARDING_BONUS + ' coins');
    this._saveAll();
    this._updateHud(true);
    return true;
  }

  // ---------- characters (cosmetic unlocks) ----------

  _character() {
    for (const c of CHARACTERS) {
      if (c.id === this.save.selectedCharacter) return c;
    }
    return CHARACTERS[0];
  }

  getCharacters() {
    return CHARACTERS.map((c) => ({
      id: c.id, name: c.name, unlock: c.unlock,
      unlocked: this.save.unlockedCharacters.indexOf(c.id) >= 0,
      selected: this.save.selectedCharacter === c.id,
    }));
  }

  selectCharacter(id) {
    if (CHARACTER_IDS.indexOf(id) < 0) return false;
    if (this.save.unlockedCharacters.indexOf(id) < 0) return false;
    this.save.selectedCharacter = id;
    this._saveAll();
    return true;
  }

  // Unlock every character whose best-distance requirement is met.
  // announce=true toasts the newly unlocked ones (run-end only).
  _checkUnlocks(announce) {
    let changed = false;
    for (const c of CHARACTERS) {
      if (c.unlock > 0 && this.save.best >= c.unlock &&
          this.save.unlockedCharacters.indexOf(c.id) < 0) {
        this.save.unlockedCharacters.push(c.id);
        changed = true;
        if (announce) this._toast('New runner unlocked: ' + c.name + '!');
      }
    }
    if (changed) this._saveAll();
    return changed;
  }

  _stageFor(distance) {
    let idx = 0;
    for (let i = 0; i < STAGES.length; i++) {
      if (distance >= STAGES[i].min) idx = i;
    }
    return idx;
  }

  // Toasts go through one guard so nothing can fire after dispose
  // (the old tab-switch bug: a toast landing on the wrong tab).
  _toast(text) {
    if (this._disposed || !text) return;
    this.hooks.onToast(text);
  }

  // ---------- init / DOM binding ----------

  async init() {
    this._loadSave();
    this._bindPanel();
    this._loadAthlete2d();
    this._onResize();
    window.addEventListener('resize', this._onResize);
    if (this.canvas) this.canvas.addEventListener('pointerdown', this._onCanvasPointer);
    this._showInstructions();
    this._updateHud(true);
    this._drawIdle();
    return this;
  }

  // AAA redesign (2026-12-09): try the shared athlete2d module (worker C,
  // DESIGN.md §3 API: drawAthlete(ctx, {x, y, s, pose, phase, palette,
  // facing, flex, breathe})). It may not exist yet — the dynamic import
  // rejects and the local _drawAthleteFallback keeps drawing the runner,
  // so init never blocks on worker C. Fire-and-forget: the first frame
  // that finds _athlete2dDraw set uses the shared athlete from then on.
  // The import map (worker S) maps './athlete2d.js' to the ?v=12 URL;
  // without the entry the plain relative URL still fetches fine.
  _loadAthlete2d() {
    if (this._athlete2dTried) return;
    this._athlete2dTried = true;
    try {
      const p = import('./athlete2d.js');
      if (p && typeof p.then === 'function') {
        p.then((m) => {
          if (m && typeof m.drawAthlete === 'function') this._athlete2dDraw = m.drawAthlete;
        }).catch(() => { /* shared athlete unavailable: local fallback stays */ });
      }
    } catch (e) { /* dynamic import unavailable: local fallback stays */ }
  }

  _el(id) {
    if (typeof document === 'undefined' || !document.getElementById) return null;
    return document.getElementById(id);
  }

  _bindPanel() {
    const ids = [
      'btn-play-fitness-adventure', 'btn-fa-jump', 'btn-fa-restart',
      'fa-overlay-instructions', 'fa-overlay-gameover',
      'fa-distance', 'fa-milestone', 'fa-coins', 'fa-hearts', 'fa-theme', 'fa-hint',
      'fa-go-distance', 'fa-go-coins', 'fa-go-best', 'fa-new-best', 'fa-go-leaderboard',
    ];
    for (const id of ids) this._els[id] = this._el(id);

    const bind = (el, evt, fn) => {
      if (el && typeof el.addEventListener === 'function') {
        el.addEventListener(evt, fn);
        this._btnHandlers.push({ el: el, evt: evt, fn: fn });
      }
    };
    bind(this._els['btn-play-fitness-adventure'], 'click', () => { this._sfx('click'); this.start(); });
    bind(this._els['btn-fa-restart'], 'click', () => { this._sfx('click'); this.start(); });
    // pointerdown (not click) so the jump fires the instant the finger lands.
    bind(this._els['btn-fa-jump'], 'pointerdown', (e) => {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      this.jump();
    });
    // Keyboard focus + Enter/Space on the button also jumps (click fallback).
    bind(this._els['btn-fa-jump'], 'click', () => { this.jump(); });
    // AAA redesign (2026-12-09): game-built SLIDE button (HTML/CSS are
    // worker S's files — see _buildSlideButton).
    this._buildSlideButton();
    this._updateOnboardingPulse();
  }

  // AAA redesign (2026-12-09): SLIDE button, created here because the
  // HTML file belongs to worker S. Same .fa-jump-btn pattern as JUMP
  // (round, 56 px, mobile-only so fine-pointer desktops never see it),
  // placed left of JUMP with an 8 px gap, vertically centred on it.
  // Positioned by the .fa-slide-btn class in games.css (integration).
  // Removed again in dispose() so a re-init after Restart/Quit never
  // leaves a duplicate behind.
  _buildSlideButton() {
    if (typeof document === 'undefined' || !document.createElement) return;
    const jumpBtn = this._els['btn-fa-jump'];
    const parent = jumpBtn && jumpBtn.parentElement;
    if (!parent) return;
    const old = document.getElementById ? document.getElementById('btn-fa-slide') : null;
    if (old && old.parentElement) old.parentElement.removeChild(old);
    const btn = document.createElement('button');
    btn.id = 'btn-fa-slide';
    btn.type = 'button';
    btn.className = 'fa-jump-btn mobile-only fa-slide-btn';
    btn.setAttribute('aria-label', 'Slide under barriers');
    btn.textContent = 'SLIDE';
    parent.appendChild(btn);
    this._els['btn-fa-slide'] = btn;
    const bind = (el, evt, fn) => {
      if (el && typeof el.addEventListener === 'function') {
        el.addEventListener(evt, fn);
        this._btnHandlers.push({ el: el, evt: evt, fn: fn });
      }
    };
    // pointerdown (not click) so the slide fires the instant the finger lands.
    bind(btn, 'pointerdown', (e) => {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      this.slide();
    });
    // Keyboard focus + Enter/Space on the button also slides (click fallback).
    bind(btn, 'click', () => { this.slide(); });
  }

  _showInstructions() {
    if (this._els['fa-overlay-instructions']) this._els['fa-overlay-instructions'].classList.remove('fa-hidden');
    if (this._els['fa-overlay-gameover']) this._els['fa-overlay-gameover'].classList.add('fa-hidden');
  }

  _showGameOver() {
    if (this._els['fa-overlay-instructions']) this._els['fa-overlay-instructions'].classList.add('fa-hidden');
    const go = this._els['fa-overlay-gameover'];
    if (go) go.classList.remove('fa-hidden');
    if (this._els['fa-go-distance']) this._els['fa-go-distance'].textContent = Math.floor(this.distance) + ' m';
    if (this._els['fa-go-coins']) {
      this._els['fa-go-coins'].textContent = '+' + this.coinsRun + ' coins' +
        (this.shakesRun > 0 ? ' (' + this.shakesRun + (this.shakesRun === 1 ? ' shake' : ' shakes') + ')' : '');
    }
    if (this._els['fa-go-best']) {
      // Rebuild 2026-12-09 (D-04): getState().score was computed every
      // frame but never displayed anywhere — it now reads on the
      // game-over line (distance + coins × 10).
      this._els['fa-go-best'].textContent = 'Best: ' + Math.floor(this.save.best) + ' m · Stage: ' +
        STAGES[this.stageIndex].name + ' · Score: ' + Math.floor(this.score);
    }
    if (this._els['fa-new-best']) {
      const isNew = this._lastRunWasBest;
      this._els['fa-new-best'].classList.toggle('fa-hidden', !isNew);
    }
    this._fillLeaderboard();
  }

  _setHint(text) {
    const el = this._els['fa-hint'];
    if (!el) return;
    if (text) {
      el.textContent = text;
      el.classList.remove('fa-hidden');
    } else {
      el.classList.add('fa-hidden');
    }
  }

  // ---------- lifecycle (shell contract) ----------

  start() {
    if (!this.canvas) return;
    this._resetRun();
    this.state = 'running';
    this.paused = false;
    if (this._els['fa-overlay-instructions']) this._els['fa-overlay-instructions'].classList.add('fa-hidden');
    if (this._els['fa-overlay-gameover']) this._els['fa-overlay-gameover'].classList.add('fa-hidden');
    if (!this.save.hintsSeen.jump) {
      this._hintJumpActive = true;
      this._setHint('SPACE / TAP to jump · ↓ / S to slide!');
    }
    this._updateOnboardingPulse();
    this._updateHud(true);
    this._startLoop();
  }

  pause() {
    if (!this.running) return;
    this.running = false;
    this.paused = true;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = 0;
  }

  resume() {
    if (!this.paused || this.state !== 'running') return;
    this.paused = false;
    this._startLoop();
  }

  stop() {
    // P0 (PR #98 live test): a tab switch mid-run used to abandon the run
    // silently — best stayed 0 m, total runs 0, and the run was lost.
    // Resolve + save the run FIRST, exactly as _gameOver does for the
    // completed-run fields, but without the game-over overlay.
    this._resolveRun('abandoned');
    this.pause();
    this.paused = false;
    this.state = 'idle';
    window.removeEventListener('resize', this._onResize);
    if (this.canvas && typeof this.canvas.removeEventListener === 'function') {
      this.canvas.removeEventListener('pointerdown', this._onCanvasPointer);
    }
  }

  dispose() {
    // stop() resolves the run (once only, via _runResolved); dispose then
    // seals the instance so no toast/timer can fire afterwards.
    this.stop();
    this._disposed = true;
    for (const h of this._btnHandlers) {
      try {
        if (h.el && typeof h.el.removeEventListener === 'function') {
          h.el.removeEventListener(h.evt, h.fn);
        }
      } catch (e) { /* ignore */ }
    }
    this._btnHandlers = [];
    // AAA redesign (2026-12-09): remove the game-built SLIDE button so
    // a later instance's _buildSlideButton starts from a clean frame.
    const slideBtn = this._els['btn-fa-slide'];
    if (slideBtn && slideBtn.parentElement) {
      try { slideBtn.parentElement.removeChild(slideBtn); } catch (e) { /* ignore */ }
    }
    this._els['btn-fa-slide'] = null;
  }

  _startLoop() {
    if (this.running) return;
    this.running = true;
    this._lastT = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
    this._rafId = requestAnimationFrame(this._tick);
  }

  _resetRun() {
    const w = this._cssW();
    const s = this._s;
    this.distance = 0;
    this.coinsRun = 0;
    this.shakesRun = 0;
    this.hearts = MAX_HEARTS;
    this.speed = BASE_SPEED * s;
    this.score = 0;
    this.stageIndex = 0;
    this._entities = [];
    this._particles = [];
    this._banner = null;
    this._nextSpawn = 480 * s;
    this._nextMilestone = MILESTONE_EVERY;
    this._themeIndex = 0;
    this._shakeHintShown = false;
    this._hintJumpActive = false;
    this._hintShakeActive = false;
    this._invulnUntil = 0;
    this._glowUntil = 0;
    this._landAt = -10000;
    this._lastRunWasBest = false;
    this._runResolved = false;
    this._shield = false;
    this._magnetUntil = 0;
    this._doubleUntil = 0;
    this._powerUpGiven = false; // round 2 enhancement: first power-up of the run not yet given
    this._jumpBufferAt = 0; // rebuild 2026-12-09 (F-01): no press buffered at run start
    this._slideUntil = 0; // AAA redesign (2026-12-09): not sliding at run start
    this._shieldSaved = false; // rebuild 2026-12-09 (F-10): no shield save yet this run
    this._bgGrad = null; // rebuild 2026-12-09 (D-05): gradient cache reset with the run
    this._bgGradKey = '';
    this.player.x = Math.max(56 * s, w * 0.18);
    this.player.w = 40 * s;
    this.player.h = 58 * s;
    this.player.y = this._groundY - this.player.h;
    this.player.vy = 0;
    this.player.grounded = true;
    this.player.runPhase = 0;
    this._setHint(null);
  }

  // Save this run's results exactly once. Called by _gameOver (run
  // finished) and by stop()/dispose() (tab switch / teardown mid-run).
  // Runs shorter than 1 m are not counted (a run that never started).
  _resolveRun(reason) {
    if (this._runResolved) return false;
    if (this.state !== 'running' && this.state !== 'over') return false;
    if (this.distance < 1) {
      // Nothing to save, but mark resolved so a later stop() cannot
      // resurrect this empty run.
      this._runResolved = true;
      return false;
    }
    this._runResolved = true;
    this.save.totalRuns += 1;
    const d = Math.floor(this.distance);
    this._lastRunWasBest = d > this.save.best;
    if (this._lastRunWasBest) this.save.best = d;
    // Last run, for the daily "run 250 m" mission.
    this.save.lastRun = { distance: d, date: todayStr() };
    // Round 2 enhancement: best run of the day. The mission reads
    // bestRunToday (not lastRun), so a short run after a long one must
    // not shrink it; a new day resets it. lastRun above is untouched.
    if (!this.save.bestRunToday || this.save.bestRunToday.date !== todayStr()) {
      this.save.bestRunToday = { distance: d, date: todayStr() };
    } else if (d > this.save.bestRunToday.distance) {
      this.save.bestRunToday.distance = d;
    }
    // Round 2 (F3): this run joins the top-5 leaderboard (finished and
    // abandoned runs alike, same as best/totalRuns above).
    this._recordLeaderboard(d, this.coinsRun);
    this._saveAll();
    // Character unlocks from the new best (announced only for a finished
    // run; an abandoned run still unlocks silently via the save).
    this._checkUnlocks(reason === 'over');
    return true;
  }

  // ---------- input ----------

  jump() {
    if (this.state !== 'running' || this.paused) return false;
    // Rebuild 2026-12-09 (F-01): input buffer (general runner practice;
    // no Phaser 3 example demonstrates it — verified by grep). A press
    // up to JUMP_BUFFER_MS before landing is remembered and fires on
    // touchdown instead of being swallowed — the classic "I pressed it!"
    // case, which used to waste the jump entirely.
    this._jumpBufferAt = this._now || 0;
    if (!this.player.grounded) return false; // single jump only — no double jump
    return this._doJump();
  }

  // The actual jump, shared by the immediate press and the buffered
  // landing fire. Returns false if the run ended between press and fire.
  // A jump cancels an active slide (the crouch cannot continue airborne).
  _doJump() {
    if (this.state !== 'running' || this.paused) return false;
    this._slideUntil = 0;
    this.player.vy = -JUMP_VELOCITY * this._s;
    this.player.grounded = false;
    this._jumpBufferAt = 0;
    this._sfx('jump');
    this._burst(this.player.x + this.player.w / 2, this._groundY, '#d6d3d1', 8);
    if (this._hintJumpActive) {
      this._hintJumpActive = false;
      this.save.hintsSeen.jump = true;
      this._saveAll();
      if (!this._hintShakeActive) this._setHint(null);
    }
    return true;
  }

  onKeyDown(code) {
    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') this.jump();
    // AAA redesign (2026-12-09): Down arrow / S slides. The shell is
    // the single keyboard owner and forwards every code while running
    // (it also preventDefaults Arrow keys, so the page never scrolls).
    if (code === 'ArrowDown' || code === 'KeyS') this.slide();
  }

  onKeyUp(_code) { /* nothing held in an auto-runner */ }

  // AAA redesign (2026-12-09): slide — a 0.5 s crouch with a low hitbox
  // (see _playerBox). Grounded only: sliding is a ground move, and a
  // re-press while already sliding does not extend it (fixed duration,
  // so the player must time it). No SFX yet — the audio worker owns new
  // sounds; a slide must not reuse the jump/hurt cues.
  slide() {
    if (this.state !== 'running' || this.paused) return false;
    if (!this.player.grounded) return false;
    const now = this._now || 0;
    if (now < this._slideUntil) return false; // already sliding
    this._slideUntil = now + SLIDE_MS;
    return true;
  }

  // True while the crouch is active. Grounded is part of the test so a
  // jump started mid-slide (which clears _slideUntil in _doJump) can
  // never leave a shrunken airborne hitbox behind.
  _isSliding(now) {
    return this.player.grounded && now < this._slideUntil;
  }

  setMoveVector(_x, _y) { /* auto-runner: no joystick movement */ }

  _onCanvasPointer(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    this.jump();
  }

  // ---------- quality / stats ----------

  setQuality(q) {
    const next = q === 'low' || q === 'high' ? q : 'medium';
    this.quality = next;
    this._saveAll();
    this._onResize();
  }

  getStats() {
    const avg = this._frameCount ? this._frameSumMs / this._frameCount : 16.7;
    return {
      fps: Math.round(1000 / Math.max(avg, 0.01)),
      fpsMin: Math.round(1000 / Math.max(this._worstMs, 0.01)),
      frameMs: Math.round(this._lastFrameMs * 10) / 10,
      calls: this._lastDrawCalls,
      triangles: 0, // Canvas 2D: no triangles
    };
  }

  getState() {
    return {
      level: 1 + Math.min(4, Math.floor(this.save.best / 1000)),
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      coins: this.coinsRun,
      stage: STAGES[this.stageIndex].name,
      character: this.save.selectedCharacter,
    };
  }

  // ---------- sizing ----------

  _cssW() {
    if (!this.canvas) return 800;
    return this.canvas.clientWidth ||
      (this.canvas.parentElement && this.canvas.parentElement.clientWidth) || 800;
  }

  _cssH() {
    if (!this.canvas) return 450;
    return this.canvas.clientHeight ||
      (this.canvas.parentElement && this.canvas.parentElement.clientHeight) || 450;
  }

  _onResize() {
    if (!this.canvas) return;
    const w = this._cssW();
    const h = this._cssH();
    const dprCap = this.quality === 'low' ? 1 : this.quality === 'medium' ? 1.25 : 1.5;
    const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, dprCap);
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this._dpr = dpr;
    this._s = clamp(h / 450, 0.7, 1.3);
    this._groundY = h - Math.max(56, h * 0.16);
    // Keep the player standing on the ground after a resize.
    if (this.player.grounded) this.player.y = this._groundY - this.player.h;
    this.player.x = Math.max(56 * this._s, w * 0.18);
    if (this.state !== 'running') this._drawIdle();
  }

  // ---------- spawning ----------

  // Jump range at the CURRENT speed (px the world travels during one jump).
  _jumpRange() {
    return this.speed * JUMP_AIR_TIME;
  }

  // Time-based spawn delay: consecutive patterns are always at least
  // MIN_SPAWN_INTERVAL_S of travel apart, at any speed, so the player
  // always has time to land and jump again.
  _nextSpawnDelay() {
    const stage = STAGES[this.stageIndex];
    let interval = Math.max(stage.interval, MIN_SPAWN_INTERVAL_S);
    // Rebuild 2026-12-09 (F-10): endgame step — past 2000 m the
    // interval tightens 10% (0.75 s → 0.675 s), so the run to unlock
    // Iron keeps getting denser instead of playing flat from 1500 m.
    if (this.distance >= ENDGAME_AT_M) interval *= 0.9;
    return rand(interval, interval + 0.45) * this.speed;
  }

  _spawnPattern() {
    const s = this._s;
    const w = this._cssW();
    // Rebuild 2026-12-09 (F-11c): wider spawn offset on narrow screens —
    // at 390 px the approach was ~400 px (≈1.06 s warning at max mobile
    // speed vs ≈1.6 s on desktop); +200 px brings it to ≈1.4 s.
    const x = w + (w < 500 ? 200 : 80);
    const stage = STAGES[this.stageIndex];
    const roll = Math.random();
    if (roll < 0.52) {
      // Obstacle, often with a coin arc over it (rewards a well-timed jump).
      const type = this._pickObstacleType(stage);
      const def = OBSTACLE_TYPES[type];
      this._addObstacle(type, x);
      // AAA redesign (2026-12-09): a barrier is slide-only — a coin arc
      // or power-up above it would be a trap (jumping for it always
      // collides). Instead the slide path under the bar pays: a low
      // line of 3 coins the crouch collects on the way through.
      if (type === 'barrier') {
        for (let i = 0; i < 3; i++) {
          this._addCoin(x + def.w * s / 2 + (i - 1) * 34 * s, this._groundY - 30 * s);
        }
      } else if (Math.random() < 0.65) {
        // Coin arc: centre coin sits at most 150 px above the ground —
        // always within jump reach (apex 161 px, pickup box passes
        // through it on the way up and down at every speed).
        const top = Math.max(this._groundY - def.h * s - 96 * s, this._groundY - 150 * s);
        // Round 2 (F1): ~1 in 8 coin arcs is a power-up instead, only
        // after 200 m, never two on screen at once. It sits at the arc
        // centre, so the same reachability rules apply as for coins.
        // Round 2 enhancement: the FIRST power-up of a run is
        // guaranteed — the first coin-arc spawn after 300 m is always a
        // power-up, because the post-300 m window is only a few spawn
        // ticks and the 1-in-8 rate alone almost never fires in a
        // typical run. After that first one, the 1-in-8 rate applies.
        // POWERUP_AFTER_M / POWERUP_CHANCE are unchanged.
        if (this.distance >= POWERUP_AFTER_M && !this._powerUpOnScreen() &&
            (!this._powerUpGiven || Math.random() < POWERUP_CHANCE)) {
          this._addPowerUp(pick(POWERUP_TYPES), x + def.w * s / 2, top);
          this._powerUpGiven = true;
        } else {
          for (let i = 0; i < 5; i++) {
            const cx = x + def.w * s / 2 + (i - 2) * 34 * s;
            const cy = top + Math.abs(i - 2) * 16 * s;
            this._addCoin(cx, cy);
          }
        }
      }
    } else if (roll < 0.78) {
      // Flat line of coins on the ground (easy grab).
      for (let i = 0; i < 4; i++) this._addCoin(x + i * 40 * s, this._groundY - 30 * s);
    } else if (roll < 0.92) {
      // Protein shake high up — needs a full jump.
      this._addShake(x, this._groundY - 150 * s);
      if (!this.save.hintsSeen.shake && !this._shakeHintShown) {
        this._shakeHintShown = true;
        this._hintShakeActive = true;
        this._setHint('Grab the shakes for +5 coins!');
      }
    } else if (roll < 0.96) {
      // Rare heart pickup high up — needs a full jump.
      this._addHeart(x, this._groundY - 150 * s);
    } else if (stage.doubles) {
      // Two low obstacles with a FAIR gap: the landing strip between
      // them is (jump range + 60 px) of travel, so the player can always
      // jump the first, land, and jump the second — at any speed.
      // (Old code: fixed 190–340 px gap. At base speed the jump range is
      // only 198 px, so the pair was uncleared in one jump AND the
      // 144 px landing strip was shorter than the 0.73 s air time —
      // effectively impossible. Verified numerically in the harness.)
      const first = 'cone';
      const firstW = OBSTACLE_TYPES[first].w * s;
      const gap = this._jumpRange() + firstW + DOUBLE_LANDING_MARGIN * s;
      this._addObstacle(first, x);
      this._addObstacle(pick(['cone', 'puddle']), x + gap);
    } else {
      // Stage 0–1: no doubles yet — a single low obstacle instead.
      this._addObstacle('cone', x);
    }
    this._nextSpawn = this._nextSpawnDelay();
  }

  _pickObstacleType(stage) {
    const pool = stage.hardTypes ? OBSTACLE_KEYS : OBSTACLE_KEYS.filter((k) => HARD_TYPES.indexOf(k) < 0);
    const type = pick(pool);
    // AAA redesign (2026-12-09): from stage 1, half the 'rack' spawns
    // become slide-only 'barrier' spawns instead, so the slide mechanic
    // is exercised without adding a new spawn roll. Barriers never
    // appear in stage 0 (rack is a hard type) or in doubles (jump-only).
    if (type === 'rack' && stage.hardTypes && Math.random() < 0.5) return 'barrier';
    return type;
  }

  _addObstacle(type, x) {
    const s = this._s;
    const def = OBSTACLE_TYPES[type];
    this._entities.push({
      kind: 'obstacle', type: type,
      x: x, y: this._groundY - def.h * s,
      w: def.w * s, h: def.h * s, hit: false,
    });
  }

  _addCoin(x, y) {
    const s = this._s;
    this._entities.push({ kind: 'coin', x: x, y: y, w: 26 * s, h: 26 * s, taken: false });
  }

  _addShake(x, y) {
    const s = this._s;
    this._entities.push({ kind: 'shake', x: x, y: y, w: 30 * s, h: 44 * s, taken: false });
  }

  _addHeart(x, y) {
    const s = this._s;
    this._entities.push({ kind: 'heart', x: x, y: y, w: 28 * s, h: 26 * s, taken: false });
  }

  _powerUpOnScreen() {
    return this._entities.some((e) => e.kind === 'powerup' && !e.taken);
  }

  _addPowerUp(type, x, y) {
    const s = this._s;
    // AAA redesign (2026-12-09): disc 32*s -> 44*s (was ~28 px across,
    // unreadable at a glance) + a spawn toast naming the type, so the
    // player sees it coming instead of discovering it mid-jump.
    this._entities.push({ kind: 'powerup', type: type, x: x, y: y, w: POWERUP_DISC_PX * s, h: POWERUP_DISC_PX * s, taken: false });
    this._toast('Power-up ahead: ' + (POWERUP_LABEL[type] || '×2') + '!');
  }

  // ---------- update ----------

  _tick(t) {
    if (!this.running) return;
    this._rafId = requestAnimationFrame(this._tick);
    const dtMs = clamp(t - this._lastT, 0.1, 50);
    this._lastT = t;
    const dt = dtMs / 1000;
    this._now = t;
    this._lastFrameMs = dtMs;
    // Ring counters for getStats(): average + worst over the last 120 frames.
    this._frameCount += 1;
    this._frameSumMs += dtMs;
    if (dtMs > this._worstMs) this._worstMs = dtMs;
    if (this._frameCount >= 120) {
      this._frameCount = 0;
      this._frameSumMs = 0;
      this._worstMs = 16.7;
    }

    this._update(dt, t);
    this._draw();
  }

  _update(dt, now) {
    const s = this._s;
    // Speed ramps with distance; shake glow adds a brief +8% boost.
    const glow = now < this._glowUntil ? 1.08 : 1;
    this.speed = Math.min(MAX_SPEED, BASE_SPEED + this.distance * 0.35) * s * glow;
    const dx = this.speed * dt;
    this.distance += dx / PX_PER_METRE;
    this.score = Math.floor(this.distance) + this.coinsRun * 10;
    this.player.runPhase += dt * (6 + this.speed / 60);

    // Difficulty stage follows distance.
    const stage = this._stageFor(this.distance);
    if (stage !== this.stageIndex) {
      this.stageIndex = stage;
      this._toast(STAGES[stage].name + ' — pace up!');
    }

    // Milestones: theme shift + banner + confetti + toast every 250 m.
    // Round 2 (F2): every 500 m (every second 250 m milestone) also pays
    // +10 coins, with the banner sub naming the bonus. The 250 m steps
    // keep the banner/confetti only — no coins.
    // Rebuild 2026-12-09 (F-06): the bonus used to REPLACE the sub-line,
    // so the player lost the theme/stage name exactly on bonus
    // milestones, and the toast just said "500 m!" with no "+10". The
    // banner sub now keeps the theme/stage name AND names the bonus,
    // and the toast says "+10 coins". Milestones also get a sound —
    // 'success' for a plain 250 m theme change, 'perfect' for a 500 m
    // bonus (the 500 m step used to reuse the single-coin 'coin' cue,
    // which reads as "one coin", not "bonus").
    while (this.distance >= this._nextMilestone) {
      const m = this._nextMilestone;
      this._nextMilestone += MILESTONE_EVERY;
      this._themeIndex = (this._themeIndex + 1) % THEMES.length;
      let sub = THEMES[this._themeIndex].name + ' · ' + STAGES[this.stageIndex].name;
      let toast = m + ' m!';
      if (m % 500 === 0) {
        this.coinsRun += 10;
        this.save.totalCoinsEarned += 10;
        const total = addCoins(10);
        this.hooks.onCoins(total);
        this._sfx('perfect');
        sub = 'Milestone bonus +10 coins · ' + sub;
        toast = m + ' m! +10 coins';
      } else {
        this._sfx('success');
      }
      this._banner = { text: m + ' m!', sub: sub, until: now + 1600 };
      this._confetti();
      this._toast(toast);
      if (this._els['fa-theme']) this._els['fa-theme'].textContent = THEMES[this._themeIndex].name;
    }
    this._checkAchievements();

    // Spawn + scroll.
    this._nextSpawn -= dx;
    if (this._nextSpawn <= 0) this._spawnPattern();
    for (const e of this._entities) e.x -= dx;
    this._entities = this._entities.filter((e) => e.x + e.w > -80);

    // Round 2 (F1): coin magnet pulls coins within 150 px toward the
    // runner while active. Round 2 (X3): an obstacle whose right edge
    // passes the runner while the runner is airborne was jumped over.
    if (now < this._magnetUntil) this._magnetPull(dt);
    for (const e of this._entities) {
      if (e.kind === 'obstacle' && !e.hit && !e.cleared && e.x + e.w < this.player.x) {
        e.cleared = true;
        if (!this.player.grounded) this._onboardingSuccess('jump');
      }
    }

    // Player physics. Jump is time-based (fixed velocity + gravity), so
    // speed changes never alter the jump arc — only how far the world
    // travels under the player.
    const p = this.player;
    if (!p.grounded) {
      p.vy += GRAVITY * s * dt;
      p.y += p.vy * dt;
      if (p.y + p.h >= this._groundY) {
        p.y = this._groundY - p.h;
        p.vy = 0;
        p.grounded = true;
        this._landAt = now;
        this._sfx('thud');
        this._burst(p.x + p.w / 2, this._groundY, '#d6d3d1', 8);
        // Rebuild 2026-12-09 (F-01): consume a buffered jump press —
        // a press that arrived up to JUMP_BUFFER_MS before this landing
        // fires now, so an early press is never wasted.
        if (this._jumpBufferAt && now - this._jumpBufferAt <= JUMP_BUFFER_MS) {
          this._doJump();
        }
      }
    }

    this._checkCollisions(now);
    this._updateParticles(dt);
    this._updateHud(false);
  }

  // Round 2 (F1): pull every coin within MAGNET_RADIUS_PX of the runner
  // toward the runner's centre. Coins outside the radius are untouched.
  _magnetPull(dt) {
    const s = this._s;
    const pcx = this.player.x + this.player.w / 2;
    const pcy = this.player.y + this.player.h / 2;
    const R = MAGNET_RADIUS_PX * s;
    const step = MAGNET_PULL_PX_S * s * dt;
    for (const e of this._entities) {
      if (e.kind !== 'coin' || e.taken) continue;
      const ecx = e.x + e.w / 2;
      const ecy = e.y + e.h / 2;
      const dx = pcx - ecx;
      const dy = pcy - ecy;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d <= R) {
        const pull = Math.min(d, step);
        e.x += (dx / d) * pull;
        e.y += (dy / d) * pull;
      }
    }
  }

  // Forgiving hitbox, written into the reused scratch box: shrink a
  // little so near-misses feel fair.
  // AAA redesign (2026-12-09): while sliding the box crouches to the
  // bottom ~55% of the body (52*s tall standing -> ~26*s sliding), so
  // it fits under a barrier's 40 px gap with ~12 px to spare.
  _playerBox() {
    const p = this.player;
    const b = this._pbox;
    if (this._isSliding(this._now || 0)) {
      const slideH = p.h * 0.55;
      b.x = p.x + 6 * this._s;
      b.y = p.y + p.h - slideH + 4 * this._s;
      b.w = p.w - 12 * this._s;
      b.h = slideH - 6 * this._s;
    } else {
      b.x = p.x + 6 * this._s;
      b.y = p.y + 4 * this._s;
      b.w = p.w - 12 * this._s;
      b.h = p.h - 6 * this._s;
    }
    return b;
  }

  // Collision box for one obstacle, matching its VISIBLE shape via the
  // per-type inset (a puddle's ellipse corners and a hurdle's empty
  // middle are not solid). Written into the reused scratch box.
  // AAA redesign (2026-12-09): the barrier's box is the hanging bar
  // itself — from just under the top of the gantry down to the gap
  // (BARRIER_GAP_PX above the ground). It spans the full jump arc:
  // at jump apex the player's feet are 161*s up and the box top is
  // 219*s up, still inside the band, so no jump ever clears it; only
  // the sliding box (top ~28*s up) passes under the gap.
  _obstacleBox(e) {
    const def = OBSTACLE_TYPES[e.type] || { insetX: 0, insetY: 0 };
    const b = this._obox;
    if (e.type === 'barrier') {
      const ix = e.w * (def.insetX || 0);
      b.x = e.x + ix;
      b.y = e.y + 6 * this._s;
      b.w = e.w - ix * 2;
      b.h = e.h - BARRIER_GAP_PX * this._s - 6 * this._s;
      return b;
    }
    const ix = e.w * (def.insetX || 0);
    const iy = e.h * (def.insetY || 0);
    b.x = e.x + ix;
    b.y = e.y + iy;
    b.w = e.w - ix * 2;
    b.h = e.h - iy;
    return b;
  }

  _overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  _checkCollisions(now) {
    const box = this._playerBox();
    for (const e of this._entities) {
      if (e.kind === 'obstacle') {
        if (e.hit || now < this._invulnUntil) continue;
        if (this._overlaps(box, this._obstacleBox(e))) {
          e.hit = true;
          e.hitAt = now;
          this._hitObstacle(now);
        }
      } else if (!e.taken) {
        // Rebuild 2026-12-09 (F-08): AABB overlap (the same _overlaps
        // helper the obstacles use), not a centre-point test — a coin
        // whose edge visibly touches the runner now counts, with a
        // 6 px grace so grazing still feels fair.
        const ex = e.x - 6, ey = e.y - 6, ew = e.w + 12, eh = e.h + 12;
        const near = ex < box.x + box.w && ex + ew > box.x &&
          ey < box.y + box.h && ey + eh > box.y;
        if (near) {
          e.taken = true;
          if (e.kind === 'coin') this._collectCoin(e, now);
          else if (e.kind === 'heart') this._collectHeart(e);
          else if (e.kind === 'powerup') this._collectPowerUp(e, now);
          else this._collectShake(e, now);
        }
      }
    }
    this._entities = this._entities.filter((e) => e.kind === 'obstacle' || !e.taken);
  }

  _hitObstacle(now) {
    // Round 2 (F1): a shield absorbs exactly one hit — no heart lost —
    // then breaks. Invulnerability still applies so the same obstacle
    // cannot hit twice.
    if (this._shield) {
      this._shield = false;
      this._shieldSaved = true; // Rebuild 2026-12-09 (F-10): 'shield-save' achievement
      this._invulnUntil = now + INVULN_MS;
      // Rebuild 2026-12-09 (F-03): a shield absorb is a good event — it
      // gets the 'perfect' chime, not the same 'thud' as losing a heart.
      this._sfx('perfect');
      this._burst(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, '#38bdf8', 12);
      this._toast('Shield absorbed the hit!');
      this._updateHud(true);
      return;
    }
    this.hearts -= 1;
    this._invulnUntil = now + INVULN_MS;
    // Rebuild 2026-12-09 (F-03): losing a heart gets its own 'hurt' cue
    // — landing also plays 'thud', so the two were indistinguishable
    // by ear (audio/Web Audio/play sound on keypress.js: one distinct
    // sound per action).
    this._sfx('hurt');
    this._burst(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, '#ef4444', 10);
    this._toast(this.hearts > 0 ? 'Ouch! ' + this.hearts + (this.hearts === 1 ? ' heart' : ' hearts') + ' left' : 'Run over!');
    this._updateHud(true);
    if (this.hearts <= 0) this._gameOver();
  }

  _collectCoin(e, now) {
    // Round 2 (F1): double-coins pays ×2 per coin while active (+2).
    // Shakes stay +5 (they are not coin pickups).
    const value = (typeof now === 'number' && now < this._doubleUntil) ? 2 : 1;
    this.coinsRun += value;
    this.save.totalCoinsEarned += value;
    const total = addCoins(value); // shared wallet, live HUD update
    this.hooks.onCoins(total);
    this._sfx('coin');
    this._burst(e.x + e.w / 2, e.y + e.h / 2, '#fbbf24', 8);
    this._ring(e.x + e.w / 2, e.y + e.h / 2, '#fbbf24');
    // Round 2 (X3): the first coin completes onboarding (+5, once).
    this._onboardingSuccess('coin');
    this._popCoins();
    this._updateHud(true);
  }

  // Rebuild 2026-12-09 (F-09): coin-pill pop on collect, matching the
  // juice WC's combo pill and BB's points got in PR #103 (same ge-pop
  // keyframes; the reduced-motion query already disables it).
  _popCoins() {
    const el = this._els['fa-coins'];
    if (!el) return;
    el.classList.remove('ge-pop');
    void el.offsetWidth; // restart the animation
    el.classList.add('ge-pop');
  }

  // Round 2 (F1): shield / magnet / double-coins pickup.
  _collectPowerUp(e, now) {
    // Rebuild 2026-12-09 (F-05/F-10): power-ups get the distinct
    // 'perfect' chime instead of 'success' (which shake and heart also
    // use), and the first power-up of a run earns its own achievement.
    this._earn('first-powerup', 'First power-up');
    if (e.type === 'shield') {
      this._shield = true;
      this._sfx('perfect');
      this._burst(e.x + e.w / 2, e.y + e.h / 2, '#38bdf8', 12);
      this._ring(e.x + e.w / 2, e.y + e.h / 2, '#38bdf8');
      this._toast('Shield up — absorbs one hit!');
    } else if (e.type === 'magnet') {
      this._magnetUntil = now + MAGNET_MS;
      this._sfx('perfect');
      this._burst(e.x + e.w / 2, e.y + e.h / 2, '#f43f5e', 12);
      this._ring(e.x + e.w / 2, e.y + e.h / 2, '#f43f5e');
      this._toast('Coin magnet — 8 s!');
    } else { // 'double'
      this._doubleUntil = now + DOUBLE_MS;
      this._sfx('perfect');
      this._burst(e.x + e.w / 2, e.y + e.h / 2, '#f59e0b', 12);
      this._ring(e.x + e.w / 2, e.y + e.h / 2, '#f59e0b');
      this._toast('Double coins — 10 s!');
    }
    this._updateHud(true);
  }

  _collectHeart(e) {
    this.hearts = Math.min(MAX_HEARTS, this.hearts + 1);
    this._sfx('success');
    this._burst(e.x + e.w / 2, e.y + e.h / 2, '#ef4444', 10);
    this._ring(e.x + e.w / 2, e.y + e.h / 2, '#ef4444');
    this._toast('+1 heart!');
    this._updateHud(true);
  }

  _collectShake(e, now) {
    this.coinsRun += 5;
    this.shakesRun += 1;
    this.save.totalCoinsEarned += 5;
    const total = addCoins(5);
    this.hooks.onCoins(total);
    this._sfx('success');
    this._glowUntil = now + SHAKE_GLOW_MS;
    this._burst(e.x + e.w / 2, e.y + e.h / 2, '#2dd4bf', 12);
    this._ring(e.x + e.w / 2, e.y + e.h / 2, '#2dd4bf');
    this._toast('+5 coins — protein power!');
    if (this._hintShakeActive) {
      this._hintShakeActive = false;
      this.save.hintsSeen.shake = true;
      this._saveAll();
      if (!this._hintJumpActive) this._setHint(null);
    }
    this._updateHud(true);
  }

  _gameOver() {
    this.state = 'over';
    this._resolveRun('over');
    this._sfx('fail');
    // Rebuild 2026-12-09: stop the music behind the game-over overlay —
    // the run is over, so the 132 BPM tune should not keep looping
    // under the panel (and the ♪ pill should not claim music is
    // playing). Run again / tab switch restarts it via the shell.
    const audio = this.hooks.audio;
    if (audio && typeof audio.stopMusic === 'function') {
      try { audio.stopMusic(); } catch (err) { /* ignore */ }
    }
    this.hooks.onCoins(loadCoins());
    this._showGameOver();
    this.pause();
  }

  // Rebuild 2026-12-09 (F-10): achievement earning, shared by the
  // per-frame check below and by one-off events (_collectPowerUp).
  _earn(id, text) {
    if (this._achieved.has(id)) return;
    this._achieved.add(id);
    this._saveAll();
    if (!this._disposed) this.hooks.onAchievement(id, text);
  }

  _checkAchievements() {
    if (this.distance >= 500) this._earn('first-500', 'First 500 m run');
    if (this.distance >= 1000) this._earn('club-1000', '1,000 m club');
    if (this.distance >= 2000) this._earn('club-2000', '2,000 m club');
    if (this.shakesRun >= 10) this._earn('shakes-10', '10 shakes in one run');
    if (this._shieldSaved) this._earn('shield-save', 'Shield save');
  }

  _pushParticle(pt) {
    if (this._particles.length >= MAX_PARTICLES) this._particles.shift();
    this._particles.push(pt);
  }

  _burst(x, y, color, n) {
    if (this.quality === 'low') return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(60, 220) * this._s;
      this._pushParticle({
        type: 'dot',
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60 * this._s,
        life: 0.5, max: 0.5, color: color, r: rand(2, 4.5) * this._s,
      });
    }
  }

  _ring(x, y, color) {
    if (this.quality === 'low') return;
    this._pushParticle({
      type: 'ring', x: x, y: y, vx: 0, vy: 0,
      life: 0.35, max: 0.35, color: color, r: 4 * this._s,
    });
  }

  _confetti() {
    if (this.quality === 'low') return;
    const w = this._cssW();
    const colors = ['#fbbf24', '#2dd4bf', '#f43f5e', '#8b5cf6', '#ffffff'];
    for (let i = 0; i < 40; i++) {
      this._pushParticle({
        type: 'confetti',
        x: w / 2 + rand(-160, 160) * this._s, y: this._cssH() * 0.25,
        vx: rand(-90, 90) * this._s, vy: rand(20, 160) * this._s,
        life: 1.2, max: 1.2, color: pick(colors), r: rand(3, 6) * this._s,
        rot: rand(0, Math.PI * 2), vr: rand(-6, 6),
      });
    }
  }

  _updateParticles(dt) {
    for (const pt of this._particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.type === 'dot') pt.vy += 500 * this._s * dt;
      else if (pt.type === 'confetti') { pt.vy += 260 * this._s * dt; pt.rot += pt.vr * dt; }
      else if (pt.type === 'ring') pt.r += 140 * this._s * dt;
    }
    this._particles = this._particles.filter((pt) => pt.life > 0);
  }

  // ---------- HUD (DOM, updated only on change) ----------

  _updateHud(force) {
    const d = Math.floor(this.distance);
    if (force || d !== this._lastHudDistance) {
      this._lastHudDistance = d;
      if (this._els['fa-distance']) this._els['fa-distance'].textContent = d + ' m';
      if (this._els['fa-milestone']) {
        // Rebuild 2026-12-09 (F-07): the run-250 mission only moved
        // when a run ended — mid-run the pill now shows live progress
        // ("Next: 250 m · 137/250") so the daily mission feels live.
        // No mission-rule change: progress still resolves at run end.
        const next = Math.floor(this._nextMilestone);
        this._els['fa-milestone'].textContent = this.state === 'running'
          ? 'Next: ' + next + ' m · ' + d + '/' + next
          : 'Next: ' + next + ' m';
      }
    }
    if (force || this.coinsRun !== this._lastHudCoins) {
      this._lastHudCoins = this.coinsRun;
      if (this._els['fa-coins']) this._els['fa-coins'].textContent = String(this.coinsRun);
    }
    if (force || this.hearts !== this._lastHudHearts) {
      this._lastHudHearts = this.hearts;
      if (this._els['fa-hearts']) {
        this._els['fa-hearts'].textContent = '♥'.repeat(this.hearts) + '♡'.repeat(Math.max(0, MAX_HEARTS - this.hearts));
      }
    }
    if (force && this._els['fa-theme']) this._els['fa-theme'].textContent = THEMES[this._themeIndex].name;
  }

  // ---------- drawing (Canvas 2D, paths only) ----------

  _ctx() {
    if (!this.canvas) return null;
    if (!this._ctx2d) this._ctx2d = this.canvas.getContext('2d');
    return this._ctx2d;
  }

  // roundRect with a plain-rect fallback for older browsers.
  _rr(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
    }
  }

  _drawIdle() {
    // Static attract scene behind the instructions overlay.
    if (!this.canvas) return;
    const ctx = this._ctx();
    if (!ctx) return;
    this._calls = 0;
    this._drawBackground(ctx, 0);
    this._drawPlayer(ctx, this._now || 0, true);
    this._lastDrawCalls = this._calls;
  }

  _draw() {
    const ctx = this._ctx();
    if (!ctx) return;
    const w = this._cssW();
    const h = this._cssH();
    ctx.setTransform(this._dpr || 1, 0, 0, this._dpr || 1, 0, 0);
    this._calls = 0;
    this._drawBackground(ctx, this.distance * PX_PER_METRE);
    this._drawEntities(ctx);
    this._drawPlayer(ctx, this._now, false);
    this._drawPowerTimers(ctx);
    this._drawParticles(ctx);
    if (this._banner) this._drawBanner(ctx, w);
    if (this.speed > 420 * this._s && this.quality !== 'low') this._drawSpeedLines(ctx, w, h);
    this._lastDrawCalls = this._calls;
  }

  _drawBackground(ctx, scrollPx) {
    const w = this._cssW();
    const h = this._cssH();
    const s = this._s;
    const theme = THEMES[this._themeIndex];
    // Rebuild 2026-12-09 (D-05): cache the sky gradient per theme +
    // height — it was one createLinearGradient allocation per frame.
    const gradKey = this._themeIndex + ':' + h;
    if (!this._bgGrad || this._bgGradKey !== gradKey) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, theme.skyTop);
      sky.addColorStop(1, theme.skyBottom);
      this._bgGrad = sky;
      this._bgGradKey = gradKey;
    }
    ctx.fillStyle = this._bgGrad;
    ctx.fillRect(0, 0, w, h);
    this._calls++;

    // Sun.
    ctx.fillStyle = theme.sun;
    ctx.beginPath();
    ctx.arc(w - 70 * s, 62 * s, 26 * s, 0, Math.PI * 2);
    ctx.fill();
    this._calls++;

    // Clouds (skip on low quality).
    if (this.quality !== 'low') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 3; i++) {
        const cx = ((i * 340 * s - scrollPx * 0.08) % (w + 240) + w + 240) % (w + 240) - 120;
        const cy = (44 + i * 34) * s;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 42 * s, 14 * s, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 26 * s, cy + 5 * s, 28 * s, 11 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        this._calls++;
      }
      // Park birds: two tiny "v" birds drifting with the sky.
      if (this._themeIndex === 0) {
        ctx.strokeStyle = 'rgba(30,58,95,0.7)';
        ctx.lineWidth = 2 * s;
        for (let i = 0; i < 2; i++) {
          const bx = ((i * 420 * s + (this._now || 0) * 0.02) % (w + 100)) - 50;
          const by = (70 + i * 26) * s;
          ctx.beginPath();
          ctx.moveTo(bx - 8 * s, by);
          ctx.quadraticCurveTo(bx - 2 * s, by - 5 * s, bx, by);
          ctx.quadraticCurveTo(bx + 2 * s, by - 5 * s, bx + 8 * s, by);
          ctx.stroke();
          this._calls++;
        }
      }
    }

    // Far layer: trees (park), buildings (street) or stands (track), parallax 0.25.
    const farOff = (scrollPx * 0.25) % (220 * s);
    ctx.fillStyle = theme.far;
    for (let i = -1; i < w / (220 * s) + 1; i++) {
      const bx = i * 220 * s - farOff;
      if (this._themeIndex === 0) {
        // Tree: trunk + canopy.
        ctx.fillRect(bx + 20 * s, this._groundY - 52 * s, 8 * s, 52 * s);
        ctx.beginPath();
        ctx.arc(bx + 24 * s, this._groundY - 66 * s, 26 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bx + 130 * s, this._groundY - 58 * s, 20 * s, 0, Math.PI * 2);
        ctx.fill();
      } else if (this._themeIndex === 1) {
        // Building with windows + a GYM sign on every other one.
        const bh = 120 * s;
        ctx.fillRect(bx, this._groundY - bh, 120 * s, bh);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        for (let wy = 0; wy < 3; wy++) {
          for (let wx = 0; wx < 4; wx++) {
            ctx.fillRect(bx + (14 + wx * 26) * s, this._groundY - bh + (16 + wy * 30) * s, 12 * s, 14 * s);
          }
        }
        if (i % 2 === 0) {
          ctx.fillStyle = '#14b8a6';
          ctx.fillRect(bx + 28 * s, this._groundY - bh - 16 * s, 64 * s, 16 * s);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold ' + Math.round(11 * s) + 'px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('GYM', bx + 60 * s, this._groundY - bh - 8 * s);
        }
        ctx.fillStyle = theme.far;
      } else if (this._themeIndex === 2) {
        // Stadium stand: stepped block + flag pole.
        const bh = 84 * s;
        ctx.fillRect(bx, this._groundY - bh, 150 * s, bh);
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        for (let r = 0; r < 3; r++) {
          ctx.fillRect(bx + 8 * s, this._groundY - bh + (12 + r * 24) * s, 134 * s, 8 * s);
        }
        ctx.fillStyle = theme.far;
        ctx.fillRect(bx + 150 * s, this._groundY - 120 * s, 3 * s, 120 * s);
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.moveTo(bx + 153 * s, this._groundY - 120 * s);
        ctx.lineTo(bx + 178 * s, this._groundY - 112 * s);
        ctx.lineTo(bx + 153 * s, this._groundY - 104 * s);
        ctx.closePath();
        ctx.fill();
      } else {
        // AAA redesign (2026-12-09): City skyline — two towers per slot
        // with varied heights, a rooftop antenna + beacon on the taller
        // one, and warm lit windows (some dark, for variety).
        const bh1 = 150 * s;
        const bh2 = 105 * s;
        ctx.fillRect(bx, this._groundY - bh1, 86 * s, bh1);
        ctx.fillRect(bx + 100 * s, this._groundY - bh2, 70 * s, bh2);
        ctx.fillRect(bx + 40 * s, this._groundY - bh1 - 18 * s, 3 * s, 18 * s);
        ctx.fillStyle = '#ff5d5d';
        ctx.beginPath();
        ctx.arc(bx + 41.5 * s, this._groundY - bh1 - 20 * s, 3 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,209,102,0.85)';
        for (let wy = 0; wy < 5; wy++) {
          for (let wx = 0; wx < 3; wx++) {
            if ((wx * 7 + wy * 3 + i) % 3 === 0) continue; // some windows dark
            ctx.fillRect(bx + (12 + wx * 24) * s, this._groundY - bh1 + (14 + wy * 26) * s, 10 * s, 12 * s);
          }
        }
        for (let wy = 0; wy < 3; wy++) {
          for (let wx = 0; wx < 2; wx++) {
            if ((wx + wy + i) % 2 === 0) continue;
            ctx.fillRect(bx + 100 * s + (12 + wx * 26) * s, this._groundY - bh2 + (14 + wy * 26) * s, 10 * s, 12 * s);
          }
        }
        ctx.fillStyle = theme.far;
      }
      this._calls++;
    }

    // Near layer: bushes / fence posts / street lamps, parallax 0.5.
    const nearOff = (scrollPx * 0.5) % (160 * s);
    ctx.fillStyle = theme.near;
    for (let i = -1; i < w / (160 * s) + 1; i++) {
      const bx = i * 160 * s - nearOff;
      if (this._themeIndex === 1 || this._themeIndex === 3) {
        // Street lamp: pole + glowing head (Gym Street and City alike).
        ctx.fillRect(bx + 38 * s, this._groundY - 74 * s, 4 * s, 74 * s);
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(bx + 40 * s, this._groundY - 78 * s, 8 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.near;
      } else {
        ctx.beginPath();
        ctx.arc(bx + 40 * s, this._groundY - 8 * s, 22 * s, Math.PI, 0);
        ctx.fill();
      }
      this._calls++;
    }
    // Park flowers along the ground edge.
    if (this._themeIndex === 0 && this.quality !== 'low') {
      const flOff = (scrollPx * 0.5) % (110 * s);
      const cols = ['#f472b6', '#fbbf24', '#ffffff'];
      for (let i = -1; i < w / (110 * s) + 1; i++) {
        const fx = i * 110 * s - flOff + 55 * s;
        ctx.fillStyle = cols[i % 3 < 0 ? 0 : i % 3];
        ctx.beginPath();
        ctx.arc(fx, this._groundY - 4 * s, 4 * s, 0, Math.PI * 2);
        ctx.fill();
        this._calls++;
      }
    }

    // Ground.
    ctx.fillStyle = theme.ground;
    ctx.fillRect(0, this._groundY, w, h - this._groundY);
    this._calls++;
    ctx.fillStyle = theme.groundTop;
    ctx.fillRect(0, this._groundY, w, 8 * s);
    this._calls++;
    if (this._themeIndex === 2) {
      // Running track: white lane lines across the ground.
      const laneOff = scrollPx % (70 * s);
      ctx.fillStyle = theme.line;
      for (let x = -laneOff; x < w; x += 70 * s) {
        ctx.fillRect(x, this._groundY + 14 * s, 3 * s, h - this._groundY - 14 * s);
        this._calls++;
      }
      ctx.fillRect(0, this._groundY + (h - this._groundY) * 0.62, w, 3 * s);
      this._calls++;
    } else {
      // Moving lane dashes.
      const dashOff = scrollPx % (90 * s);
      ctx.fillStyle = theme.line;
      for (let x = -dashOff; x < w; x += 90 * s) {
        ctx.fillRect(x, this._groundY + (h - this._groundY) / 2 - 2 * s, 44 * s, 4 * s);
        this._calls++;
      }
    }
  }

  _drawEntities(ctx) {
    const s = this._s;
    for (const e of this._entities) {
      if (e.kind === 'obstacle') this._drawObstacle(ctx, e);
      else if (e.kind === 'coin') {
        const bob = Math.sin((this._now || 0) / 240 + e.x * 0.01) * 3 * s;
        const cx = e.x + e.w / 2;
        const cy = e.y + e.h / 2 + bob;
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(cx, cy, e.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(cx, cy, e.w / 2 - 4 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#b45309';
        ctx.font = 'bold ' + Math.round(13 * s) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('G', cx, cy + 1);
        this._calls += 3;
      } else if (e.kind === 'shake') {
        const bob = Math.sin((this._now || 0) / 200 + e.x * 0.01) * 4 * s;
        const x = e.x;
        const y = e.y + bob;
        // Glow ring so the +5 pickup reads as a power-up, not a coin.
        ctx.strokeStyle = 'rgba(45,212,191,0.6)';
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.arc(x + e.w / 2, y + e.h / 2, e.w * 0.75 + Math.sin((this._now || 0) / 200) * 2 * s, 0, Math.PI * 2);
        ctx.stroke();
        // Bottle: cap + body + label.
        ctx.fillStyle = '#0f766e';
        ctx.fillRect(x + e.w * 0.32, y, e.w * 0.36, 7 * s);
        ctx.fillStyle = '#2dd4bf';
        this._rr(ctx, x, y + 7 * s, e.w, e.h - 7 * s, 6 * s);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 4 * s, y + e.h * 0.45, e.w - 8 * s, e.h * 0.28);
        ctx.fillStyle = '#0f766e';
        ctx.font = 'bold ' + Math.round(9 * s) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PRO', x + e.w / 2, y + e.h * 0.59);
        this._calls += 4;
      } else if (e.kind === 'powerup') {
        // Round 2 (F1): coloured disc + icon so the power-up reads at a
        // glance (shield blue, magnet red, double gold).
        const bob = Math.sin((this._now || 0) / 200 + e.x * 0.01) * 4 * s;
        const cx = e.x + e.w / 2;
        const cy = e.y + e.h / 2 + bob;
        ctx.fillStyle = POWERUP_COLOR[e.type] || '#f59e0b';
        ctx.beginPath();
        ctx.arc(cx, cy, e.w * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, cy, e.w * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = POWERUP_COLOR[e.type] || '#f59e0b';
        ctx.font = 'bold ' + Math.round(e.type === 'double' ? 12 * s : 15 * s) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(POWERUP_ICON[e.type] || '×2', cx, cy + 1);
        // Round 2 enhancement: label under the disc, in the power-up's
        // colour — placed below the disc edge so it cannot overlap the
        // runner (the disc sits up to 150 px above the ground).
        // AAA redesign (2026-12-09): 10 -> 12 px bold, WITH a dark
        // outline (strokeText) so it reads against any sky, including
        // the bright Track sky and the dusk City gradient.
        const label = POWERUP_LABEL[e.type] || '×2';
        const labelY = cy + e.h * 0.62 + 4 * s;
        ctx.font = 'bold ' + Math.round(12 * s) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.strokeStyle = 'rgba(10,22,40,0.9)';
        ctx.lineWidth = 3 * s;
        ctx.lineJoin = 'round';
        ctx.strokeText(label, cx, labelY);
        ctx.fillStyle = POWERUP_COLOR[e.type] || '#f59e0b';
        ctx.fillText(label, cx, labelY);
        this._calls += 5;
      } else if (e.kind === 'heart') {
        const bob = Math.sin((this._now || 0) / 200 + e.x * 0.01) * 4 * s;
        const x = e.x + e.w / 2;
        const y = e.y + e.h / 2 + bob;
        const r = e.w * 0.28;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(x - r * 0.7, y - r * 0.3, r, 0, Math.PI * 2);
        ctx.arc(x + r * 0.7, y - r * 0.3, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x - r * 1.5, y);
        ctx.lineTo(x + r * 1.5, y);
        ctx.lineTo(x, y + r * 1.6);
        ctx.closePath();
        ctx.fill();
        this._calls += 3;
      }
    }
  }

  _drawObstacle(ctx, e) {
    const s = this._s;
    if (e.type === 'cone') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(e.x + e.w / 2, e.y);
      ctx.lineTo(e.x + e.w, e.y + e.h);
      ctx.lineTo(e.x, e.y + e.h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(e.x + e.w * 0.28, e.y + e.h * 0.45, e.w * 0.44, e.h * 0.16);
      ctx.fillStyle = '#c2410c';
      ctx.fillRect(e.x - 3 * s, e.y + e.h - 4 * s, e.w + 6 * s, 5 * s);
    } else if (e.type === 'bench') {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(e.x, e.y + 8 * s, e.w, 10 * s);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(e.x, e.y + 20 * s, e.w, 5 * s);
      ctx.fillStyle = '#57534e';
      ctx.fillRect(e.x + 6 * s, e.y + 18 * s, 6 * s, e.h - 18 * s);
      ctx.fillRect(e.x + e.w - 12 * s, e.y + 18 * s, 6 * s, e.h - 18 * s);
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(e.x + 8 * s, e.y, e.w - 16 * s, 8 * s);
    } else if (e.type === 'puddle') {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(e.x + e.w / 2, e.y + e.h / 2, e.w / 2, e.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.ellipse(e.x + e.w * 0.35, e.y + e.h * 0.4, e.w * 0.18, e.h * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'rack') {
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(e.x, e.y + e.h - 6 * s, e.w, 6 * s);
      ctx.fillRect(e.x + 4 * s, e.y, 5 * s, e.h);
      ctx.fillRect(e.x + e.w - 9 * s, e.y, 5 * s, e.h);
      ctx.fillStyle = '#4b5563';
      for (let i = 0; i < 3; i++) {
        const cy = e.y + (12 + i * 18) * s;
        ctx.beginPath();
        ctx.arc(e.x + e.w * 0.3, cy, 7 * s, 0, Math.PI * 2);
        ctx.arc(e.x + e.w * 0.7, cy, 7 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#9ca3af';
      ctx.fillRect(e.x + e.w * 0.3 - 4 * s, e.y + 8 * s, 8 * s, e.h - 16 * s);
      ctx.fillRect(e.x + e.w * 0.7 - 4 * s, e.y + 8 * s, 8 * s, e.h - 16 * s);
    } else if (e.type === 'hurdle') {
      // Tall, narrow: two posts + a top bar.
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(e.x + 2 * s, e.y, 4 * s, e.h);
      ctx.fillRect(e.x + e.w - 6 * s, e.y, 4 * s, e.h);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(e.x, e.y, e.w, 8 * s);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(e.x + e.w * 0.2, e.y, e.w * 0.2, 8 * s);
      ctx.fillRect(e.x + e.w * 0.6, e.y, e.w * 0.2, 8 * s);
    } else if (e.type === 'kettlebell') {
      // Low and wide: round body + handle.
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(e.x + e.w / 2, e.y + e.h * 0.62, e.w * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 6 * s;
      ctx.beginPath();
      ctx.arc(e.x + e.w / 2, e.y + e.h * 0.22, e.w * 0.22, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(e.x + e.w / 2, e.y + e.h * 0.55, e.w * 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'barrier') {
      // AAA redesign (2026-12-09): slide-only gantry. Two thin side
      // posts run to the ground (outside the collision box — the box
      // insets trim them off), and a striped hanging bar fills the
      // collision band: its bottom edge is the 40 px gap the slide
      // passes under. A "SLIDE ▼" label on the bar teaches the move.
      // The bar spans the full jump arc on purpose (see _obstacleBox).
      const barTop = e.y + 6 * s;
      const barBottom = e.y + e.h - BARRIER_GAP_PX * s;
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(e.x + 2 * s, e.y, 4 * s, e.h);
      ctx.fillRect(e.x + e.w - 6 * s, e.y, 4 * s, e.h);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(e.x, barTop, e.w, barBottom - barTop);
      ctx.fillStyle = '#111827';
      const stripeH = (barBottom - barTop) / 6;
      for (let i = 0; i < 6; i += 2) {
        ctx.fillRect(e.x, barTop + i * stripeH, e.w, stripeH);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold ' + Math.round(11 * s) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SLIDE ▼', e.x + e.w / 2, (barTop + barBottom) / 2);
    }
    // Red flash on the obstacle that just hit the player.
    if (e.hit && typeof e.hitAt === 'number' && (this._now || 0) - e.hitAt < 300) {
      ctx.fillStyle = 'rgba(239,68,68,0.45)';
      ctx.fillRect(e.x, e.y, e.w, e.h);
    }
    this._calls += 3;
  }

  // Two-segment limb: hip/shoulder -> knee/elbow -> foot/hand. The knee
  // (or elbow) sits at the midpoint pushed sideways by `bend`, so legs
  // visibly bend instead of swinging as straight sticks.
  _limb(ctx, x1, y1, x2, y2, bend) {
    const mx = (x1 + x2) / 2 + bend;
    const my = (y1 + y2) / 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(mx, my);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  _drawPlayer(ctx, now, idle) {
    const s = this._s;
    const p = this.player;
    // Ghost (not vanish) while invulnerable: the runner fades to 35%
    // opacity on alternate 120 ms beats, so the hit feedback reads
    // without the player ever disappearing from the screen entirely
    // (the old code returned early here, hiding runner + shadow).
    const ghost = now < this._invulnUntil && Math.floor(now / 120) % 2 === 0;
    if (ghost) ctx.globalAlpha = 0.35;
    const ch = this._character();
    const phase = idle ? 0 : p.runPhase;
    const x = p.x;
    const y = p.y;
    const w = p.w;
    const h = p.h;
    // Landing squash: 140 ms of compressed height after touchdown.
    const squashT = clamp(1 - (now - this._landAt) / 140, 0, 1);
    const squash = 1 - 0.16 * squashT;
    const stretch = p.grounded ? 1 : 1.06; // slight stretch while airborne
    const topY = this._groundY - h * squash * stretch;

    // Shake glow aura + visible shake timer ring (labelled SHAKE Ns,
    // not POWER — the protein shake is not a power-up).
    if (now < this._glowUntil) {
      const frac = (this._glowUntil - now) / SHAKE_GLOW_MS;
      ctx.fillStyle = 'rgba(45,212,191,0.25)';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, h * 0.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, h * 0.85, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#0f766e';
      ctx.font = 'bold ' + Math.round(10 * s) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      // Rebuild 2026-12-09 (F-11a): clamp the label below the HUD band —
      // at full jump on a short frame the runner's head passes ~10 px
      // from the canvas top and the label went behind the HUD pills.
      // (The 3/4 portrait frame at ≤480 px is the main fix; this is the
      // safety net for the 16:9 frame.)
      ctx.fillText('SHAKE ' + Math.ceil(frac * SHAKE_GLOW_MS / 1000) + 's', x + w / 2, Math.max(topY - 6 * s, 56 * s));
      this._calls += 3;
    }

    // Round 2 (F1): shield ring around the runner while a shield is held.
    if (this._shield) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, h * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      this._calls++;
    }

    // Blob shadow (shrinks + fades with jump height). Skipped when the
    // shared athlete is active — drawAthlete draws its own shadow, and
    // two overlapping shadows would read as one dark blob.
    if (!this._athlete2dDraw) {
      const airH = p.grounded ? 0 : this._groundY - (p.y + p.h);
      const shScale = clamp(1 - airH / (JUMP_HEIGHT * s * 2), 0.5, 1);
      ctx.fillStyle = 'rgba(0,0,0,' + (0.25 * shScale).toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, this._groundY + 6 * s, w * 0.55 * shScale, 5 * s * shScale, 0, 0, Math.PI * 2);
      ctx.fill();
      this._calls++;
    }

    // AAA redesign (2026-12-09): the runner is drawn through the shared
    // athlete2d API (DESIGN.md §3) when worker C's module has loaded,
    // else through the local _drawAthleteFallback below (same call shape,
    // same proportions). x/y = feet centre. SCALE NOTE: DESIGN.md §3
    // says "s ~1 = ~90 px tall", but athlete2d.js implements s as px
    // per body unit with the figure ~1.9 units tall (its own header:
    // "s ≈ 47 draws a ~90 px athlete") — the call below follows the
    // IMPLEMENTATION (s = height/1.9), not the §3 shorthand; the doc
    // needs a one-line fix (see worker-F report). Poses: 'run' (phase =
    // run cycle), 'jump' (phase = fraction of air time: 0 takeoff, 0.5
    // apex, 1 touchdown — the module's jump pose is staged that way),
    // 'land' (0.15 s after touchdown), 'slide' (during the crouch),
    // 'idle' on the menu.
    const sliding = !idle && this._isSliding(now);
    let pose = 'idle';
    let posePhase = 0;
    if (!idle) {
      if (sliding) {
        pose = 'slide';
        posePhase = clamp((now - (this._slideUntil - SLIDE_MS)) / SLIDE_MS, 0, 1);
      } else if (!p.grounded) {
        pose = 'jump';
        // Air-time fraction from vertical velocity: vy goes -880*s at
        // takeoff to +880*s at touchdown, so (vy + 880*s) / 1760*s is
        // 0 at takeoff, 0.5 at the apex, 1 at touchdown.
        posePhase = clamp((p.vy + JUMP_VELOCITY * s) / (JUMP_VELOCITY * 2 * s), 0, 1);
      } else if (now - this._landAt < 150) {
        pose = 'land';
        posePhase = clamp((now - this._landAt) / 150, 0, 1);
      } else {
        pose = 'run';
        posePhase = (((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
      }
    }
    const athleteOpts = {
      x: x + w / 2, y: p.y + p.h,
      s: (h * squash * stretch) / 1.9,
      pose: pose, phase: posePhase,
      palette: {
        skin: ch.skin, skinDark: ch.skinDark || ch.skin, hair: ch.hair || '#0f172a',
        shirt: ch.shirt, shorts: ch.shorts, shoes: ch.shoes, band: ch.band,
      },
      facing: 1, flex: 0, breathe: idle ? (now / 2400) % 1 : 0,
    };
    if (this._athlete2dDraw) {
      try { this._athlete2dDraw(ctx, athleteOpts); } catch (e) { this._drawAthleteFallback(ctx, athleteOpts); }
    } else {
      this._drawAthleteFallback(ctx, athleteOpts);
    }
    if (ghost) ctx.globalAlpha = 1;
  }

  // AAA redesign (2026-12-09): local fallback for the shared athlete2d
  // API (DESIGN.md §3) — used until arcade/js/athlete2d.js exists and
  // loads (worker C). Same call shape as drawAthlete(ctx, {x, y, s,
  // pose, phase, palette, facing, flex, breathe}): x/y = feet centre,
  // s = px per body unit, figure ~1.9 units tall (same convention as
  // athlete2d.js — see the SCALE NOTE in _drawPlayer). Layered, not a
  // stick figure: capsule limbs with joint bends (via _limb), filled
  // torso, head + hair + band. Poses are parametric from phase. Delete
  // this once athlete2d.js is live and verified — the swap is the
  // single call site above.
  _drawAthleteFallback(ctx, o) {
    const s = o.s || 1;
    const pal = o.palette || {};
    const bodyH = 1.9 * s;
    const feetX = o.x;
    const feetY = o.y;
    const facing = o.facing === -1 ? -1 : 1;
    const pose = o.pose || 'run';
    const phase = o.phase || 0;
    const twoPi = Math.PI * 2;
    // Crouch for the slide: the whole body compresses toward the feet
    // (0.55 ≈ the slide hitbox fraction in _playerBox); 'land' dips a
    // little for the touchdown squash.
    const crouch = pose === 'slide' ? 0.55 : pose === 'land' ? 0.88 : 1;
    const effH = bodyH * crouch;
    const lean = pose === 'run' ? (2 + (this.speed / MAX_SPEED) * 4) * this._s : 0;
    const hipY = feetY - effH * 0.45;
    const shoulderY = feetY - effH * 0.64 + (pose === 'slide' ? effH * 0.10 : 0);
    const headY = feetY - effH * 0.86 + (pose === 'slide' ? effH * 0.16 : 0);
    const hipX = feetX + lean * 0.4;
    const shoulderX = feetX + lean + (pose === 'slide' ? facing * effH * 0.22 : 0);
    const w = bodyH * 0.69; // ≈ player.w (40*s layout)
    // Feet: running — alternating swing; airborne — tucked under the body;
    // slide — one leg folded forward, one trailing, both near the ground.
    let f1x, f1y, f2x, f2y, b1, b2;
    if (pose === 'run') {
      const sw = Math.sin(phase * twoPi);
      const sw2 = Math.sin(phase * twoPi + Math.PI);
      f1x = hipX + sw * bodyH * 0.22; f1y = feetY;
      f2x = hipX + sw2 * bodyH * 0.22; f2y = feetY - Math.max(0, Math.cos(phase * twoPi)) * bodyH * 0.12;
      b1 = Math.cos(phase * twoPi) * bodyH * 0.10;
      b2 = Math.cos(phase * twoPi + Math.PI) * bodyH * 0.10;
    } else if (pose === 'jump') {
      f1x = hipX + bodyH * 0.15; f1y = hipY + bodyH * 0.32;
      f2x = hipX - bodyH * 0.12; f2y = hipY + bodyH * 0.38;
      b1 = bodyH * 0.13; b2 = -bodyH * 0.10;
    } else if (pose === 'slide') {
      f1x = hipX + bodyH * 0.28; f1y = feetY - bodyH * 0.02;
      f2x = hipX - bodyH * 0.22; f2y = feetY;
      b1 = bodyH * 0.05; b2 = -bodyH * 0.04;
    } else {
      // idle / land: feet planted, slight bend on land.
      const bend = pose === 'land' ? bodyH * 0.06 : 0;
      f1x = hipX - bodyH * 0.08; f1y = feetY;
      f2x = hipX + bodyH * 0.08; f2y = feetY;
      b1 = bend; b2 = bend;
    }
    // Legs (shorts colour, two segments with a knee bend).
    ctx.strokeStyle = pal.shorts || '#1e3a5f';
    ctx.lineWidth = bodyH * 0.12;
    ctx.lineCap = 'round';
    this._limb(ctx, hipX - bodyH * 0.05, hipY, f1x, f1y, b1);
    this._limb(ctx, hipX + bodyH * 0.05, hipY, f2x, f2y, b2);
    // Shoes.
    ctx.fillStyle = pal.shoes || '#f8fafc';
    ctx.fillRect(f1x - bodyH * 0.07, f1y - bodyH * 0.07, bodyH * 0.15, bodyH * 0.07);
    ctx.fillRect(f2x - bodyH * 0.07, f2y - bodyH * 0.07, bodyH * 0.15, bodyH * 0.07);
    // Torso (character shirt), leaning forward with speed.
    ctx.fillStyle = pal.shirt || '#14b8a6';
    this._rr(ctx, shoulderX - w * 0.28, shoulderY, w * 0.56, effH * 0.30, bodyH * 0.10);
    ctx.fill();
    // Arms: bent at the elbow, swinging opposite to the legs.
    const armSw = pose === 'run' ? Math.sin(phase * twoPi + Math.PI) * bodyH * 0.14 : bodyH * 0.10;
    const armSw2 = pose === 'run' ? Math.sin(phase * twoPi) * bodyH * 0.14 : -bodyH * 0.08;
    ctx.strokeStyle = pal.skin || '#f1c27d';
    ctx.lineWidth = bodyH * 0.085;
    if (pose === 'slide') {
      // Arms swept back low, out of the bar's way.
      this._limb(ctx, shoulderX - w * 0.18, shoulderY + bodyH * 0.03,
        shoulderX - w * 0.18 - bodyH * 0.22, shoulderY + bodyH * 0.22, -bodyH * 0.06);
      this._limb(ctx, shoulderX + w * 0.18, shoulderY + bodyH * 0.03,
        shoulderX + w * 0.18 - bodyH * 0.18, shoulderY + bodyH * 0.24, bodyH * 0.06);
    } else {
      this._limb(ctx, shoulderX - w * 0.18, shoulderY + bodyH * 0.03,
        shoulderX - w * 0.18 + armSw, shoulderY + bodyH * 0.20, -bodyH * 0.07);
      this._limb(ctx, shoulderX + w * 0.18, shoulderY + bodyH * 0.03,
        shoulderX + w * 0.18 + armSw2, shoulderY + bodyH * 0.20, bodyH * 0.07);
    }
    // Head.
    ctx.fillStyle = pal.skin || '#f1c27d';
    ctx.beginPath();
    ctx.arc(shoulderX + facing * bodyH * 0.03, headY, bodyH * 0.15, 0, Math.PI * 2);
    ctx.fill();
    // Hair.
    ctx.fillStyle = pal.hair || '#0f172a';
    ctx.beginPath();
    ctx.arc(shoulderX + facing * bodyH * 0.03, headY - bodyH * 0.03, bodyH * 0.15, Math.PI, 0);
    ctx.fill();
    // Headband in the character's colour.
    ctx.fillStyle = pal.band || '#14b8a6';
    ctx.fillRect(shoulderX + facing * bodyH * 0.03 - w * 0.17, headY - bodyH * 0.05, w * 0.34, bodyH * 0.05);
    this._calls += 4;
  }

  // Round 2 (F1): HUD timer chips for the timed power-ups, same pattern
  // as the shake SHAKE Ns timer (canvas-drawn).
  // Rebuild 2026-12-09 (F-02): the chips were drawn at y = 10*s — the
  // exact band the .fa-hud pills cover (z-index 20 over the canvas) —
  // so magnet/double time was invisible. They now draw at y = 56*s,
  // below the HUD band, and the shield gets a chip too (its ring on the
  // runner used to be the only indicator). The dead DOM .fa-power-chips
  // rules in games.css were deleted with this change — the canvas chips
  // are the one implementation.
  // AAA redesign (2026-12-09): chips move to the TOP-RIGHT below the
  // HUD (right-aligned against the canvas edge, so they never sit under
  // the HUD pills or the milestone banner on the left) and the font
  // grows 12*s -> 14*s (chip height 24*s -> 28*s to match).
  _drawPowerTimers(ctx) {
    const s = this._s;
    const w = this._cssW();
    const now = this._now || 0;
    const chips = [];
    if (this._shield) {
      chips.push({ label: '🛡 Shield', color: '#38bdf8' });
    }
    if (now < this._magnetUntil) {
      chips.push({ label: '🧲 ' + Math.ceil((this._magnetUntil - now) / 1000) + 's', color: '#f43f5e' });
    }
    if (now < this._doubleUntil) {
      chips.push({ label: '✖2 ' + Math.ceil((this._doubleUntil - now) / 1000) + 's', color: '#f59e0b' });
    }
    if (chips.length === 0) return;
    const h = 28 * s;
    const cy = 56 * s;
    const widths = chips.map((chip) => (chip.label.length * 9 + 18) * s);
    const totalW = widths.reduce((a, b) => a + b, 0) + 8 * s * (chips.length - 1);
    let cx = w - 10 * s - totalW; // right-aligned, 10*s margin
    for (let i = 0; i < chips.length; i++) {
      const chip = chips[i];
      const cw = widths[i];
      ctx.fillStyle = 'rgba(10,22,40,0.85)';
      this._rr(ctx, cx, cy, cw, h, 8 * s);
      ctx.fill();
      ctx.fillStyle = chip.color;
      ctx.font = 'bold ' + Math.round(14 * s) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(chip.label, cx + cw / 2, cy + h / 2 + 1);
      this._calls += 2;
      cx += cw + 8 * s;
    }
  }

  _drawParticles(ctx) {
    for (const pt of this._particles) {
      const a = clamp(pt.life / pt.max, 0, 1);
      if (pt.type === 'ring') {
        ctx.globalAlpha = a;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 2 * this._s;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.type === 'confetti') {
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        ctx.fillRect(-pt.r / 2, -pt.r / 4, pt.r, pt.r / 2);
        ctx.restore();
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      this._calls++;
    }
    ctx.globalAlpha = 1;
  }

  _drawBanner(ctx, w) {
    const b = this._banner;
    if (!b) return;
    const remain = b.until - this._now;
    if (remain <= 0) { this._banner = null; return; }
    const s = this._s;
    const a = clamp(remain / 400, 0, 1) * clamp((1600 - remain) / 200, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,22,40,0.85)';
    const bw = 260 * s;
    const bh = 64 * s;
    // Rebuild 2026-12-09 (F-11a): the banner sat at 0.22 × h — on a
    // 219 px-tall 16:9 phone frame that is ~48 px, inside the two-row
    // HUD band. Floor it at 66 px so it clears the HUD (and the toast)
    // on short frames; on tall frames 0.22 × h still wins.
    const by = Math.max(this._cssH() * 0.22, 66);
    this._rr(ctx, w / 2 - bw / 2, by, bw, bh, 12 * s);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold ' + Math.round(26 * s) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, w / 2, by + bh * 0.36);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = Math.round(13 * s) + 'px sans-serif';
    ctx.fillText(b.sub, w / 2, by + bh * 0.72);
    ctx.globalAlpha = 1;
    this._calls += 3;
  }

  _drawSpeedLines(ctx, w, h) {
    const s = this._s;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2 * s;
    for (let i = 0; i < 5; i++) {
      const y = ((i * 97 + (this._now || 0) * 0.05) % (h * 0.7)) + h * 0.1;
      const x = w - ((this._now || 0) * 1.4 + i * 173) % (w + 200) + 100;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 60 * s, y);
      ctx.stroke();
      this._calls++;
    }
  }

  _sfx(name) {
    const audio = this.hooks.audio;
    if (audio && typeof audio.play === 'function') {
      try { audio.play(name); } catch (e) { /* ignore */ }
    }
  }
}
