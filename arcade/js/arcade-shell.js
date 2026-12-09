/**
 * arcade-shell.js — GymTranning Arcade shell, 4 games (Phase 2, worker-w6)
 * type="module". Imports AudioSynth (local) + economy loadCoins (local);
 * each game module is lazy-loaded (dynamic import) on first visit to its tab.
 *
 * Owns: WebGL check + fallback (Game 1 only — Games 2-4 are Canvas 2D),
 * loading screen, instructions overlays, tabs (only one game active at a
 * time), shared wallet HUD, prompt, exercise panel, pause/settings/
 * fullscreen/mute, keyboard + mouse + touch input, FPS meter (500 ms
 * updates, never per-frame DOM writes), toasts, achievements, level
 * display.
 *
 * The games own their saves; the shell never writes coin or upgrade
 * values to localStorage directly (except the shared settings key and
 * daily-mission rewards, paid through economy.addCoins).
 * Each game binds its OWN panel buttons in init(); the shell only marks
 * itself "playing" when a game's Play button is pressed, so Esc, keyboard
 * forwarding and the FPS meter stay in sync with games the shell did not
 * start itself.
 */

import { AudioSynth } from './audio-synth.js';
import { loadCoins, addCoins } from './economy.js';

const SETTINGS_KEY = 'ge_gym_settings';
const CLEAR_SAVE_KEYS = [
  'ge_gym_coins',
  'ge_gym_upgrades',
  'ge_gym_best',
  'ge_gym_settings',
  'ge_gym_sim_settings',
  'ge_gym_migrated',
  'ge_gym_bodybuilding',
  'ge_gym_challenge',
  'ge_gym_adventure',
  'ge_gym_missions',
  'ge_gym_missions_meta',
  // Rebuild 2026-12-09: the Fitness Adventure leaderboard and the Gym
  // fastest-set records were missing — Clear Save left them behind, so
  // a "cleared" save still showed old bests.
  'ge_gym_fa_leaderboard',
  'ge_gym_setstats',
];
// Never cleared by "Clear save": ge_points, ge_best_fs, ge_best_fb.

const GAME_REGISTRY = {
  'gym-simulator': {
    id: 'gym-simulator',
    title: 'Gym Simulator',
    panelId: 'panel-gym-simulator',
    modulePath: './gym-simulator.js',
    className: 'GymSimulator',
    canvasId: 'game-canvas',
    playButtonId: 'btn-play',
    overlayId: 'instructions-overlay',
    overlayHiddenClass: 'overlay-hidden',
  },
  'bodybuilding': {
    id: 'bodybuilding',
    title: 'Bodybuilding Champion',
    panelId: 'panel-bodybuilding',
    modulePath: './bodybuilding.js',
    className: 'BodybuildingGame',
    canvasId: 'canvas-bodybuilding',
    playButtonId: 'btn-play-bodybuilding',
    overlayId: 'bb-overlay',
    overlayHiddenClass: 'overlay-hidden',
  },
  'workout-challenge': {
    id: 'workout-challenge',
    title: 'Extreme Workout Challenge',
    panelId: 'panel-workout-challenge',
    modulePath: './workout-challenge.js',
    className: 'WorkoutChallengeGame',
    canvasId: 'canvas-workout-challenge',
    playButtonId: 'btn-play-workout-challenge',
    overlayId: 'wc-overlay',
    overlayHiddenClass: 'overlay-hidden',
  },
  'fitness-adventure': {
    id: 'fitness-adventure',
    title: 'Fitness Adventure',
    panelId: 'panel-fitness-adventure',
    modulePath: './fitness-adventure.js',
    className: 'FitnessAdventureGame',
    canvasId: 'canvas-fitness-adventure',
    playButtonId: 'btn-play-fitness-adventure',
    extraPlayButtonIds: ['btn-fa-restart'],
    overlayId: 'fa-overlay-instructions',
    overlayHiddenClass: 'fa-hidden',
  },
};
const GAMES = Object.keys(GAME_REGISTRY);
const PANEL_IDS = {};
GAMES.forEach(function (id) {
  PANEL_IDS[id] = GAME_REGISTRY[id].panelId;
});

/** Level thresholds (total coins earned). Level N starts at thresholds[N-1]. */
const LEVEL_THRESHOLDS = [0, 250, 750, 2000];
const REPS_PER_SET = 10;

function levelFromCoins(coins) {
  let level = 1;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (coins >= LEVEL_THRESHOLDS[i]) level = i + 1;
  }
  return level;
}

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
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify(Object.assign({}, readSettings(), patch))
    );
  } catch (_e) {
    /* storage unavailable — settings still apply in-memory */
  }
}

function $(id) {
  return document.getElementById(id);
}

function webglAvailable() {
  try {
    const test = document.createElement('canvas');
    const ctx =
      test.getContext('webgl2') ||
      test.getContext('webgl') ||
      test.getContext('experimental-webgl');
    return Boolean(ctx);
  } catch (_e) {
    return false;
  }
}

const audio = new AudioSynth();
const settings = Object.assign(
  { muted: false, quality: 'medium', fpsMeter: false, volume: 100 },
  readSettings()
);
if (settings.muted) audio.setMuted(true);
if (typeof settings.volume === 'number' && typeof audio.setVolume === 'function') {
  try { audio.setVolume(Math.max(0, Math.min(100, settings.volume)) / 100); } catch (_e) { /* best-effort */ }
}

let game = null; // active game instance (any of the 4 games)
let Ctors = {}; // game id -> constructor (lazy-loaded, cached)
let activeGame = 'gym-simulator';
let running = false; // a game was started (Play pressed) and not stopped
let paused = false;
let wasPlayingBeforeSettings = false;
let exercising = false;
let lastGymRepCount = -1; // rep count of the last onExercise pop (pop only on a new rep)
let breatherTimer = null; // re-enables #btn-rep when a stamina breather ends
let gymInstructionsShownThisSession = false; // Gym overlay: first boot only
let settingsReturnFocus = null; // element to re-focus when settings closes
let totalCoins = 0;
let lastCoinsShown = -1;
let lastLevelShown = -1;
let fpsTimer = null;
let musicTimer = null; // 1 s music-pill refresh while a game is playing
let toastTimer = null;
let achievementTimer = null;
let pointerLockHintShown = false;
let shellBound = []; // { el, type, fn } — shell listeners added per game instance
// Increments on every teardown/tab switch: a pending init whose token no
// longer matches was superseded (user clicked another tab mid-load) and
// must dispose its instance instead of becoming the active game.
let bootToken = 0;

/* ---------- small UI helpers ---------- */

function show(el) {
  if (el) el.classList.remove('overlay-hidden');
}
function hide(el) {
  if (el) el.classList.add('overlay-hidden');
}
function setLoading(pct, text) {
  const bar = $('loading-bar');
  const label = $('loading-text');
  if (bar) bar.style.width = Math.max(0, Math.min(100, pct)) + '%';
  if (label) label.textContent = text;
}
// Auto-switch to a 2D game only once per page load (see loadingError).
let webglAutoSwitched = false;
function loadingError(message, autoSwitch) {
  setLoading(100, message);
  if (autoSwitch) {
    // Gym-only failure: explain in the fallback card's own message
    // element — never textContent the container (that would wipe its
    // heading and buttons) — and open a playable 2D game instead.
    const msgEl = $('webgl-fallback-message');
    if (msgEl) msgEl.textContent = message;
    const fallback = $('webgl-fallback');
    if (fallback) show(fallback);
    if (!webglAutoSwitched) {
      webglAutoSwitched = true;
      showToast(
        'Gym Simulator needs WebGL, so Fitness Adventure opened instead. ' +
          'The other games work without WebGL.',
        5000
      );
      // The fallback card lives inside the gym panel, so switching away
      // hides it; its message stays put, so the card (with its buttons)
      // is still there when the user opens the Gym tab again.
      if (activeGame === 'gym-simulator') {
        switchTab('fitness-adventure', { silent: true });
      }
    }
  } else {
    showToast(message, 5000);
  }
}
function showToast(msg, ms) {
  const toast = $('toast');
  if (!toast) return;
  toast.textContent = msg;
  show(toast);
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    hide(toast);
  }, ms || 2500);
}
function showAchievement(text) {
  const el = $('achievement-toast');
  if (!el) return;
  el.textContent = text;
  show(el);
  audio.ensure();
  audio.play('success');
  if (achievementTimer) clearTimeout(achievementTimer);
  achievementTimer = setTimeout(function () {
    hide(el);
  }, 4000);
}

/* ---------- HUD (shared wallet) ---------- */

/* Fitness Adventure character picker (per-game upgrade 2026-12-09).
   The FA game exposes getCharacters()/selectCharacter(); this renders
   the picker row in its panel from the live game instance. A signature
   guard keeps it cheap and focus-safe: it only rebuilds the buttons when
   the lock/selection state actually changed (e.g. a runner unlocked at
   the end of a run). Called on every FA tab boot and on every coin
   change while FA is active. */
let faCharSignature = '';
function renderFaCharacters() {
  const list = $('fa-character-list');
  if (!list) return;
  if (
    !game ||
    activeGame !== 'fitness-adventure' ||
    typeof game.getCharacters !== 'function'
  ) {
    if (faCharSignature !== '') {
      list.textContent = '';
      faCharSignature = '';
    }
    return;
  }
  const chars = game.getCharacters();
  const sig = chars
    .map(function (c) {
      return c.id + ':' + (c.unlocked ? 1 : 0) + ':' + (c.selected ? 1 : 0);
    })
    .join('|');
  if (sig === faCharSignature) return;
  faCharSignature = sig;
  list.textContent = '';
  chars.forEach(function (c) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className =
      'fa-character-btn' +
      (c.selected ? ' fa-character-selected' : '') +
      (c.unlocked ? '' : ' fa-character-locked');
    b.setAttribute('aria-pressed', c.selected ? 'true' : 'false');
    b.disabled = !c.unlocked;
    b.textContent = c.unlocked
      ? c.name
      : '🔒 ' + c.name + ' (' + c.unlock + ' m)';
    b.addEventListener('click', function () {
      if (
        game &&
        typeof game.selectCharacter === 'function' &&
        game.selectCharacter(c.id)
      ) {
        renderFaCharacters();
      }
    });
    list.appendChild(b);
  });
  const note = $('fa-characters-note');
  if (note) {
    const locked = chars.filter(function (c) {
      return !c.unlocked;
    });
    note.textContent = locked.length
      ? 'Next runner: ' + locked[0].name + ' at ' + locked[0].unlock + ' m best.'
      : 'All runners unlocked!';
  }
}

