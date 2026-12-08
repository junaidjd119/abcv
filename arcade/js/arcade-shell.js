/**
 * arcade-shell.js — GymTranning Arcade shell, Game 1 (Gym Simulator)
 * type="module". Imports AudioSynth (local) + GymSimulator (dynamic import).
 *
 * Owns: WebGL check + fallback, loading screen, instructions overlay,
 * tabs (only one game active at a time), HUD, prompt, exercise panel,
 * pause/settings/fullscreen/mute, keyboard + mouse + touch input,
 * FPS meter (500 ms updates, never per-frame DOM writes), toasts,
 * achievements, level display, daily-bonus attempt.
 *
 * The game owns the economy (coins / saves). The shell never writes coin
 * or upgrade values to localStorage directly.
 */

import { AudioSynth } from './audio-synth.js';

const SETTINGS_KEY = 'ge_gym_settings';
const CLEAR_SAVE_KEYS = [
  'ge_gym_coins',
  'ge_gym_upgrades',
  'ge_gym_best',
  'ge_gym_settings',
  'ge_gym_migrated',
];
// Never cleared by "Clear save": ge_points, ge_best_fs, ge_best_fb.

const GAMES = ['gym-simulator', 'bodybuilding', 'workout-challenge', 'fitness-adventure'];
const PANEL_IDS = {
  'gym-simulator': 'panel-gym-simulator',
  'bodybuilding': 'panel-bodybuilding',
  'workout-challenge': 'panel-workout-challenge',
  'fitness-adventure': 'panel-fitness-adventure',
};

/** Level thresholds (total coins earned). Level N starts at thresholds[N-1]. */
const LEVEL_THRESHOLDS = [0, 250, 750, 2000];
const DAILY_BONUS_COINS = 25;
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
  { muted: false, quality: 'medium', fpsMeter: false },
  readSettings()
);
if (settings.muted) audio.setMuted(true);

