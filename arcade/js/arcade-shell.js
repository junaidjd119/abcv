/**
 * arcade-shell.js — GymTranning Arcade shell, 2 games (2026-12-09 rebuild)
 * type="module". Imports AudioSynth (local) + economy loadCoins/addCoins
 * (local); each game module is lazy-loaded (dynamic import) on first
 * visit to its tab.
 *
 * Games: 'plate-rush' (Plate Rush) and 'skip-star' (Skip Star).
 * Registry contract (agreed with the game workers): modulePath
 * './plate-rush.js?v=15' / './skip-star.js?v=15', classes
 * PlateRushGame / SkipStarGame, constructed `new Ctor(canvas, hooks)`
 * then `await game.init()`, lifecycle start()/pause()/resume()/stop()/
 * dispose(). The shell owns the START buttons (overlay + start bar);
 * games must NOT bind btn-play-* / btn-start-* themselves.
 *
 * Owns: loading screen, per-game "How to play" overlays (shown on
 * first play of each game, reopenable from Help), tabs (only one game
 * active at a time), shared wallet HUD, always-visible objective line,
 * pause/settings/fullscreen/mute, keyboard forwarding, FPS meter
 * (500 ms updates, never per-frame DOM writes), toasts, achievements,
 * level display, canvas resize notifications, cross-tab storage sync.
 *
 * The games own their saves; the shell never writes coin values to
 * localStorage directly (except the shared settings key, the legacy
 * ge_points migration below, and daily-mission rewards, paid through
 * economy.addCoins). Best scores live in ge_gym_best under the keys
 * 'plate-rush' and 'skip-star' (read-modify-write, never clobbering
 * other keys); the games write them too, and the shell re-applies the
 * same max() update from round-end events so the cards stay correct
 * even if a game only reports its score.
 *
 * Legacy migration (P0): the ge_points -> ge_gym_coins migration used
 * to live ONLY in gym-simulator.js (_runMigration). That file is being
 * deleted with the old games, so the rule moved here VERBATIM and runs
 * once at boot, before loadCoins: only if localStorage has NO
 * 'ge_gym_coins' key, only once (flag 'ge_gym_migrated' === '1' blocks
 * it), only if 'ge_points' parses to a number > 0. ge_points is READ
 * only — never written or deleted.
 */

import { AudioSynth } from './audio-synth.js';
import { loadCoins, addCoins } from './economy.js';

const SETTINGS_KEY = 'ge_gym_settings';
const HOWTO_SEEN_KEY = 'ge_gym_howto_seen';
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
  // a "cleared" save still showed old bests. They stay listed so an old
  // browser still clears fully.
  'ge_gym_fa_leaderboard',
  'ge_gym_setstats',
  // New games (2026-12-09): per-game saves.
  'ge_gym_plate',
  // Round 3 (v15): Skip Star replaces Move Master; 'ge_gym_skip' is
  // the live save. 'ge_gym_move' is intentionally NOT listed: the
  // retired game's save stays on disk (never rendered, never reset by
  // this change) — Clear Save must not wipe it.
  'ge_gym_skip',
  // "How to play" seen flags: clearing the save re-shows the overlays.
  HOWTO_SEEN_KEY,
];
// Never cleared by "Clear save": ge_points, ge_best_fs, ge_best_fb.

const GAME_REGISTRY = {
  'plate-rush': {
    id: 'plate-rush',
    title: 'Plate Rush',
    panelId: 'panel-plate-rush',
    modulePath: './plate-rush.js?v=15',
    className: 'PlateRushGame',
    canvasId: 'canvas-plate-rush',
    playButtonId: 'btn-play-plate-rush',
    startButtonId: 'btn-start-plate-rush',
    howtoButtonId: 'btn-howto-plate-rush',
    overlayId: 'plate-rush-overlay',
    overlayHiddenClass: 'overlay-hidden',
  },
  'skip-star': {
    id: 'skip-star',
    title: 'Skip Star',
    panelId: 'panel-skip-star',
    modulePath: './skip-star.js?v=15',
    className: 'SkipStarGame',
    canvasId: 'canvas-skip-star',
    playButtonId: 'btn-play-skip-star',
    startButtonId: 'btn-start-skip-star',
    howtoButtonId: 'btn-howto-skip-star',
    overlayId: 'skip-star-overlay',
    overlayHiddenClass: 'overlay-hidden',
  },
};
const GAMES = Object.keys(GAME_REGISTRY);
const PANEL_IDS = {};
GAMES.forEach(function (id) {
  PANEL_IDS[id] = GAME_REGISTRY[id].panelId;
});