/* Gym Simulator shop (per-game upgrade 2026-12-09). The game exposes
   getShop() (prices live there, next to the buy methods); this renders
   the shop row in the gym panel from the live game instance. A signature
   guard keeps it cheap: it only rebuilds the buttons when coins or
   ownership actually changed. Unaffordable buttons stay clickable so the
   game's own "Not enough coins" toast can explain the price; only owned /
   maxed items are disabled. Called on every gym boot and on every coin
   change while the gym is active. */
let gymShopSignature = '';
function renderGymShop() {
  const list = $('gym-shop-list');
  if (!list) return;
  if (
    !game ||
    activeGame !== 'gym-simulator' ||
    typeof game.getShop !== 'function'
  ) {
    if (gymShopSignature !== '') {
      list.textContent = '';
      gymShopSignature = '';
    }
    return;
  }
  let shop = null;
  try {
    shop = game.getShop();
  } catch (_e) {
    return;
  }
  if (!shop || !Array.isArray(shop.items)) return;
  const sig =
    shop.items
      .map(function (it) {
        return it.id + ':' + (it.owned ? 1 : 0) + ':' + it.price;
      })
      .join('|') + '|coins:' + shop.coins;
  if (sig === gymShopSignature) return;
  gymShopSignature = sig;
  list.textContent = '';
  shop.items.forEach(function (it) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className =
      'gym-shop-btn' +
      (it.owned ? ' gym-shop-owned' : '') +
      (it.owned || shop.coins >= it.price ? '' : ' gym-shop-poor');
    b.disabled = it.owned;
    b.textContent = it.owned
      ? '✓ ' + it.name + ' — ' + it.detail
      : it.name + ' — ' + it.detail + ' · 🪙' + it.price;
    b.addEventListener('click', function () {
      if (!game) return;
      try {
        if (it.kind === 'unlock') game.buyUnlock(it.id);
        else game.buyUpgrade(it.id);
      } catch (_e) {
        /* the game toasts failures itself */
      }
      renderGymShop();
    });
    list.appendChild(b);
  });
  const note = $('gym-shop-note');
  if (note) {
    note.textContent =
      'Your coins: 🪙' +
      shop.coins +
      ' — earn more by finishing sets and challenges.';
  }
}

// AAA redesign 2026-12-09: immersive mode — while a game runs, the
// shell adds ge-playing to #game-root (CSS hides the game cards) and to
// <body> (CSS hides the missions / progress / About sections, which live
// outside #game-root). Header controls + pause stay reachable.
function setPlayingClass(on) {
  const root = $('game-root');
  if (root) root.classList.toggle('ge-playing', on);
  try { document.body.classList.toggle('ge-playing', on); } catch (_e) { /* ignore */ }
}

/* ---------- stage sidebar + card bests (AAA redesign 2026-12-09) ---------- */

const STAGE_SIDE_INFO = {
  'gym-simulator': {
    title: 'Gym Simulator',
    objectives: ['Move with WASD, the arrow keys or the joystick', 'Walk up to a machine and press Interact', 'Finish a set of 10 reps', 'Run on the treadmill', 'Finish a daily challenge'],
    controls: 'WASD / arrows to move, E to interact, Space to jump or rep, Esc to pause, F for fullscreen.',
  },
  'bodybuilding': {
    title: 'Bodybuilding Champion',
    objectives: ['Pick a muscle group (keys 1–5)', 'Stop the marker in the green zone for Perfect (+3)', 'Finish a 10-rep set to earn coins', 'Train 3+ muscle groups to enter the competition', 'Score 150+ to win the trophy'],
    controls: 'Keys 1–5 pick a muscle, Space or REP to stop the marker, Esc to pause.',
  },
  'workout-challenge': {
    title: 'Extreme Workout Challenge',
    objectives: ['Hit the green zone for a Perfect rep (+2)', 'Build a 10-combo for +5 bonus points', 'Reach combo 10 for POWER mode (next 5 reps pay double)', 'Finish the round to earn coins', 'Survive the HIIT rounds every 3rd round'],
    controls: 'Space or REP in time with the marker, Esc to pause.',
  },
  'fitness-adventure': {
    title: 'Fitness Adventure',
    objectives: ['Jump the cones, hurdles, benches, puddles, racks and kettlebells', 'Grab coins (+1) and shakes (+5)', 'Grab a power-up disc after 200 m', '3 hits ends the run — beat your best distance', 'Every 250 m the course changes and speeds up'],
    controls: 'Space / Up / W to jump, tap JUMP or the game area on mobile, Esc to pause.',
  },
};

function stageSideProgressText(id) {
  try {
    if (id === 'gym-simulator') {
      const sim = readJson('ge_gym_sim_settings', {});
      return 'Total reps: ' + (sim.totalReps || 0) + ' · Coins: ' + loadCoins();
    }
    if (id === 'bodybuilding') {
      const bb = readJson('ge_gym_bodybuilding', {});
      return 'Best score: ' + (bb.bestScore || 0) + ' · Competitions won: ' + (bb.compWins || 0);
    }
    if (id === 'workout-challenge') {
      const wc = readJson('ge_gym_challenge', {});
      return 'Best round: ' + (wc.bestRound || 0) + ' pts · Day streak: ' + (wc.streak || 0);
    }
    if (id === 'fitness-adventure') {
      const adv = readJson('ge_gym_adventure', {});
      return 'Best distance: ' + (adv.best || 0) + ' m · Total runs: ' + (adv.totalRuns || 0);
    }
  } catch (_e) { /* fall through */ }
  return 'No progress yet — play to earn coins.';
}

function updateStageSide() {
  const info = STAGE_SIDE_INFO[activeGame];
  if (!info) return;
  const title = $('stage-side-title');
  if (title) title.textContent = info.title;
  const status = $('stage-side-status');
  if (status) {
    status.textContent = running
      ? info.title + ' is running — good luck!'
      : 'Pick a game card above, then press Play.';
  }
  const list = $('stage-side-objectives');
  if (list) {
    list.textContent = '';
    info.objectives.forEach(function (text) {
      const li = document.createElement('li');
      li.textContent = text;
      list.appendChild(li);
    });
  }
  const prog = $('stage-side-progress');
  if (prog) prog.textContent = stageSideProgressText(activeGame);
  const controls = $('stage-side-controls');
  if (controls) controls.textContent = info.controls;
}

// Best/progress line on each game card (filled from the saves; read-only).
function updateCardBests() {
  const set = function (gameId, text) {
    try {
      const el = document.querySelector('[data-best-for="' + gameId + '"]');
      if (el) el.textContent = text;
    } catch (_e) { /* ignore */ }
  };
  try {
    const sim = readJson('ge_gym_sim_settings', {});
    set('gym-simulator', (sim.totalReps || 0) ? (sim.totalReps + ' total reps') : 'No sets yet');
    const bb = readJson('ge_gym_bodybuilding', {});
    set('bodybuilding', 'Best ' + (bb.bestScore || 0));
    const wc = readJson('ge_gym_challenge', {});
    set('workout-challenge', 'Best ' + (wc.bestRound || 0) + ' pts');
    const adv = readJson('ge_gym_adventure', {});
    set('fitness-adventure', 'Best ' + (adv.best || 0) + ' m');
  } catch (_e) { /* best lines stay at their defaults */ }
}

/* Gym character picker (AAA redesign 2026-12-09, worker C API).
   The gym game exposes getCharacterOptions()/selectCharacter(id) — this
   renders the picker in the stage sidebar from the live game instance.
   Fully guarded: if the game does not expose the API yet (worker C runs
   in parallel), the picker stays empty and nothing breaks. Called on
   every gym boot and on every coin change while the gym is active. */
let gymCharSignature = '';
function renderGymCharacterPicker() {
  const list = $('ge-character-list');
  if (!list) return;
  if (
    !game ||
    activeGame !== 'gym-simulator' ||
    typeof game.getCharacterOptions !== 'function'
  ) {
    if (gymCharSignature !== '') {
      list.textContent = '';
      gymCharSignature = '';
      const note = $('ge-character-note');
      if (note) note.textContent = '';
    }
    return;
  }
  let options = null;
  try {
    options = game.getCharacterOptions();
  } catch (_e) {
    return;
  }
  if (!options || !Array.isArray(options)) return;
  const sig = options
    .map(function (c) {
      return c.id + ':' + (c.unlocked ? 1 : 0) + ':' + (c.selected ? 1 : 0);
    })
    .join('|');
  if (sig === gymCharSignature) return;
  gymCharSignature = sig;
  list.textContent = '';
  options.forEach(function (c) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className =
      'ge-character-btn' +
      (c.selected ? ' ge-character-selected' : '') +
      (c.unlocked ? '' : ' ge-character-locked');
    b.setAttribute('aria-pressed', c.selected ? 'true' : 'false');
    b.disabled = !c.unlocked;
    b.textContent = c.unlocked ? c.name : c.name + ' (' + (c.unlock || 'locked') + ')';
    b.addEventListener('click', function () {
      if (
        game &&
        typeof game.selectCharacter === 'function' &&
        game.selectCharacter(c.id)
      ) {
        renderGymCharacterPicker();
      }
    });
    list.appendChild(b);
  });
  const note = $('ge-character-note');
  if (note) {
    const locked = options.filter(function (c) { return !c.unlocked; });
    note.textContent = locked.length
      ? 'Next athlete: ' + locked[0].name + ' — ' + (locked[0].unlock || 'keep playing to unlock') + '.'
      : 'All athletes unlocked!';
  }
}

// Enhancement (Worker A): subtle "♪ Music" pill in the HUD, visible
// only while a background music loop is actually playing and not muted.
// Called from updateHudCoins (runs on every coin change and on init) and
// from the play/pause paths, so it never goes stale.
function updateMusicIndicator() {
  const el = $('hud-music');
  if (!el) return;
  try {
    // Rebuild 2026-12-09: the pill used to stay on while muted (the loop
    // keeps "playing" with the master gain at 0) — hide it when muted.
    el.hidden = !audio.isMusicPlaying() || audio.muted;
  } catch (_e) {
    el.hidden = true;
  }
}