let game = null; // GymSimulator instance (gym tab only)
let GymSimulatorCtor = null;
let activeGame = 'gym-simulator';
let running = false; // game.start() called and not stopped
let paused = false;
let wasPlayingBeforeSettings = false;
let exercising = false;
let totalCoins = 0;
let lastCoinsShown = -1;
let lastLevelShown = -1;
let fpsTimer = null;
let toastTimer = null;
let achievementTimer = null;
let dailyBonusAttempted = false;
const keysDown = new Set();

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
  const fallback = $('webgl-fallback');
  if (fallback) {
    fallback.textContent = message;
    show(fallback);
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

/* ---------- HUD ---------- */

function updateHudCoins(total) {
  totalCoins = total;
  if (total !== lastCoinsShown) {
    const el = $('hud-coins');
    if (el) el.textContent = String(total);
    lastCoinsShown = total;
  }
  let level = levelFromCoins(total);
  // Prefer the game's own level if it exposes one via getState().
  try {
    if (game && typeof game.getState === 'function') {
      const st = game.getState();
      if (st && typeof st.level === 'number' && st.level >= 1) level = st.level;
    }
  } catch (_e) {
    /* fall back to coin thresholds */
  }
  if (level !== lastLevelShown) {
    const el = $('hud-level');
    if (el) el.textContent = 'Level ' + level;
    lastLevelShown = level;
  }
}

/* ---------- game hooks (Worker C API) ---------- */

function makeHooks() {
  return {
    audio: audio,
    onCoins: function (total) {
      updateHudCoins(total);
    },
    onToast: function (msg) {
      if (msg) showToast(msg, 2500);
    },
    onPrompt: function (text) {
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
      const panel = $('exercise-panel');
      if (!panel) return;
      if (!state) {
        exercising = false;
        hide(panel);
        return;
      }
      exercising = true;
      show(panel);
      const reps = typeof state.reps === 'number' ? state.reps : state.count || 0;
      const total = state.total || state.target || REPS_PER_SET;
      const count = $('rep-count');
      if (count) count.textContent = 'Reps: ' + reps + ' / ' + total;
      const ring = $('rep-ring');
      if (ring) {
        let circumference = 0;
        try {
          circumference = ring.getTotalLength();
        } catch (_e) {
          const r = parseFloat(ring.getAttribute('r') || '0');
          circumference = 2 * Math.PI * r;
        }
        if (circumference > 0) {
          ring.style.strokeDasharray = String(circumference);
          ring.style.strokeDashoffset = String(
            circumference * (1 - Math.min(1, reps / total))
          );
        }
      }
    },
    onAchievement: function (_id, text) {
      if (text) showAchievement(text);
    },
  };
}

/* ---------- game lifecycle ---------- */

async function initGymGame() {
  const canvas = $('game-canvas');
  if (!canvas) throw new Error('Game canvas (#game-canvas) not found.');
  if (!GymSimulatorCtor) {
    setLoading(30, 'Loading engine…');
    const mod = await import('./gym-simulator.js');
    GymSimulatorCtor = mod.GymSimulator;
    if (typeof GymSimulatorCtor !== 'function') {
      throw new Error('GymSimulator export not found in gym-simulator.js.');
    }
  }
  setLoading(60, 'Loading gym…');
  game = new GymSimulatorCtor(canvas, makeHooks());
  const migrated = await game.init();
  setLoading(90, 'Ready…');
  if (typeof migrated === 'number' && migrated > 0) {
    showToast(
      'Welcome back! Your ' + migrated + ' Muscle Points carried over as ' +
        migrated + ' coins.',
      4000
    );
  }
  try {
    if (typeof game.setQuality === 'function') game.setQuality(settings.quality);
  } catch (_e) {
    /* quality is best-effort */
  }
  tryDailyBonus();
  return game;
}

function tryDailyBonus() {
  if (dailyBonusAttempted) return;
  dailyBonusAttempted = true;
  // Integration gap (see report): Worker C did not expose a daily-bonus
  // API in the contract (no init return field, no addCoins/claim method
  // named in the contract). The shell therefore attempts the most likely
  // game methods, and if none exists it does NOTHING — the game owns the
  // economy, so the shell must not write coins to localStorage directly.
  // lastBonus is only recorded when a bonus was actually granted.
  const today = new Date().toISOString().slice(0, 10);
  const last = readSettings().lastBonus;
  if (last === today) return;
  let granted = false;
  try {
    if (game && typeof game.claimDailyBonus === 'function') {
      game.claimDailyBonus(DAILY_BONUS_COINS);
      granted = true;
    } else if (game && typeof game.addCoins === 'function') {
      game.addCoins(DAILY_BONUS_COINS, 'daily-bonus');
      granted = true;
    } else if (game && typeof game.grantDailyBonus === 'function') {
      game.grantDailyBonus(DAILY_BONUS_COINS);
      granted = true;
    }
  } catch (_e) {
    granted = false;
  }
  if (granted) {
    writeSettings({ lastBonus: today });
    showToast('Daily bonus: +' + DAILY_BONUS_COINS + ' coins!', 4000);
  }
}

async function bootGym() {
  const loading = $('loading-screen');
  const instructions = $('instructions-overlay');
  show(loading);
  setLoading(10, 'Loading Gym Simulator…');
  try {
    await initGymGame();
  } catch (err) {
    const msg =
      'Gym Simulator could not start: ' +
      (err && err.message ? err.message : 'unknown error') +
      ' Please refresh the page to try again.';
    loadingError(msg);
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
  show(instructions);
}

function startPlaying() {
  if (!game || running) return;
  hide($('instructions-overlay'));
  audio.ensure();
  audio.play('click');
  try {
    game.start();
  } catch (_e) {
    loadingError('Gym Simulator could not start. Please refresh the page.');
    return;
  }
  running = true;
  paused = false;
  hide($('pause-overlay'));
  show($('hud'));
  if (settings.fpsMeter) startFpsMeter();
}

function pauseGame() {
  if (!game || !running || paused) return;
  try {
    game.pause();
  } catch (_e) {
    /* pause is best-effort */
  }
  paused = true;
  show($('pause-overlay'));
  stopFpsMeter();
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
  if (settings.fpsMeter) startFpsMeter();
}

async function restartGame() {
  hide($('pause-overlay'));
  stopGameInstance();
  paused = false;
  running = false;
  dailyBonusAttempted = false;
  show($('loading-screen'));
  setLoading(10, 'Restarting Gym Simulator…');
  try {
    await initGymGame();
  } catch (err) {
    loadingError(
      'Gym Simulator could not restart: ' +
        (err && err.message ? err.message : 'unknown error')
    );
    return;
  }
  hide($('loading-screen'));
  startPlaying();
}

function stopGameInstance() {
  stopFpsMeter();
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
  keysDown.clear();
  hide($('exercise-panel'));
  hide($('prompt'));
  hide($('hud'));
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
  const title = $('instructions-title');
  if (title) title.textContent = 'Gym Simulator';
  show($('instructions-overlay'));
}

/* ---------- tabs ---------- */

function switchTab(target) {
  if (GAMES.indexOf(target) === -1) return;
  if (target === activeGame) return;
  audio.ensure();
  audio.play('click');
  // Only one game active at a time: fully tear down the gym game.
  if (activeGame === 'gym-simulator') stopGameInstance();
  document.querySelectorAll('.arcade-tab').forEach(function (tab) {
    tab.classList.toggle('tab-active', tab.getAttribute('data-game') === target);
  });
  document.querySelectorAll('.game-panel').forEach(function (panel) {
    panel.classList.toggle('panel-active', panel.id === PANEL_IDS[target]);
  });
  activeGame = target;
  if (target === 'gym-simulator') {
    // Fresh init on return; the save is loaded by the game itself.
    dailyBonusAttempted = false;
    bootGym();
  }
  // Games 2–4: their coming-soon panel is shown (HTML content, Worker A).
  // Nothing to start — the buttons are never dead, the panel explains why.
}

/* ---------- FPS meter (500 ms, never per-frame DOM writes) ---------- */

function startFpsMeter() {
  const meter = $('fps-meter');
  if (!meter) return;
  show(meter);
  if (fpsTimer) return;
  fpsTimer = setInterval(function () {
    if (!game || !running || paused) return;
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

/* ---------- movement input ---------- */

function computeMoveVector() {
  const left = keysDown.has('KeyA') || keysDown.has('ArrowLeft');
  const right = keysDown.has('KeyD') || keysDown.has('ArrowRight');
  const fwd = keysDown.has('KeyW') || keysDown.has('ArrowUp');
  const back = keysDown.has('KeyS') || keysDown.has('ArrowDown');
  let x = (right ? 1 : 0) - (left ? 1 : 0);
  let y = (fwd ? 1 : 0) - (back ? 1 : 0);
  if (x !== 0 && y !== 0) {
    x *= Math.SQRT1_2;
    y *= Math.SQRT1_2;
  }
  if (game && running && !paused) {
    try {
      game.setMoveVector(x, y);
    } catch (_e) {
      /* input is best-effort */
    }
  }
}

/* ---------- mute / fullscreen / settings ---------- */

function refreshMuteUI() {
  const btn = $('btn-mute');
  if (btn) {
    btn.textContent = audio.muted ? '🔇 Muted' : '🔊 Sound';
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
  const frame = $('game-frame');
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
  if (wasPlayingBeforeSettings) pauseGame();
  const panel = $('settings-panel');
  if (!panel) return;
  const quality = $('quality-select');
  if (quality) quality.value = settings.quality || 'medium';
  const fpsToggle = $('fps-toggle');
  if (fpsToggle) fpsToggle.checked = Boolean(settings.fpsMeter);
  refreshMuteUI();
  show(panel);
}

function closeSettings() {
  hide($('settings-panel'));
  if (wasPlayingBeforeSettings) {
    wasPlayingBeforeSettings = false;
    resumeGame();
  }
}

/* ---------- wire up all controls ---------- */

function bindUI() {
  const on = function (id, event, fn) {
    const el = $(id);
    if (el) el.addEventListener(event, fn);
  };

  on('btn-play', 'click', function () {
    startPlaying();
  });
  on('btn-pause', 'click', function () {
    audio.ensure();
    if (paused) resumeGame();
    else pauseGame();
  });
  on('btn-resume', 'click', function () {
    resumeGame();
  });
  on('btn-restart', 'click', function () {
    audio.ensure();
    audio.play('click');
    restartGame();
  });
  on('btn-quit', 'click', function () {
    audio.ensure();
    audio.play('click');
    quitToInstructions();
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
  on('btn-close-settings', 'click', function () {
    audio.ensure();
    audio.play('click');
    closeSettings();
  });
  on('btn-clear-save', 'click', function () {
    if (
      !window.confirm(
        'Clear your Gym Simulator save? Coins, upgrades and best results will be deleted. Your old Gym Empire points are NOT touched.'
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

  on('btn-rep', 'click', function () {
    audio.ensure();
    if (game && exercising) {
      try {
        game.doRep();
      } catch (_e) {
        /* best-effort */
      }
    }
  });
  on('btn-finish-set', 'click', function () {
    audio.ensure();
    audio.play('click');
    if (game && exercising) {
      try {
        game.finishSet();
      } catch (_e) {
        /* best-effort */
      }
    }
  });
  on('btn-interact', 'click', function () {
    audio.ensure();
    if (game && running && !paused) {
      try {
        game.interact();
      } catch (_e) {
        /* best-effort */
      }
    }
  });
  on('btn-jump', 'click', function () {
    audio.ensure();
    if (game && running && !paused) {
      try {
        game.jump();
      } catch (_e) {
        /* best-effort */
      }
    }
  });

  document.querySelectorAll('.arcade-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      switchTab(tab.getAttribute('data-game'));
    });
  });

  /* ----- keyboard ----- */
  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space' || e.code.indexOf('Arrow') === 0) {
      e.preventDefault();
    }
    if (e.repeat) return;
    audio.ensure();
    if (e.code === 'Escape') {
      if (running && !paused) pauseGame();
      else if (running && paused) resumeGame();
      return;
    }
    if (e.code === 'KeyF') {
      toggleFullscreen();
      return;
    }
    if (!running || paused) return;
    if (
      e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' ||
      e.code === 'KeyD' || e.code.indexOf('Arrow') === 0
    ) {
      keysDown.add(e.code);
      computeMoveVector();
    } else if (e.code === 'KeyE') {
      try {
        game.interact();
      } catch (_err) {
        /* best-effort */
      }
    } else if (e.code === 'Space') {
      try {
        if (exercising) game.doRep();
        else game.jump();
      } catch (_err) {
        /* best-effort */
      }
    }
  });
  window.addEventListener('keyup', function (e) {
    if (keysDown.delete(e.code)) computeMoveVector();
  });
  window.addEventListener('blur', function () {
    keysDown.clear();
    computeMoveVector();
  });

  /* ----- mouse: pointer lock + drag fallback ----- */
  const canvas = $('game-canvas');
  const frame = $('game-frame');
  if (canvas) {
    canvas.addEventListener('click', function () {
      audio.ensure();
      if (!running || paused) return;
      if (document.pointerLockElement) return;
      try {
        const p = canvas.requestPointerLock();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {
            /* pointer lock denied — drag fallback stays active */
          });
        }
      } catch (_e) {
        /* pointer lock unavailable — drag fallback stays active */
      }
    });
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    canvas.addEventListener('mousedown', function (e) {
      if (document.pointerLockElement) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('mousemove', function (e) {
      if (!game || !running || paused) return;
      if (document.pointerLockElement === canvas) {
        try {
          game.addCameraDelta(e.movementX || 0, e.movementY || 0);
        } catch (_err) {
          /* best-effort */
        }
      } else if (dragging) {
        try {
          game.addCameraDelta(e.clientX - lastX, e.clientY - lastY);
        } catch (_err) {
          /* best-effort */
        }
        lastX = e.clientX;
        lastY = e.clientY;
      }
    });
    window.addEventListener('mouseup', function () {
      dragging = false;
    });
  }

  /* ----- touch: joystick + right-half camera drag ----- */
  const joystick = $('joystick');
  const knob = $('joystick-knob');
  if (joystick && knob) {
    const RADIUS = 48;
    let joyId = null;
    let joyCenter = { x: 0, y: 0 };
    const setKnob = function (dx, dy) {
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    };
    const applyTouch = function (touch) {
      let dx = touch.clientX - joyCenter.x;
      let dy = touch.clientY - joyCenter.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > RADIUS) {
        dx = (dx / len) * RADIUS;
        dy = (dy / len) * RADIUS;
      }
      setKnob(dx, dy);
      if (game && running && !paused) {
        try {
          game.setMoveVector(dx / RADIUS, -dy / RADIUS);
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
          if (game && running && !paused) {
            try {
              game.setMoveVector(0, 0);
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
            game.addCameraDelta((t.clientX - camX) * 2, (t.clientY - camY) * 2);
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
  updateHudCoins(0);
}

/* ---------- boot ---------- */

function boot() {
  try {
    bindUI();
    // Title for the coming-soon panels is Worker A's HTML; the shell only
    // switches panels. Game 1 is the default active tab.
    if (!webglAvailable()) {
      const fallback = $('webgl-fallback');
      const loading = $('loading-screen');
      if (loading) hide(loading);
      if (fallback) {
        fallback.textContent =
          'Your browser could not start WebGL, so the 3D gym cannot load. ' +
          'Please try Chrome, Edge or Firefox with hardware acceleration enabled, ' +
          'then refresh this page. The rest of the site still works.';
        show(fallback);
      }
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
