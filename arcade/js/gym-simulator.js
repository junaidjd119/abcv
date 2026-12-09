// gym-simulator.js — GymTranning Gym Simulator (Game 1)
// Per-game upgrade 2026-12-09: P0 camYaw/position restore on set end,
// ray-scaled wall camera, treadmill milestones + best distance, rep
// rhythm + fastest-set records, progressive weight display, pause-safe
// timers, joystick curve + Shift slow-walk, unlock visuals, richer hall.
// Save keys unchanged (ge_gym_coins via economy.js, ge_gym_upgrades,
// ge_gym_best, ge_gym_sim_settings) + additive ge_gym_setstats.
// One enclosed 3D gym hall (Three.js r187, vendored locally). ES module.
// No external URLs, no fetches, no models, no audio files: sound comes
// from the AudioSynth instance passed in as hooks.audio (play(name)).
// Save keys (localStorage): ge_gym_coins (via economy.js only — this
// module never reads/writes it directly except the legacy migration in
// _runMigration), ge_gym_upgrades, ge_gym_best, ge_gym_sim_settings.
// The shell owns ge_gym_settings (muted/quality/fpsMeter/lastBonus);
// this game only READS its muted flag at init, never writes that key.
// Migration reads the legacy points key exactly once and never
// writes or deletes it. Old best-score keys from the 2D games are never touched.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCharacter } from './character.js';
import { buildCharacterAsync } from './glb-character.js';
import { loadCoins, saveCoins } from './economy.js';

const HALL = { w: 12, d: 8, h: 4 };
const WALK_SPEED = 3.5;
const CHAR_RADIUS = 0.35;
const PROMPT_DIST = 1.6;
const SET_REPS = 10;
// Progressive weights (kg) shown in prompts and tied to the upgrades
// system: dumbbell level 0/1/2, bench/squat stock/upgraded.
const WEIGHT_KG = { dumbbell: [8, 12, 16], bench: [40, 60], squat: [40, 60] };

// Round-2 redesign (G1–G7, 2026-12-09). All values are game-only:
// calories are a game estimate, never a real measurement.
const CAL_PER_REP = 0.4; // kcal credited per counted rep (game estimate)
const CAL_GOAL_KCAL = 100; // daily calorie goal for the HUD bar (G3)
const SETS_GOAL_N = 5; // daily sets goal for the HUD bar (G3)
const CONFETTI_MAX = 120; // preallocated confetti pool (G2)
const CONFETTI_BURST = 80; // particles fired per celebration (rebuild: bigger/longer so a set-complete burst is visible in screenshots, not gone in 1.5 s)
const CONFETTI_LIFE = 2.5; // seconds each particle lives (G2)
const SPRINT_MULT = 1.6; // double-tap sprint speed multiplier (G5)
const SPRINT_MS = 3000; // sprint duration
const SPRINT_COOLDOWN_MS = 5000; // cooldown after a sprint ends
const DOUBLE_TAP_MS = 300; // max gap between two taps / W presses (G5)
const STREAK_WINDOW_MS = 60000; // switch-machine double-coin window (G4)
// Rep durations, mirroring character.js DURATIONS (curl 1.2, bench/squat
// 1.5 s): the weight animation phase follows the same clock (G1).
const CLIP_DUR = { curl: 1.2, bench: 1.5, squat: 1.5 };

const UPGRADE_PRICES = { dumbbell: [100, 250], bench: [200], squat: [200] };
const UNLOCK_PRICES = { cardio: 500, posing: 1000 };

// AAA redesign (worker G) — stamina + end-clip + treadmill-goal constants.
// Stamina rule (documented, one rule, no frustration): energy 0-100,
// -8 per counted rep regardless of weight; +2/s regen while not
// exercising; at 0 the player takes a forced 3 s breather (Rep ignored,
// 'Catch your breath…' note) — never blocks starting a set. During the
// breather regen is +8/s, so the pause restores ~24 energy (3 reps) and
// the player is never stuck at 0 after a breather. Heavy weights do NOT
// drain more; they slow the rep animation to 0.9x rate instead.
const STAMINA_MAX = 100;
const STAMINA_PER_REP = 8;
const STAMINA_REGEN_PER_S = 2;
const STAMINA_BREATHER_REGEN_PER_S = 8;
const BREATHER_MS = 3000;
const HEAVY_REP_RATE = 0.9; // heavy-weight rep animation rate (rep takes ~11% longer)
const VICTORY_CLIP_MS = 1600; // 'victory' clip duration (DESIGN §3)
const FAIL_CLIP_MS = 1200; // 'fail' clip duration (DESIGN §3)
const TM_GOAL_M = 100; // gym-side daily treadmill goal (metres)
const DUST_COUNT = 40; // floating dust particles (cheap InstancedMesh)

const CHALLENGES = {
  1: { id: 'curl-30', equipment: 'dumbbell', clip: 'curl', seconds: 30, label: '10 curls in 30 s', goTo: 'dumbbell rack' },
  2: { id: 'bench-25', equipment: 'bench', clip: 'bench', seconds: 25, label: '10 bench presses in 25 s', goTo: 'bench' },
  3: { id: 'squat-25', equipment: 'squat', clip: 'squat', seconds: 25, label: '10 squats in 25 s', goTo: 'squat rack' },
  4: { id: 'treadmill-30', equipment: 'treadmill', seconds: 30, label: 'Run 100 m in 30 s', goTo: 'treadmill' },
};

const EQUIPMENT_LABEL = { bench: 'Bench Press', dumbbell: 'Dumbbell Curl', squat: 'Barbell Squat' };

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
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full/blocked: game continues in memory */ }
}

function todayStr() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

// Translate + rotate a geometry in place, then return it (for merging).
function xform(geo, x, y, z, rx, ry, rz) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(m);
  return geo;
}