function updateHudCoins(total) {
  totalCoins = total;
  if (total !== lastCoinsShown) {
    const el = $('hud-coins');
    if (el) el.textContent = String(total);
    // Every game's panel carries a [data-coins-display] pill showing the
    // same shared wallet balance (the coin emoji is a sibling, so writing
    // the number here never wipes it).
    try {
      document.querySelectorAll('[data-coins-display]').forEach(function (n) {
        n.textContent = String(total);
      });
    } catch (_e) {
      /* selector unavailable — the main HUD pill above still updates */
    }
    lastCoinsShown = total;
  }
  let level = levelFromCoins(total);
  // AAA redesign 2026-12-09: the HUD level is ALWAYS the coin-based
  // level (LEVEL_THRESHOLDS [0,250,750,2000]). Fitness Adventure's
  // getState().level is best-distance-based and used to override it on
  // the FA tab, so the same wallet showed a different level per tab.
  if (level !== lastLevelShown) {
    const el = $('hud-level');
    if (el) el.textContent = 'Level ' + level;
    lastLevelShown = level;
  }
  // Coins feed the "earn 20 coins" mission and the progress bests.
  renderMissions();
  renderProgress();
  updateCardBests();
  updateStageSide();
  updateMusicIndicator();
}

/* ---------- daily missions + progress (shared, shell-owned) ---------- */

const MISSIONS_KEY = 'ge_gym_missions';
// Last-seen totals, updated on every mission read: the day-rollover
// snapshot below uses THESE, not the live totals. A new day's state can be
// created mid-day (e.g. new code first running after a deploy, or the app
// opened late), and snapshotting the live totals then would silently eat
// the play that already happened today (seen live after PR #98: a 10-rep
// set stayed 0/10 because the snapshot was taken after the set).
const MISSIONS_META_KEY = 'ge_gym_missions_meta';
const MISSION_DEFS = [
  {
    id: 'gym-set',
    text: 'Complete a Gym Simulator set (10 reps)',
    reward: 15,
    progress: function (state) {
      return Math.min(10, Math.max(0, state.totalReps - state.snap.reps));
    },
    target: 10,
    done: function (state) {
      return state.totalReps - state.snap.reps >= 10;
    },
  },
  {
    id: 'earn-coins',
    text: 'Earn 20 coins today',
    reward: 10,
    progress: function (state) {
      return Math.min(20, Math.max(0, state.coins - state.snap.coins));
    },
    target: 20,
    done: function (state) {
      return state.coins - state.snap.coins >= 20;
    },
  },
  {
    id: 'run-250',
    text: 'Run 250 m in one Fitness Adventure run',
    reward: 20,
    // Best run of the day, not the last run: a shorter run after a 250 m
    // run must not drag the mission back (Worker B keeps
    // bestRunToday {distance, date} in the FA save; a stale date reads 0).
    progress: function (state) {
      return state.bestRunToday &&
        state.bestRunToday.date === state.today &&
        state.bestRunToday.distance
        ? Math.min(250, state.bestRunToday.distance)
        : 0;
    },
    target: 250,
    done: function (state) {
      return Boolean(
        state.bestRunToday &&
          state.bestRunToday.date === state.today &&
          state.bestRunToday.distance >= 250
      );
    },
  },
  {
    id: 'bb-train',
    text: 'Train 2 muscle groups in Bodybuilding',
    reward: 10,
    progress: function (state) {
      return Math.min(2, Math.max(0, state.bbTrained - state.snap.bbTrained));
    },
    target: 2,
    done: function (state) {
      return state.bbTrained - state.snap.bbTrained >= 2;
    },
  },
  {
    id: 'wc-score',
    text: 'Score 50 in one Workout Challenge round',
    reward: 10,
    progress: function (state) {
      return Math.min(50, Math.max(0, state.wcBest - state.snap.wcBest));
    },
    target: 50,
    done: function (state) {
      return state.wcBest - state.snap.wcBest >= 50;
    },
  },
];

const ACHIEVEMENT_LABELS = {
  'first-workout': 'First workout complete',
  'reps-100': '100 total reps',
  'all-equipment': 'Used all equipment',
  'points-100': 'First 100 muscle points',
  'combo-10': 'Combo x10',
  'first-set': 'First set complete',
  'balanced': 'Balanced physique — all muscles 50+',
  'comp-win': 'Competition won',
  'hiit-survivor': 'HIIT survivor',
  'first-50-round': 'First 50-point round',
  'combo-20': 'Combo x20',
  'perfect-50': '50 perfect reps',
  'physique-80': 'Physique 80 — elite',
  'trophy-3': '3 competition wins',
  'rival-beaten': 'Beat your rival',
  'cosmetic-headband': 'Unlocked: Headband',
  'cosmetic-gold-belt': 'Unlocked: Gold Belt',
  'cosmetic-cape': 'Unlocked: Champion Cape',
  'cosmetic-wristbands': 'Unlocked: Wristbands',
  'cosmetic-sunglasses': 'Unlocked: Sunglasses',
  'daily-goal': 'Daily goal smashed',
  'first-500': 'First 500 m run',
  'club-1000': '1,000 m club',
  'first-powerup': 'First power-up grabbed',
  'shield-save': 'Shield saved a run',
  'club-2000': '2,000 m club',
  'shakes-10': '10 shakes in one run',
};