/** Level thresholds (total coins earned). Level N starts at thresholds[N-1]. */
const LEVEL_THRESHOLDS = [0, 250, 750, 2000];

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

/* ---------- legacy ge_points migration (P0, verbatim rule) ----------
   Moved here from gym-simulator.js _runMigration() (that file is
   deleted with the old games). Exact rule: only on first boot (no
   ge_gym_coins key yet), only once (ge_gym_migrated flag), only if
   ge_points parses to a number > 0. ge_points is READ here and never
   written or deleted. Returns the migrated amount (0 = nothing moved).
   `store` is injectable so a node harness can pass a stub; in the
   browser it defaults to localStorage. */
export function runLegacyMigration(store) {
  const s =
    store ||
    (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!s) return 0;
  if (s.getItem('ge_gym_coins') !== null) return 0;
  if (s.getItem('ge_gym_migrated') === '1') return 0;
  const raw = s.getItem('ge_points');
  if (raw === null) return 0;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 0;
  try {
    s.setItem('ge_gym_coins', String(value));
    s.setItem('ge_gym_migrated', '1');
  } catch (e) {
    /* ignore */
  }
  return value;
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

let game = null; // active game instance (one of the 2 games)
let Ctors = {}; // game id -> constructor (lazy-loaded, cached)
let activeGame = 'plate-rush';
let running = false; // a game was started (Play pressed) and not stopped
let paused = false;
let starting = false; // startPlaying() re-entrancy guard (see below)
let wasPlayingBeforeSettings = false;
let settingsReturnFocus = null; // element to re-focus when settings closes
let totalCoins = 0;
let lastCoinsShown = -1;
let lastLevelShown = -1;
let fpsRafId = 0; // shell's own rAF loop for the FPS meter (see below)
let musicTimer = null; // 1 s music-pill refresh while a game is playing
let toastTimer = null;
let achievementTimer = null;
let resizeObserver = null; // canvas resize -> game.resize(w, h) if it exists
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
function loadingError(message) {
  setLoading(100, message);
  showToast(message, 5000);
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

// Immersive mode — while a game runs, the shell adds ge-playing to
// #game-root (CSS hides the game cards) and to <body> (CSS hides the
// missions / progress / About sections, which live outside #game-root).
// Header controls + pause stay reachable.
function setPlayingClass(on) {
  const root = $('game-root');
  if (root) root.classList.toggle('ge-playing', on);
  try { document.body.classList.toggle('ge-playing', on); } catch (_e) { /* ignore */ }
}

/* ---------- stage sidebar + card bests ---------- */

const STAGE_SIDE_INFO = {
  'plate-rush': {
    title: 'Plate Rush',
    objectives: [
      'Catch foods in the matching coloured part of your plate',
      'Dodge the junk foods — they cost a heart',
      'Fill the plate to serve it and earn bonus coins',
      'Grab golden foods and water for bonuses',
    ],
    controls: 'Left / Right arrow keys or mouse to move the plate. On a phone, drag anywhere on the screen. Esc to pause.',
  },
  'skip-star': {
    title: 'Skip Star',
    objectives: [
      'Jump the rope every time it sweeps under your feet',
      'Perfect timing = +3, Good = +1, trip = miss',
      'Watch the heart meter — green is healthy effort, red is too fast',
      '3 trips end the round — 60 seconds, fast restart',
    ],
    controls: 'Tap, click or press Space to jump when the rope is at your feet. Esc to pause.',
  },
};

function stageSideProgressText(id) {
  try {
    const best = readJson('ge_gym_best', {});
    if (id === 'plate-rush') {
      const b = best['plate-rush'];
      return typeof b === 'number' && b > 0
        ? 'Best score: ' + b + ' pts · Coins: ' + loadCoins()
        : 'No score yet — play to earn coins.';
    }
    if (id === 'skip-star') {
      const b = best['skip-star'];
      const skip = readJson('ge_gym_skip', {});
      const combo =
        typeof skip.bestCombo === 'number'
          ? skip.bestCombo
          : typeof skip.best_combo === 'number'
            ? skip.best_combo
            : 0;
      if (typeof b === 'number' && b > 0) {
        return (
          'Best score: ' + b + ' pts' +
          (combo > 0 ? ' · Best combo: ×' + combo : '') +
          ' · Coins: ' + loadCoins()
        );
      }
      return 'No score yet — play to earn coins.';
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

// Best/progress line on each game card AND each start bar (filled from
// ge_gym_best; read-only). querySelectorAll: both spots must update.
function updateCardBests() {
  const best = readJson('ge_gym_best', {});
  const set = function (gameId, text) {
    try {
      document.querySelectorAll('[data-best-for="' + gameId + '"]').forEach(function (el) {
        el.textContent = text;
      });
    } catch (_e) { /* ignore */ }
  };
  try {
    const plate = best['plate-rush'];
    set('plate-rush', typeof plate === 'number' && plate > 0 ? 'Best ' + plate + ' pts' : 'No score yet');
    const skip = best['skip-star'];
    set('skip-star', typeof skip === 'number' && skip > 0 ? 'Best ' + skip + ' pts' : 'No score yet');
  } catch (_e) { /* best lines stay at their defaults */ }
}

// Subtle "♪ Music" pill in the HUD, visible only while a background
// music loop is actually playing and not muted. Called from
// updateHudCoins (runs on every coin change and on init) and from the
// play/pause paths, so it never goes stale.
function updateMusicIndicator() {
  const el = $('hud-music');
  if (!el) return;
  try {
    // The pill used to stay on while muted (the loop keeps "playing"
    // with the master gain at 0) — hide it when muted.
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
  const level = levelFromCoins(total);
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
// snapshot below uses THESE, not the live totals. A new day's state can
// be created mid-day (e.g. new code first running after a deploy, or
// the app opened late), and snapshotting the live totals then would
// silently eat the play that already happened today (seen live after
// PR #98: a 10-rep set stayed 0/10 because the snapshot was taken
// after the set). The same pattern now guards the earn-coins mission.
const MISSIONS_META_KEY = 'ge_gym_missions_meta';
const MISSION_DEFS = [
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
    id: 'plate-fill',
    text: 'Fill a plate in Plate Rush',
    reward: 10,
    // Event-driven, never regressing within a day: the shell sets
    // plateServed on the daily state when a plate-round-end event
    // reports served >= 1 (see handleGameEvent). The state is recreated
    // each new day, so the flag resets daily by construction.
    progress: function (state) {
      return state.plateServed ? 1 : 0;
    },
    target: 1,
    done: function (state) {
      return Boolean(state.plateServed);
    },
  },
  {
    id: 'skip-50',
    text: 'Score 50 in Skip Star',
    reward: 10,
    // Best Skip Star score of the day (max, never regressing): the
    // shell records the max on every skip-round-end event.
    progress: function (state) {
      return Math.min(50, Math.max(0, state.skipBest || 0));
    },
    target: 50,
    done: function (state) {
      return (state.skipBest || 0) >= 50;
    },
  },
];

const ACHIEVEMENT_LABELS = {
  // New games (2026-12-09). The old games' achievements are NOT listed
  // any more: the games are deleted, and the v13 live test showed their
  // labels ("First workout complete", "Combo x10" …) still rendering in
  // the progress list. The old save KEYS are left untouched on disk —
  // nothing is reset — they are simply no longer displayed.
  'plate-first-serve': 'First plate served in Plate Rush',
  'plate-100': 'Scored 100 in Plate Rush',
  'plate-golden': 'Caught a golden food in Plate Rush',
  'skip-first-jump': 'First jump cleared in Skip Star',
  'skip-50': 'Scored 50 in Skip Star',
  'skip-perfect-10': '10 Perfect jumps in Skip Star',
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

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_e) {
    /* best-effort */
  }
}

function loadMissionState() {
  const today = todayStr();
  let stored = readJson(MISSIONS_KEY, null);
  if (!stored || stored.date !== today) {
    stored = {
      date: today,
      snapshot: { coins: 0 },
      claimed: {},
      plateServed: false,
      skipBest: 0,
    };
    // Snapshot the day's starting coin total from the last-seen record
    // (see MISSIONS_META_KEY), NOT the live total: this state can be
    // created mid-day, after play already happened, and the live total
    // would bake that play into the baseline. With no last-seen record
    // (first run ever) the live total is the only baseline available.
    // Math.min guards a save reset.
    try {
      const meta = readJson(MISSIONS_META_KEY, null);
      const liveCoins = loadCoins();
      stored.snapshot.coins =
        meta && typeof meta.coins === 'number'
          ? Math.min(meta.coins, liveCoins)
          : liveCoins;
    } catch (_e) {
      /* snapshot stays 0 */
    }
    try {
      localStorage.setItem(MISSIONS_KEY, JSON.stringify(stored));
    } catch (_e) {
      /* missions still render from memory */
    }
  } else {
    if (!stored.snapshot || typeof stored.snapshot.coins !== 'number') {
      stored.snapshot = { coins: loadCoins() };
    }
    if (!stored.claimed || typeof stored.claimed !== 'object') stored.claimed = {};
    if (typeof stored.plateServed !== 'boolean') stored.plateServed = false;
    if (typeof stored.skipBest !== 'number') stored.skipBest = 0;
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
  const coins = loadCoins();
  // Remember the latest total: the next day-rollover snapshot uses it
  // as the baseline, so play that happens before the new day's state is
  // first created still counts.
  try {
    localStorage.setItem(
      MISSIONS_META_KEY,
      JSON.stringify({ coins: coins })
    );
  } catch (_e) {
    /* best-effort */
  }
  const snap = Object.assign({}, stored.snapshot);
  if (typeof snap.coins !== 'number') snap.coins = coins;
  return {
    stored: stored,
    state: {
      today: stored.date,
      snap: snap,
      claimed: stored.claimed,
      coins: coins,
      plateServed: Boolean(stored.plateServed),
      skipBest: typeof stored.skipBest === 'number' ? stored.skipBest : 0,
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
    ctx.state.coins,
    ctx.state.plateServed ? 1 : 0,
    ctx.state.skipBest,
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
  // Mission rewards are the shell's only direct coin write besides the
  // legacy migration, and they go through economy.addCoins.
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
  const best = readJson('ge_gym_best', {});
  const plate = readJson('ge_gym_plate', {});
  const skip = readJson('ge_gym_skip', {});
  // Only the two live games' saves are read. The deleted games' save
  // keys are NOT read any more (their achievements no longer render);
  // the keys themselves are left on disk, untouched — no save reset.
  const sig = JSON.stringify([loadCoins(), best, plate, skip]);
  if (sig === lastProgressSig) return;
  lastProgressSig = sig;
  if (bests) {
    while (bests.firstChild) bests.removeChild(bests.firstChild);
    const skipCombo =
      typeof skip.bestCombo === 'number'
        ? skip.bestCombo
        : typeof skip.best_combo === 'number'
          ? skip.best_combo
          : null;
    const rows = [
      ['Coins', String(loadCoins())],
      ['Plate Rush best score', String(typeof best['plate-rush'] === 'number' ? best['plate-rush'] : 0) + ' pts'],
      ['Skip Star best score', String(typeof best['skip-star'] === 'number' ? best['skip-star'] : 0) + ' pts'],
    ];
    if (skipCombo !== null) {
      rows.push(['Skip Star best combo', '×' + skipCombo]);
    }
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
      .concat(plate.achievements || [])
      .concat(skip.achievements || []);
    // Only achievements of the two live games render. An id the labels
    // do not know (e.g. a legacy id stored before the rebuild) is
    // dropped, never shown raw.
    const known = all.filter(function (id) {
      return Object.prototype.hasOwnProperty.call(ACHIEVEMENT_LABELS, id);
    });
    const seen = {};
    const unique = known.filter(function (id) {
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

// The shell tracks running/paused, and the games drive themselves from
// their lifecycle methods. The shell consults the live game before
// pausing: a game that already ended its round (running === false) must
// not get the pause overlay over its result screen.
function gameIsRunning() {
  if (!game) return false;
  try {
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

/* ---------- bests (ge_gym_best, read-modify-write) ---------- */

// Never clobber other keys: read the whole object, update one key with
// the max, write it back. The games write the same keys themselves;
// this is the shell's idempotent re-apply from round-end events.
function updateBest(gameId, score) {
  const n = typeof score === 'number' && Number.isFinite(score) ? Math.floor(score) : 0;
  if (n <= 0) return;
  const best = readJson('ge_gym_best', {});
  const prev = typeof best[gameId] === 'number' ? best[gameId] : 0;
  if (n > prev) {
    best[gameId] = n;
    writeJson('ge_gym_best', best);
  }
}

/* ---------- game hooks (per-game contract) ---------- */

// onEvent names: 'plate-round-end' {score, stars, served} and
// 'skip-round-end' {score, bestCombo, perfects}. The shell uses them to
// update bests + missions, then leaves the round: the round is over, so
// the shell stops being "playing" (cards / missions / start bar come
// back for an instant restart) and the music stops. The game keeps its
// result screen on the canvas.
export function handleGameEvent(name, data) {
  data = data || {};
  if (name === 'plate-round-end') {
    updateBest('plate-rush', data.score);
    if (typeof data.served === 'number' && data.served >= 1) {
      const stored = loadMissionState();
      if (!stored.plateServed) {
        stored.plateServed = true;
        saveMissionState(stored);
      }
    }
  } else if (name === 'skip-round-end') {
    updateBest('skip-star', data.score);
    if (typeof data.score === 'number' && Number.isFinite(data.score)) {
      const stored = loadMissionState();
      const best = Math.max(stored.skipBest || 0, Math.floor(data.score));
      if (best !== stored.skipBest) {
        stored.skipBest = best;
        saveMissionState(stored);
      }
    }
  } else {
    return;
  }
  updateHudCoins(loadCoins());
  endRoundUI();
}

// Round-over UI: back to the idle state (start bar visible, immersive
// mode off, music off). The canvas keeps whatever result screen the
// game drew; nothing here touches the game instance.
function endRoundUI() {
  running = false;
  paused = false;
  setPlayingClass(false);
  stopFpsMeter();
  stopMusicTimer();
  audio.stopMusic();
  updateMusicIndicator();
  updateStageSide();
}

function makeHooks() {
  return {
    audio: audio,
    onCoins: function (total) {
      updateHudCoins(total);
    },
    onToast: function (msg) {
      if (msg) showToast(msg, 2500);
    },
    onAchievement: function (id, text) {
      showAchievement(text || ACHIEVEMENT_LABELS[id] || id);
    },
    onEvent: handleGameEvent,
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

/* "How to play" overlay: shown on first play of each game (per-game
   saved flag), reopenable from the Help button and from the game's own
   "How to play" button. The flag is set when the player presses START
   in the overlay, so a player who switches tabs without starting still
   sees it next time. */
function howtoSeen(id) {
  const seen = readJson(HOWTO_SEEN_KEY, {});
  return Boolean(seen[id]);
}
function markHowtoSeen(id) {
  const seen = readJson(HOWTO_SEEN_KEY, {});
  seen[id] = true;
  writeJson(HOWTO_SEEN_KEY, seen);
}

function showInstructions(id) {
  const reg = GAME_REGISTRY[id || activeGame];
  if (!reg) return;
  const el = $(reg.overlayId);
  if (el) el.classList.remove(reg.overlayHiddenClass);
}

function hideInstructions(id) {
  const reg = GAME_REGISTRY[id || activeGame];
  if (!reg) return;
  const el = $(reg.overlayId);
  if (el) el.classList.add(reg.overlayHiddenClass);
}

// Called once the active game has started (from any path — the shell's
// Play button or the overlay START button): the shell is now "playing".
// Refresh the music pill on a 1 s interval while a game is playing.
// Games can stop the music themselves without telling the shell, so a
// pill refreshed only on coin changes / play / pause goes stale.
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
  // The Play button keeps focus after the click, and the shell's
  // keydown handler lets a focused button own Space/Enter (its native
  // click). Skip Star jumps with Space, so blur the button here —
  // otherwise Space does nothing until the player clicks the canvas.
  try {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  } catch (_e) { /* ignore */ }
  hide($('pause-overlay'));
  show($('hud'));
  setPlayingClass(true);
  updateStageSide();
  // Background music starts with the game, on the same gesture path.
  // startMusic is a no-op without an AudioContext, and returns false
  // for an unknown game id.
  audio.ensure();
  audio.startMusic(activeGame);
  updateMusicIndicator();
  startMusicTimer();
  if (settings.fpsMeter) startFpsMeter();
}

// Size the canvas backing store to its displayed size (capped DPR 2)
// before init, so the game's first frame is already crisp. Games may
// resize again in init(); this is only a starting size.
function fitCanvas(canvas) {
  try {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const dpr =
      typeof window !== 'undefined' && window.devicePixelRatio
        ? Math.min(2, window.devicePixelRatio)
        : 1;
    const w = canvas.clientWidth || 960;
    const h = canvas.clientHeight || 540;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
  } catch (_e) {
    /* best-effort */
  }
}

// Canvas resize handling: while a game instance is alive, a
// ResizeObserver on its frame notifies game.resize(w, h) when the frame
// size changes (rotation, fullscreen, window resize). Games without a
// resize() method are unaffected. The observer is torn down with the
// instance (see stopGameInstance).
function bindResize() {
  unbindResize();
  try {
    if (typeof ResizeObserver === 'undefined') return;
    const panel = $(PANEL_IDS[activeGame]);
    const frame =
      panel && typeof panel.querySelector === 'function'
        ? panel.querySelector('.game-frame')
        : null;
    if (!frame) return;
    resizeObserver = new ResizeObserver(function () {
      notifyResize();
    });
    resizeObserver.observe(frame);
  } catch (_e) {
    /* resize notification is best-effort */
  }
}
function unbindResize() {
  if (resizeObserver) {
    try {
      resizeObserver.disconnect();
    } catch (_e) { /* ignore */ }
    resizeObserver = null;
  }
}
function notifyResize() {
  if (!game) return;
  try {
    if (typeof game.resize !== 'function') return;
    const reg = GAME_REGISTRY[activeGame];
    const canvas = reg ? $(reg.canvasId) : null;
    if (!canvas) return;
    game.resize(canvas.clientWidth || 0, canvas.clientHeight || 0);
  } catch (_e) {
    /* best-effort */
  }
}

// Shell listeners added per game instance (removed again on teardown).
// The shell owns the START buttons: the overlay START and the start-bar
// Play button both call startPlaying(). Games must NOT bind these.
function bindPlayStateListeners(id) {
  const reg = GAME_REGISTRY[id];
  if (!reg) return;
  const track = function (el, type, fn) {
    if (!el || typeof el.addEventListener !== 'function') return;
    el.addEventListener(type, fn);
    shellBound.push({ el: el, type: type, fn: fn });
  };
  track($(reg.playButtonId), 'click', function () {
    markHowtoSeen(id);
    startPlaying();
  });
  track($(reg.startButtonId), 'click', function () {
    startPlaying();
  });
  track($(reg.howtoButtonId), 'click', function () {
    audio.ensure();
    audio.play('click');
    showInstructions(id);
  });
}

// Lazy-load + construct + init one game. progress(pct, text) is the
// loading screen (optional; games init fast, but the first boot shows
// it). Returns the instance, or null when a tab switch / teardown
// superseded this boot while it was loading (the orphan instance is
// disposed).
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
  fitCanvas(canvas);
  game = new Ctors[id](canvas, makeHooks());
  const ret = await game.init();
  void ret; // games may return a result object; the shell needs nothing from it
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
  applyQuality();
  // Show the real shared balance immediately (a game that has not earned
  // anything yet does not call onCoins on init).
  updateHudCoins(loadCoins());
  bindPlayStateListeners(id);
  bindResize();
  return game;
}

// Boot any game on first visit to its tab. The "How to play" overlay
// shows on first play of the game; returning players go straight to
// the idle canvas + start bar, and Help reopens the overlay any time.
async function bootGame(id) {
  const reg = GAME_REGISTRY[id];
  if (!reg) return;
  const loading = $('loading-screen');
  if (loading) {
    show(loading);
    setLoading(10, 'Loading ' + reg.title + '…');
  }
  try {
    const inst = await initGameInstance(id, setLoading);
    if (!inst) return; // superseded by a tab switch while loading
  } catch (err) {
    if (loading) hide(loading);
    loadingError(
      reg.title + ' could not start: ' +
        (err && err.message ? err.message : 'unknown error') +
        ' Please refresh the page to try again.'
    );
    return;
  }
  if (loading) hide(loading);
  if (!howtoSeen(id)) showInstructions(id);
  else hideInstructions(id);
}

async function startPlaying() {
  if (running || starting) return;
  starting = true;
  try {
    // Quit tears the instance down (game === null); Play must re-boot it
    // instead of doing nothing. Without this the Play button is dead
    // after Quit.
    if (!game) {
      try {
        const inst = await initGameInstance(activeGame);
        if (!inst) return; // superseded by a tab switch while loading
      } catch (err) {
        loadingError(
          GAME_REGISTRY[activeGame].title + ' could not start: ' +
            (err && err.message ? err.message : 'unknown error')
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
          ' could not start. Please refresh the page.'
      );
      return;
    }
    markPlaying();
  } finally {
    starting = false;
  }
}

function pauseGame() {
  if (!game || !running || paused) return;
  // The game may already have stopped itself (e.g. its round ended):
  // do not show the pause overlay over its result screen.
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
  stopFpsMeter();
  stopMusicTimer();
  if (typeof document !== 'undefined' && document.pointerLockElement) {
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
  try {
    const inst = await initGameInstance(activeGame);
    if (!inst) return; // superseded by a tab switch while loading
  } catch (err) {
    loadingError(
      GAME_REGISTRY[activeGame].title + ' could not restart: ' +
        (err && err.message ? err.message : 'unknown error')
    );
    return;
  }
  // Restart goes back to the start screen: first-timers get the
  // "How to play" overlay, returning players get the idle canvas +
  // start bar.
  if (!howtoSeen(activeGame)) showInstructions(activeGame);
  else hideInstructions(activeGame);
}

function stopGameInstance() {
  bootToken++;
  unbindResize();
  stopFpsMeter();
  stopMusicTimer();
  setPlayingClass(false);
  // Tab switch / quit / restart stops the music too.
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
  hide($('pause-overlay'));
  hide($('settings-panel'));
  // A toast fired by the outgoing game must not linger on the next
  // game's tab.
  hide($('toast'));
  hide($('achievement-toast'));
  if (typeof document !== 'undefined' && document.pointerLockElement) {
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
  // Stopping rendering when inactive also stops its animation loop, so
  // there are no leaks from a background game.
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

/* ---------- FPS meter (500 ms DOM updates, never per-frame writes) ---------- */

// The shell measures frames ITSELF with its own requestAnimationFrame
// loop while a game is running. v13 asked each game for getStats(),
// but neither new game implements it, so the meter read 0/0/0 all
// through live play. Frame times come from the shell's loop; draw
// calls / triangles are WebGL concepts a 2D canvas game has none of,
// so those two fields show an em dash instead of a misleading 0.
function startFpsMeter() {
  const meter = $('fps-meter');
  if (!meter) return;
  show(meter);
  if (fpsRafId) return;
  let stamps = []; // rAF timestamps (ms) of the last ~1.5 s
  let lastDom = 0;
  const loop = function (t) {
    if (!fpsRafId) return; // stopped
    fpsRafId = requestAnimationFrame(loop);
    let now = typeof t === 'number' ? t : NaN;
    if (!Number.isFinite(now)) {
      try {
        now = (typeof performance !== 'undefined' && performance.now)
          ? performance.now() : Date.now();
      } catch (_e) { now = Date.now(); }
    }
    stamps.push(now);
    while (stamps.length > 2 && now - stamps[0] > 1500) stamps.shift();
    if (now - lastDom < 500) return;
    lastDom = now;
    // No game-state gate: the meter reports the live frame rate
    // whenever it is switched on (the idle screen animates too, so the
    // number is real even between rounds). Gating on "a game is
    // running" is what left the v13 meter stuck at 0 in the harness
    // and in live play whenever the gate read false.
    if (stamps.length < 3) return;
    let sum = 0;
    let max = 0;
    for (let i = 1; i < stamps.length; i++) {
      const d = stamps[i] - stamps[i - 1];
      if (d > 0) { sum += d; if (d > max) max = d; }
    }
    const n = stamps.length - 1;
    if (n <= 0 || sum <= 0 || max <= 0) return;
    const avg = sum / n;
    const set = function (id, value) {
      const el = $(id);
      if (el) el.textContent = String(value);
    };
    set('fps-avg', Math.round(1000 / avg));
    set('fps-min', Math.round(1000 / max));
    set('fps-ms', avg.toFixed(1));
    set('fps-calls', '—');
    set('fps-tris', '—');
  };
  try {
    fpsRafId = requestAnimationFrame(loop);
  } catch (_e) { fpsRafId = 0; }
}

function stopFpsMeter() {
  if (fpsRafId) {
    try {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(fpsRafId);
    } catch (_e) { /* ignore */ }
    fpsRafId = 0;
  }
  const meter = $('fps-meter');
  if (meter) hide(meter);
}

/* ---------- mute / fullscreen / settings ---------- */

function refreshMuteUI() {
  const btn = $('btn-mute');
  if (btn) {
    // Text label, no emoji in the HUD.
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
  // Fullscreen the active game's frame.
  const panel = $(PANEL_IDS[activeGame]);
  let frame = null;
  if (panel && typeof panel.querySelector === 'function') {
    frame = panel.querySelector('.game-frame');
  }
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

/* ---------- cross-tab sync ----------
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
  'ge_gym_best',
  'ge_gym_plate',
  'ge_gym_skip',
  // Legacy keys (read-only now, but an old tab may still write them).
  'ge_gym_sim_settings',
  'ge_gym_bodybuilding',
  'ge_gym_challenge',
  'ge_gym_adventure',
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

  on('btn-pause', 'click', function () {
    audio.ensure();
    if (paused) resumeGame();
    else pauseGame();
    $('btn-pause').blur();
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
    // The "?" Help button reopens the active game's "How to play"
    // overlay any time.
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
        'Clear your Gym Empire Arcade save? Coins and best results for both games will be deleted. Your old Gym Empire points are NOT touched.'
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
    lastMissionSig = '';
    lastProgressSig = '';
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
    // action (e.g. a game button -> exactly one tap).
    // Return before preventDefault (a prevented keydown would suppress
    // the click in per-spec browsers) and before dispatching to the
    // game (which would fire the same action a second time).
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
      // Esc with a "How to play" overlay open closes the overlay
      // instead of pausing (first-play players can dismiss it).
      const reg = GAME_REGISTRY[activeGame];
      const overlay = reg ? $(reg.overlayId) : null;
      if (overlay && !overlay.classList.contains(reg.overlayHiddenClass)) {
        hideInstructions(activeGame);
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
    // fires the one-shot actions. Nothing here calls game methods
    // directly any more.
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

  // Fullscreen changes (enter/exit) resize the frame: tell the game.
  document.addEventListener('fullscreenchange', function () {
    notifyResize();
  });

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
    // P0 migration FIRST, before loadCoins / any HUD read: legacy
    // ge_points players must see their carried-over coins immediately.
    const migrated = runLegacyMigration();
    bindUI();
    bindStorageSync();
    renderMissions();
    renderProgress();
    updateStageSide();
    updateCardBests();
    if (migrated > 0) {
      showToast(
        'Welcome back! Your ' + migrated + ' Muscle Points carried over as ' +
          migrated + ' coins.',
        4000
      );
    }
    // Both games are Canvas 2D and do not need WebGL.
    bootGame(activeGame);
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

// Guarded for node harnesses: importing this module in node (no DOM)
// must not throw at load time; the harness drives the exports directly.
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}

export { GAME_REGISTRY, MISSION_DEFS, ACHIEVEMENT_LABELS, CLEAR_SAVE_KEYS, levelFromCoins, startFpsMeter, stopFpsMeter };