function box(w, h, d, x, y, z, rx, ry, rz) {
  return xform(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
}

function cyl(rt, rb, h, seg, x, y, z, rx, ry, rz) {
  return xform(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, ry, rz);
}

export class GymSimulator {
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

    this.coins = 0;
    this.upgrades = { dumbbell: 0, bench: 0, squat: 0, cardio: false, posing: false };
    this.best = {};
    this.settings = { quality: 'high', muted: false, lastBonus: '', achievements: [], totalReps: 0, usedEquipment: {}, level: 1 };
    this.migratedAmount = 0;

    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.character = null;
    this.blobShadow = null;
    this.dirLight = null;

    this.quality = 'high';
    this._antialias = true;
    this.running = false;
    this._rafId = 0;
    this._lastT = 0;

    // Player state — spawn facing north-west (benches, squat rack,
    // dumbbell rack): the first thing a new player sees is usable
    // equipment, not the yoga mat and the south wall. camYaw -3π/4 looks
    // NW (camYaw 0 looks +z/south). Rebuild 2026-12-09.
    this.pos = new THREE.Vector3(0, 0, 1.6);
    this.charYaw = -Math.PI * 3 / 4;
    this.camYaw = -Math.PI * 3 / 4;
    this.camPitch = 0.18;
    this.moveVec = { x: 0, y: 0 };
    this._keys = new Set();
    this._vy = 0;
    this._grounded = true;
    this._wasJumping = false;
    this._moveEase = 0; // eased speed factor (0..1) — see _updateMovement
    this._lastMX = 0; // last movement direction (for the glide-out)
    this._lastMZ = 0;

    // Exercise / challenge state
    this.exercising = null; // { equipment, clip, reps, total, anchor }
    this.challenge = null;  // { tier, def, startedAt }
    this.pendingChallenge = null;
    this._achieved = new Set();
    this._activeAnchor = null; // anchor of the set in progress (bench 1 vs 2)
    this._repAnimUntil = 0; // end of the one rep cycle a Rep press starts
    this._tmSprintUntil = 0; // end of the treadmill sprint-burst rate
    this._tmRate = 0; // current treadmill clip rate (1.0 run / 1.8 sprint burst)
    this._lastRepGapMs = 0; // gap before the last rep (rhythm window UI)
    this._challengeRemainingShown = -1;
    this._lastEmptyInteractAt = 0; // throttle for the E-in-empty-space hint

    // Interaction / zones
    this._anchors = [];
    this._colliders = [];
    this._promptKey = null;
    this._lastZoneToast = 0;
    this._benchPadGroup = null;
    this._benchBarbell = null;
    this._bench2Barbell = null;
    this._squatBarbell = null;
    this._beltTex = null; // scrolling treadmill-belt texture (or null)
    this._anchorMarkers = null; // beacon rings + floating markers

    // FPS stats: fixed 256-slot ring (no per-frame allocation, no
    // Array.shift() trim) — the rolling window for adaptive quality.
    this._frameTimes = new Array(256).fill(0); // ms, last ~256 frames
    this._frameTimeCount = 0; // valid slots in the ring
    this._frameTimeIdx = 0; // next slot to overwrite
    this._frameTimeSum = 0; // running sum — no per-frame reduce()
    this._lastFrameMs = 16.7;
    this._lowFpsSince = 0; // rAF timestamp when avg FPS first dropped < 28
    this._moved = false; // tutorial objective: moved at least once
    // P0: pre-exercise camera/position, restored by _endExercise.
    this._savedCamYaw = null;
    this._savedPos = null;
    // Pause-safe timers (performance.now clocks shifted on resume).
    this._pausedAt = 0;
    this._setStartedAt = 0;
    this._treadmillStartedAt = 0;
    this._treadmillBonus = 0;
    this._tmNextMilestone = 50;
    // Rep rhythm: consecutive reps 0.4-1.8 s apart build a streak.
    this._lastRepAt = 0;
    this._repStreak = 0;
    this._challengeWarned = false;
    this._hintsShown = {}; // session-only tutorial hints
    this._unlockGroup = null;
    this._unlockBuilt = {};
    this.setStats = {}; // ge_gym_setstats: sets per machine, best set ms, treadmill best

    // ---- Round-2 redesign state (G1–G7) ----
    // G1: refs to the moving weight groups (built in _buildEquipment).
    this._benchBarbell = null; // bench-1 barbell group
    this._squatBarbell = null; // squat-rack barbell group
    this._weightsBaseY = { bench: 0.98, squat: 1.45 };
    this._repPhase = 0; // 0..1 phase of the current rep clip
    this._repClipDur = 1.5; // seconds per rep of the current clip
    // G2: preallocated confetti pool (InstancedMesh + fixed records).
    this._confetti = null;
    this._confettiParts = []; // {x,y,z,vx,vy,vz,life,active}, fixed at init
    this._confettiAlive = 0;
    this._confettiM4 = null;
    this._confettiQ = null;
    this._confettiPos = null;
    this._confettiScale = null;
    // G3: daily goals (persisted in ge_gym_sim_settings via this.settings).
    this._goalEls = null; // DOM refs for the goal rows, if the page has them
    // G4: switch-machine double-coin window {until, machine} or null.
    this._streakWindow = null;
    this._streakEl = null;
    this._lastStreakSec = -1;
    // G5: double-tap sprint (performance.now clocks, pause-shifted).
    this._sprintUntil = 0;
    this._sprintCooldownUntil = 0;
    this._lastWDownAt = null;
    this._lastJoyTapAt = null;
    this._sprintBarEl = null;
    this._sprintBarFill = null;
    // G6: tutorial through play. step 0 = not started, 1 move, 2 interact,
    // 3 rep, 4 done. tutorialDone persists in ge_gym_sim_settings.
    this._tutorialStep = 0;
    this._tutorialStarted = false;

    // Pointer-drag look state (pointer lock is requested by the shell).
    this._dragging = false;
    this._lastPX = 0;
    this._lastPY = 0;

    // ---- AAA redesign (worker G) ----
    this._stamina = STAMINA_MAX; // 0..100; -8 per counted rep, +2/s regen (session-only, not saved)
    this._breatherUntil = 0; // performance.now() deadline of a forced 3 s breather (0 = none)
    this._pendingEnd = null; // { until, clip } — victory/fail window before _endExercise runs
    this._charBarbellProp = null; // cached character prop-barbell group (duplicate-barbell fix)
    this._charBarbellSearched = false;
    this._staminaBar = null; // { fill, value, note, wrap } — exercise-panel stamina row
    this._staminaShown = -1;
    this._breatherShown = null;
    this._sprintBtnEl = null; // game-built 56 px SPRINT button (removed in stop())
    this._dust = null; // floating-dust InstancedMesh
    this._dustParts = [];
    this._dustM4 = null;
    this._dustQ = null;
    this._dustPos = null;
    this._dustScale = null;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onResize = this._onResize.bind(this);
    this._tick = this._tick.bind(this);
  }

  // ---------- save / load / migration ----------

  _loadSave() {
    // Coins go through the shared wallet (economy.js) — never direct.
    this.coins = loadCoins();
    const up = loadJSON('ge_gym_upgrades', null);
    if (up && typeof up === 'object') {
      this.upgrades.dumbbell = up.dumbbell | 0;
      this.upgrades.bench = up.bench | 0;
      this.upgrades.squat = up.squat | 0;
      this.upgrades.cardio = !!up.cardio;
      this.upgrades.posing = !!up.posing;
    }
    this.best = loadJSON('ge_gym_best', {});
    this.setStats = loadJSON('ge_gym_setstats', {});
    if (!this.setStats || typeof this.setStats !== 'object') this.setStats = {};
    // Game-only settings live under their own key so a game save can never
    // wipe the shell's settings (fpsMeter, lastBonus) in ge_gym_settings.
    const st = loadJSON('ge_gym_sim_settings', null);
    if (st && typeof st === 'object') {
      if (st.quality) this.settings.quality = st.quality;
      if (Array.isArray(st.achievements)) this.settings.achievements = st.achievements;
      if (typeof st.totalReps === 'number') this.settings.totalReps = st.totalReps;
      if (st.usedEquipment && typeof st.usedEquipment === 'object') this.settings.usedEquipment = st.usedEquipment;
      if (typeof st.level === 'number') this.settings.level = st.level;
      if (typeof st.lastBonus === 'string') this.settings.lastBonus = st.lastBonus;
      // G3: daily goals are additive dated fields; a missing field (old
      // save) loads as 0 for today, never as an error.
      if (st.calToday && typeof st.calToday === 'object') this.settings.calToday = st.calToday;
      if (st.setsToday && typeof st.setsToday === 'object') this.settings.setsToday = st.setsToday;
      // AAA redesign: treadmill daily goal is an additive dated field
      // like calToday/setsToday (old saves load as 0 for today).
      if (st.tmToday && typeof st.tmToday === 'object') this.settings.tmToday = st.tmToday;
      // G6: a settings record with no tutorialDone field means the
      // player never finished the intro (not that they skipped it) —
      // run the guided intro. It completes in seconds by playing
      // normally (move → interact → first rep). A stored boolean is
      // honoured as-is.
      if (typeof st.tutorialDone === 'boolean') this.settings.tutorialDone = st.tutorialDone;
      else this.settings.tutorialDone = false;
    } else {
      // No settings record yet: brand-new player, tutorial runs (G6).
      this.settings.tutorialDone = false;
    }
    this._rolloverGoals();
    // Mute is owned by the shell / audio-synth (ge_gym_settings): read it
    // once for the initial audio state, never write that key.
    const shellSt = loadJSON('ge_gym_settings', null);
    if (shellSt && typeof shellSt.muted === 'boolean') this.settings.muted = shellSt.muted;
    this._achieved = new Set(this.settings.achievements);
    this.quality = this.settings.quality === 'low' || this.settings.quality === 'medium' ? this.settings.quality : 'high';
  }

  _saveAll() {
    saveCoins(this.coins);
    saveJSON('ge_gym_upgrades', this.upgrades);
    saveJSON('ge_gym_best', this.best);
    saveJSON('ge_gym_setstats', this.setStats);
    this.settings.achievements = Array.from(this._achieved);
    this.settings.level = this._levelFromReps();
    saveJSON('ge_gym_sim_settings', this.settings);
  }

  _runMigration() {
    // Exact rule: only on first init (no ge_gym_coins key yet), only once
    // (ge_gym_migrated flag), only if ge_points parses to a number > 0.
    // ge_points is READ here and never written or deleted.
    if (localStorage.getItem('ge_gym_coins') !== null) return 0;
    if (localStorage.getItem('ge_gym_migrated') === '1') return 0;
    const raw = localStorage.getItem('ge_points');
    if (raw === null) return 0;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) return 0;
    this.coins = value;
    this.migratedAmount = value;
    try {
      localStorage.setItem('ge_gym_coins', String(value));
      localStorage.setItem('ge_gym_migrated', '1');
    } catch (e) { /* ignore */ }
    return value;
  }

  _levelFromReps() {
    return Math.min(5, 1 + Math.floor((this.settings.totalReps || 0) / 100));
  }

  // ---------- DOM helpers (guarded: the game runs headless in tests) ----------

  _el(id) {
    try {
      if (typeof document === 'undefined' || !document.getElementById) return null;
      return document.getElementById(id);
    } catch (e) { return null; }
  }

  _makeEl(tag) {
    try {
      if (typeof document === 'undefined' || !document.createElement) return null;
      return document.createElement(tag);
    } catch (e) { return null; }
  }

  // ---------- G3: daily goals ----------

  // Day rollover: dated goal fields reset when the stored date is not
  // today. Old saves (no fields) start at 0 for today.
  _rolloverGoals() {
    const today = todayStr();
    const cal = this.settings.calToday;
    if (!cal || typeof cal !== 'object' || cal.date !== today) {
      this.settings.calToday = { date: today, kcal: 0 };
    } else if (typeof cal.kcal !== 'number' || !Number.isFinite(cal.kcal)) {
      this.settings.calToday = { date: today, kcal: 0 };
    }
    const sets = this.settings.setsToday;
    if (!sets || typeof sets !== 'object' || sets.date !== today) {
      this.settings.setsToday = { date: today, n: 0 };
    } else if (typeof sets.n !== 'number' || !Number.isFinite(sets.n)) {
      this.settings.setsToday = { date: today, n: 0 };
    }
    // AAA redesign: gym-side 'Treadmill 100 m' daily goal (best distance
    // run today). Same dated-field pattern as the calorie/sets goals.
    const tm = this.settings.tmToday;
    if (!tm || typeof tm !== 'object' || tm.date !== today) {
      this.settings.tmToday = { date: today, m: 0 };
    } else if (typeof tm.m !== 'number' || !Number.isFinite(tm.m)) {
      this.settings.tmToday = { date: today, m: 0 };
    }
  }

  getGoals() {
    this._rolloverGoals();
    const kcal = this.settings.calToday.kcal || 0;
    const n = this.settings.setsToday.n || 0;
    const tmM = (this.settings.tmToday && this.settings.tmToday.m) || 0;
    return {
      calKcal: Math.round(kcal * 10) / 10,
      calGoal: CAL_GOAL_KCAL,
      calPct: Math.min(100, Math.round((kcal / CAL_GOAL_KCAL) * 100)),
      setsToday: n,
      setsGoal: SETS_GOAL_N,
      setsPct: Math.min(100, Math.round((n / SETS_GOAL_N) * 100)),
      tmM: tmM,
      tmGoal: TM_GOAL_M,
      tmPct: Math.min(100, Math.round((tmM / TM_GOAL_M) * 100)),
    };
  }

  _recordRep() {
    this._rolloverGoals();
    const kcal = Math.round(((this.settings.calToday.kcal || 0) + CAL_PER_REP) * 10) / 10;
    this.settings.calToday.kcal = kcal;
    this._updateGoalRows();
  }

  _recordSet() {
    this._rolloverGoals();
    this.settings.setsToday.n = (this.settings.setsToday.n || 0) + 1;
    this._updateGoalRows();
  }

  // AAA redesign: gym-side 'Treadmill 100 m' daily goal — best distance
  // run today (not the shell's run-250 mission, which is untouched).
  // Called live during a run (in-memory + row update only when the best
  // improves) and at run completion; the caller's _saveAll persists it.
  _recordTreadmillToday(distance) {
    this._rolloverGoals();
    const tm = this.settings.tmToday;
    if (distance > (tm.m || 0)) {
      tm.m = Math.floor(distance);
      this._updateGoalRows();
    }
  }

  // Two HUD goal rows (G3): one set inside the exercise panel, one set in
  // the instructions overlay's objectives list. The game builds them from
  // its own DOM lookups so no shell/HTML change is needed; the rows are
  // also exposed via getGoals() / getObjectives() / the onExercise payload
  // for the shell to render if it prefers. Bars are plain divs with an
  // inline width — no CSS dependency.
  _buildGoalRows() {
    const els = { cal: [], sets: [], tm: [] };
    const mkRow = (kind, labelText) => {
      const row = this._makeEl('div');
      if (!row) return null;
      row.className = 'gym-goal-row';
      const label = this._makeEl('span');
      const bar = this._makeEl('div');
      const fill = this._makeEl('div');
      const value = this._makeEl('span');
      if (!label || !bar || !fill || !value) return null;
      label.className = 'gym-goal-label';
      label.textContent = labelText;
      bar.className = 'gym-goal-bar';
      try {
        bar.style.cssText = 'height:8px;background:rgba(255,255,255,.18);border-radius:4px;overflow:hidden;flex:1;min-width:60px;';
        fill.style.cssText = 'height:100%;width:0%;background:#2dd4bf;border-radius:4px;';
      } catch (e) { /* style unavailable in stub DOM */ }
      fill.className = 'gym-goal-fill';
      value.className = 'gym-goal-value';
      try {
        row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:6px 0;font-size:13px;';
        row.appendChild(label);
        bar.appendChild(fill);
        row.appendChild(bar);
        row.appendChild(value);
      } catch (e) { return null; }
      els[kind].push({ fill: fill, value: value });
      return row;
    };
    const calRow = mkRow('cal', 'Calories today');
    const setsRow = mkRow('sets', 'Sets today');
    const tmRow = mkRow('tm', 'Treadmill today');
    if (calRow && setsRow && tmRow) {
      const note = this._makeEl('p');
      if (note) {
        note.className = 'gym-goal-note';
        note.textContent = 'Game estimate, not a real measurement.';
        try { note.style.cssText = 'font-size:11px;opacity:.75;margin:2px 0 0;'; calRow.appendChild(note); } catch (e) { /* ignore */ }
      }
      const bar = this._el('gym-goals-bar');
      if (bar) {
        try {
          const wrap = this._makeEl('div');
          if (wrap) {
            wrap.id = 'gym-goals';
            wrap.appendChild(calRow);
            wrap.appendChild(setsRow);
            wrap.appendChild(tmRow);
            bar.appendChild(wrap);
          }
        } catch (e) { /* goals-bar append failed — objectives rows below still work */ }
      }
      // Rebuild 2026-12-09: the goal rows used to be appended INSIDE
      // #exercise-panel, whose min-content (~640 px) overflowed a 390 px
      // frame and pushed the rep counter off-frame. They now live in the
      // goals bar under the frame; the panel keeps only the rep counter,
      // ring and buttons. The overlay's objectives list carries the same
      // rows (separate nodes) for the instructions screen.
      const list = this._el('gym-objectives');
      if (list) {
        try {
          const liCal = this._makeEl('li');
          const liSets = this._makeEl('li');
          const liTm = this._makeEl('li');
          if (liCal && liSets && liTm) {
            liCal.setAttribute('data-goal', 'cal');
            liSets.setAttribute('data-goal', 'sets');
            liTm.setAttribute('data-goal', 'tm');
            // Fresh rows for the overlay (the panel rows above are separate
            // nodes — one node cannot live in two places).
            const calRow2 = mkRow('cal', 'Calories today');
            const setsRow2 = mkRow('sets', 'Sets today');
            const tmRow2 = mkRow('tm', 'Treadmill today');
            if (calRow2 && setsRow2 && tmRow2) {
              liCal.appendChild(calRow2);
              liSets.appendChild(setsRow2);
              liTm.appendChild(tmRow2);
              list.appendChild(liCal);
              list.appendChild(liSets);
              list.appendChild(liTm);
            }
          }
        } catch (e) { /* ignore */ }
      }
    }
    this._goalEls = els;
    this._updateGoalRows();
  }

  _updateGoalRows() {
    if (!this._goalEls) return;
    const g = this.getGoals();
    const calText = g.calKcal.toFixed(1) + ' / ' + g.calGoal + ' kcal';
    const setsText = g.setsToday + ' / ' + g.setsGoal;
    const tmText = g.tmM + ' / ' + g.tmGoal + ' m';
    for (const slot of this._goalEls.cal) {
      try {
        slot.fill.style.width = g.calPct + '%';
        slot.value.textContent = calText;
      } catch (e) { /* ignore */ }
    }
    for (const slot of this._goalEls.sets) {
      try {
        slot.fill.style.width = g.setsPct + '%';
        slot.value.textContent = setsText;
      } catch (e) { /* ignore */ }
    }
    for (const slot of (this._goalEls.tm || [])) {
      try {
        slot.fill.style.width = g.tmPct + '%';
        slot.value.textContent = tmText;
      } catch (e) { /* ignore */ }
    }
  }

  // ---------- AAA redesign: stamina ----------

  // Heavy weights slow the rep animation to 0.9x (the rep takes ~11%
  // longer); the stamina drain stays -8 per rep regardless of weight.
  // Heavy = 16 kg dumbbells (level 2) or 60 kg bench/squat (upgraded).
  _isHeavyWeight(equipment) {
    if (equipment === 'dumbbell') return this.upgrades.dumbbell >= 2;
    if (equipment === 'bench' || equipment === 'squat') return this.upgrades[equipment] >= 1;
    return false;
  }

  getStamina() {
    const now = performance.now();
    return {
      energy: Math.round(this._stamina),
      max: STAMINA_MAX,
      breatherMs: Math.max(0, Math.round((this._breatherUntil || 0) - now)),
      perRep: STAMINA_PER_REP,
      regenPerSec: STAMINA_REGEN_PER_S,
    };
  }

  // Stamina: +2/s regen while not exercising; during the 3 s breather the
  // recovery is +8/s, so the pause restores ~24 energy (3 reps) and the
  // player is never stuck at 0 after a breather. Drain is -8 per counted
  // rep only (doRep); treadmill sprint bursts are free.
  _updateStamina(dt) {
    if (!this.exercising) {
      this._stamina = Math.min(STAMINA_MAX, this._stamina + STAMINA_REGEN_PER_S * dt);
    } else if (performance.now() < (this._breatherUntil || 0)) {
      this._stamina = Math.min(STAMINA_MAX, this._stamina + STAMINA_BREATHER_REGEN_PER_S * dt);
    }
    this._updateStaminaBar();
  }

  // Small stamina bar in the exercise panel (same row pattern as the G3
  // goal rows: label + 8 px bar + value, all inline-styled, no new CSS).
  // The shell can also disable #btn-rep from the onExercise payload's
  // breatherMs — doRep ignores presses during a breather regardless.
  _buildStaminaBar() {
    const host = this._el('exercise-panel') || this._el('gym-goals-bar');
    if (!host) return;
    const wrap = this._makeEl('div');
    const row = this._makeEl('div');
    const label = this._makeEl('span');
    const bar = this._makeEl('div');
    const fill = this._makeEl('div');
    const value = this._makeEl('span');
    const note = this._makeEl('span');
    if (!wrap || !row || !label || !bar || !fill || !value || !note) return;
    label.className = 'gym-goal-label';
    label.textContent = 'Stamina';
    bar.className = 'gym-goal-bar';
    fill.className = 'gym-goal-fill';
    value.className = 'gym-goal-value';
    note.className = 'gym-stamina-note';
    note.textContent = 'Catch your breath…';
    try {
      wrap.id = 'gym-stamina';
      row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:6px 0;font-size:13px;';
      bar.style.cssText = 'height:8px;background:rgba(255,255,255,.18);border-radius:4px;overflow:hidden;flex:1;min-width:60px;';
      fill.style.cssText = 'height:100%;width:100%;background:#b7f34a;border-radius:4px;';
      note.style.cssText = 'display:none;color:#fbbf24;font-weight:700;font-size:12px;';
      row.appendChild(label);
      bar.appendChild(fill);
      row.appendChild(bar);
      row.appendChild(value);
      wrap.appendChild(row);
      wrap.appendChild(note);
      if (host.id === 'exercise-panel' && host.firstChild) host.insertBefore(wrap, host.firstChild);
      else host.appendChild(wrap);
    } catch (e) { return; }
    this._staminaBar = { fill: fill, value: value, note: note, wrap: wrap };
    this._staminaShown = -1;
    this._breatherShown = null;
    this._updateStaminaBar();
  }

  _updateStaminaBar() {
    const b = this._staminaBar;
    if (!b) return;
    const shown = Math.round(this._stamina);
    const breathing = performance.now() < (this._breatherUntil || 0);
    if (shown === this._staminaShown && breathing === this._breatherShown) return;
    this._staminaShown = shown;
    this._breatherShown = breathing;
    try {
      b.fill.style.width = shown + '%';
      b.fill.style.background = shown <= 0 ? '#f87171' : (shown < 25 ? '#fbbf24' : '#b7f34a');
      b.value.textContent = shown + ' / 100';
      b.note.style.display = breathing ? 'inline' : 'none';
    } catch (e) { /* ignore */ }
  }

  // ---------- G4: switch-machine double-coin window ----------

  getStreakState() {
    const w = this._streakWindow;
    if (!w) return { active: false, machine: null, remainingMs: 0 };
    const remaining = w.until - performance.now();
    if (remaining <= 0) return { active: false, machine: null, remainingMs: 0 };
    return { active: true, machine: w.machine, remainingMs: remaining };
  }

  _buildStreakEl() {
    const el = this._makeEl('div');
    if (!el) return;
    el.id = 'gym-streak-countdown';
    el.textContent = '';
    try {
      // Rebuild 2026-12-09: the pill used to sit at the top of the frame
      // under the HUD (z 5 vs HUD z 20) — on a phone it hid behind the
      // wrapped HUD buttons. It now lives in the goals bar under the
      // frame, where it is always visible; the frame-absolute position
      // is only a fallback if the goals bar is missing.
      const bar = this._el('gym-goals-bar');
      if (bar && bar.appendChild) {
        el.style.cssText = 'display:none;background:rgba(251,191,36,.92);color:#111827;font-weight:700;font-size:13px;padding:4px 10px;border-radius:999px;white-space:nowrap;';
        bar.appendChild(el);
      } else {
        el.style.cssText = 'display:none;position:absolute;top:8px;left:50%;transform:translateX(-50%);background:rgba(251,191,36,.92);color:#111827;font-weight:700;font-size:13px;padding:4px 10px;border-radius:999px;z-index:5;pointer-events:none;white-space:nowrap;';
        const host = (this.canvas && this.canvas.parentElement) || (typeof document !== 'undefined' ? document.body : null);
        if (host && host.appendChild) host.appendChild(el);
        else return;
      }
    } catch (e) { return; }
    this._streakEl = el;
  }

  _updateStreak(now) {
    if (!this._streakEl) return;
    const st = this.getStreakState();
    if (!st.active) {
      if (this._lastStreakSec !== -1) {
        this._lastStreakSec = -1;
        try { this._streakEl.style.display = 'none'; } catch (e) { /* ignore */ }
      }
      return;
    }
    const sec = Math.ceil(st.remainingMs / 1000);
    if (sec === this._lastStreakSec) return;
    this._lastStreakSec = sec;
    try {
      this._streakEl.textContent = 'Double coins: switch machines! ' + sec + ' s';
      this._streakEl.style.display = 'block';
    } catch (e) { /* ignore */ }
  }

  // ---------- G5: double-tap sprint ----------

  _isSprinting(now) {
    return now < this._sprintUntil;
  }

  _trySprint(now) {
    if (now < this._sprintCooldownUntil) return false;
    // Deliberate sprint only (rebuild 2026-12-09): never within 3 m of a
    // machine — the accidental case is repositioning taps at an anchor,
    // which used to fire a 3 s 1.6x sprint into/through the machine.
    // Sprinting is for crossing the open hall, not for fine positioning.
    for (const a of this._anchors) {
      if (Math.hypot(this.pos.x - a.pos.x, this.pos.z - a.pos.z) < 3) return false;
    }
    this._sprintUntil = now + SPRINT_MS;
    this._sprintCooldownUntil = now + SPRINT_MS + SPRINT_COOLDOWN_MS;
    this._sfx('click');
    return true;
  }

  // Public wrapper for the shell / mobile SPRINT button (the internal
  // _trySprint is the double-tap W + joystick path). Returns false on
  // cooldown or too close to a machine.
  trySprint() {
    return this._trySprint(performance.now());
  }

  // AAA redesign (integration): character picker adapter (worker C API ->
  // shell shape). The character module returns {id, label, locked,
  // unlockRule}; the shell renders {id, name, unlocked, selected, unlock}.
  // selectCharacter persists the choice itself (ge_gym_sim_settings.
  // character). Guarded: before init (no character yet) both are no-ops.
  getCharacterOptions() {
    const c = this.character;
    if (!c || typeof c.getCharacterOptions !== 'function') return [];
    let current = null;
    try { current = typeof c.getVariant === 'function' ? c.getVariant() : null; } catch (_e) { /* ignore */ }
    const reps = this.settings ? (this.settings.totalReps || 0) : 0;
    let opts = [];
    try { opts = c.getCharacterOptions(reps) || []; } catch (_e) { return []; }
    return opts.map(function (o) {
      return {
        id: o.id,
        name: o.label || o.id,
        unlocked: !o.locked,
        selected: !!current && current.outfit === o.id,
        unlock: o.unlockRule || '',
      };
    });
  }

  selectCharacter(id) {
    const c = this.character;
    if (!c || typeof c.selectCharacter !== 'function') return false;
    try { return !!c.selectCharacter(id); } catch (_e) { return false; }
  }

  // Double-tap on the joystick (two taps ≤300 ms). The shell owns the
  // joystick's touch handling; this is a second, non-conflicting listener
  // added by the game, plus a public method so the shell (or a test) can
  // drive the same path. Desktop equivalent is double-tap W (onKeyDown).
  onJoystickTap(now) {
    const t = typeof now === 'number' ? now : performance.now();
    if (this._lastJoyTapAt !== null && t - this._lastJoyTapAt <= DOUBLE_TAP_MS) {
      this._lastJoyTapAt = null;
      this._trySprint(t);
      return true;
    }
    this._lastJoyTapAt = t;
    return false;
  }

  getSprintState() {
    const now = performance.now();
    const sprinting = this._isSprinting(now);
    return {
      sprinting: sprinting,
      multiplier: sprinting ? SPRINT_MULT : 1,
      remainingMs: sprinting ? this._sprintUntil - now : 0,
      cooldownMs: now < this._sprintCooldownUntil ? this._sprintCooldownUntil - now : 0,
    };
  }

  _buildSprintBar() {
    const bar = this._makeEl('div');
    const fill = this._makeEl('div');
    if (!bar || !fill) return;
    bar.id = 'gym-sprint-bar';
    fill.className = 'gym-sprint-fill';
    try {
      bar.style.cssText = 'display:none;position:absolute;left:12px;bottom:132px;width:112px;height:8px;background:rgba(255,255,255,.18);border-radius:4px;overflow:hidden;z-index:5;pointer-events:none;';
      fill.style.cssText = 'height:100%;width:100%;background:#fbbf24;border-radius:4px;';
      bar.appendChild(fill);
      const joy = this._el('joystick');
      const host = (joy && joy.parentElement) || (this.canvas && this.canvas.parentElement) || (typeof document !== 'undefined' ? document.body : null);
      if (host && host.appendChild) host.appendChild(bar);
      else return;
    } catch (e) { return; }
    this._sprintBarEl = bar;
    this._sprintBarFill = fill;
  }

  _updateSprintBar(now) {
    if (!this._sprintBarEl || !this._sprintBarFill) return;
    const sprinting = this._isSprinting(now);
    const cooling = !sprinting && now < this._sprintCooldownUntil;
    if (!sprinting && !cooling) {
      try { this._sprintBarEl.style.display = 'none'; } catch (e) { /* ignore */ }
      return;
    }
    let pct;
    if (sprinting) pct = Math.max(0, Math.min(100, ((this._sprintUntil - now) / SPRINT_MS) * 100));
    else pct = Math.max(0, Math.min(100, (1 - (this._sprintCooldownUntil - now) / SPRINT_COOLDOWN_MS) * 100));
    try {
      this._sprintBarEl.style.display = 'block';
      this._sprintBarFill.style.width = pct + '%';
      this._sprintBarFill.style.background = sprinting ? '#fbbf24' : '#94a3b8';
    } catch (e) { /* ignore */ }
  }

  // AAA redesign: a visible 56 px SPRINT button for mobile (double-tap W
  // / double-tap joystick existed but was undiscoverable). The game builds
  // it into the goals bar under the frame — no HTML change — and removes
  // it in stop() so a re-boot never duplicates it. Uses the existing
  // .btn-ghost class + inline size; no new CSS class needed.
  _buildSprintButton() {
    if (this._sprintBtnEl) return;
    const btn = this._makeEl('button');
    if (!btn) return;
    btn.id = 'gym-sprint-btn';
    btn.type = 'button';
    btn.className = 'btn-ghost';
    btn.textContent = 'SPRINT';
    try {
      btn.style.cssText = 'min-width:56px;height:56px;border-radius:12px;font-weight:700;font-size:13px;padding:0 10px;';
      btn.addEventListener('click', function () { this.trySprint(); }.bind(this));
      const bar = this._el('gym-goals-bar');
      if (bar && bar.appendChild) bar.appendChild(btn);
      else {
        const host = (this.canvas && this.canvas.parentElement) || (typeof document !== 'undefined' ? document.body : null);
        if (host && host.appendChild) host.appendChild(btn);
        else return;
      }
    } catch (e) { return; }
    this._sprintBtnEl = btn;
  }

  // ---------- G6: tutorial through play (first boot only) ----------

  getTutorialState() {
    return { done: !!this.settings.tutorialDone, step: this._tutorialStep, started: this._tutorialStarted };
  }

  _tutorialToast(step) {
    if (step === 1) this.hooks.onToast('Move — try it! Use WASD, the arrow keys or the joystick');
    else if (step === 2) this.hooks.onToast('Walk to the glowing rack, press E to start');
    else if (step === 3) this.hooks.onToast('Tap Rep — your first rep pays +2 bonus coins immediately');
  }

  _setPulse(id, on) {
    const el = this._el(id);
    if (!el || !el.classList) return;
    try {
      if (on) el.classList.add('pulse-hint');
      else el.classList.remove('pulse-hint');
    } catch (e) { /* ignore */ }
  }

  _applyTutorialPulse() {
    this._setPulse('joystick', false);
    this._setPulse('btn-interact', false);
    this._setPulse('btn-rep', false);
    this._setPulse('prompt', false);
    if (this.settings.tutorialDone || this._tutorialStep < 1 || this._tutorialStep > 3) return;
    if (this._tutorialStep === 1) this._setPulse('joystick', true);
    else if (this._tutorialStep === 2) {
      this._setPulse('btn-interact', true);
      if (this._promptKey) this._setPulse('prompt', true);
    } else if (this._tutorialStep === 3) this._setPulse('btn-rep', true);
  }

  _clearTutorialPulse() {
    this._setPulse('joystick', false);
    this._setPulse('btn-interact', false);
    this._setPulse('btn-rep', false);
    this._setPulse('prompt', false);
  }

  _advanceTutorial(toStep) {
    this._tutorialStep = toStep;
    if (toStep > 3) {
      this.settings.tutorialDone = true;
      this._clearTutorialPulse();
      this._saveAll();
      return;
    }
    this._tutorialToast(toStep);
    this._applyTutorialPulse();
  }

  // ---------- init ----------

  async init() {
    this._loadSave();
    const migrated = this._runMigration();
    // Persist the loaded/migrated balance through the shared wallet
    // (creates the key on first run; no-op write otherwise).
    saveCoins(this.coins);

    // Reserve + grant today's daily-return bonus synchronously, before
    // the async GLB load below: two overlapping inits (tab switch
    // mid-load) must not both grant, and a first init that is torn
    // down mid-load must not lose the grant (its continuation can throw
    // once the instance is disposed).
    const today = todayStr();
    const bonusDue = this.settings.lastBonus !== today;
    if (bonusDue) {
      this.settings.lastBonus = today;
      this.coins += 25;
      this._saveAll();
    }

    this._createRenderer(this.quality);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0e1b2c);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 60);

    this._buildLights();
    this._buildHall();
    this._buildEquipment();
    this._buildZones();
    this._applyUnlockVisuals();
    this._buildConfetti(); // G2
    this._buildDust(); // AAA redesign: floating dust motes
    this._buildGoalRows(); // G3
    this._buildStreakEl(); // G4
    this._buildSprintBar(); // G5
    this._buildSprintButton(); // AAA redesign: visible 56 px SPRINT button
    this._buildStaminaBar(); // AAA redesign: stamina bar in the exercise panel
    this._buildAnchorBeacons(); // Rebuild 2026-12-09: machines really glow now
    // G5: joystick double-tap listener (second listener; the shell owns
    // the joystick's movement handling and is untouched by this).
    // Stored on the instance so stop() can remove it — the old anonymous
    // listener accumulated one per re-boot and a single tap fired N times.
    try {
      const joy = this._el('joystick');
      if (joy && joy.addEventListener) {
        this._joystickEl = joy;
        this._onJoystickTapBound = function () { this.onJoystickTap(); }.bind(this);
        joy.addEventListener('touchstart', this._onJoystickTapBound, { passive: true });
      }
    } catch (e) { /* no joystick in this DOM — desktop path still works */ }

    // GLB player character (Quaternius "Casual Character", CC0). Falls back
    // to the procedural character if the model fails to load, so the game
    // never ships a broken or T-posed character.
    try {
      this.character = await buildCharacterAsync(THREE);
    } catch (e) {
      this.character = buildCharacter(THREE);
    }
    // If this instance was torn down while the character was loading
    // (tab switch mid-load), stop quietly: the replacement init owns
    // the tab now, and the daily bonus was already granted + saved
    // above, so returning early loses nothing and avoids a spurious
    // "could not start" error over the active game.
    if (!this.scene || !this.renderer) return this;
    this.character.group.position.copy(this.pos);
    this.character.setLevel(this._levelFromReps());
    this.scene.add(this.character.group);
    // AAA redesign: locate the character's prop barbell once (duplicate-
    // barbell fix — it is hidden during bench sets; see _hideCharacterBarbellProp).
    this._findCharacterBarbell();

    // Blob shadow (Low quality only; real shadows off there).
    this.blobShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })
    );
    this.blobShadow.rotation.x = -Math.PI / 2;
    this.blobShadow.position.y = 0.012;
    this.blobShadow.visible = this.quality === 'low';
    this.scene.add(this.blobShadow);

    this._applyQuality();
    this._onResize();

    // Keyboard is owned by the SHELL (single owner — it dispatches to
    // onKeyDown/onKeyUp). This game only listens for pointer look + resize.
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('resize', this._onResize);
    if (this.hooks.audio && typeof this.hooks.audio.setMuted === 'function') {
      try { this.hooks.audio.setMuted(!!this.settings.muted); } catch (e) { /* ignore */ }
    }

    // Daily-return bonus feedback (the grant itself was applied + saved
    // synchronously at the top of init()).
    if (bonusDue) {
      this.hooks.onToast('Daily return bonus: +25 coins');
      this._sfx('coin');
    } else {
      // Another (overlapping) init may have granted the bonus after this
      // instance loaded its balance: re-read the shared wallet first, so
      // this save cannot clobber the newer balance with a stale one.
      this.coins = loadCoins();
      this._saveAll();
    }
    // Always report the loaded balance so the HUD never stays at 0 when
    // the bonus was already claimed today.
    this.hooks.onCoins(this.coins);
    if (migrated > 0) this.hooks.onToast('Migrated ' + migrated + ' Muscle Points to coins');
    return this;
  }

  _createRenderer(quality) {
    // Fail gracefully (the shell catches init errors and shows the
    // no-WebGL fallback): never leave a half-built renderer behind.
    if (typeof THREE.WebGLRenderer !== 'function') {
      throw new Error('WebGL is not available in this browser. The 3D gym needs WebGL — try a recent Chrome, Edge, Firefox or Safari with hardware acceleration on.');
    }
    const antialias = quality !== 'low';
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: antialias, powerPreference: 'high-performance' });
    } catch (e) {
      throw new Error('WebGL is not available in this browser. The 3D gym needs WebGL — try a recent Chrome, Edge, Firefox or Safari with hardware acceleration on.');
    }
    if (!renderer.getContext()) {
      throw new Error('WebGL context could not be created. The 3D gym needs WebGL — try a recent browser with hardware acceleration on.');
    }
    this.renderer = renderer;
    this._antialias = antialias;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    // NOTE: shadowMap.type left at Three's default (PCFShadowMap) —
    // PCFSoftShadowMap was removed in r187 and only produced a warning.
  }

  // ---------- scene ----------

  _buildLights() {
    // Layered lighting (rebuild 2026-12-09): a warm point light over the
    // bench area + a cool fill from the windows, on top of the directional
    // + hemisphere base (three.js webgl_lights_physical pattern: point +
    // hemisphere + directional together). The ceiling strips and windows
    // are MeshBasic planes that only *look* emissive, so these point
    // lights do the actual shaping. Kept modest so the hall cannot blow
    // out — the base lights already carry the exposure.
    this.dirLight = new THREE.DirectionalLight(0xfff2dd, 2.2);
    this.dirLight.position.set(4, 6.5, 2.5);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.camera.left = -7;
    this.dirLight.shadow.camera.right = 7;
    this.dirLight.shadow.camera.top = 7;
    this.dirLight.shadow.camera.bottom = -7;
    this.dirLight.shadow.camera.near = 0.5;
    this.dirLight.shadow.camera.far = 20;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);
    this.scene.add(new THREE.HemisphereLight(0xdfeaf2, 0x3a3f45, 1.0));
    // AAA redesign: a warmer key light over the bench area (amber, a
    // touch brighter) so the benches read as the warm heart of the hall.
    const benchLight = new THREE.PointLight(0xffc27d, 10, 7, 2);
    benchLight.position.set(-3.5, 3.2, -2);
    this.scene.add(benchLight);
    const windowLight = new THREE.PointLight(0x9fd8ff, 6, 8, 2);
    windowLight.position.set(4.5, 3.0, 0.5);
    this.scene.add(windowLight);
  }

  _floorTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    const tile = 64;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        g.fillStyle = (x + y) % 2 === 0 ? '#26292e' : '#2e3238';
        g.fillRect(x * tile, y * tile, tile, tile);
        g.strokeStyle = '#1b1e22';
        g.lineWidth = 2;
        g.strokeRect(x * tile + 1, y * tile + 1, tile - 2, tile - 2);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.anisotropy = 4;
    return tex;
  }

  _posterAtlasTexture() {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 256;
    const g = c.getContext('2d');
    const panels = [
      { bg: '#14264a', fg: '#2dd4bf', title: 'GYMTRANING', sub: 'TRAIN HARD' },
      { bg: '#0f766e', fg: '#ffffff', title: 'PUSH', sub: 'CHEST DAY' },
      { bg: '#1f2937', fg: '#2dd4bf', title: 'SQUAT', sub: 'LEG DAY' },
      { bg: '#14264a', fg: '#fbbf24', title: 'NO PAIN', sub: 'NO GAIN' },
    ];
    panels.forEach(function (p, i) {
      const x = i * 256;
      g.fillStyle = p.bg;
      g.fillRect(x, 0, 256, 256);
      g.fillStyle = p.fg;
      g.fillRect(x + 16, 16, 224, 6);
      g.fillRect(x + 16, 234, 224, 6);
      g.font = 'bold 44px sans-serif';
      g.textAlign = 'center';
      g.fillText(p.title, x + 128, 120);
      g.font = 'bold 24px sans-serif';
      g.fillText(p.sub, x + 128, 165);
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  _buildHall() {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe9edf1, roughness: 0.95 });
    const parts = [];
    // Floor is a separate textured mesh; walls + ceiling merge into one.
    parts.push(xform(new THREE.PlaneGeometry(HALL.w, HALL.h), 0, HALL.h / 2, -HALL.d / 2, 0, 0, 0)); // north
    parts.push(xform(new THREE.PlaneGeometry(HALL.w, HALL.h), 0, HALL.h / 2, HALL.d / 2, 0, Math.PI, 0)); // south
    parts.push(xform(new THREE.PlaneGeometry(HALL.d, HALL.h), -HALL.w / 2, HALL.h / 2, 0, 0, Math.PI / 2, 0)); // west
    parts.push(xform(new THREE.PlaneGeometry(HALL.d, HALL.h), HALL.w / 2, HALL.h / 2, 0, 0, -Math.PI / 2, 0)); // east
    parts.push(xform(new THREE.PlaneGeometry(HALL.w, HALL.d), 0, HALL.h, 0, Math.PI / 2, 0, 0)); // ceiling (faces down)
    const walls = new THREE.Mesh(mergeGeometries(parts), wallMat);
    walls.receiveShadow = true;
    this.scene.add(walls);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(HALL.w, HALL.d),
      new THREE.MeshStandardMaterial({ map: this._floorTexture(), roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Mirror strip on the north wall (dark glossy, no real reflections).
    const mirror = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x18242e, metalness: 0.85, roughness: 0.12 })
    );
    mirror.position.set(0, 1.6, -HALL.d / 2 + 0.02);
    this.scene.add(mirror);
    // AAA redesign: a framed mirror border (thin steel frame around the
    // strip) so the mirror reads as a fitted gym mirror, not a dark plane.
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.35, metalness: 0.8 });
    this.scene.add(new THREE.Mesh(mergeGeometries([
      box(6.24, 0.1, 0.04, 0, 1.6 + 0.75, -HALL.d / 2 + 0.03),
      box(6.24, 0.1, 0.04, 0, 1.6 - 0.75, -HALL.d / 2 + 0.03),
      box(0.1, 1.6, 0.04, -3.07, 1.6, -HALL.d / 2 + 0.03),
      box(0.1, 1.6, 0.04, 3.07, 1.6, -HALL.d / 2 + 0.03),
    ]), frameMat));

    // Ceiling strip lights (emissive boxes, no extra lights).
    const stripGeos = [
      box(2.6, 0.06, 0.3, -3.5, HALL.h - 0.05, 0),
      box(2.6, 0.06, 0.3, 0, HALL.h - 0.05, 0),
      box(2.6, 0.06, 0.3, 3.5, HALL.h - 0.05, 0),
    ];
    this.scene.add(new THREE.Mesh(mergeGeometries(stripGeos), new THREE.MeshBasicMaterial({ color: 0xfff3cf })));

    // 2 windows on the east wall (emissive planes).
    const winGeos = [
      xform(new THREE.PlaneGeometry(1.6, 1.2), HALL.w / 2 - 0.02, 2.2, -1.8, 0, -Math.PI / 2, 0),
      xform(new THREE.PlaneGeometry(1.6, 1.2), HALL.w / 2 - 0.02, 2.2, 1.8, 0, -Math.PI / 2, 0),
    ];
    this.scene.add(new THREE.Mesh(mergeGeometries(winGeos), new THREE.MeshBasicMaterial({ color: 0xcfe6f2 })));

    // Posters: 4 atlas quads on the west wall, merged to one mesh.
    const atlas = this._posterAtlasTexture();
    const posterGeos = [];
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.PlaneGeometry(1.35, 1.35);
      const uv = geo.attributes.uv;
      for (let v = 0; v < uv.count; v++) {
        uv.setXY(v, (i + uv.getX(v)) / 4, uv.getY(v));
      }
      posterGeos.push(xform(geo, -HALL.w / 2 + 0.02, 2.1, -2.7 + i * 1.8, 0, Math.PI / 2, 0));
    }
    this.scene.add(new THREE.Mesh(
      mergeGeometries(posterGeos),
      new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.85 })
    ));

    // Skirting boards along all four wall bases (one merged dark mesh).
    this.scene.add(new THREE.Mesh(mergeGeometries([
      box(HALL.w, 0.12, 0.03, 0, 0.06, -HALL.d / 2 + 0.015),
      box(HALL.w, 0.12, 0.03, 0, 0.06, HALL.d / 2 - 0.015),
      box(0.03, 0.12, HALL.d, -HALL.w / 2 + 0.015, 0.06, 0),
      box(0.03, 0.12, HALL.d, HALL.w / 2 - 0.015, 0.06, 0),
    ]), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 })));

    // Wall clock on the south wall (face + hands, basic materials).
    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.35, 24),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    clockFace.position.set(0, 2.9, HALL.d / 2 - 0.03);
    clockFace.rotation.y = Math.PI;
    this.scene.add(clockFace);
    this.scene.add(new THREE.Mesh(mergeGeometries([
      box(0.03, 0.22, 0.01, 0, 3.0, HALL.d / 2 - 0.045),
      box(0.16, 0.03, 0.01, 0.05, 2.9, HALL.d / 2 - 0.045),
    ]), new THREE.MeshBasicMaterial({ color: 0x111827 })));
  }

  _addCollider(minX, maxX, minZ, maxZ) {
    this._colliders.push({ minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ });
  }

  _buildEquipment() {
    const metal = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.45, metalness: 0.7 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.35, metalness: 0.8 });
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.5, metalness: 0.6 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x22364f, roughness: 0.8 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
    // Treadmill belt scroll (rebuild 2026-12-09): a striped canvas
    // texture on the belt; _updateTreadmill offsets it with the distance
    // so the belt visibly moves under the runner instead of standing
    // still while the character "runs". beltMat is used only by the belt.
    try {
      const bc = document.createElement('canvas');
      bc.width = 16; bc.height = 64;
      const bctx = bc.getContext('2d');
      bctx.fillStyle = '#111827'; bctx.fillRect(0, 0, 16, 64);
      bctx.fillStyle = '#243449'; bctx.fillRect(0, 0, 16, 10);
      const beltTex = new THREE.CanvasTexture(bc);
      beltTex.wrapS = THREE.RepeatWrapping;
      beltTex.wrapT = THREE.RepeatWrapping;
      beltTex.repeat.set(1, 4);
      beltMat.map = beltTex;
      this._beltTex = beltTex;
    } catch (e) { /* canvas unavailable — belt stays static */ }

    const addMesh = (geo, mat, shadow) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = shadow !== false;
      m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };

    // ---- Bench 1: flat bench with barbell + plates (-3.5, -2), along x ----
    const benchFrame = mergeGeometries([
      box(0.08, 0.42, 0.4, -3.5 - 0.7, 0.21, -2),
      box(0.08, 0.42, 0.4, -3.5 + 0.7, 0.21, -2),
      box(1.5, 0.06, 0.08, -3.5, 0.10, -2),
      box(0.08, 0.55, 0.08, -3.5 - 0.8, 0.72, -2),
      box(0.08, 0.55, 0.08, -3.5 + 0.8, 0.72, -2),
    ]);
    addMesh(benchFrame, metal);
    this._benchPadGroup = new THREE.Group();
    this._benchPadGroup.position.set(-3.5, 0.46, -2);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.45), padMat);
    pad.castShadow = true;
    pad.receiveShadow = true;
    this._benchPadGroup.add(pad);
    this.scene.add(this._benchPadGroup);
    // G1: bench-1 barbell lives in its own group so reps can move it
    // (bar + plates together, ±0.15 m on the rep phase).
    this._benchBarbell = new THREE.Group();
    this._benchBarbell.position.set(-3.5, this._weightsBaseY.bench, -2);
    const benchBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.8, 8), steel);
    benchBar.rotation.z = Math.PI / 2;
    benchBar.castShadow = true;
    this._benchBarbell.add(benchBar);
    for (const px of [-0.72, 0.72]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14), plateMat);
      plate.rotation.z = Math.PI / 2;
      plate.position.x = px;
      plate.castShadow = true;
      this._benchBarbell.add(plate);
    }
    this.scene.add(this._benchBarbell);
    this._addCollider(-4.35, -2.65, -2.5, -1.5);
    this._anchors.push({
      id: 'bench', equipment: 'bench', clip: 'bench',
      pos: new THREE.Vector3(-3.5, 0, -1.2),
      exercisePos: new THREE.Vector3(-3.5, 0, -2), facingYaw: Math.PI / 2,
      prompt: 'Press E — Bench Press',
    });

    // ---- Bench 2: flat bench, no barbell (3.5, -2) ----
    addMesh(mergeGeometries([
      box(0.08, 0.42, 0.4, 3.5 - 0.7, 0.21, -2),
      box(0.08, 0.42, 0.4, 3.5 + 0.7, 0.21, -2),
      box(1.5, 0.06, 0.08, 3.5, 0.10, -2),
    ]), metal);
    addMesh(box(1.8, 0.08, 0.45, 3.5, 0.46, -2), padMat);
    this._addCollider(2.65, 4.35, -2.5, -1.5);
    this._anchors.push({
      id: 'bench2', equipment: 'bench', clip: 'bench',
      pos: new THREE.Vector3(3.5, 0, -1.2),
      exercisePos: new THREE.Vector3(3.5, 0, -2), facingYaw: Math.PI / 2,
      prompt: 'Press E — Bench Press',
    });

    // ---- Squat rack with barbell (0, -3.2), against the north wall ----
    addMesh(mergeGeometries([
      box(0.09, 1.9, 0.09, -0.75, 0.95, -3.3),
      box(0.09, 1.9, 0.09, 0.75, 0.95, -3.3),
      box(1.6, 0.08, 0.08, 0, 1.86, -3.3),
      box(0.5, 0.06, 0.5, -0.75, 0.03, -3.3),
      box(0.5, 0.06, 0.5, 0.75, 0.03, -3.3),
      box(0.07, 0.07, 0.5, -0.75, 0.55, -3.05),
      box(0.07, 0.07, 0.5, 0.75, 0.55, -3.05),
    ]), metal);
    // G1: squat-rack barbell in its own group (same rep-phase motion).
    this._squatBarbell = new THREE.Group();
    this._squatBarbell.position.set(0, this._weightsBaseY.squat, -3.3);
    const squatBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.9, 8), steel);
    squatBar.rotation.z = Math.PI / 2;
    squatBar.castShadow = true;
    this._squatBarbell.add(squatBar);
    for (const px of [-0.8, 0.8]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 14), plateMat);
      plate.rotation.z = Math.PI / 2;
      plate.position.x = px;
      plate.castShadow = true;
      this._squatBarbell.add(plate);
    }
    this.scene.add(this._squatBarbell);
    this._addCollider(-0.95, 0.95, -3.9, -2.6);
    this._anchors.push({
      id: 'squat', equipment: 'squat', clip: 'squat',
      pos: new THREE.Vector3(0, 0, -2.2),
      exercisePos: new THREE.Vector3(0, 0, -2.2), facingYaw: Math.PI,
      prompt: 'Press E — Barbell Squat',
    });

    // ---- Dumbbell rack with 6 pairs (InstancedMesh), west wall ----
    addMesh(mergeGeometries([
      box(0.06, 0.7, 1.9, -5.55, 0.35, 1.5),
      box(0.06, 0.7, 1.9, -5.05, 0.35, 1.5),
      box(0.56, 0.05, 1.9, -5.3, 0.55, 1.5),
      box(0.56, 0.05, 1.9, -5.3, 0.25, 1.5),
    ]), metal);
    const dumbbellGeo = mergeGeometries([
      cyl(0.02, 0.02, 0.34, 8, 0, 0, 0, 0, 0, Math.PI / 2),
      cyl(0.09, 0.09, 0.05, 12, -0.16, 0, 0, 0, 0, Math.PI / 2),
      cyl(0.09, 0.09, 0.05, 12, 0.16, 0, 0, 0, 0, Math.PI / 2),
    ]);
    const rack = new THREE.InstancedMesh(dumbbellGeo, plateMat, 12);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
    let di = 0;
    for (let tier = 0; tier < 2; tier++) {
      for (let i = 0; i < 6; i++) {
        m4.compose(new THREE.Vector3(-5.3, tier === 0 ? 0.30 : 0.60, 0.85 + i * 0.26), q, new THREE.Vector3(1, 1, 1));
        rack.setMatrixAt(di++, m4);
      }
    }
    rack.castShadow = true;
    this.scene.add(rack);
    // Rebuild 2026-12-09: the staged dumbbell pair that used to float
    // here (~0.9 m from the character, bobbing in mid-air on curls) is
    // gone — the character now holds a dumbbell in each hand during
    // curls (character.js / glb-character.js), so the rack keeps only
    // its 12 instanced dumbbells.
    this._addCollider(-5.9, -4.7, 0.7, 2.3);
    this._anchors.push({
      id: 'dumbbell', equipment: 'dumbbell', clip: 'curl',
      pos: new THREE.Vector3(-4.3, 0, 1.5),
      exercisePos: new THREE.Vector3(-4.3, 0, 1.5), facingYaw: -Math.PI / 2,
      prompt: 'Press E — Dumbbell Curl',
      // Wider prompt radius than the other machines (rebuild 2026-12-09):
      // the rack is against the west wall, so the extra range is all
      // usable floor — and the live test never saw the prompt at 1.6 m.
      promptDist: 2.0,
    });

    // ---- Plate tree (instanced plates), east wall ----
    addMesh(mergeGeometries([
      box(0.5, 0.05, 0.5, 5.3, 0.025, -3.1),
      cyl(0.03, 0.03, 1.3, 8, 5.3, 0.65, -3.1),
    ]), metal);
    const plateGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16);
    const tree = new THREE.InstancedMesh(plateGeo, plateMat, 6);
    for (let i = 0; i < 6; i++) {
      m4.compose(new THREE.Vector3(5.3, 0.15 + i * 0.07, -3.1), q, new THREE.Vector3(1, 1, 1));
      tree.setMatrixAt(i, m4);
    }
    tree.castShadow = true;
    this.scene.add(tree);
    // AAA redesign: bumper-plate colour variety (real gyms colour-code
    // plates) — one colour per plate via per-instance colour.
    const plateColors = [0x2b3440, 0x374151, 0x0f766e, 0xb7f34a, 0x22d3ee, 0xfbbf24];
    for (let i = 0; i < 6; i++) tree.setColorAt(i, new THREE.Color(plateColors[i]));
    if (tree.instanceColor) tree.instanceColor.needsUpdate = true;
    this._addCollider(4.7, 5.8, -3.6, -2.6);

    // ---- Treadmill (playable 30 s run) ----
    addMesh(mergeGeometries([
      box(0.7, 0.12, 1.7, 5.0, 0.10, 2.5),
      box(0.06, 0.9, 0.06, 4.72, 0.55, 1.78),
      box(0.06, 0.9, 0.06, 5.28, 0.55, 1.78),
      box(0.62, 0.08, 0.06, 5.0, 1.0, 1.78),
    ]), metal);
    addMesh(box(0.56, 0.03, 1.4, 5.0, 0.17, 2.5), beltMat);
    addMesh(box(0.5, 0.28, 0.06, 5.0, 1.12, 1.76), padMat);
    this._addCollider(4.4, 5.6, 1.9, 3.1);
    this._anchors.push({
      id: 'treadmill', equipment: 'treadmill', clip: null,
      pos: new THREE.Vector3(4.2, 0, 2.5),
      exercisePos: null, facingYaw: 0, promptDist: 1.9,
      prompt: 'Treadmill — run!',
    });

    // ---- Bench 2 barbell in its own group (rebuild 2026-12-09) ----
    // Bench 1's barbell already lived in a group; bench 2's was static
    // geometry, so a set on bench 2 dipped the barbell on bench 1, 7 m
    // away, while the bar over the player's chest never moved.
    this._bench2Barbell = new THREE.Group();
    this._bench2Barbell.position.set(3.5, this._weightsBaseY.bench, -2);
    const bench2Bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.8, 8), steel);
    bench2Bar.rotation.z = Math.PI / 2;
    bench2Bar.castShadow = true;
    this._bench2Barbell.add(bench2Bar);
    for (const px of [-0.72, 0.72]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14), plateMat);
      plate.rotation.z = Math.PI / 2;
      plate.position.x = px;
      plate.castShadow = true;
      this._bench2Barbell.add(plate);
    }
    this.scene.add(this._bench2Barbell);

    // ---- Kettlebell row (east wall) + medicine balls (yoga mat) ----
    const tealMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.7 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.7 });
    addMesh(mergeGeometries([
      cyl(0.13, 0.16, 0.20, 10, 5.45, 0.10, -1.2),
      box(0.16, 0.05, 0.05, 5.45, 0.24, -1.2),
      cyl(0.11, 0.14, 0.18, 10, 5.45, 0.09, -0.75),
      box(0.14, 0.05, 0.05, 5.45, 0.21, -0.75),
      cyl(0.15, 0.18, 0.22, 10, 5.45, 0.11, -0.3),
      box(0.18, 0.05, 0.05, 5.45, 0.26, -0.3),
    ]), plateMat);
    addMesh(cyl(0.16, 0.16, 0.16, 12, 1.15, 0.08, 3.15), tealMat);
    addMesh(cyl(0.14, 0.14, 0.14, 12, 1.5, 0.07, 2.6), orangeMat);
    // AAA redesign: the kettlebell row is solid now (the player used to
    // walk straight through the bells).
    this._addCollider(5.2, 5.85, -1.5, -0.05);

    // ---- Water cooler (south-west corner, inside the posing zone) ----
    addMesh(box(0.35, 1.0, 0.35, -5.5, 0.5, 3.3), metal);
    addMesh(cyl(0.14, 0.14, 0.35, 10, -5.5, 1.18, 3.3),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 }));
    this._addCollider(-5.9, -5.2, 3.0, 3.6);

    // Treadmill console screen (emissive-look teal plane, faces the runner).
    const tmScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf })
    );
    tmScreen.position.set(5.0, 1.12, 1.73);
    this.scene.add(tmScreen);

    // ---- Cable machine (static prop), north-west corner ----
    addMesh(mergeGeometries([
      box(0.12, 2.1, 0.12, -5.5, 1.05, -3.4),
      box(0.12, 2.1, 0.12, -4.6, 1.05, -3.4),
      box(1.0, 0.1, 0.12, -5.05, 2.05, -3.4),
      box(0.3, 1.4, 0.2, -5.5, 0.75, -3.4),
      box(0.3, 1.4, 0.2, -4.6, 0.75, -3.4),
      box(0.04, 1.2, 0.04, -5.5, 1.4, -3.2),
      box(0.04, 1.2, 0.04, -4.6, 1.4, -3.2),
    ]), metal);
    this._addCollider(-5.9, -4.4, -3.9, -2.8);

    // ---- Yoga mat zone (floor decal) ----
    const mat = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.9 })
    );
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(0, 0.008, 2.9);
    mat.receiveShadow = true;
    this.scene.add(mat);
    const matBorder = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x14264a, roughness: 0.9 })
    );
    matBorder.rotation.x = -Math.PI / 2;
    matBorder.position.set(0, 0.006, 2.9);
    matBorder.receiveShadow = true;
    this.scene.add(matBorder);

    if (this.upgrades.bench >= 1) this._applyBenchIncline();
  }

  _zoneTexture(label, color) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 256);
    g.strokeStyle = color;
    g.lineWidth = 8;
    g.setLineDash([24, 16]);
    g.strokeRect(10, 10, 492, 236);
    g.setLineDash([]);
    g.fillStyle = color;
    g.font = 'bold 40px sans-serif';
    g.textAlign = 'center';
    g.fillText(label, 256, 140);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _signTexture(label, bg, fg) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = fg;
    g.lineWidth = 10;
    g.strokeRect(14, 14, 484, 228);
    g.fillStyle = fg;
    g.font = 'bold 52px sans-serif';
    g.textAlign = 'center';
    g.fillText(label, 256, 148);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  _buildZones() {
    // Floor markings only in the prototype — the areas themselves are empty.
    // AAA redesign: the cardio annex is cyan now (was teal), and the
    // dumbbell area gets its own lime floor decal so each zone reads at
    // a glance. The floor text + wall sign still label the whole annex
    // as the cardio zone (untouched — only the colours changed).
    const cardio = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.6),
      new THREE.MeshBasicMaterial({ map: this._zoneTexture('CARDIO ZONE', '#22d3ee'), transparent: true, depthWrite: false })
    );
    cardio.rotation.x = -Math.PI / 2;
    cardio.position.set(4.7, 0.01, 2.5);
    this.scene.add(cardio);
    const dumbbellZone = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.6),
      new THREE.MeshBasicMaterial({ map: this._zoneTexture('DUMBBELL ZONE', '#b7f34a'), transparent: true, depthWrite: false })
    );
    dumbbellZone.rotation.x = -Math.PI / 2;
    dumbbellZone.position.set(-4.7, 0.01, 1.5);
    this.scene.add(dumbbellZone);
    const posing = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.6),
      new THREE.MeshBasicMaterial({ map: this._zoneTexture('POSING ROOM', '#fbbf24'), transparent: true, depthWrite: false })
    );
    posing.rotation.x = -Math.PI / 2;
    posing.position.set(-4.7, 0.01, 3.0);
    this.scene.add(posing);
    // G7: distinct rooms — canvas-texture wall signs + a floor tint in
    // each annex (static meshes only). Tints sit just under the floor
    // decals (y 0.009 vs 0.01) so the zone text stays crisp on top.
    const cardioSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 1.1),
      new THREE.MeshStandardMaterial({ map: this._signTexture('CARDIO ZONE', '#0891b2', '#ffffff'), roughness: 0.85 })
    );
    cardioSign.name = 'zone-sign-cardio';
    cardioSign.position.set(HALL.w / 2 - 0.02, 2.6, 2.5);
    cardioSign.rotation.y = -Math.PI / 2;
    this.scene.add(cardioSign);
    const posingSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 1.1),
      new THREE.MeshStandardMaterial({ map: this._signTexture('POSING ROOM', '#92400e', '#fde68a'), roughness: 0.85 })
    );
    posingSign.name = 'zone-sign-posing';
    posingSign.position.set(-4.7, 2.6, HALL.d / 2 - 0.02);
    posingSign.rotation.y = Math.PI;
    this.scene.add(posingSign);
    const cardioTint = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.18, roughness: 0.9 })
    );
    cardioTint.name = 'zone-tint-cardio';
    cardioTint.rotation.x = -Math.PI / 2;
    // Rebuild 2026-12-09: the tint marks the locked bike corner only
    // (same rect as _zones), not the whole annex — the treadmill belt
    // under the old tint is a free machine.
    cardioTint.position.set(3.85, 0.009, 2.95);
    cardioTint.receiveShadow = true;
    this.scene.add(cardioTint);
    const posingTint = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.0),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.18, roughness: 0.9 })
    );
    posingTint.name = 'zone-tint-posing';
    posingTint.rotation.x = -Math.PI / 2;
    posingTint.position.set(-4.7, 0.009, 3.0);
    posingTint.receiveShadow = true;
    this.scene.add(posingTint);
    this._zones = [
      // Rebuild 2026-12-09: the cardio rect used to cover the whole east
      // annex (3.5–5.9 × 1.7–3.3), including the treadmill belt and its
      // approach — so the "Exercise Bike is locked" toast fired on the walk
      // to a free machine. It now hugs the bike corner only (the bike is
      // the locked thing, at 3.9, 2.9); the treadmill approach (4.2, 2.5)
      // and belt (x ≥ 4.7) are outside it. The floor text + wall sign
      // still label the whole annex as the cardio zone.
      // AAA redesign: the zone label is 'Exercise Bike' (the toast only —
      // the zone id stays 'cardio' and the floor text/sign are untouched),
      // so nobody reads the toast as "the whole cardio annex is locked".
      { id: 'cardio', minX: 3.5, maxX: 4.2, minZ: 2.6, maxZ: 3.3, price: 500, label: 'Exercise Bike' },
      { id: 'posing', minX: -5.9, maxX: -3.5, minZ: 2.2, maxZ: 3.8, price: 1000, label: 'Posing Room' },
    ];
  }

  // Visual payoff for unlocked zones: a stationary bike appears in the
  // cardio zone, a mirror + platform in the posing room. Built once per
  // unlock, including for saves that already own the unlock at init.
  // Anchor beacons (rebuild 2026-12-09): a pulsing floor ring + a
  // floating marker above every machine anchor. The tutorial used to say
  // "walk to the glowing rack" but nothing glowed — now the racks really
  // do glow, and a pending challenge brightens its target's beacon so the
  // player can find the machine instead of timing out (live-test P0:
  // the dumbbell challenge was never reached because the rack could not
  // be found). Markers are unlit MeshBasic so they read in any light.
  _buildAnchorBeacons() {
    if (!this.scene) return;
    this._anchorMarkers = [];
    const ringGeo = new THREE.RingGeometry(0.42, 0.55, 32);
    const markGeo = new THREE.OctahedronGeometry(0.12);
    // AAA redesign: beacon colours follow the zone signage — lime for the
    // dumbbell rack, cyan for the treadmill, teal for the rest (teal
    // survives inside the 3D gym as environment colour only).
    const ringColors = { dumbbell: 0xb7f34a, treadmill: 0x22d3ee };
    const markColors = { dumbbell: 0xd6fa8f, treadmill: 0xa5f3fc };
    for (const a of this._anchors) {
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: ringColors[a.equipment] || 0x14b8a6, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(a.pos.x, 0.02, a.pos.z);
      this.scene.add(ring);
      const mark = new THREE.Mesh(markGeo, new THREE.MeshBasicMaterial({ color: markColors[a.equipment] || 0x5eead4, transparent: true, opacity: 0.85 }));
      mark.position.set(a.pos.x, 2.0, a.pos.z);
      this.scene.add(mark);
      this._anchorMarkers.push({ anchor: a, ring: ring, mark: mark, phase: Math.random() * Math.PI * 2 });
    }
  }

  _updateAnchorBeacons(t) {
    if (!this._anchorMarkers) return;
    const now = t / 1000;
    for (const m of this._anchorMarkers) {
      const target = this.pendingChallenge && this.pendingChallenge.equipment === m.anchor.equipment;
      const tutorial = !this.pendingChallenge && this._tutorialStep === 2;
      const boost = target ? 1.6 : (tutorial ? 1.4 : 1);
      const pulse = 0.5 + 0.3 * Math.sin(now * 2.4 + m.phase);
      m.ring.material.opacity = Math.min(0.95, pulse * boost);
      m.mark.position.y = 2.0 + 0.12 * Math.sin(now * 2.4 + m.phase);
      m.mark.material.opacity = Math.min(1, (0.65 + 0.25 * Math.sin(now * 2.4 + m.phase)) * boost);
    }
  }

  _applyUnlockVisuals() {
    if (!this.scene) return;
    if (!this._unlockGroup) {
      this._unlockGroup = new THREE.Group();
      this.scene.add(this._unlockGroup);
    }
    if (!this._unlockBuilt) this._unlockBuilt = {};
    const metal = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.45, metalness: 0.7 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x22364f, roughness: 0.8 });
    if (this.upgrades.cardio && !this._unlockBuilt.cardio) {
      this._unlockBuilt.cardio = true;
      const bike = new THREE.Mesh(mergeGeometries([
        box(0.5, 0.08, 0.08, 3.9, 0.45, 2.9),
        box(0.08, 0.5, 0.08, 3.75, 0.25, 2.9),
        box(0.08, 0.7, 0.08, 4.05, 0.35, 2.9),
        box(0.35, 0.06, 0.2, 3.72, 0.52, 2.9),
        box(0.25, 0.05, 0.08, 4.05, 0.72, 2.9),
      ]), metal);
      bike.castShadow = true;
      this._unlockGroup.add(bike);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16), padMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(3.9, 0.22, 2.9);
      wheel.castShadow = true;
      this._unlockGroup.add(wheel);
      this._addCollider(3.6, 4.2, 2.6, 3.2);
    }
    if (this.upgrades.posing && !this._unlockBuilt.posing) {
      this._unlockBuilt.posing = true;
      const mirror = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 2.0),
        new THREE.MeshStandardMaterial({ color: 0x18242e, metalness: 0.85, roughness: 0.12 })
      );
      mirror.position.set(-HALL.w / 2 + 0.02, 1.4, 3.0);
      mirror.rotation.y = Math.PI / 2;
      this._unlockGroup.add(mirror);
      const platform = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 1.2), padMat);
      platform.position.set(-5.0, 0.03, 3.0);
      platform.receiveShadow = true;
      this._unlockGroup.add(platform);
      // AAA redesign: the posing platform + mirror are solid now (the
      // player used to walk straight through them). The mirror itself
      // sits on the wall, so the platform footprint is the collider.
      this._addCollider(-5.6, -4.4, 2.4, 3.6);
    }
  }

  _applyBenchIncline() {
    if (this._benchPadGroup) this._benchPadGroup.rotation.x = -0.35;
  }

  // ---------- G1: moving weights ----------

  // Motion follows the existing exercise clip phase — no new animation
  // system. phase 0/1 = rest; phase 0.5 = the middle of the rep.
  // Bench barbells dip 0.25 m (a real press, not the old 0.15 m bob);
  // the squat barbell tracks the body's dip. With no equipment (or an
  // unknown one) every weight returns to rest.
  _animateWeights(phase, equipment) {
    const p = Number.isFinite(phase) ? phase : 0;
    const s = Math.sin(Math.PI * Math.max(0, Math.min(1, p)));
    // Bench: dip only the barbell over the bench being used (rebuild
    // 2026-12-09 — bench 2 used to move bench 1's barbell). The active
    // anchor is recorded by _startExercise.
    const onBench2 = this._activeAnchor && this._activeAnchor.id === 'bench2';
    if (this._benchBarbell) {
      this._benchBarbell.position.y = this._weightsBaseY.bench + (equipment === 'bench' && !onBench2 ? -0.25 * s : 0);
    }
    if (this._bench2Barbell) {
      this._bench2Barbell.position.y = this._weightsBaseY.bench + (equipment === 'bench' && onBench2 ? -0.25 * s : 0);
    }
    if (this._squatBarbell) {
      // The bar tracks the body's dip (-0.38 m at the bottom of the
      // squat, the same value as character.js) instead of a fixed
      // 0.15 m, so it stays on the shoulders through the whole rep.
      this._squatBarbell.position.y = this._weightsBaseY.squat + (equipment === 'squat' ? -0.38 * s : 0);
    }
    // The staged dumbbell pair is gone (rebuild 2026-12-09): the
    // character now holds a dumbbell in each hand during curls.
  }

  // ---------- G2: set-complete confetti ----------

  // Preallocated pool: one InstancedMesh + CONFETTI_MAX fixed records.
  // The update loop only mutates fields and reuses three temp objects —
  // zero per-frame allocation, same capped pattern as FA's particles.
  _buildConfetti() {
    if (!this.scene) return;
    this._confettiParts = [];
    for (let i = 0; i < CONFETTI_MAX; i++) {
      this._confettiParts.push({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: 0, active: false });
    }
    const geo = new THREE.PlaneGeometry(0.09, 0.13);
    const mat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, CONFETTI_MAX);
    mesh.frustumCulled = false;
    this._confettiM4 = new THREE.Matrix4();
    this._confettiQ = new THREE.Quaternion();
    this._confettiPos = new THREE.Vector3();
    this._confettiScale = new THREE.Vector3();
    // Park every instance far below the floor at zero scale.
    for (let i = 0; i < CONFETTI_MAX; i++) {
      this._confettiPos.set(0, -10, 0);
      this._confettiScale.set(0, 0, 0);
      this._confettiM4.compose(this._confettiPos, this._confettiQ, this._confettiScale);
      mesh.setMatrixAt(i, this._confettiM4);
    }
    if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
    this._confetti = mesh;
    this._confettiAlive = 0;
  }

  _fireConfetti() {
    if (!this._confetti) return;
    const ox = this.pos.x;
    const oy = this.pos.y + 2.2;
    const oz = this.pos.z;
    let fired = 0;
    for (let i = 0; i < CONFETTI_MAX && fired < CONFETTI_BURST; i++) {
      const pt = this._confettiParts[i];
      if (pt.active) continue;
      pt.x = ox + (Math.random() - 0.5) * 0.8;
      pt.y = oy + Math.random() * 0.4;
      pt.z = oz + (Math.random() - 0.5) * 0.8;
      pt.vx = (Math.random() - 0.5) * 2.4;
      pt.vy = 2 + Math.random() * 2;
      pt.vz = (Math.random() - 0.5) * 2.4;
      pt.life = CONFETTI_LIFE * (0.8 + Math.random() * 0.2);
      pt.active = true;
      fired++;
    }
    this._confettiAlive += fired;
  }

  _updateConfetti(dt) {
    if (!this._confetti) return;
    let alive = 0;
    for (let i = 0; i < CONFETTI_MAX; i++) {
      const pt = this._confettiParts[i];
      if (pt.active) {
        pt.life -= dt;
        if (pt.life <= 0) {
          pt.active = false;
          this._confettiPos.set(0, -10, 0);
          this._confettiScale.set(0, 0, 0);
          this._confettiM4.compose(this._confettiPos, this._confettiQ, this._confettiScale);
          this._confetti.setMatrixAt(i, this._confettiM4);
          continue;
        }
        pt.vy -= 6 * dt; // gravity
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z += pt.vz * dt;
        if (pt.y < 0.03) { pt.y = 0.03; pt.vy = 0; pt.vx *= 0.9; pt.vz *= 0.9; }
        const sc = Math.min(1, pt.life / 0.3);
        this._confettiPos.set(pt.x, pt.y, pt.z);
        this._confettiScale.set(sc, sc, sc);
        this._confettiM4.compose(this._confettiPos, this._confettiQ, this._confettiScale);
        this._confetti.setMatrixAt(i, this._confettiM4);
        alive++;
      }
    }
    this._confettiAlive = alive;
    if (this._confetti.instanceMatrix) this._confetti.instanceMatrix.needsUpdate = true;
  }

  getConfettiState() {
    return { alive: this._confettiAlive, capacity: CONFETTI_MAX };
  }

  // ---------- AAA redesign: floating dust ----------

  // 40 slow dust motes, same preallocated InstancedMesh pattern as the
  // confetti pool (one extra draw call, 40 matrix writes per frame —
  // negligible next to the hall). Decision: implemented, not skipped:
  // the cost is one small instanced draw and the hall reads noticeably
  // less empty in stills. If it ever costs FPS it is one small method
  // to delete — no gameplay depends on it.
  _buildDust() {
    if (!this.scene) return;
    this._dustParts = [];
    for (let i = 0; i < DUST_COUNT; i++) {
      this._dustParts.push({
        x: (Math.random() - 0.5) * (HALL.w - 1),
        y: 0.2 + Math.random() * 3.2,
        z: (Math.random() - 0.5) * (HALL.d - 1),
        phase: Math.random() * Math.PI * 2,
        speed: 0.03 + Math.random() * 0.05,
      });
    }
    const geo = new THREE.PlaneGeometry(0.03, 0.03);
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.InstancedMesh(geo, mat, DUST_COUNT);
    mesh.frustumCulled = false;
    this._dustM4 = new THREE.Matrix4();
    this._dustQ = new THREE.Quaternion();
    this._dustPos = new THREE.Vector3();
    this._dustScale = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < DUST_COUNT; i++) {
      const pt = this._dustParts[i];
      this._dustPos.set(pt.x, pt.y, pt.z);
      this._dustM4.compose(this._dustPos, this._dustQ, this._dustScale);
      mesh.setMatrixAt(i, this._dustM4);
    }
    if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
    this._dust = mesh;
  }

  _updateDust(dt, t) {
    if (!this._dust) return;
    const now = (t || 0) / 1000;
    for (let i = 0; i < DUST_COUNT; i++) {
      const pt = this._dustParts[i];
      pt.y -= pt.speed * dt;
      if (pt.y < 0.05) {
        pt.y = 3.4;
        pt.x = (Math.random() - 0.5) * (HALL.w - 1);
        pt.z = (Math.random() - 0.5) * (HALL.d - 1);
      }
      const sway = 0.05 * Math.sin(now * 0.5 + pt.phase);
      this._dustPos.set(pt.x + sway, pt.y, pt.z);
      this._dustScale.set(1, 1, 1);
      this._dustM4.compose(this._dustPos, this._dustQ, this._dustScale);
      this._dust.setMatrixAt(i, this._dustM4);
    }
    if (this._dust.instanceMatrix) this._dust.instanceMatrix.needsUpdate = true;
  }

  // ---------- loop / controls ----------

  start() {
    if (this.running || !this.renderer) return;
    // Resume after pause: shift the exercise/challenge/treadmill clocks
    // by the paused duration, so a pause can never eat a set, fail a
    // timed challenge, or break a rep-rhythm streak on resume.
    if (this._pausedAt) {
      const shift = performance.now() - this._pausedAt;
      if (this.challenge) this.challenge.startedAt += shift;
      if (this._treadmillStartedAt) this._treadmillStartedAt += shift;
      if (this._setStartedAt) this._setStartedAt += shift;
      if (this._lastRepAt) this._lastRepAt += shift;
      // G4/G5: the streak window and sprint timers are pause-safe too.
      if (this._streakWindow) this._streakWindow.until += shift;
      if (this._sprintUntil) this._sprintUntil += shift;
      if (this._sprintCooldownUntil) this._sprintCooldownUntil += shift;
      // AAA redesign: the victory/fail window and the breather are
      // pause-safe too — a pause can never eat either one.
      if (this._pendingEnd) this._pendingEnd.until += shift;
      if (this._breatherUntil) this._breatherUntil += shift;
      this._pausedAt = 0;
    }
    this.running = true;
    this._lastT = performance.now();
    this._rafId = requestAnimationFrame(this._tick);
    // G6: first boot only — the guided intro starts on Play, never again
    // once tutorialDone is persisted (old saves skip it at load).
    if (!this.settings.tutorialDone && !this._tutorialStarted) {
      this._tutorialStarted = true;
      this._tutorialStep = 1;
      this._tutorialToast(1);
      this._applyTutorialPulse();
    }
  }

  pause() {
    if (this.running && !this._pausedAt) this._pausedAt = performance.now();
    this.running = false;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = 0;
  }

  resume() {
    this.start();
  }

  stop() {
    this.pause();
    this._clearTutorialPulse();
    this._pendingEnd = null;
    // Remove the game-built SPRINT button + stamina bar so a re-boot
    // never duplicates them (same leak pattern as the WC kit row, P0).
    if (this._sprintBtnEl && this._sprintBtnEl.remove) {
      try { this._sprintBtnEl.remove(); } catch (e) { /* ignore */ }
    }
    this._sprintBtnEl = null;
    if (this._staminaBar && this._staminaBar.wrap && this._staminaBar.wrap.remove) {
      try { this._staminaBar.wrap.remove(); } catch (e) { /* ignore */ }
    }
    this._staminaBar = null;
    // Remove the joystick double-tap listener added by init() (rebuild
    // 2026-12-09: the old anonymous listener was never removed, so one
    // accumulated per re-boot and a single tap fired N times).
    if (this._joystickEl && this._onJoystickTapBound && this._joystickEl.removeEventListener) {
      try { this._joystickEl.removeEventListener('touchstart', this._onJoystickTapBound); } catch (e) { /* ignore */ }
    }
    this._joystickEl = null;
    this._onJoystickTapBound = null;
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('resize', this._onResize);
    this._disposeScene();
  }

  dispose() {
    this.stop();
  }

  _disposeScene() {
    if (this.scene) {
      this.scene.traverse(function (obj) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(function (m) {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
  }

  _onResize() {
    if (!this.renderer || !this.canvas) return;
    const w = this.canvas.clientWidth || this.canvas.parentElement?.clientWidth || 800;
    const h = this.canvas.clientHeight || this.canvas.parentElement?.clientHeight || 600;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Keyboard input arrives here from the SHELL (the single keyboard
  // owner). The shell filters repeats and preventDefaults Space/arrows;
  // this game only records held keys and fires the one-shot actions.
  // Called exactly once per physical keydown, so one Space press = 1 rep.
  onKeyDown(code) {
    this._keys.add(code);
    // G5 (desktop): double-tap W (two keydowns ≤300 ms) toggles sprint.
    // The shell filters key repeats, so each physical press arrives once.
    if (code === 'KeyW') {
      const now = performance.now();
      if (this._lastWDownAt !== null && now - this._lastWDownAt <= DOUBLE_TAP_MS) {
        this._lastWDownAt = null;
        this._trySprint(now);
      } else {
        this._lastWDownAt = now;
      }
    }
    if (code === 'Space') {
      if (this.exercising) this.doRep();
      else this.jump();
    } else if (code === 'KeyE') {
      this.interact();
    }
  }

  onKeyUp(code) {
    this._keys.delete(code);
  }

  clearKeys() {
    this._keys.clear();
  }

  // Pointer-look: drag on the canvas rotates the camera. When pointer lock
  // is active the same handler uses movementX/Y; when lock is unavailable
  // or denied, plain dragging still works.
  _onPointerDown(e) {
    if (document.pointerLockElement === this.canvas) return;
    this._dragging = true;
    this._lastPX = e.clientX;
    this._lastPY = e.clientY;
    try {
      if (this.canvas.setPointerCapture && e.pointerId !== undefined) {
        this.canvas.setPointerCapture(e.pointerId);
      }
    } catch (_err) { /* pointer capture unavailable — drag still works */ }
  }

  _onPointerMove(e) {
    if (document.pointerLockElement === this.canvas) {
      this.addCameraDelta(e.movementX || 0, e.movementY || 0);
      return;
    }
    if (!this._dragging) return;
    this.addCameraDelta(e.clientX - this._lastPX, e.clientY - this._lastPY);
    this._lastPX = e.clientX;
    this._lastPY = e.clientY;
  }

  _onPointerUp() {
    this._dragging = false;
  }

  setMoveVector(x, y) {
    // Joystick response: 0.12 dead zone (no drift from a resting thumb),
    // then an eased radial curve — small deflections give fine control
    // near machines, full deflection gives full speed. Radial, so
    // diagonals stay circular instead of going square.
    const mx = Math.max(-1, Math.min(1, x || 0));
    const my = Math.max(-1, Math.min(1, y || 0));
    const m = Math.hypot(mx, my);
    if (m < 0.12) { this.moveVec.x = 0; this.moveVec.y = 0; return; }
    const s = Math.pow(Math.min(1, (m - 0.12) / 0.88), 1.4) / m;
    this.moveVec.x = mx * s;
    this.moveVec.y = my * s;
  }

  addCameraDelta(dx, dy) {
    this.camYaw -= (dx || 0) * 0.0032;
    this.camPitch = Math.max(-0.6, Math.min(1.1, this.camPitch + (dy || 0) * 0.0028));
  }

  setQuality(q) {
    const next = q === 'low' || q === 'medium' ? q : 'high';
    this.quality = next;
    this.settings.quality = next;
    this._saveAll();
    // Rebuild 2026-12-09: no renderer re-creation here. The old code
    // rebuilt the whole WebGLRenderer whenever antialias changed — i.e.
    // exactly when the adaptive step-down fires on a struggling phone,
    // the heaviest possible quality switch mid-game. _applyQuality
    // (pixel-ratio cap + shadow toggle) is the cheap step-down and is all
    // the adaptive path needs; antialias stays as created.
    this._antialias = next !== 'low';
    this._applyQuality();
  }

  _applyQuality() {
    if (!this.renderer) return;
    const dpr = window.devicePixelRatio || 1;
    // Pixel-ratio caps: high ≤ 1.5, medium 1.25, low 1 (was 2 / 1.5 / 1).
    const ratio = this.quality === 'low' ? 1 : this.quality === 'medium' ? 1.25 : Math.min(dpr, 1.5);
    this.renderer.setPixelRatio(ratio);
    const low = this.quality === 'low';
    this.renderer.shadowMap.enabled = !low;
    if (this.dirLight) {
      this.dirLight.castShadow = !low;
      // Shadow map 1024 on low/medium, 2048 only on high.
      const size = this.quality === 'high' ? 2048 : 1024;
      this.dirLight.shadow.mapSize.set(size, size);
      if (this.dirLight.shadow.map) {
        this.dirLight.shadow.map.dispose();
        this.dirLight.shadow.map = null;
      }
    }
    if (this.blobShadow) this.blobShadow.visible = low;
  }

  // Adaptive quality: if the rolling average FPS stays below 28 for 4 s,
  // step down one level (high → medium → low), persist it and toast.
  // Never auto-raises.
  _adaptQuality(now) {
    if (this.quality === 'low' || this._frameTimeCount < 10) return;
    const avg = this._frameTimeSum / this._frameTimeCount;
    const fps = 1000 / Math.max(avg, 0.01);
    if (fps < 28) {
      if (!this._lowFpsSince) {
        this._lowFpsSince = now;
        return;
      }
      if (now - this._lowFpsSince >= 4000) {
        const next = this.quality === 'high' ? 'medium' : 'low';
        this._lowFpsSince = 0;
        this._frameTimeCount = 0; // drop stale slow frames after stepping down
        this._frameTimeSum = 0;
        this._frameTimes.fill(0);
        this._frameTimeIdx = 0;
        this.setQuality(next);
        this.hooks.onToast('Graphics lowered to keep play smooth');
      }
    } else {
      this._lowFpsSince = 0;
    }
  }

  jump() {
    if (this.exercising || !this._grounded) return;
    this._vy = 4.2;
    this._grounded = false;
    this._wasJumping = true;
    this.character.setClip('jump');
    this.character.setPhase(0);
  }

  // ---------- movement / collision / camera ----------

  _updateMovement(dt) {
    if (this.exercising) return;
    let ix = this.moveVec.x;
    let iy = this.moveVec.y;
    if (this._keys.has('KeyW') || this._keys.has('ArrowUp')) iy += 1;
    if (this._keys.has('KeyS') || this._keys.has('ArrowDown')) iy -= 1;
    if (this._keys.has('KeyA') || this._keys.has('ArrowLeft')) ix -= 1;
    if (this._keys.has('KeyD') || this._keys.has('ArrowRight')) ix += 1;
    const len = Math.hypot(ix, iy);
    if (len > 1) { ix /= len; iy /= len; }
    const moving = len >= 0.01;
    const sin = Math.sin(this.camYaw);
    const cos = Math.cos(this.camYaw);
    // fwd = (sin, cos); camera-right is -x at camYaw 0 (camera looks
    // +z): the strafe vector must point screen-right, so D moves right,
    // A moves left. Scalar math — no per-frame object allocations.
    let mx = 0;
    let mz = 0;
    if (moving) {
      mx = sin * iy - cos * ix;
      mz = cos * iy + sin * ix;
      this._lastMX = mx;
      this._lastMZ = mz;
    }
    // Ease the speed toward its target (three.js pointer-lock damping
    // pattern, misc_controls_pointerlock): movement accelerates out of
    // rest and glides to a stop along the last direction instead of
    // starting/stopping instantly. The old code applied full speed the
    // frame a key was pressed and zero the frame it was released.
    const target = moving ? 1 : 0;
    this._moveEase += (target - this._moveEase) * (1 - Math.exp(-dt / 0.09));
    if (this._moveEase < 0.02) {
      this._moveEase = 0;
      if (this._grounded) this.character.setClip('idle');
      return;
    }
    if (moving && !this._moved) {
      this._moved = true;
      this._tutorialHint('moved');
      // G6 step 1 completes on the real action: actually moving.
      if (this._tutorialStep === 1) this._advanceTutorial(2);
    }
    // Hold Shift for a slow walk (0.55x) — precise positioning at a
    // machine anchor without overshooting into its collider.
    // G5: sprint is 1.6x and never stacks with slow-walk — Shift wins.
    const slow = (this._keys.has('ShiftLeft') || this._keys.has('ShiftRight')) ? 0.55 : 1;
    const sprinting = slow === 1 && this._isSprinting(performance.now());
    const speedMult = slow !== 1 ? slow : (sprinting ? SPRINT_MULT : 1);
    // Gliding out after release: keep the last direction, eased down.
    if (!moving) { mx = this._lastMX; mz = this._lastMZ; }
    this.pos.x += mx * WALK_SPEED * speedMult * this._moveEase * dt;
    this.pos.z += mz * WALK_SPEED * speedMult * this._moveEase * dt;
    this._resolveCollisions();
    if (moving) {
      const targetYaw = Math.atan2(mx, mz);
      let diff = targetYaw - this.charYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.charYaw += diff * Math.min(1, dt * 12);
      if (this._grounded) this.character.setClip('walk');
    }
  }

  _resolveCollisions() {
    // Walls (hall bounds minus capsule radius).
    const bx = HALL.w / 2 - CHAR_RADIUS;
    const bz = HALL.d / 2 - CHAR_RADIUS;
    this.pos.x = Math.max(-bx, Math.min(bx, this.pos.x));
    this.pos.z = Math.max(-bz, Math.min(bz, this.pos.z));
    // Equipment AABBs: push the capsule circle out along min penetration.
    for (const c of this._colliders) {
      const nx = Math.max(c.minX, Math.min(c.maxX, this.pos.x));
      const nz = Math.max(c.minZ, Math.min(c.maxZ, this.pos.z));
      const dx = this.pos.x - nx;
      const dz = this.pos.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= CHAR_RADIUS * CHAR_RADIUS) continue;
      if (d2 > 0.000001) {
        const d = Math.sqrt(d2);
        const push = (CHAR_RADIUS - d) / d;
        this.pos.x += dx * push;
        this.pos.z += dz * push;
      } else {
        // Centre inside the box: push out along the smallest axis.
        const pl = this.pos.x - (c.minX - CHAR_RADIUS);
        const pr = (c.maxX + CHAR_RADIUS) - this.pos.x;
        const pt = this.pos.z - (c.minZ - CHAR_RADIUS);
        const pb = (c.maxZ + CHAR_RADIUS) - this.pos.z;
        const m = Math.min(pl, pr, pt, pb);
        if (m === pl) this.pos.x = c.minX - CHAR_RADIUS;
        else if (m === pr) this.pos.x = c.maxX + CHAR_RADIUS;
        else if (m === pt) this.pos.z = c.minZ - CHAR_RADIUS;
        else this.pos.z = c.maxZ + CHAR_RADIUS;
      }
    }
  }

  _updateJump(dt) {
    if (this._grounded) return;
    this._vy -= 18 * dt;
    this.pos.y += this._vy * dt;
    if (this.pos.y <= 0) {
      this.pos.y = 0;
      this._vy = 0;
      this._grounded = true;
      if (this._wasJumping) {
        this._wasJumping = false;
        this._sfx('thud');
        this.character.setClip('idle');
      }
    }
  }

  _updateCamera() {
    // Narrow/portrait canvases need a little more distance to keep the
    // character framed (dist 4.2 + (1-aspect)*1.2, capped at 5.4).
    const aspect = (this.camera && this.camera.aspect) || 1;
    let dist = 4.2;
    if (aspect < 1) dist = Math.min(5.4, 4.2 + (1 - aspect) * 1.2);
    const tx = this.pos.x;
    const ty = this.pos.y + 1.35;
    const tz = this.pos.z;
    // Desired camera offset from the look target.
    const ox = -Math.sin(this.camYaw) * dist * Math.cos(this.camPitch);
    const oz = -Math.cos(this.camYaw) * dist * Math.cos(this.camPitch);
    const oy = 0.85 + Math.sin(this.camPitch) * dist;
    // Wall handling: the OLD code clamped x/z independently to the hall
    // bounds, which bent the camera off its ray and could park it in the
    // wall plane right behind the character (wall fills the screen).
    // Instead, scale the whole offset toward the target until the camera
    // sits just inside the hall (0.15 m from the wall surface) — the view
    // direction is preserved, only the distance shrinks. The margin must
    // be small: the character itself can stand 0.35 m from a wall, so a
    // big margin box would exclude the target and push the scale negative
    // (camera outside the hall = the wall between camera and character).
    // The min-distance raise below then re-frames the character.
    let s = 1;
    const mx = HALL.w / 2 - 0.15;
    const mz = HALL.d / 2 - 0.15;
    if (ox > 0) s = Math.min(s, (mx - tx) / ox);
    else if (ox < 0) s = Math.min(s, (-mx - tx) / ox);
    if (oz > 0) s = Math.min(s, (mz - tz) / oz);
    else if (oz < 0) s = Math.min(s, (-mz - tz) / oz);
    if (oy > 0) s = Math.min(s, (HALL.h - 0.45 - ty) / oy);
    else if (oy < 0) s = Math.min(s, (0.55 - ty) / oy);
    s = Math.max(0.05, Math.min(1, s));
    let px = tx + ox * s;
    let py = ty + oy * s;
    let pz = tz + oz * s; // let: the min-distance slide below may move it sideways
    // Min-distance guard: if the scaled camera is closer than 2.0 m to
    // the target, the character no longer fits the frame. Raising the
    // camera straight up (the old code, up to y≈3.5) gives a bird's-eye
    // view against a wall — so instead slide the camera sideways along
    // the wall, perpendicular to the view ray, until it is 2.0 m from
    // the target. The camera still looks at the target, so the view
    // swings slightly instead of going overhead (the standard
    // third-person "slide along the obstruction" response). If neither
    // slide direction fits (deep corner), fall back to a small raise
    // plus a narrower FOV. The FOV eases toward its target so the zoom
    // never snaps.
    const dx = px - tx;
    const dz = pz - tz;
    const dy = py - ty;
    let d = Math.hypot(dx, dy, dz);
    let close = d < 2.0;
    if (close) {
      const hl = Math.hypot(ox, oz) || 1;
      const vx = -oz / hl;
      const vz = ox / hl;
      const need = Math.sqrt(Math.max(0, 2.0 * 2.0 - d * d));
      for (const sign of [1, -1]) {
        const cx = px + vx * need * sign;
        const cz = pz + vz * need * sign;
        if (Math.abs(cx) <= mx && Math.abs(cz) <= mz) {
          px = cx;
          pz = cz;
          break;
        }
      }
      d = Math.hypot(px - tx, py - ty, pz - tz);
      close = d < 2.0;
      if (close) {
        py = Math.min(py + 0.5, HALL.h - 0.45);
      }
    }
    py = Math.max(0.5, py);
    if (this._fovCur === undefined) this._fovCur = this.camera.fov;
    const wantFov = close ? 50 : 62;
    this._fovCur += (wantFov - this._fovCur) * 0.2;
    if (Math.abs(this.camera.fov - this._fovCur) > 0.05) {
      this.camera.fov = this._fovCur;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(px, py, pz);
    this.camera.lookAt(tx, ty, tz);
  }

  // ---------- interaction ----------

  _nearestAnchor() {
    let bestA = null;
    let bestD = Infinity;
    for (const a of this._anchors) {
      const d = Math.hypot(this.pos.x - a.pos.x, this.pos.z - a.pos.z);
      if (d < bestD) { bestD = d; bestA = a; }
    }
    if (!bestA) return null;
    return bestD <= (bestA.promptDist || PROMPT_DIST) ? bestA : null;
  }

  _weightKg(equipment) {
    if (equipment === 'dumbbell') return WEIGHT_KG.dumbbell[this.upgrades.dumbbell] || 8;
    if (equipment === 'bench') return this.upgrades.bench >= 1 ? WEIGHT_KG.bench[1] : WEIGHT_KG.bench[0];
    if (equipment === 'squat') return this.upgrades.squat >= 1 ? WEIGHT_KG.squat[1] : WEIGHT_KG.squat[0];
    return 0;
  }

  // Prompt text: machine + the weight you are actually lifting, so an
  // upgrade is visible in-world (the shell has no shop UI for it yet).
  _anchorPrompt(a) {
    if (a.id === 'treadmill') return 'Treadmill — run! · 30 s';
    if (a.id === 'bench' && this.upgrades.bench >= 1) return 'Press E — Incline Bench Press · ' + this._weightKg('bench') + ' kg';
    return a.prompt + ' · ' + this._weightKg(a.equipment) + ' kg';
  }

  _tutorialHint(which) {
    if (this._hintsShown[which]) return;
    this._hintsShown[which] = true;
    if (which === 'moved') this.hooks.onToast('Nice — walk to a machine, press E when the prompt appears');
    else if (which === 'interacted') this.hooks.onToast('Tap Rep (or press Space) for each rep — 10 finish the set');
  }

  _updatePrompt() {
    if (this.exercising) {
      if (this._promptKey !== null) { this._promptKey = null; this.hooks.onPrompt(null); }
      return;
    }
    const a = this._nearestAnchor();
    let key = null;
    let text = null;
    if (a) {
      key = a.id;
      text = this._anchorPrompt(a);
    } else if (this.pendingChallenge) {
      // A challenge is waiting but no machine is near: point the player
      // at it. Live test (PR #103): the dumbbell challenge "timed out"
      // because the tester never found the rack — now the prompt shows
      // the live distance and the beacon marks the machine.
      const def = CHALLENGES[this.pendingChallenge.tier];
      const target = def ? this._anchors.find(function (an) { return an.equipment === def.equipment; }) : null;
      if (def && target) {
        key = 'challenge-' + def.id;
        const d = Math.hypot(this.pos.x - target.pos.x, this.pos.z - target.pos.z);
        text = '🎯 Go to the ' + def.goTo + ' — ' + d.toFixed(1) + ' m';
      }
    }
    if (key !== this._promptKey) {
      this._promptKey = key;
      this.hooks.onPrompt(text);
      // G6 step 2: the machine prompt itself pulses while the step is open.
      if (this._tutorialStep === 2) this._applyTutorialPulse();
    }
  }

  _updateZones(now) {
    if (!this._zones) return;
    // No locked-zone toast while exercising: the treadmill run used to
    // toast every 4 s for the whole 30 s (the old cardio rect contained
    // the belt). The rect now hugs the bike corner only, and this guard
    // stays as a backstop.
    if (this.exercising) return;
    for (const z of this._zones) {
      if (this.upgrades[z.id]) continue;
      if (this.pos.x >= z.minX && this.pos.x <= z.maxX && this.pos.z >= z.minZ && this.pos.z <= z.maxZ) {
        if (now - this._lastZoneToast > 4000) {
          this._lastZoneToast = now;
          this.hooks.onToast(z.label + ' is locked — ' + z.price + ' coins to unlock');
        }
      }
    }
  }

  interact() {
    if (this.exercising) return false;
    const a = this._nearestAnchor();
    if (!a) {
      // Answer E in empty space (throttled to one hint per 2 s): silence
      // teaches nothing, and a new player mashing E in the middle of the
      // hall needs to know the teal rings mark the machines.
      const now = performance.now();
      if (now - (this._lastEmptyInteractAt || 0) > 2000) {
        this._lastEmptyInteractAt = now;
        this.hooks.onToast('Walk closer to a machine to train — the teal rings mark the spots');
      }
      return false;
    }
    this._tutorialHint('interacted');
    // G6 step 2 completes on the real action: starting an exercise.
    if (this._tutorialStep === 2) this._advanceTutorial(3);
    if (a.equipment === 'treadmill') {
      this._startTreadmill(a);
      return true;
    }
    this._startExercise(a);
    return true;
  }

  // Treadmill run: 30 s on the belt, distance tracked in the exercise
  // panel. Rep is a sprint burst (+3 m). Coins on completion only:
  // 5 + 1 per 20 m.
  _startTreadmill(anchor) {
    // P0: remember where the player stood / looked, so _endExercise can
    // put them back (the belt spot is inside the treadmill collider).
    this._savedPos = this.pos.clone();
    this._savedCamYaw = this.camYaw;
    // Rebuild 2026-12-09: mounting the belt stops all momentum (same
    // glide-out reset as _startExercise).
    this._moveEase = 0;
    this._lastMX = 0;
    this._lastMZ = 0;
    // Stand on the belt (belt centre x 5.0, top y 0.18), facing the room.
    this.pos.set(5.0, 0.18, 2.5);
    this.charYaw = anchor.facingYaw;
    this.camYaw = anchor.facingYaw + Math.PI;
    this._treadmillBonus = 0;
    this._treadmillStartedAt = performance.now();
    this._setStartedAt = this._treadmillStartedAt;
    this._tmNextMilestone = 50;
    // 30 s × 3.5 m/s = 105 m (rebuild 2026-12-09: the old total 100 made
    // the panel read "Distance: 105 / 100" with ~1.5 s of the run left).
    this.exercising = { equipment: 'treadmill', clip: 'treadmill', reps: 0, total: 105, label: 'Distance' };
    // AAA redesign (worker C clips): the treadmill clip (0.9 s, faster
    // arm pump + lean) replaces walk@1.8x. It reads quicker even at rate
    // 1 (its own 0.9 s cadence), so the run plays at rate 1 and a Rep
    // sprint burst lifts it to 1.8x (see the _tick rate switch). setClip
    // is a silent no-op for unknown clips (character.js guard), so if
    // C's clips were absent this would fall back to the walk clip at
    // rate 1 — a slower-looking run, but the belt still scrolls and the
    // distance still accrues.
    this.character.setClip('walk');
    this.character.setClip('treadmill');
    this.character.setPhase(0);
    // The treadmill "run" is a run, not a stroll (rebuild 2026-12-09):
    // the run clip plays at rate 1, and the belt texture scrolls with
    // the distance (see _updateTreadmill).
    if (typeof this.character.setPaused === 'function') this.character.setPaused(false);
    if (typeof this.character.setRate === 'function') this.character.setRate(1);
    this._tmRate = 1;
    this._tmSprintUntil = 0;
    this._sfx('click');
    this.settings.usedEquipment.treadmill = true;
    this._saveAll();
    this._checkAchievement('all-equipment');
    // AAA redesign: a pending treadmill challenge activates on the run,
    // exactly like _startExercise activates a rep challenge — without
    // this the tier-4 challenge could never be active during a run.
    if (this.pendingChallenge && this.pendingChallenge.equipment === 'treadmill') {
      this.challenge = { tier: this.pendingChallenge.tier, def: CHALLENGES[this.pendingChallenge.tier], startedAt: performance.now() };
      this.pendingChallenge = null;
      this._challengeWarned = false;
      this._challengeRemainingShown = -1;
      this.hooks.onToast('Challenge started: ' + this.challenge.def.label);
    } else if (this.pendingChallenge) {
      this.hooks.onToast('Challenge needs the ' + CHALLENGES[this.pendingChallenge.tier].goTo + ' — this is the treadmill');
    }
    const tmPayload = this._exercisePayload();
    if (tmPayload) this.hooks.onExercise(tmPayload);
  }

  _updateTreadmill(now) {
    const ex = this.exercising;
    if (!ex || ex.equipment !== 'treadmill') return;
    if (this._pendingEnd) return; // victory/fail window — the run is over
    const elapsed = (now - this._treadmillStartedAt) / 1000;
    const distance = Math.floor(elapsed * 3.5 + (this._treadmillBonus || 0));
    // The panel clamps at the 105 m total (sprint bursts can push the
    // true distance past it; the reward still uses the true distance).
    const shown = Math.min(distance, 105);
    // Scroll the belt texture with the distance (one texture cycle per
    // 1.4 m of belt, the belt's length).
    if (this._beltTex) this._beltTex.offset.y = (distance / 1.4) % 1;
    if (shown !== ex.reps) {
      ex.reps = shown;
      // AAA redesign: the daily treadmill goal tracks the best distance
      // live, so the goal row fills during the run, not only at the end.
      this._recordTreadmillToday(distance);
      const tmPayload = this._exercisePayload();
      if (tmPayload) this.hooks.onExercise(tmPayload);
    }
    if (distance >= this._tmNextMilestone) {
      this.hooks.onToast(this._tmNextMilestone + ' m — keep going!');
      this._tmNextMilestone += 50;
    }
    if (elapsed >= 30) {
      // Run stats are recorded on BOTH paths: a challenge run is still
      // a run (best distance, run count, today's goal).
      if (distance > (this.setStats.treadmillBestM || 0)) this.setStats.treadmillBestM = distance;
      this.setStats.treadmillRuns = (this.setStats.treadmillRuns || 0) + 1;
      this._recordTreadmillToday(distance);
      // Treadmill challenge (tier 4): 100 m in 30 s. At the base 3.5 m/s
      // a full 30 s run is 105 m, so finishing the run normally passes;
      // the fail branch is defensive (a future rate change could make
      // it real) and mirrors _updateChallenge()'s timeout path.
      const tmChallenge = this.challenge && this.challenge.def.equipment === 'treadmill' ? this.challenge : null;
      if (tmChallenge && distance >= 100) {
        this._completeChallenge();
        return;
      }
      const reward = 5 + Math.floor(distance / 20);
      this.coins += reward;
      this._saveAll();
      this._sfx('coin');
      this.hooks.onCoins(this.coins);
      this.hooks.onToast('Treadmill run complete: ' + distance + ' m, +' + reward + ' coins');
      if (tmChallenge) {
        // Failed the challenge: clear it like the timeout path (null +
        // fail sound + toast), then end on the fail clip.
        this.challenge = null;
        this._sfx('fail');
        this.hooks.onToast('Time up — challenge failed');
        this._endExerciseDelayed('fail', FAIL_CLIP_MS);
      } else {
        this._endExerciseDelayed('victory', VICTORY_CLIP_MS);
      }
    }
  }

  // Shared onExercise payload (rebuild 2026-12-09): the rhythm window
  // and the challenge countdown ride along so the shell can show them —
  // a timing mechanic the player cannot see is one they cannot use.
  // repWindowMs is the 0.4–1.8 s rhythm window; repGapMs is the gap
  // before the last rep; repStreak is the current rhythm streak.
  _exercisePayload() {
    const ex = this.exercising;
    if (!ex) return null;
    const p = { equipment: ex.equipment, reps: ex.reps, total: ex.total, goals: this.getGoals() };
    if (ex.label) p.label = ex.label;
    if (this.challenge) p.challengeRemainingS = Math.max(0, Math.ceil(this.challenge.def.seconds - (performance.now() - this.challenge.startedAt) / 1000));
    // AAA redesign: stamina rides the payload so the shell can disable
    // the Rep button during a breather (doRep ignores presses anyway).
    p.stamina = Math.round(this._stamina);
    p.breatherMs = Math.max(0, Math.round((this._breatherUntil || 0) - performance.now()));
    if (ex.equipment !== 'treadmill') {
      p.repWindowMs = [400, 1800];
      p.repGapMs = this._lastRepGapMs || 0;
      p.repStreak = this._repStreak || 0;
    }
    return p;
  }

  _startExercise(anchor) {
    // P0: remember where the player stood / looked before the set. The
    // bench spot is INSIDE the bench collider, and camYaw is rotated to
    // frame the machine — both are restored by _endExercise.
    this._savedPos = this.pos.clone();
    this._savedCamYaw = this.camYaw;
    // Rebuild 2026-12-09: mounting a machine stops all momentum — the
    // eased glide-out must not carry the player after the set ends
    // (it used to slide them back toward the machine they just left).
    this._moveEase = 0;
    this._lastMX = 0;
    this._lastMZ = 0;
    this._setStartedAt = performance.now();
    this.pos.copy(anchor.exercisePos);
    this.pos.y = anchor.equipment === 'bench' ? 0.42 : 0;
    this.charYaw = anchor.facingYaw;
    this.camYaw = anchor.facingYaw + Math.PI; // camera behind the character
    this.exercising = { equipment: anchor.equipment, clip: anchor.clip, reps: 0, total: SET_REPS, anchor: anchor };
    this.character.setClip(anchor.clip);
    this.character.setPhase(0);
    // AAA redesign: hide the character's prop barbell during a bench set
    // (duplicate-barbell fix — the world barbell moved by
    // _animateWeights is the visible one; see _hideCharacterBarbellProp).
    if (anchor.equipment === 'bench') this._hideCharacterBarbellProp();
    // Rep-driven motion (rebuild 2026-12-09): hold the clip at its rest
    // pose until the first Rep press — doRep unpauses it for exactly one
    // rep cycle. _tick re-pauses at the end of the cycle.
    if (typeof this.character.setPaused === 'function') this.character.setPaused(true);
    this._activeAnchor = anchor;
    this._repAnimUntil = 0;
    this._lastRepGapMs = 0;
    // G1: the weight animation follows this clip's rep duration.
    // AAA redesign: heavy weights (16 kg / 60 kg) slow the rep to 0.9x
    // rate — the rep takes ~11% longer; stamina drain stays -8/rep.
    this._repPhase = 0;
    this._repClipDur = (CLIP_DUR[anchor.clip] || 1.5) * (this._isHeavyWeight(anchor.equipment) ? 1 / HEAVY_REP_RATE : 1);
    this._sfx('click');
    this.settings.usedEquipment[anchor.equipment] = true;
    this._saveAll();
    this._checkAchievement('all-equipment');
    if (this.pendingChallenge && this.pendingChallenge.equipment === anchor.equipment) {
      this.challenge = { tier: this.pendingChallenge.tier, def: CHALLENGES[this.pendingChallenge.tier], startedAt: performance.now() };
      this.pendingChallenge = null;
      this._challengeWarned = false;
      this._challengeRemainingShown = -1;
      this.hooks.onToast('Challenge started: ' + this.challenge.def.label);
    } else if (this.pendingChallenge) {
      this.hooks.onToast('Challenge needs the ' + CHALLENGES[this.pendingChallenge.tier].goTo + ' — this is the ' + (EQUIPMENT_LABEL[anchor.equipment] || anchor.equipment));
    }
    const startPayload = this._exercisePayload();
    if (startPayload) this.hooks.onExercise(startPayload);
  }

  doRep() {
    if (!this.exercising) return;
    if (this._pendingEnd) return; // set already complete — victory/fail clip is playing
    // AAA redesign: during a breather the Rep button is disabled (the
    // stamina note says so; the shell can also read payload.breatherMs).
    // Never blocks starting a set — only mid-set reps, for 3 s.
    if (performance.now() < (this._breatherUntil || 0)) return;
    const ex = this.exercising;
    // Treadmill: Rep is a sprint burst, not a counted rep.
    if (ex.equipment === 'treadmill') {
      this._treadmillBonus = (this._treadmillBonus || 0) + 3;
      // Sprint burst: the run clip speeds up to 1.8x for 1 s (the _tick
      // rate switch), so the burst is visible, not just +3 m.
      this._tmSprintUntil = performance.now() + 1000;
      this._sfx('rep');
      return;
    }
    ex.reps += 1;
    this.settings.totalReps += 1;
    // AAA redesign: stamina drain — 8 per counted rep, regardless of
    // weight. At 0 the player takes a forced 3 s breather (guard above);
    // the breather itself regens +8/s, so ~24 energy returns.
    this._stamina = Math.max(0, this._stamina - STAMINA_PER_REP);
    if (this._stamina <= 0) this._breatherUntil = performance.now() + BREATHER_MS;
    this._updateStaminaBar();
    // G1: restart the rep phase (mirrors character.setPhase(0) below).
    this._repPhase = 0;
    // G3: every counted rep credits 0.4 kcal toward today's goal.
    this._recordRep();
    // Rep rhythm: a rep 0.4-1.8 s after the previous one extends the
    // streak; too fast or too slow restarts it at 1.
    const nowMs = performance.now();
    const gap = this._lastRepAt ? nowMs - this._lastRepAt : 0;
    this._lastRepGapMs = gap;
    this._repStreak = (this._lastRepAt && gap >= 400 && gap <= 1800) ? this._repStreak + 1 : 1;
    this._lastRepAt = nowMs;
    // Rep-driven motion (rebuild 2026-12-09): unpause the clip for
    // exactly one rep cycle — the motion is caused by this press, and
    // the weights follow the same clock (_tick re-pauses at the end of
    // the cycle). Between reps the character holds the rest pose.
    this.character.setPhase(0);
    if (typeof this.character.setPaused === 'function') this.character.setPaused(false);
    this._repAnimUntil = nowMs + (this._repClipDur || 1.5) * 1000;
    // Rhythmic reps rise in pitch with the streak (rebuild 2026-12-09):
    // a steady rhythm sounds rewarding instead of identical every rep.
    this._sfx('rep', { pitch: 1 + Math.min(0.5, Math.max(0, this._repStreak - 1) * 0.05) });
    const repPayload = this._exercisePayload();
    if (repPayload) this.hooks.onExercise(repPayload);
    this._checkAchievement('reps-100');
    // G6 step 3 completes on the real action: the first counted rep.
    // One-time +2 bonus coins immediately, via the existing coin path.
    if (this._tutorialStep === 3) {
      this._advanceTutorial(4);
      this.coins += 2;
      this._saveAll();
      this._sfx('coin');
      this.hooks.onCoins(this.coins);
      this.hooks.onToast('First rep bonus: +2 coins');
    }

    if (this.challenge && this.challenge.def.equipment === ex.equipment) {
      if (ex.reps >= SET_REPS) this._completeChallenge();
      return;
    }
    if (ex.reps >= SET_REPS) {
      let reward = 10;
      if (ex.equipment === 'dumbbell') reward += 2 * this.upgrades.dumbbell;
      if (ex.equipment === 'bench' && this.upgrades.bench >= 1) reward += 2;
      if (ex.equipment === 'squat' && this.upgrades.squat >= 1) reward += 2;
      // Player level (from total reps) adds up to +4: replay stays rewarding.
      reward += Math.min(4, this._levelFromReps() - 1);
      // Steady rhythm: 8+ rhythmic reps earn a +2 bonus on the set.
      const rhythm = this._repStreak >= 8 ? 2 : 0;
      reward += rhythm;
      // G4: a set on a DIFFERENT machine inside the 60 s streak window
      // pays double set coins (once per window — the set below opens a
      // fresh window, so the multiplier can never stack to x4). The same
      // machine again inside the window pays normal coins and does not
      // extend it. The treadmill is not a set and never opens a window.
      const nowMs = performance.now();
      let doubled = false;
      if (this._streakWindow && nowMs < this._streakWindow.until && ex.equipment !== this._streakWindow.machine) {
        reward *= 2;
        doubled = true;
      }
      const windowOpen = this._streakWindow && nowMs < this._streakWindow.until;
      if (!windowOpen || ex.equipment !== this._streakWindow.machine) {
        this._streakWindow = { until: nowMs + STREAK_WINDOW_MS, machine: ex.equipment };
        this._lastStreakSec = -1;
      }
      // G3: a completed set counts toward today's sets goal.
      this._recordSet();
      this.coins += reward;
      // Fastest-set record per machine (persisted in ge_gym_setstats).
      const setMs = performance.now() - (this._setStartedAt || performance.now());
      const setKey = 'set-' + ex.equipment;
      const prevBest = this.setStats[setKey];
      const isBest = prevBest === undefined || setMs < prevBest;
      if (isBest) this.setStats[setKey] = Math.round(setMs);
      this.setStats[ex.equipment] = (this.setStats[ex.equipment] || 0) + 1;
      this.setStats.totalSets = (this.setStats.totalSets || 0) + 1;
      this._saveAll();
      this._sfx('coin');
      // G2: set-complete celebration — confetti + the existing 'success'
      // sound, on top of the existing toast.
      this._fireConfetti();
      this._sfx('success');
      this.hooks.onCoins(this.coins);
      // Short enough to read inside its 2.5 s life (rebuild 2026-12-09):
      // reward + double-coins + best time. The rhythm/window detail lives
      // in the panel and the streak pill, not in this toast.
      let setMsg = 'Set complete: +' + reward + ' coins';
      if (rhythm) setMsg += ' (incl. +2 steady-rhythm)';
      if (doubled) setMsg += ' — double coins!';
      if (isBest) setMsg += ' — new best ' + (setMs / 1000).toFixed(1) + ' s';
      this.hooks.onToast(setMsg);
      this.character.setLevel(this._levelFromReps());
      this._checkAchievement('first-workout');
      // AAA redesign: set-complete plays the 'victory' clip (1.6 s)
      // before returning to idle — the delayed end also freezes further
      // reps, so the 10th rep cannot double-pay.
      this._endExerciseDelayed('victory', VICTORY_CLIP_MS);
    } else {
      this._saveAll();
    }
  }

  finishSet() {
    if (!this.exercising) return;
    if (this.exercising.equipment === 'treadmill') {
      // Ending a run early forfeits it: say so instead of silently
      // paying nothing (the shell relabels the button "End run" while a
      // treadmill run is live, so the player knows it is a run, not a set).
      this.hooks.onToast('Run ended early — no coins for an unfinished run');
    }
    if (this.challenge) {
      this.challenge = null;
      this.hooks.onToast('Challenge ended');
    }
    this._endExercise();
  }

  _endExercise() {
    this.exercising = null;
    this.challenge = null;
    this._pendingEnd = null;
    // G1: every weight returns to its rest position on any exit path.
    this._repPhase = 0;
    this._animateWeights(0, null);
    // Rebuild 2026-12-09: release the rep-driven hold and the treadmill
    // run rate on every exit path, so the character never stays frozen
    // in a rest pose or running at 1.8x after the set ends. Also stop
    // all momentum: the player is put back where they stood, standing
    // still — the glide-out must not slide them away from the spot.
    this._repAnimUntil = 0;
    this._tmSprintUntil = 0;
    this._tmRate = 0;
    this._moveEase = 0;
    this._lastMX = 0;
    this._lastMZ = 0;
    this._activeAnchor = null;
    this._challengeRemainingShown = -1;
    if (typeof this.character.setPaused === 'function') this.character.setPaused(false);
    if (typeof this.character.setRate === 'function') this.character.setRate(1);
    // P0 fix (all exit paths — set complete, Finish set, challenge
    // timeout, challenge complete): restore the pre-exercise position
    // and camera yaw saved by _startExercise/_startTreadmill. Without
    // this the movement frame stayed rotated to the last machine's
    // facing, and the player was left standing inside the bench /
    // treadmill collider.
    if (this._savedPos) {
      this.pos.copy(this._savedPos);
      this.pos.y = 0;
      this._savedPos = null;
    } else {
      this.pos.y = 0;
    }
    if (this._savedCamYaw !== null && this._savedCamYaw !== undefined) {
      this.camYaw = this._savedCamYaw;
      this._savedCamYaw = null;
    }
    this._grounded = true;
    this.character.setClip('idle');
    this.hooks.onExercise(null);
  }

  // AAA redesign: end an exercise on a celebration/defeat clip instead
  // of snapping to idle. The character plays the clip for `ms`, then
  // _endExercise runs. Pause-safe: the deadline is a performance.now()
  // clock checked in _tick and shifted by start() on resume. While the
  // window is open, doRep / _updateTreadmill / _updateChallenge all
  // return early, so no second reward or timeout can fire. If the clip
  // does not exist yet (worker C), setClip no-ops and the character
  // holds its rest pose for the same window — nothing breaks.
  _endExerciseDelayed(clipName, ms) {
    if (this.character) {
      try {
        this.character.setClip(clipName);
        this.character.setPhase(0);
        if (typeof this.character.setPaused === 'function') this.character.setPaused(false);
        if (typeof this.character.setRate === 'function') this.character.setRate(1);
      } catch (e) { /* character unavailable — the window still ends below */ }
    }
    // Weights back to rest for the celebration (the world barbell is the
    // visible one; the character prop bar is hidden separately).
    this._repAnimUntil = 0;
    this._repPhase = 0;
    this._animateWeights(0, null);
    this._pendingEnd = { until: performance.now() + ms, clip: clipName };
  }

  // AAA redesign — duplicate-barbell fix. During a bench set BOTH the
  // character's prop barbell and the world bench barbell show near the
  // chest. Choice: hide the CHARACTER prop bar; the WORLD barbell stays
  // because it is the one _animateWeights moves (it dips -0.25 m per rep
  // and sits on the bench the player is lying on). The prop bar is not
  // exposed on the character API, so find it by its unique 1.7 m bar
  // cylinder (world barbells are 1.8-1.9 m). If worker C changes the
  // prop, this finds nothing and the game carries on — worst case the
  // duplicate barbell returns, nothing breaks.
  _findCharacterBarbell() {
    if (this._charBarbellSearched) return this._charBarbellProp;
    this._charBarbellSearched = true;
    this._charBarbellProp = null;
    if (!this.character || !this.character.group || typeof this.character.group.traverse !== 'function') return null;
    let found = null;
    this.character.group.traverse(function (obj) {
      if (found) return;
      if (obj && obj.geometry && obj.geometry.parameters && obj.geometry.parameters.height === 1.7 && obj.parent) {
        found = obj.parent;
      }
    });
    this._charBarbellProp = found;
    return found;
  }

  _hideCharacterBarbellProp() {
    const prop = this._findCharacterBarbell();
    if (prop) prop.visible = false;
  }

  // ---------- challenges / upgrades / unlocks / achievements ----------

  startChallenge(tier) {
    const def = CHALLENGES[tier];
    if (!def) return false;
    if (this.exercising && this.exercising.equipment === def.equipment) {
      this.challenge = { tier: tier, def: def, startedAt: performance.now() };
      this._challengeWarned = false;
      this.hooks.onToast('Challenge started: ' + def.label);
      return true;
    }
    if (this.exercising) {
      this.hooks.onToast('Finish your current set first');
      return false;
    }
    this.pendingChallenge = { tier: tier, equipment: def.equipment };
    this.hooks.onToast('Challenge: ' + def.label + ' — go to the ' + def.goTo);
    return true;
  }

  _completeChallenge() {
    const def = this.challenge.def;
    const elapsed = (performance.now() - this.challenge.startedAt) / 1000;
    const prev = this.best[def.id];
    if (prev === undefined || elapsed < prev) {
      this.best[def.id] = Math.round(elapsed * 10) / 10;
    }
    this.coins += 50;
    // G3: a challenge completion is a completed 10-rep set.
    this._recordSet();
    this._saveAll();
    // G2: challenge-complete celebration (confetti + 'success' already play).
    this._fireConfetti();
    this._sfx('success');
    this.hooks.onCoins(this.coins);
    this.hooks.onToast('Challenge complete: +50 coins (' + elapsed.toFixed(1) + ' s)');
    this._checkAchievement('first-workout');
    // Clear the challenge now (the victory window keeps exercising set,
    // so _updateChallenge cannot time it out mid-celebration), then end
    // on the victory clip.
    this.challenge = null;
    this._endExerciseDelayed('victory', VICTORY_CLIP_MS);
  }

  _updateChallenge(now) {
    if (!this.challenge) return;
    if (this._pendingEnd) return; // victory/fail window — already resolved
    // Treadmill challenges are resolved by _updateTreadmill (distance-
    // based), not by this timer — otherwise the timeout would fire on
    // the same frame the run ends and steal the completion. Keep the
    // countdown payload fresh so the panel still counts down.
    if (this.challenge.def.equipment === 'treadmill' && this.exercising && this.exercising.equipment === 'treadmill') {
      const remaining = Math.max(0, Math.ceil(this.challenge.def.seconds - (now - this.challenge.startedAt) / 1000));
      if (remaining !== this._challengeRemainingShown) {
        this._challengeRemainingShown = remaining;
        const payload = this._exercisePayload();
        if (payload) this.hooks.onExercise(payload);
      }
      return;
    }
    const elapsed = (now - this.challenge.startedAt) / 1000;
    // Visible countdown (rebuild 2026-12-09): push the remaining seconds
    // to the shell once per second so the player can pace the set instead
    // of guessing from a "10 seconds left!" toast.
    const remaining = Math.max(0, Math.ceil(this.challenge.def.seconds - elapsed));
    if (remaining !== this._challengeRemainingShown) {
      this._challengeRemainingShown = remaining;
      const payload = this._exercisePayload();
      if (payload) this.hooks.onExercise(payload);
    }
    if (!this._challengeWarned && elapsed > this.challenge.def.seconds - 10) {
      this._challengeWarned = true;
      this.hooks.onToast('10 seconds left!');
    }
    if (elapsed > this.challenge.def.seconds) {
      this.challenge = null;
      this._sfx('fail');
      this.hooks.onToast('Time up — challenge failed');
      // AAA redesign: a failed challenge plays the 'fail' clip (1.2 s)
      // before returning to idle.
      this._endExerciseDelayed('fail', FAIL_CLIP_MS);
    }
  }

  buyUpgrade(id) {
    if (id === 'dumbbell') {
      const level = this.upgrades.dumbbell;
      if (level >= 2) { this.hooks.onToast('Dumbbells already maxed'); return false; }
      const price = UPGRADE_PRICES.dumbbell[level];
      if (this.coins < price) { this.hooks.onToast('Not enough coins — dumbbells cost ' + price); return false; }
      this.coins -= price;
      this.upgrades.dumbbell = level + 1;
    } else if (id === 'bench' || id === 'squat') {
      if (this.upgrades[id] >= 1) { this.hooks.onToast('Already owned'); return false; }
      const price = UPGRADE_PRICES[id][0];
      if (this.coins < price) { this.hooks.onToast('Not enough coins — ' + id + ' upgrade costs ' + price); return false; }
      this.coins -= price;
      this.upgrades[id] = 1;
      if (id === 'bench') this._applyBenchIncline();
    } else {
      return false;
    }
    this._saveAll();
    this._sfx('success');
    this.hooks.onCoins(this.coins);
    this.hooks.onToast('Upgrade bought: ' + id);
    return true;
  }

  buyUnlock(id) {
    const price = UNLOCK_PRICES[id];
    if (price === undefined) return false;
    if (this.upgrades[id]) { this.hooks.onToast('Already unlocked'); return false; }
    if (this.coins < price) { this.hooks.onToast('Not enough coins — ' + id + ' costs ' + price); return false; }
    this.coins -= price;
    this.upgrades[id] = true;
    this._applyUnlockVisuals();
    this._saveAll();
    this._sfx('success');
    this.hooks.onCoins(this.coins);
    this.hooks.onToast((id === 'cardio' ? 'Exercise Bike' : 'Posing Room') + ' unlocked');
    return true;
  }

  // Shop state for the shell's Gym Shop panel (per-game upgrade 2026-12-09).
  // Prices live here, next to buyUpgrade/buyUnlock, so the panel can never
  // show a stale price. The shell renders buttons from this and calls
  // buyUpgrade/buyUnlock on click.
  getShop() {
    const items = [];
    const db = this.upgrades.dumbbell | 0;
    items.push({
      kind: 'upgrade', id: 'dumbbell', name: 'Dumbbells',
      detail: db === 0 ? '8 kg → 12 kg' : db === 1 ? '12 kg → 16 kg' : '16 kg · maxed',
      price: db < 2 ? UPGRADE_PRICES.dumbbell[db] : 0,
      owned: db >= 2,
    });
    const bench = this.upgrades.bench | 0;
    items.push({
      kind: 'upgrade', id: 'bench', name: 'Bench Press',
      detail: bench === 0 ? '40 kg → 60 kg' : '60 kg · owned',
      price: bench === 0 ? UPGRADE_PRICES.bench[0] : 0,
      owned: bench >= 1,
    });
    const squat = this.upgrades.squat | 0;
    items.push({
      kind: 'upgrade', id: 'squat', name: 'Squat Rack',
      detail: squat === 0 ? '40 kg → 60 kg' : '60 kg · owned',
      price: squat === 0 ? UPGRADE_PRICES.squat[0] : 0,
      owned: squat >= 1,
    });
    items.push({
      kind: 'unlock', id: 'cardio', name: 'Exercise Bike',
      detail: 'Unlock the exercise bike area',
      price: UNLOCK_PRICES.cardio,
      owned: !!this.upgrades.cardio,
    });
    items.push({
      kind: 'unlock', id: 'posing', name: 'Posing Room',
      detail: 'Unlock the mirror + platform',
      price: UNLOCK_PRICES.posing,
      owned: !!this.upgrades.posing,
    });
    return { coins: this.coins, items: items };
  }

  _checkAchievement(id) {
    if (this._achieved.has(id)) return;
    let earned = false;
    let text = '';
    if (id === 'first-workout') {
      earned = this.settings.totalReps >= SET_REPS;
      text = 'First workout complete';
    } else if (id === 'reps-100') {
      earned = this.settings.totalReps >= 100;
      text = '100 total reps';
    } else if (id === 'all-equipment') {
      const u = this.settings.usedEquipment;
      earned = !!(u.bench && u.dumbbell && u.squat);
      text = 'Used all equipment';
    }
    if (earned) {
      this._achieved.add(id);
      this._saveAll();
      this.hooks.onAchievement(id, text);
    }
  }

  // Tutorial objectives for the shell's instructions overlay.
  getObjectives() {
    const g = this.getGoals();
    return {
      moved: this._moved,
      interacted: Object.keys(this.settings.usedEquipment || {}).length > 0,
      'set-done': (this.settings.totalReps || 0) >= 10,
      // Extra keys for a future instructions-overlay row (the shell only
      // renders the three rows above today; these are ignored, not errors).
      treadmill: !!(this.settings.usedEquipment || {}).treadmill,
      'challenge-done': Object.keys(this.best || {}).length > 0,
      // G3: goal rows, for the shell to render if it adds the matching
      // data-objective rows (the game also renders its own rows, G3).
      'cal-goal': g.calKcal >= CAL_GOAL_KCAL,
      'sets-goal': g.setsToday >= SETS_GOAL_N,
      // AAA redesign: gym-side 'Treadmill 100 m' daily goal (same
      // getGoals row the game renders in the goals bar).
      'treadmill-100': g.tmM >= TM_GOAL_M,
    };
  }

  // ---------- stats / frame loop ----------

  getStats() {
    const n = this._frameTimeCount;
    const avg = n ? this._frameTimeSum / n : 16.7;
    let worst = 16.7;
    for (let i = 0; i < n; i++) {
      if (this._frameTimes[i] > worst) worst = this._frameTimes[i];
    }
    return {
      fps: Math.round(1000 / Math.max(avg, 0.01)),
      fpsMin: Math.round(1000 / Math.max(worst, 0.01)),
      frameMs: Math.round(this._lastFrameMs * 10) / 10,
      calls: this.renderer ? this.renderer.info.render.calls : 0,
      triangles: this.renderer ? this.renderer.info.render.triangles : 0,
    };
  }

  _sfx(name, opts) {
    const audio = this.hooks.audio;
    if (audio && typeof audio.play === 'function') {
      try { audio.play(name, opts); } catch (e) { /* ignore */ }
    }
  }

  _tick(t) {
    if (!this.running) return;
    this._rafId = requestAnimationFrame(this._tick);
    const dtMs = Math.min(50, Math.max(0.1, t - this._lastT));
    this._lastT = t;
    const dt = dtMs / 1000;
    // Stuck-state guard: a non-finite position (bad input / bad save)
    // respawns the player at the hall entrance instead of freezing.
    if (!Number.isFinite(this.pos.x) || !Number.isFinite(this.pos.z)) {
      this.pos.set(0, 0, 1.6);
      this.camYaw = -Math.PI * 3 / 4; // same NW facing as the spawn
      // Rebuild 2026-12-09: respawning also stops all momentum — the
      // glide-out from before the bad position must not carry the
      // player away from the entrance on the respawn frame.
      this._moveEase = 0;
      this._lastMX = 0;
      this._lastMZ = 0;
    }
    this._lastFrameMs = dtMs;
    // Fixed ring buffer: overwrite the oldest slot, keep the running sum
    // exact — no Array.shift() trim, no per-frame allocation.
    const oldFt = this._frameTimes[this._frameTimeIdx];
    this._frameTimes[this._frameTimeIdx] = dtMs;
    this._frameTimeIdx = (this._frameTimeIdx + 1) % this._frameTimes.length;
    if (this._frameTimeCount < this._frameTimes.length) this._frameTimeCount++;
    this._frameTimeSum += dtMs - oldFt;
    this._adaptQuality(t);

    this._updateMovement(dt);
    this._updateJump(dt);
    this._updateChallenge(t);
    this._updateTreadmill(t);
    this._updatePrompt();
    this._updateZones(t);
    // G1: weights follow the current rep clip's phase (same clock as the
    // character's clip — rep duration per clip, phase reset by doRep).
    // Rebuild 2026-12-09: the phase only advances during the one rep
    // cycle a Rep press starts; between reps it holds at 0 (rest pose),
    // so the motion on screen is caused by the press, not a free-running
    // loop. The weights follow the same gate.
    if (this.exercising && this.exercising.equipment !== 'treadmill' && !this._pendingEnd) {
      const nowMs = performance.now();
      if (this._repAnimUntil && nowMs < this._repAnimUntil) {
        this._repPhase = (this._repPhase + dt / (this._repClipDur || 1.5)) % 1;
        this._animateWeights(this._repPhase, this.exercising.equipment);
      } else {
        if (this._repAnimUntil) {
          this._repAnimUntil = 0;
          if (typeof this.character.setPaused === 'function') this.character.setPaused(true);
        }
        this._repPhase = 0;
        this._animateWeights(0, this.exercising.equipment);
      }
    }
    // Treadmill: the run clip rate follows the sprint burst (1.0x run,
    // 1.8x while a Rep burst is live), so a burst is visible. Skipped
    // during the victory/fail window — the end clip plays at rate 1.
    if (this.exercising && this.exercising.equipment === 'treadmill' && !this._pendingEnd) {
      const rate = performance.now() < (this._tmSprintUntil || 0) ? 1.8 : 1.0;
      if (rate !== this._tmRate) {
        this._tmRate = rate;
        if (typeof this.character.setRate === 'function') this.character.setRate(rate);
      }
    }
    // Anchor beacons pulse (a pending challenge brightens its target).
    this._updateAnchorBeacons(t);
    // G2/G4/G5: per-frame updates with no allocation.
    this._updateConfetti(dt);
    this._updateStreak(t);
    this._updateSprintBar(t);
    // AAA redesign: stamina regen + bar, and the dust drift.
    this._updateStamina(dt);
    this._updateDust(dt, t);
    // Victory/fail window: the delayed _endExercise fires here.
    if (this._pendingEnd && performance.now() >= this._pendingEnd.until) {
      this._pendingEnd = null;
      this._endExercise();
    }

    this.character.group.position.copy(this.pos);
    this.character.group.rotation.y = this.charYaw;
    this.character.update(dt);
    // Duplicate-barbell fix: while a bench set runs, the character's
    // prop bar is hidden — the world barbell (moved by _animateWeights)
    // is the only bar over the chest.
    if (this.exercising && this.exercising.equipment === 'bench') this._hideCharacterBarbellProp();
    if (this.blobShadow) {
      this.blobShadow.position.x = this.pos.x;
      this.blobShadow.position.z = this.pos.z;
    }
    this._updateCamera();
    this.renderer.render(this.scene, this.camera);
  }
}