function todayStr() {
  const d = new Date();
  return (
    d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch (_e) {
    return fallback;
  }
}

/* Live cumulative totals behind the two round-2 missions (X4).
   BB: number of muscle groups trained (the BB save's `trained` set,
   true = that group has scored a point). WC: best round score.
   Both are cumulative, so the day baseline is the last-seen meta value,
   exactly like reps/coins — never the live total (PR #99 fix). */
function liveBbTrained() {
  const bb = readJson('ge_gym_bodybuilding', {});
  const trained = bb && typeof bb.trained === 'object' ? bb.trained : null;
  if (!trained) return 0;
  let n = 0;
  for (const k in trained) if (trained[k]) n++;
  return n;
}

function liveWcBest() {
  const wc = readJson('ge_gym_challenge', {});
  return typeof wc.bestRound === 'number' ? wc.bestRound : 0;
}

function loadMissionState() {
  const today = todayStr();
  let stored = readJson(MISSIONS_KEY, null);
  if (!stored || stored.date !== today) {
    stored = {
      date: today,
      snapshot: { reps: 0, coins: 0, bbTrained: 0, wcBest: 0 },
      claimed: {},
    };
    // Snapshot the day's starting totals from the last-seen record (see
    // MISSIONS_META_KEY), NOT the live totals: this state can be created
    // mid-day, after play already happened, and the live totals would bake
    // that play into the baseline (progress 0/10 after a set — seen live
    // after PR #98). With no last-seen record (first run ever) the live
    // totals are the only baseline available. Math.min guards a save reset.
    try {
      const meta = readJson(MISSIONS_META_KEY, null);
      const sim = readJson('ge_gym_sim_settings', {});
      const liveReps =
        typeof sim.totalReps === 'number' ? sim.totalReps : 0;
      const liveCoins = loadCoins();
      const liveBb = liveBbTrained();
      const liveWc = liveWcBest();
      stored.snapshot.reps =
        meta && typeof meta.reps === 'number'
          ? Math.min(meta.reps, liveReps)
          : liveReps;
      stored.snapshot.coins =
        meta && typeof meta.coins === 'number'
          ? Math.min(meta.coins, liveCoins)
          : liveCoins;
      stored.snapshot.bbTrained =
        meta && typeof meta.bbTrained === 'number'
          ? Math.min(meta.bbTrained, liveBb)
          : liveBb;
      stored.snapshot.wcBest =
        meta && typeof meta.wcBest === 'number'
          ? Math.min(meta.wcBest, liveWc)
          : liveWc;
    } catch (_e) {
      /* snapshots stay 0 */
    }
    try {
      localStorage.setItem(MISSIONS_KEY, JSON.stringify(stored));
    } catch (_e) {
      /* missions still render from memory */
    }
  } else if (!stored.snapshot) {
    stored.snapshot = { reps: 0, coins: 0, bbTrained: 0, wcBest: 0 };
  } else if (
    typeof stored.snapshot.bbTrained !== 'number' ||
    typeof stored.snapshot.wcBest !== 'number'
  ) {
    // Mid-day deploy of the round-2 code: today's state was created by
    // the old code, so its snapshot has no bbTrained/wcBest fields.
    // Fill them from the last-seen meta (or the live totals when there is
    // no meta), the same fallback the new-day snapshot uses — never leave
    // them undefined, or the new missions would render NaN.
    try {
      const meta = readJson(MISSIONS_META_KEY, null);
      if (typeof stored.snapshot.bbTrained !== 'number') {
        const liveBb = liveBbTrained();
        stored.snapshot.bbTrained =
          meta && typeof meta.bbTrained === 'number'
            ? Math.min(meta.bbTrained, liveBb)
            : liveBb;
      }
      if (typeof stored.snapshot.wcBest !== 'number') {
        const liveWc = liveWcBest();
        stored.snapshot.wcBest =
          meta && typeof meta.wcBest === 'number'
            ? Math.min(meta.wcBest, liveWc)
            : liveWc;
      }
      localStorage.setItem(MISSIONS_KEY, JSON.stringify(stored));
    } catch (_e) {
      /* missions still render; progress clamps below */
    }
  }
  // A truncated save (or an old one) can lack `claimed` entirely — default
  // it before anything reads it, or every coin update that touches
  // mission state throws.
  if (!stored.claimed || typeof stored.claimed !== 'object') stored.claimed = {};
  return stored;
}

function saveMissionState(state) {
  try {
    localStorage.setItem(MISSIONS_KEY, JSON.stringify(state));
  } catch (_e) {
    /* best-effort */
  }
}

function missionProgress() {
  const stored = loadMissionState();
  const sim = readJson('ge_gym_sim_settings', {});
  const adv = readJson('ge_gym_adventure', {});
  const totalReps = typeof sim.totalReps === 'number' ? sim.totalReps : 0;
  const coins = loadCoins();
  const bbTrained = liveBbTrained();
  const wcBest = liveWcBest();
  // Remember the latest totals: the next day-rollover snapshot uses these
  // as the baseline (see MISSIONS_META_KEY), so play that happens before
  // the new day's state is first created still counts.
  try {
    localStorage.setItem(
      MISSIONS_META_KEY,
      JSON.stringify({ reps: totalReps, coins: coins, bbTrained: bbTrained, wcBest: wcBest })
    );
  } catch (_e) {
    /* best-effort */
  }
  // Defensive: a snapshot that somehow still lacks the round-2 fields
  // falls back to the live totals (progress 0), never NaN.
  const snap = Object.assign({}, stored.snapshot);
  if (typeof snap.bbTrained !== 'number') snap.bbTrained = bbTrained;
  if (typeof snap.wcBest !== 'number') snap.wcBest = wcBest;
  if (typeof snap.reps !== 'number') snap.reps = totalReps;
  if (typeof snap.coins !== 'number') snap.coins = coins;
  return {
    stored: stored,
    state: {
      today: stored.date,
      snap: snap,
      claimed: stored.claimed,
      totalReps: totalReps,
      coins: coins,
      lastRun: adv.lastRun || null,
      bestRunToday: adv.bestRunToday || null,
      bbTrained: bbTrained,
      wcBest: wcBest,
    },
  };
}

let lastMissionSig = '';
function renderMissions() {
  const list = $('missions-list');
  if (!list) return;
  const ctx = missionProgress();
  // Rebuild only when something the missions show actually changed
  // (updateHudCoins calls this on every coin change).
  const sig = [
    ctx.stored.date,
    ctx.state.totalReps,
    ctx.state.coins,
    ctx.state.lastRun ? ctx.state.lastRun.distance : 0,
    ctx.state.lastRun ? ctx.state.lastRun.date : '',
    ctx.state.bestRunToday ? ctx.state.bestRunToday.distance : 0,
    ctx.state.bestRunToday ? ctx.state.bestRunToday.date : '',
    ctx.state.bbTrained,
    ctx.state.wcBest,
    JSON.stringify(ctx.stored.claimed),
  ].join('|');
  if (sig === lastMissionSig) return;
  lastMissionSig = sig;
  while (list.firstChild) list.removeChild(list.firstChild);
  MISSION_DEFS.forEach(function (def) {
    const done = def.done(ctx.state);
    const claimed = Boolean(ctx.stored.claimed[def.id]);
    const li = document.createElement('li');
    li.className = 'mission-row' + (claimed ? ' mission-claimed' : '');
    const label = document.createElement('span');
    label.className = 'mission-text';
    label.textContent = def.text + ' — +' + def.reward + ' coins';
    li.appendChild(label);
    const prog = document.createElement('span');
    prog.className = 'mission-progress';
    prog.textContent = def.progress(ctx.state) + ' / ' + def.target;
    li.appendChild(prog);
    const bar = document.createElement('span');
    bar.className = 'mission-bar';
    const fill = document.createElement('span');
    fill.className = 'mission-bar-fill';
    fill.style.width =
      Math.round((def.progress(ctx.state) / def.target) * 100) + '%';
    bar.appendChild(fill);
    li.appendChild(bar);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-primary mission-claim-btn';
    btn.setAttribute('data-mission', def.id);
    btn.disabled = !done || claimed;
    btn.textContent = claimed ? 'Claimed' : done ? 'Claim' : 'Not yet';
    btn.addEventListener('click', function () {
      claimMission(def.id);
    });
    li.appendChild(btn);
    list.appendChild(li);
  });
}

function claimMission(id) {
  const ctx = missionProgress();
  const def = MISSION_DEFS.filter(function (d) { return d.id === id; })[0];
  if (!def) return;
  if (ctx.stored.claimed[id]) return;
  if (!def.done(ctx.state)) return;
  ctx.stored.claimed[id] = true;
  saveMissionState(ctx.stored);
  addCoins(def.reward);
  updateHudCoins(loadCoins());
  showToast('Mission complete! +' + def.reward + ' coins.', 3000);
  renderMissions();
  renderProgress();
}

let lastProgressSig = '';
function renderProgress() {
  const bests = $('progress-bests');
  const achEl = $('progress-achievements');
  if (!bests && !achEl) return;
  const sim = readJson('ge_gym_sim_settings', {});
  const bb = readJson('ge_gym_bodybuilding', {});
  const wc = readJson('ge_gym_challenge', {});
  const adv = readJson('ge_gym_adventure', {});
  const best = readJson('ge_gym_best', {});
  const sig = JSON.stringify([loadCoins(), sim, bb, wc, adv, best]);
  if (sig === lastProgressSig) return;
  lastProgressSig = sig;
  if (bests) {
    while (bests.firstChild) bests.removeChild(bests.firstChild);
    const setTimes = [
      best['curl-30'] ? 'Curls ' + best['curl-30'] + 's' : null,
      best['bench-30'] ? 'Bench ' + best['bench-30'] + 's' : null,
      best['squat-30'] ? 'Squats ' + best['squat-30'] + 's' : null,
    ].filter(Boolean).join(', ');
    const rows = [
      ['Coins', String(loadCoins())],
      ['Gym Simulator total reps', String(sim.totalReps || 0)],
      ['Gym Simulator best set times', setTimes || '—'],
      ['Bodybuilding best score', String(bb.bestScore || 0)],
      ['Bodybuilding competitions won', String(bb.compWins || 0)],
      ['Workout Challenge best round', String(wc.bestRound || 0) + ' pts'],
      ['Workout Challenge best total', String(wc.bestTotal || 0) + ' pts'],
      ['Workout Challenge day streak', String(wc.streak || 0)],
      ['Fitness Adventure best distance', String(adv.best || 0) + ' m'],
      ['Fitness Adventure total runs', String(adv.totalRuns || 0)],
    ];
    rows.forEach(function (row) {
      const p = document.createElement('p');
      p.className = 'progress-row';
      const k = document.createElement('span');
      k.className = 'progress-key';
      k.textContent = row[0];
      const v = document.createElement('span');
      v.className = 'progress-val';
      v.textContent = row[1];
      p.appendChild(k);
      p.appendChild(v);
      bests.appendChild(p);
    });
  }
  if (achEl) {
    while (achEl.firstChild) achEl.removeChild(achEl.firstChild);
    const all = []
      .concat(sim.achievements || [])
      .concat(bb.achievements || [])
      .concat(wc.achievements || [])
      .concat(adv.achievements || []);
    const seen = {};
    const unique = all.filter(function (id) {
      if (seen[id]) return false;
      seen[id] = true;
      return true;
    });
    if (!unique.length) {
      const li = document.createElement('li');
      li.textContent = 'No achievements yet — play a game to earn your first.';
      achEl.appendChild(li);
    } else {
      unique.forEach(function (id) {
        const li = document.createElement('li');
        li.textContent = ACHIEVEMENT_LABELS[id] || id;
        achEl.appendChild(li);
      });
    }
  }
}

/* ---------- game state helpers ---------- */

// The shell tracks running/paused, but games 2-4 start themselves from
// their own Play buttons, so the shell also consults the live game
// before pausing or forwarding keys. Field names differ per game:
// gym/BB/WC expose .running (+ ._paused for BB/WC); FA exposes
// .running + .paused + .state ('idle' | 'running' | 'over').
function gameIsRunning() {
  if (!game) return false;
  try {
    if (activeGame === 'fitness-adventure') {
      return game.running === true && game.state === 'running';
    }
    return game.running === true;
  } catch (_e) {
    return running;
  }
}

function gameIsPaused() {
  if (!game) return false;
  try {
    if (typeof game._paused === 'boolean') return game._paused;
    if (typeof game.paused === 'boolean') return game.paused;
  } catch (_e) {
    /* fall through */
  }
  return paused;
}

/* ---------- game hooks (per-game contract) ---------- */

function makeHooks() {
  return {
    audio: audio,
    onCoins: function (total) {
      updateHudCoins(total);
      // A run-end coin award can unlock a new FA runner; refresh the
      // picker (signature-guarded, so mid-run coin collects are no-ops).
      if (activeGame === 'fitness-adventure') renderFaCharacters();
      // Coin changes also re-price the Gym Shop buttons.
      if (activeGame === 'gym-simulator') {
        renderGymShop();
        renderGymCharacterPicker();
      }
    },
    onToast: function (msg) {
      if (msg) showToast(msg, 2500);
    },
    // The prompt + exercise panel live in the gym panel only. Workout
    // Challenge also calls onExercise per rep (total 0, uncapped reps) —
    // showing the gym panel for that would read "Reps: N / 0", so both
    // hooks are gym-only.
    onPrompt: function (text) {
      if (activeGame !== 'gym-simulator') return;
      const prompt = $('prompt');
      if (!prompt) return;
      if (text) {
        prompt.textContent = text;
        show(prompt);
      } else {
        hide(prompt);
      }
      const interactBtn = $('btn-interact');
      if (interactBtn) {
        // Mobile Interact button is visible only while a prompt is showing.
        if (text) interactBtn.classList.remove('overlay-hidden');
        else interactBtn.classList.add('overlay-hidden');
      }
    },
    onExercise: function (state) {
      if (activeGame !== 'gym-simulator') return;
      const panel = $('exercise-panel');
      if (!panel) return;
      if (!state) {
        exercising = false;
        lastGymRepCount = -1;
        const rb = $('btn-rep');
        if (rb) rb.disabled = false;
        hide(panel);
        hide($('rep-timing'));
        hide($('challenge-countdown'));
        updateGymObjectives();
        showGymChallenges();
        return;
      }
      exercising = true;
      show(panel);
      const reps = typeof state.reps === 'number' ? state.reps : state.count || 0;
      const total = state.total || state.target || REPS_PER_SET;
      const label = state.label || 'Reps';
      const count = $('rep-count');
      if (count) {
        count.textContent = label + ': ' + reps + ' / ' + total;
        // Per-rep pop (rebuild 2026-12-09): the same scale-yoyo pop WC
        // and BB got in PR #103 — the most-pressed button in the game
        // finally answers visibly. Only on a new rep (the game also
        // pushes onExercise once per second for the challenge countdown
        // and per metre on the treadmill — those must not pop).
        if (label !== 'Distance' && reps > lastGymRepCount) {
          try {
            count.classList.remove('ge-pop');
            void count.offsetWidth;
            count.classList.add('ge-pop');
          } catch (_e) { /* ignore */ }
        }
        lastGymRepCount = reps;
      }
      // Finish-set relabel: on the treadmill the button ends a run, and
      // the game says so instead of silently forfeiting it.
      const finishBtn = $('btn-finish-set');
      if (finishBtn) finishBtn.textContent = label === 'Distance' ? 'End run' : 'Finish set';
      const feedback = $('rep-feedback');
      if (feedback) {
        const remaining = total - reps;
        if (reps >= total) {
          feedback.textContent =
            label === 'Distance' ? 'Run complete — nice work!' : 'Set complete — nice work!';
        } else if (remaining === 1) {
          feedback.textContent = label === 'Distance' ? 'Almost there!' : 'Last rep!';
        } else if (remaining <= 3) {
          feedback.textContent = remaining + ' to go!';
        } else if (reps * 2 >= total) {
          feedback.textContent = 'Halfway there!';
        } else {
          feedback.textContent = '';
        }
      }
      // AAA redesign (integration): disable the Rep button during a
      // stamina breather (game ignores presses regardless). The timeout
      // re-enables it when the breather ends even if no further
      // onExercise push arrives in the meantime.
      const repBtn = $('btn-rep');
      if (repBtn) {
        const breather = typeof state.breatherMs === 'number' ? state.breatherMs : 0;
        if (breather > 0) {
          repBtn.disabled = true;
          if (breatherTimer) clearTimeout(breatherTimer);
          breatherTimer = setTimeout(function () {
            const b = $('btn-rep');
            if (b) b.disabled = false;
          }, breather);
        } else {
          repBtn.disabled = false;
        }
      }
      updateGymObjectives();
      // Rep progress ring (rebuild 2026-12-09): the old code called
      // getTotalLength() on the <svg> itself (no such method) and read an
      // 'r' attribute the svg lacks, so the ring never filled. The
      // foreground circle now carries the id and the length comes from it.
      const ringFg = $('rep-ring-fg');
      if (ringFg) {
        let circumference = 0;
        try {
          circumference = ringFg.getTotalLength();
        } catch (_e) {
          const r = parseFloat(ringFg.getAttribute('r') || '0');
          circumference = 2 * Math.PI * r;
        }
        if (circumference > 0) {
          ringFg.style.strokeDasharray = String(circumference);
          ringFg.style.strokeDashoffset = String(
            circumference * (1 - Math.min(1, reps / total))
          );
        }
      }
      // Rhythm window (rebuild 2026-12-09): a thin timing bar under the
      // rep count — the green zone is the 0.4–1.8 s rhythm window, the
      // gold marker is the gap before the last rep, and the streak counts
      // consecutive in-window reps. Hidden on the treadmill.
      const timing = $('rep-timing');
      if (timing) {
        if (state.repWindowMs && state.repWindowMs.length === 2) {
          show(timing);
          const scale = 2000; // ms across the whole bar
          const win = $('rep-timing-window');
          if (win) {
            win.style.left = (state.repWindowMs[0] / scale * 100) + '%';
            win.style.width = ((state.repWindowMs[1] - state.repWindowMs[0]) / scale * 100) + '%';
          }
          const marker = $('rep-timing-marker');
          if (marker) {
            const gap = typeof state.repGapMs === 'number' ? state.repGapMs : 0;
            marker.style.left = (Math.max(0, Math.min(scale, gap)) / scale * 100) + '%';
          }
          const streakEl = $('rep-timing-streak');
          if (streakEl) streakEl.textContent = (state.repStreak || 0) >= 2 ? 'Rhythm ×' + state.repStreak : '';
        } else {
          hide(timing);
        }
      }
      // Challenge countdown (rebuild 2026-12-09): the remaining seconds
      // of a timed challenge, pushed once per second by the game.
      const cd = $('challenge-countdown');
      if (cd) {
        if (typeof state.challengeRemainingS === 'number') {
          cd.textContent = '⏱ Challenge: ' + state.challengeRemainingS + ' s left';
          show(cd);
        } else {
          hide(cd);
        }
      }
    },
    onAchievement: function (_id, text) {
      if (text) showAchievement(text);
    },
  };
}

/* ---------- game lifecycle ---------- */

function applyQuality() {
  try {
    if (game && typeof game.setQuality === 'function') {
      // Honour the lower of the shell's stored quality and the game's own
      // persisted quality, so an adaptive step-down (game lowers itself
      // when FPS is low) survives a reload instead of being re-raised.
      const order = { low: 0, medium: 1, high: 2 };
      const gq = game.quality;
      const use =
        (order[gq] === undefined ? 2 : order[gq]) <
        (order[settings.quality] === undefined ? 1 : order[settings.quality])
          ? gq
          : settings.quality;
      game.setQuality(use);
    }
  } catch (_e) {
    /* quality is best-effort */
  }
}

function showInstructions(id) {
  const reg = GAME_REGISTRY[id || activeGame];
  if (!reg) return;
  const el = $(reg.overlayId);
  if (el) el.classList.remove(reg.overlayHiddenClass);
  if ((id || activeGame) === 'gym-simulator') updateGymObjectives();
}

// Gym tutorial objectives + challenge buttons (instructions overlay).
function updateGymObjectives() {
  if (activeGame !== 'gym-simulator' || !game) return;
  let obj = null;
  try {
    if (typeof game.getObjectives === 'function') obj = game.getObjectives();
  } catch (_e) {
    return;
  }
  if (!obj) return;
  const list = $('gym-objectives');
  if (!list || typeof list.querySelectorAll !== 'function') return;
  list.querySelectorAll('li[data-objective]').forEach(function (li) {
    const key = li.getAttribute('data-objective');
    li.classList.toggle('done', Boolean(obj[key]));
  });
}

function showGymChallenges() {
  const block = $('gym-challenges');
  if (!block) return;
  const active = game && (game.challenge || game.pendingChallenge);
  if (!active) block.classList.remove('overlay-hidden');
}

function hideGymChallenges() {
  const block = $('gym-challenges');
  if (block) block.classList.add('overlay-hidden');
}

let gymChallengesBound = false;
function bindGymChallenges() {
  if (gymChallengesBound) return;
  const block = $('gym-challenges');
  if (!block || typeof block.querySelectorAll !== 'function') return;
  const buttons = block.querySelectorAll('[data-challenge-tier]');
  if (!buttons || !buttons.length) return;
  buttons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!game || typeof game.startChallenge !== 'function') return;
      const tier = parseInt(btn.getAttribute('data-challenge-tier'), 10);
      try {
        if (game.startChallenge(tier)) {
          hideGymChallenges();
          // Start the game so the player can walk straight to the machine.
          startPlaying();
        }
      } catch (_e) {
        /* best-effort */
      }
      btn.blur();
    });
  });
  gymChallengesBound = true;
}

function hideInstructions(id) {
  const reg = GAME_REGISTRY[id || activeGame];
  if (!reg) return;
  const el = $(reg.overlayId);
  if (el) el.classList.add(reg.overlayHiddenClass);
}

// Called once the active game has started (from any path — the shell's
// Play button or the game's own Play button): the shell is now "playing".
// AAA redesign 2026-12-09: refresh the music pill on a 1 s interval
// while a game is playing. Games can stop the music themselves (FA stops
// it on game-over, WC on pause) without telling the shell, so a pill
// refreshed only on coin changes / play / pause goes stale.
function startMusicTimer() {
  stopMusicTimer();
  musicTimer = setInterval(function () {
    if (!running || paused) return;
    updateMusicIndicator();
  }, 1000);
}
function stopMusicTimer() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}

function markPlaying() {
  running = true;
  paused = false;
  hide($('pause-overlay'));
  show($('hud'));
  setPlayingClass(true);
  updateStageSide();
  // Round 2 (X1): background music starts with the game, on the same
  // gesture path. startMusic is a no-op without an AudioContext.
  audio.ensure();
  audio.startMusic(activeGame);
  updateMusicIndicator();
  startMusicTimer();
  if (settings.fpsMeter) startFpsMeter();
}

// Sync the shell's paused flag from a game that pauses itself through its
// own panel button (Workout Challenge's Pause button). Runs after the
// game's own handler, so game._paused already reflects the new state.
function syncPausedFromGame() {
  if (!game || !running) return;
  if (gameIsPaused()) {
    paused = true;
    show($('pause-overlay'));
    stopFpsMeter();
    stopMusicTimer();
    // WC's own Pause button: mirror pauseGame() — stop the music.
    audio.stopMusic();
    updateMusicIndicator();
  } else {
    paused = false;
    hide($('pause-overlay'));
    // WC resumed from its own Pause button: mirror resumeGame().
    audio.ensure();
    audio.startMusic(activeGame);
    updateMusicIndicator();
    startMusicTimer();
    if (settings.fpsMeter) startFpsMeter();
  }
}

// Shell listeners added per game instance (removed again on teardown).
// The game's own Play handler was bound first (in game.init()), so the
// markPlaying listener below runs second — after the game has started.
function bindPlayStateListeners(id) {
  const reg = GAME_REGISTRY[id];
  if (!reg) return;
  const track = function (el, type, fn) {
    if (!el || typeof el.addEventListener !== 'function') return;
    el.addEventListener(type, fn);
    shellBound.push({ el: el, type: type, fn: fn });
  };
  track($(reg.playButtonId), 'click', function () {
    markPlaying();
  });
  if (reg.extraPlayButtonIds) {
    reg.extraPlayButtonIds.forEach(function (bid) {
      track($(bid), 'click', function () {
        markPlaying();
      });
    });
  }
  if (id === 'workout-challenge') {
    track($('wc-btn-pause'), 'click', function () {
      syncPausedFromGame();
    });
  }
}

// Lazy-load + construct + init one game. progress(pct, text) is the gym
// loading screen (optional; other games init too fast to need it).
// Returns the instance, or null when a tab switch / teardown superseded
// this boot while it was loading (the orphan instance is disposed).
async function initGameInstance(id, progress) {
  const reg = GAME_REGISTRY[id];
  if (!reg) throw new Error('Unknown game: ' + id);
  const myToken = bootToken;
  const canvas = $(reg.canvasId);
  if (!canvas) throw new Error('Game canvas (#' + reg.canvasId + ') not found.');
  if (!Ctors[id]) {
    if (typeof progress === 'function') progress(30, 'Loading engine…');
    const mod = await import(reg.modulePath);
    if (myToken !== bootToken) return null;
    const Ctor = mod[reg.className];
    if (typeof Ctor !== 'function') {
      throw new Error(reg.className + ' export not found in ' + reg.modulePath + '.');
    }
    Ctors[id] = Ctor;
  }
  if (typeof progress === 'function') progress(60, 'Loading ' + reg.title + '…');
  game = new Ctors[id](canvas, makeHooks());
  const ret = await game.init();
  if (myToken !== bootToken) {
    const orphan = game;
    game = null;
    try {
      orphan.dispose();
    } catch (_e) {
      /* best-effort */
    }
    return null;
  }
  if (typeof progress === 'function') progress(90, 'Ready…');
  // Gym-only migration toast: init() returns the migrated Muscle Points.
  if (id === 'gym-simulator' && typeof ret === 'number' && ret > 0) {
    showToast(
      'Welcome back! Your ' + ret + ' Muscle Points carried over as ' +
        ret + ' coins.',
      4000
    );
  }
  applyQuality();
  // Show the real shared balance immediately (a game that has not earned
  // anything yet does not call onCoins on init).
  updateHudCoins(loadCoins());
  bindPlayStateListeners(id);
  return game;
}

async function bootGym() {
  const loading = $('loading-screen');
  const instructions = $('instructions-overlay');
  show(loading);
  setLoading(10, 'Loading Gym Simulator…');
  if (!webglAvailable()) {
    hide(loading);
    loadingError(
      'Your browser could not start WebGL, so the 3D gym cannot load. ' +
        'Try a recent version of Chrome, Edge, Firefox or Safari with ' +
        'hardware acceleration turned on.',
      true
    );
    return;
  }
  try {
    const inst = await initGameInstance('gym-simulator', setLoading);
    if (!inst) return; // superseded by a tab switch while loading
  } catch (err) {
    const msg =
      'Gym Simulator could not start: ' +
      (err && err.message ? err.message : 'unknown error') +
      ' Please refresh the page to try again.';
    loadingError(msg, true);
    return;
  }
  hide(loading);
  const title = $('instructions-title');
  const body = $('instructions-body');
  if (title) title.textContent = 'Gym Simulator';
  if (body) {
    body.innerHTML =
      '<p><strong>Goal:</strong> earn coins by working out, upgrade your equipment, and unlock new gym zones.</p>' +
      '<p><strong>Desktop:</strong> WASD / arrow keys to move, mouse to look around (click the game to capture the mouse), E to interact, Space to jump (or REP while exercising), Esc to pause, F for fullscreen.</p>' +
      '<p><strong>Mobile:</strong> left joystick to move, drag the right side of the screen to look around, Interact when prompted, Jump button to jump.</p>';
  }
  // Rebuild 2026-12-09: the instructions overlay used to re-appear on
  // every return to the Gym tab (the game is torn down and re-booted on
  // each tab switch). Show it only on the first boot of the session;
  // returning players go straight to play, and the "?" Help button in
  // the HUD reopens it any time.
  if (!gymInstructionsShownThisSession) {
    gymInstructionsShownThisSession = true;
    show(instructions);
  } else {
    hide(instructions);
  }
  updateGymObjectives();
  bindGymChallenges();
  renderGymShop();
  renderGymCharacterPicker();
}

// Boot any game on first visit to its tab. Games 2-4 carry their own
// instructions overlay inside their panel (shown by their init, and
// re-shown here for Bodybuilding, whose init does not re-show it after a
// previous instance hid it). The user starts them with their own Play
// button; the shell only marks itself playing (see markPlaying).
async function bootGame(id) {
  const reg = GAME_REGISTRY[id];
  if (!reg) return;
  if (id === 'gym-simulator') {
    await bootGym();
    return;
  }
  try {
    const inst = await initGameInstance(id);
    if (!inst) return; // superseded by a tab switch while loading
    showInstructions(id);
    renderFaCharacters();
  } catch (err) {
    showToast(
      reg.title + ' could not start: ' +
        (err && err.message ? err.message : 'unknown error') +
        ' Please refresh the page to try again.',
      5000
    );
  }
}

async function startPlaying() {
  if (running) return;
  // Quit tears the instance down (game === null); Play must re-boot it
  // instead of doing nothing. Without this the Play button is dead after
  // Quit — the gym game had exactly that bug before Phase 2.
  if (!game) {
    try {
      const inst = await initGameInstance(activeGame);
      if (!inst) return; // superseded by a tab switch while loading
    } catch (err) {
      loadingError(
        GAME_REGISTRY[activeGame].title + ' could not start: ' +
          (err && err.message ? err.message : 'unknown error'),
        activeGame === 'gym-simulator'
      );
      return;
    }
  }
  hideInstructions(activeGame);
  audio.ensure();
  audio.play('click');
  try {
    game.start();
  } catch (_e) {
    loadingError(
      GAME_REGISTRY[activeGame].title +
        ' could not start. Please refresh the page.',
      activeGame === 'gym-simulator'
    );
    return;
  }
  markPlaying();
}

function pauseGame() {
  if (!game || !running || paused) return;
  // The game may already have stopped itself (e.g. Fitness Adventure's
  // run ended): do not show the pause overlay over its game-over screen.
  if (!gameIsRunning()) {
    running = false;
    return;
  }
  hide($('settings-panel'));
  try {
    game.pause();
  } catch (_e) {
    /* pause is best-effort */
  }
  audio.stopMusic();
  updateMusicIndicator();
  paused = true;
  show($('pause-overlay'));
  // Rebuild 2026-12-09: hide the exercise panel while paused. The panel
  // (which carries the Calories/Sets goal rows) used to stay visible
  // under the semi-transparent pause overlay, so the goal bars showed
  // twice. The prompt pill is left alone: the game only re-fires it on
  // change, so hiding it here would leave it missing after resume until
  // the player steps away and back.
  hide($('exercise-panel'));
  stopFpsMeter();
  stopMusicTimer();
  if (document.pointerLockElement) {
    try {
      document.exitPointerLock();
    } catch (_e) {
      /* ignore */
    }
  }
}

function resumeGame() {
  if (!game || !running || !paused) return;
  hide($('pause-overlay'));
  audio.ensure();
  audio.play('click');
  try {
    game.resume();
  } catch (_e) {
    /* resume is best-effort */
  }
  paused = false;
  // Restore the exercise panel if a set was in progress when paused
  // (pauseGame hid it; the game re-pushes its state on the next rep,
  // but the panel must be visible immediately, not only after a rep).
  if (exercising && activeGame === 'gym-simulator') show($('exercise-panel'));
  audio.ensure();
  audio.startMusic(activeGame);
  updateMusicIndicator();
  startMusicTimer();
  if (settings.fpsMeter) startFpsMeter();
}

async function restartGame() {
  hide($('pause-overlay'));
  stopGameInstance();
  paused = false;
  running = false;
  if (activeGame === 'gym-simulator') {
    show($('loading-screen'));
    setLoading(10, 'Restarting Gym Simulator…');
    try {
      const inst = await initGameInstance('gym-simulator', setLoading);
      if (!inst) return; // superseded by a tab switch while loading
    } catch (err) {
      loadingError(
        'Gym Simulator could not restart: ' +
          (err && err.message ? err.message : 'unknown error'),
        true
      );
      return;
    }
    hide($('loading-screen'));
    await startPlaying();
    return;
  }
  // Games 2-4 restart back to their instructions overlay; the user
  // presses Play to start the new run (their Play button is game-owned).
  try {
    const inst = await initGameInstance(activeGame);
    if (!inst) return; // superseded by a tab switch while loading
  } catch (err) {
    showToast(
      GAME_REGISTRY[activeGame].title + ' could not restart: ' +
        (err && err.message ? err.message : 'unknown error'),
      5000
    );
    return;
  }
  showInstructions(activeGame);
}

function stopGameInstance() {
  bootToken++;
  stopFpsMeter();
  stopMusicTimer();
  setPlayingClass(false);
  // Round 2 (X1): tab switch / quit / restart stops the music too.
  audio.stopMusic();
  updateMusicIndicator();
  for (let i = 0; i < shellBound.length; i++) {
    try {
      shellBound[i].el.removeEventListener(shellBound[i].type, shellBound[i].fn);
    } catch (_e) {
      /* best-effort */
    }
  }
  shellBound = [];
  if (game) {
    try {
      game.stop();
    } catch (_e) {
      /* stop is best-effort */
    }
    try {
      game.dispose();
    } catch (_e) {
      /* dispose is best-effort */
    }
    game = null;
  }
  running = false;
  paused = false;
  exercising = false;
  hide($('exercise-panel'));
  hide($('prompt'));
  hide($('hud'));
  hide($('pause-overlay'));
  hide($('settings-panel'));
  // A toast fired by the outgoing game (e.g. a hit toast) must not linger
  // on the next game's tab — seen live after PR #98 (an FA hit toast on
  // the Gym tab after a mid-run switch).
  hide($('toast'));
  hide($('achievement-toast'));
  if (document.pointerLockElement) {
    try {
      document.exitPointerLock();
    } catch (_e) {
      /* ignore */
    }
  }
}

function quitToInstructions() {
  stopGameInstance();
  // Re-boot so the game's Play button works: the disposed instance's
  // listeners are gone, and a fresh instance binds them again.
  bootGame(activeGame);
}

/* ---------- tabs ---------- */

function switchTab(target, opts) {
  if (GAMES.indexOf(target) === -1) return;
  if (target === activeGame) return;
  if (!opts || !opts.silent) {
    audio.ensure();
    audio.play('click');
  }
  // Only one game active at a time: fully tear down the active game.
  stopGameInstance();
  document.querySelectorAll('.arcade-tab').forEach(function (tab) {
    const isTarget = tab.getAttribute('data-game') === target;
    tab.classList.toggle('tab-active', isTarget);
    tab.setAttribute('aria-selected', String(isTarget));
    // Roving tabindex: only the selected tab is in the tab order.
    tab.setAttribute('tabindex', isTarget ? '0' : '-1');
  });
  document.querySelectorAll('.game-panel').forEach(function (panel) {
    panel.classList.toggle('panel-active', panel.id === PANEL_IDS[target]);
  });
  activeGame = target;
  updateHudCoins(loadCoins());
  renderMissions();
  renderProgress();
  updateStageSide();
  updateCardBests();
  if (opts && opts.focus) {
    const tab = $('tab-' + target);
    if (tab && typeof tab.focus === 'function') tab.focus();
  }
  bootGame(target);
}

/* ---------- FPS meter (500 ms, never per-frame DOM writes) ---------- */

// AAA redesign 2026-12-09: the FPS meter floated over the Fitness
// Adventure "Run over!" screen. A game-over overlay is visible when the
// FA overlay is shown (fa-hidden removed) while the game is no longer
// running — hide the meter then, and keep it hidden until the next run.
function gameOverOverlayVisible() {
  try {
    const go = $('fa-overlay-gameover');
    if (go && !go.classList.contains('fa-hidden') && !gameIsRunning()) return true;
  } catch (_e) { /* ignore */ }
  return false;
}

function startFpsMeter() {
  const meter = $('fps-meter');
  if (!meter) return;
  if (gameOverOverlayVisible()) return;
  show(meter);
  if (fpsTimer) return;
  fpsTimer = setInterval(function () {
    if (!game || !running || paused) return;
    if (gameOverOverlayVisible()) {
      hide(meter);
      return;
    }
    if (!gameIsRunning()) return;
    let stats = null;
    try {
      stats = game.getStats();
    } catch (_e) {
      return;
    }
    if (!stats) return;
    const set = function (id, value) {
      const el = $(id);
      if (el) el.textContent = String(value);
    };
    set('fps-avg', Math.round(stats.fps || 0));
    set('fps-min', Math.round(stats.fpsMin || 0));
    set('fps-ms', (stats.frameMs || 0).toFixed(1));
    set('fps-calls', stats.calls || 0);
    set('fps-tris', stats.triangles || 0);
  }, 500);
}

function stopFpsMeter() {
  if (fpsTimer) {
    clearInterval(fpsTimer);
    fpsTimer = null;
  }
  const meter = $('fps-meter');
  if (meter) hide(meter);
}

/* ---------- mute / fullscreen / settings ---------- */

function refreshMuteUI() {
  const btn = $('btn-mute');
  if (btn) {
    // Text label, no emoji (AAA redesign: no random emojis in the HUD).
    btn.textContent = audio.muted ? 'Muted' : 'Sound';
    btn.setAttribute('aria-pressed', String(audio.muted));
  }
  const toggle = $('mute-toggle');
  if (toggle) toggle.checked = audio.muted;
}

function toggleMute() {
  audio.ensure();
  audio.setMuted(!audio.muted);
  writeSettings({ muted: audio.muted });
  refreshMuteUI();
  if (!audio.muted) audio.play('click');
}

function toggleFullscreen() {
  // Fullscreen the active game's frame, not always the gym frame.
  const panel = $(PANEL_IDS[activeGame]);
  let frame = null;
  if (panel && typeof panel.querySelector === 'function') {
    frame = panel.querySelector('.game-frame');
  }
  if (!frame) frame = $('game-frame');
  if (!frame) return;
  try {
    if (document.fullscreenElement) {
      const p = document.exitFullscreen();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } else if (frame.requestFullscreen) {
      const p = frame.requestFullscreen();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    }
  } catch (_e) {
    /* fullscreen unavailable — game continues windowed */
  }
}

function openSettings() {
  wasPlayingBeforeSettings = running && !paused;
  // Remember where focus was so closing settings puts it back (keyboard
  // users otherwise land at the top of the page).
  try {
    settingsReturnFocus = document.activeElement;
  } catch (_e) {
    settingsReturnFocus = null;
  }
  if (wasPlayingBeforeSettings) pauseGame();
  // pauseGame() shows the pause overlay; settings sits alone on top.
  hide($('pause-overlay'));
  const panel = $('settings-panel');
  if (!panel) return;
  const quality = $('quality-select');
  if (quality) quality.value = settings.quality || 'medium';
  const fpsToggle = $('fps-toggle');
  if (fpsToggle) fpsToggle.checked = Boolean(settings.fpsMeter);
  // AAA redesign 2026-12-09: volume slider (worker A adds setVolume in
  // parallel — guarded, so the slider is inert until the API exists).
  const volumeSlider = $('volume-slider');
  if (volumeSlider) {
    volumeSlider.value = String(
      typeof settings.volume === 'number' ? settings.volume : 100
    );
  }
  refreshMuteUI();
  show(panel);
}

function closeSettings() {
  hide($('settings-panel'));
  // Return focus to the control that opened settings.
  if (settingsReturnFocus && typeof settingsReturnFocus.focus === 'function') {
    try {
      if (document.contains(settingsReturnFocus)) settingsReturnFocus.focus();
    } catch (_e) { /* ignore */ }
  }
  settingsReturnFocus = null;
  if (wasPlayingBeforeSettings) {
    wasPlayingBeforeSettings = false;
    resumeGame();
  } else if (paused) {
    // Settings was opened from pause: re-show the pause overlay,
    // do NOT auto-resume.
    show($('pause-overlay'));
  }
}

/* ---------- cross-tab sync (rebuild 2026-12-09) ----------
   The shared wallet, missions and progress live in localStorage, but
   nothing listened for another tab changing them — two open tabs could
   show different coin totals, and a mission claimed in one tab stayed
   claimable in the other until a reload. The storage event fires in
   every OTHER tab when a key changes: re-read the wallet + missions +
   progress from storage (fresh reads, never the stale in-memory copy)
   and re-render. The remaining microsecond race (two tabs claiming the
   same mission in the same instant) is left as-is: claimMission already
   re-reads the state from storage before writing, so the window is one
   synchronous check-then-act per tab. */
const STORAGE_SYNC_KEYS = [
  'ge_gym_coins',
  'ge_gym_missions',
  'ge_gym_missions_meta',
  'ge_gym_sim_settings',
  'ge_gym_bodybuilding',
  'ge_gym_challenge',
  'ge_gym_adventure',
  'ge_gym_best',
  'ge_gym_upgrades',
  'ge_gym_setstats',
  'ge_gym_fa_leaderboard',
];

function bindStorageSync() {
  try {
    window.addEventListener('storage', function (e) {
      if (!e || STORAGE_SYNC_KEYS.indexOf(e.key) === -1) return;
      try {
        updateHudCoins(loadCoins());
        renderMissions();
        renderProgress();
      } catch (_err) { /* sync is best-effort */ }
    });
  } catch (_e) { /* storage events unavailable — tabs sync on reload */ }
}

/* ---------- wire up all controls ---------- */

function bindUI() {
  const on = function (id, event, fn) {
    const el = $(id);
    if (el) el.addEventListener(event, fn);
  };

  on('btn-play', 'click', function () {
    startPlaying();
    // Drop keyboard focus so a later Space press is a game control
    // (rep/jump), not a re-activation of this button.
    $('btn-play').blur();
  });
  on('btn-pause', 'click', function () {
    audio.ensure();
    if (paused) resumeGame();
    else pauseGame();
    $('btn-pause').blur();
  });
  // On-screen pause buttons for Games 2 and 4 (Game 3 has its own).
  // Same toggle as the gym HUD's Pause button; pauseGame()/resumeGame()
  // are generic over the active game, so the shared pause overlay works
  // identically on every tab, including on phones with no Esc key.
  on('bb-btn-pause', 'click', function () {
    audio.ensure();
    if (paused) resumeGame();
    else pauseGame();
    $('bb-btn-pause').blur();
  });
  on('fa-btn-pause', 'click', function () {
    audio.ensure();
    if (paused) resumeGame();
    else pauseGame();
    $('fa-btn-pause').blur();
  });
  on('btn-resume', 'click', function () {
    resumeGame();
    $('btn-resume').blur();
  });
  on('btn-restart', 'click', function () {
    audio.ensure();
    audio.play('click');
    restartGame();
    $('btn-restart').blur();
  });
  on('btn-quit', 'click', function () {
    audio.ensure();
    audio.play('click');
    quitToInstructions();
    $('btn-quit').blur();
  });
  on('btn-mute', 'click', function () {
    toggleMute();
  });
  on('btn-fullscreen', 'click', function () {
    audio.ensure();
    audio.play('click');
    toggleFullscreen();
  });
  on('btn-settings', 'click', function () {
    audio.ensure();
    audio.play('click');
    openSettings();
  });
  on('btn-help', 'click', function () {
    // Rebuild 2026-12-09: the "?" Help button reopens the active game's
    // instructions overlay (the Gym overlay no longer re-appears on every
    // tab return, so players need a way back to it).
    audio.ensure();
    audio.play('click');
    showInstructions(activeGame);
  });
  on('btn-close-settings', 'click', function () {
    audio.ensure();
    audio.play('click');
    closeSettings();
  });
  on('btn-clear-save', 'click', function () {
    if (
      !window.confirm(
        'Clear your Gym Empire Arcade save? Coins, upgrades and best results for all 4 games will be deleted. Your old Gym Empire points are NOT touched.'
      )
    ) {
      return;
    }
    CLEAR_SAVE_KEYS.forEach(function (key) {
      try {
        localStorage.removeItem(key);
      } catch (_e) {
        /* ignore */
      }
    });
    totalCoins = 0;
    lastCoinsShown = -1;
    lastLevelShown = -1;
    updateHudCoins(0);
    closeSettings();
    restartGame();
  });

  const quality = $('quality-select');
  if (quality) {
    quality.addEventListener('change', function () {
      settings.quality = quality.value;
      writeSettings({ quality: settings.quality });
      if (game && typeof game.setQuality === 'function') {
        try {
          game.setQuality(settings.quality);
        } catch (_e) {
          /* best-effort */
        }
      }
    });
  }
  const muteToggle = $('mute-toggle');
  if (muteToggle) {
    muteToggle.addEventListener('change', function () {
      audio.ensure();
      audio.setMuted(muteToggle.checked);
      writeSettings({ muted: audio.muted });
      refreshMuteUI();
    });
  }
  const fpsToggle = $('fps-toggle');
  if (fpsToggle) {
    fpsToggle.addEventListener('change', function () {
      settings.fpsMeter = fpsToggle.checked;
      writeSettings({ fpsMeter: settings.fpsMeter });
      if (settings.fpsMeter && running && !paused) startFpsMeter();
      else stopFpsMeter();
    });
  }
  // Volume slider (AAA redesign 2026-12-09): call audio.setVolume only
  // if worker A has added it; persist the 0-100 value in ge_gym_settings.
  const volumeSlider = $('volume-slider');
  if (volumeSlider) {
    volumeSlider.value = String(
      typeof settings.volume === 'number' ? settings.volume : 100
    );
    volumeSlider.addEventListener('input', function () {
      const v = Math.max(0, Math.min(100, parseInt(volumeSlider.value, 10) || 0));
      settings.volume = v;
      writeSettings({ volume: v });
      if (typeof audio.setVolume === 'function') {
        try { audio.setVolume(v / 100); } catch (_e) { /* best-effort */ }
      }
    });
  }

  // Gym-only on-screen buttons: the other games bind their own panel
  // buttons in init() and must not be rebound here.
  on('btn-rep', 'click', function () {
    audio.ensure();
    if (activeGame !== 'gym-simulator') return;
    if (game && exercising) {
      try {
        game.doRep();
      } catch (_e) {
        /* best-effort */
      }
    }
    // Drop keyboard focus: a later Space press must be handled by the
    // shell keydown path only, not also by this button's native
    // Space-activation click (which would double-count the rep).
    $('btn-rep').blur();
  });
  on('btn-finish-set', 'click', function () {
    audio.ensure();
    audio.play('click');
    if (activeGame !== 'gym-simulator') return;
    if (game && exercising) {
      try {
        game.finishSet();
      } catch (_e) {
        /* best-effort */
      }
    }
    $('btn-finish-set').blur();
  });
  on('btn-interact', 'click', function () {
    audio.ensure();
    if (activeGame !== 'gym-simulator') return;
    if (game && running && !paused) {
      try {
        game.interact();
      } catch (_e) {
        /* best-effort */
      }
    }
    $('btn-interact').blur();
  });
  on('btn-jump', 'click', function () {
    audio.ensure();
    if (activeGame !== 'gym-simulator') return;
    if (game && running && !paused) {
      try {
        game.jump();
      } catch (_e) {
        /* best-effort */
      }
    }
    $('btn-jump').blur();
  });

  document.querySelectorAll('.arcade-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      switchTab(tab.getAttribute('data-game'));
    });
  });
  // Accessible tab navigation: arrows move between tabs (wrapping),
  // Home/End jump to the first/last tab. stopPropagation keeps the
  // arrows from also driving the game while a tab has focus.
  const tablist = $('arcade-tabs');
  if (tablist) {
    tablist.addEventListener('keydown', function (e) {
      const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
      if (keys.indexOf(e.code) === -1) return;
      e.preventDefault();
      e.stopPropagation();
      const idx = GAMES.indexOf(activeGame);
      let next = idx;
      if (e.code === 'ArrowLeft') next = (idx - 1 + GAMES.length) % GAMES.length;
      else if (e.code === 'ArrowRight') next = (idx + 1) % GAMES.length;
      else if (e.code === 'Home') next = 0;
      else if (e.code === 'End') next = GAMES.length - 1;
      if (next !== idx) switchTab(GAMES[next], { focus: true });
      else {
        const tab = $('tab-' + GAMES[next]);
        if (tab && typeof tab.focus === 'function') tab.focus();
      }
    });
  }
  // WebGL fallback: the 2D games need no WebGL.
  on('btn-fallback-adventure', 'click', function () {
    switchTab('fitness-adventure');
    $('btn-fallback-adventure').blur();
  });
  on('btn-fallback-bodybuilding', 'click', function () {
    switchTab('bodybuilding');
    $('btn-fallback-bodybuilding').blur();
  });

  /* ----- keyboard: the shell is the single keyboard owner ----- */
  window.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    // Never steal keys from a form control: typing in the settings
    // selects/checkboxes (or any input) must work normally.
    const tgt = e.target;
    if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' ||
        tgt.tagName === 'SELECT' || tgt.isContentEditable)) {
      return;
    }
    // A focused button owns Space/Enter: its native click handles the
    // action (e.g. Rep button -> exactly one doRep()). Return before
    // preventDefault (a prevented keydown would suppress the click in
    // per-spec browsers) and before dispatching to the game (which
    // would fire the same action a second time).
    if ((e.code === 'Space' || e.code === 'Enter') &&
        tgt && typeof tgt.closest === 'function' &&
        tgt.closest('button')) {
      return;
    }
    // Space/Arrow defaults are stopped only while a game is actually
    // running — never on menus, overlays or a paused game — so the
    // page still scrolls normally when no game is active.
    const gameRunning = running && !paused && gameIsRunning();
    if ((e.code === 'Space' || e.code.indexOf('Arrow') === 0) && gameRunning) {
      e.preventDefault();
    }
    if (e.code === 'Escape') {
      // Esc with settings open closes settings instead of pausing.
      const settingsPanel = $('settings-panel');
      if (settingsPanel && !settingsPanel.classList.contains('overlay-hidden')) {
        closeSettings();
        return;
      }
      if (!running) return;
      if (!paused) pauseGame();
      else resumeGame();
      return;
    }
    if (e.code === 'KeyF') {
      if (!running) return;
      toggleFullscreen();
      return;
    }
    if (!gameRunning) return;
    audio.ensure();
    // One dispatch per physical keydown: the game records held keys and
    // fires the one-shot actions (Space = rep/jump, E = interact).
    // Nothing here calls doRep/interact/jump directly any more.
    if (game && typeof game.onKeyDown === 'function') {
      try {
        game.onKeyDown(e.code);
      } catch (_err) {
        /* best-effort */
      }
    }
  });
  // Keyup is state cleanup, not gameplay input: always forward it so a
  // held key never stays stuck when the game pauses or stops mid-press.
  window.addEventListener('keyup', function (e) {
    if (game && typeof game.onKeyUp === 'function') {
      try {
        game.onKeyUp(e.code);
      } catch (_err) {
        /* best-effort */
      }
    }
  });
  window.addEventListener('blur', function () {
    if (game && typeof game.clearKeys === 'function') {
      try {
        game.clearKeys();
      } catch (_err) {
        /* best-effort */
      }
    }
  });

  /* ----- mouse: pointer lock on click; drag look lives in the game ----- */
  const canvas = $('game-canvas');
  const frame = $('game-frame');
  if (canvas) {
    canvas.addEventListener('click', function () {
      audio.ensure();
      if (!running || paused) return;
      if (document.pointerLockElement) return;
      const noteDragFallback = function () {
        // Pointer lock unavailable/denied — drag look still works.
        // Hint once so the player knows.
        if (!pointerLockHintShown) {
          pointerLockHintShown = true;
          showToast('Drag to look around', 2500);
        }
      };
      try {
        const p = canvas.requestPointerLock();
        if (p && typeof p.catch === 'function') {
          p.catch(noteDragFallback);
        }
      } catch (_e) {
        noteDragFallback();
      }
    });
  }

  /* ----- touch: joystick + right-half camera drag (gym game only) ----- */
  const joystick = $('joystick');
  const knob = $('joystick-knob');
  if (joystick && knob) {
    // Knob travel from the LIVE size (rebuild 2026-12-09): the old fixed
    // RADIUS 48 overflowed the 50 px ring on a 390 px phone by ~22 px
    // (the ring is 100 px wide there, 112 px on desktop, and the knob is
    // 48 px). Travel = ring radius - knob radius, so the knob's edge
    // stays inside the ring at full deflection; the move vector is
    // normalised by the same radius, so full deflection still means
    // full speed.
    const joyRadius = function () {
      try {
        const jr = joystick.getBoundingClientRect();
        const kr = knob.getBoundingClientRect();
        const r = jr.width / 2 - kr.width / 2;
        return r > 8 ? r : 26;
      } catch (_e) {
        return 26;
      }
    };
    let joyId = null;
    let joyCenter = { x: 0, y: 0 };
    const setKnob = function (dx, dy) {
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    };
    const applyTouch = function (touch) {
      const RADIUS = joyRadius();
      let dx = touch.clientX - joyCenter.x;
      let dy = touch.clientY - joyCenter.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > RADIUS) {
        dx = (dx / len) * RADIUS;
        dy = (dy / len) * RADIUS;
      }
      setKnob(dx, dy);
      // Bodybuilding intentionally omits setMoveVector; the other
      // non-gym games no-op it. Guard both the game and the method.
      if (activeGame === 'gym-simulator' && game && running && !paused) {
        try {
          if (typeof game.setMoveVector === 'function') {
            game.setMoveVector(dx / RADIUS, -dy / RADIUS);
          }
        } catch (_e) {
          /* best-effort */
        }
      }
    };
    joystick.addEventListener('touchstart', function (e) {
      e.preventDefault();
      audio.ensure();
      const touch = e.changedTouches[0];
      joyId = touch.identifier;
      const rect = joystick.getBoundingClientRect();
      joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      applyTouch(touch);
    }, { passive: false });
    joystick.addEventListener('touchmove', function (e) {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === joyId) applyTouch(e.changedTouches[i]);
      }
    }, { passive: false });
    const endJoy = function (e) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === joyId) {
          joyId = null;
          setKnob(0, 0);
          if (activeGame === 'gym-simulator' && game && running && !paused) {
            try {
              if (typeof game.setMoveVector === 'function') {
                game.setMoveVector(0, 0);
              }
            } catch (_e) {
              /* best-effort */
            }
          }
        }
      }
    };
    joystick.addEventListener('touchend', endJoy);
    joystick.addEventListener('touchcancel', endJoy);
  }

  if (frame) {
    // Never let gameplay touch scroll the page.
    frame.addEventListener('touchmove', function (e) {
      e.preventDefault();
    }, { passive: false });
    let camId = null;
    let camX = 0;
    let camY = 0;
    frame.addEventListener('touchstart', function (e) {
      audio.ensure();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const rect = frame.getBoundingClientRect();
        const target = t.target;
        const onControl =
          target && target.closest &&
          target.closest('#joystick, .hud-btn, #btn-interact, #btn-jump, #exercise-panel, #pause-overlay, #settings-panel, #instructions-overlay');
        if (!onControl && t.clientX > rect.left + rect.width / 2 && camId === null) {
          camId = t.identifier;
          camX = t.clientX;
          camY = t.clientY;
        }
      }
    }, { passive: true });
    frame.addEventListener('touchmove', function (e) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === camId && game && running && !paused) {
          try {
            if (typeof game.addCameraDelta === 'function') {
              game.addCameraDelta((t.clientX - camX) * 2, (t.clientY - camY) * 2);
            }
          } catch (_err) {
            /* best-effort */
          }
          camX = t.clientX;
          camY = t.clientY;
        }
      }
    }, { passive: true });
    const endCam = function (e) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === camId) camId = null;
      }
    };
    frame.addEventListener('touchend', endCam);
    frame.addEventListener('touchcancel', endCam);
  }

  /* ----- auto-pause when the tab is hidden ----- */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && running && !paused) pauseGame();
  });

  refreshMuteUI();
  const fpsToggleInit = $('fps-toggle');
  if (fpsToggleInit) fpsToggleInit.checked = Boolean(settings.fpsMeter);
  updateHudCoins(loadCoins());
}

/* ---------- boot ---------- */

function boot() {
  try {
    bindUI();
    bindStorageSync();
    renderMissions();
    renderProgress();
    updateStageSide();
    updateCardBests();
    // Games 2-4 are Canvas 2D and do not need WebGL: if WebGL is missing
    // the gym tab shows the fallback and Fitness Adventure opens instead;
    // the other tabs still boot.
    if (!webglAvailable()) {
      const loading = $('loading-screen');
      if (loading) hide(loading);
      loadingError(
        'Your browser could not start WebGL, so the 3D gym cannot load. ' +
          'Please try Chrome, Edge or Firefox with hardware acceleration enabled, ' +
          'then refresh this page. The rest of the site still works.',
        true
      );
      return; // STOP — page links/menus must still work; no uncaught error.
    }
    if (activeGame === 'gym-simulator') bootGym();
  } catch (err) {
    try {
      loadingError(
        'Something went wrong while starting the arcade: ' +
          (err && err.message ? err.message : 'unknown error')
      );
    } catch (_e) {
      /* page must stay usable even if the error UI itself fails */
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
