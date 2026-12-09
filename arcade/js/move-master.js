// move-master.js — GymTranning Arcade, Game 2 (new games, worker M)
// "Move Master" (Coach Says: Move Master). Canvas 2D rhythm / copy-the-
// move game for ages 6-12. No new dependencies, no binary assets, no
// audio files: sound comes from the AudioSynth instance passed in as
// hooks.audio (only the existing names click/coin/rep/thud/success/good/
// perfect/victory are used; the beat tick is 'rep').
// Coins go ONLY through economy.js (shared ge_gym_coins wallet).
//
// Contract (shell, arcade-shell.js GAME_REGISTRY 'move-master'):
//   export class MoveMasterGame; new MoveMasterGame(canvas, hooks),
//   await game.init(), lifecycle start()/pause()/resume()/stop()/dispose().
//   game.running === true while a round is active (the shell reads it).
//   game._paused boolean is read by the shell's gameIsPaused().
//   Keys 1-4 arrive via onKeyDown(code) (the shell dispatches them).
//   The game binds its OWN panel buttons in init().
// Saves: own key 'ge_gym_move' {best, bestCombo, level, achievements};
// bests merge into 'ge_gym_best' under 'move-master' as a NUMBER
// (read-modify-write, never clobber other keys) — the shell reads it as
// a number and re-applies the same max from the round-end event.
//
// HOW TO PLAY (RESEARCH.md §4): the athlete performs a move centre
// stage — the move is SHOWN, not described. Four big buttons below the
// stage show move names + a small drawn picture of the pose. A beat bar
// sweeps; tap the button matching the move on the beat. Correct + on-beat
// = PERFECT (+3); correct but off-beat = GOOD (+1); wrong button = MISS
// (combo resets, soft 'thud', no harsh penalty). Every 8th beat is a
// "Coach Says!" beat: tap the called move fast — but sometimes the coach
// stays quiet and the move just plays: do NOT tap (tapping = Miss).
// Round: 60 seconds OR 3 misses. BPM 90 -> 130 across levels.

import { drawAthlete } from './athlete2d.js?v=14';
import { addCoins, getCoins } from './economy.js?v=14';

const SAVE_KEY = 'ge_gym_move';
const BEST_KEY = 'ge_gym_best';
const ROUND_SECONDS = 60;
const MAX_MISSES = 3;
const COACH_EVERY_BEATS = 8;
const COACH_CALL_CHANCE = 0.6; // real "Coach says" vs quiet trap beat
const UNLOCK_SCORE = 45; // score needed to unlock the next level
const STAR_3 = 90;
const STAR_2 = 45;

const MOVES = {
  jack: {
    id: 'jack', name: 'Jumping Jack', pose: 'jack', rate: 1,
    fact: 'Jumping jacks wake up your whole body — a great warm-up!',
    body: 'Works: whole body.',
  },
  squat: {
    id: 'squat', name: 'Squat', pose: 'squat', rate: 1,
    fact: 'Squats make your legs strong for running and jumping.',
    body: 'Works: legs.',
  },
  march: {
    id: 'march', name: 'March', pose: 'march', rate: 0.5,
    fact: 'Marching is a gentle way to warm up your legs.',
    body: 'Works: legs.',
  },
  knees: {
    id: 'knees', name: 'High Knees', pose: 'knees', rate: 1,
    fact: 'High knees make your heart beat faster — your heart is a muscle too!',
    body: 'Works: legs and heart.',
  },
  punch: {
    id: 'punch', name: 'Punch', pose: 'punch', rate: 1,
    fact: 'Punching works your arms and shoulders — strong arms help you climb and carry.',
    body: 'Works: arms and shoulders.',
  },
  star: {
    id: 'star', name: 'Star Jump', pose: 'star', rate: 1,
    fact: 'Star jumps build power in your legs — jump like a star!',
    body: 'Works: whole body.',
  },
};
const MOVE_IDS = ['jack', 'squat', 'march', 'knees', 'punch', 'star'];

// One new idea at a time (staircase): L1 four simple moves at a slow
// beat, L2 +punch and Coach Says, L5 +star jump, faster. Every level
// pool has at least 4 moves: the 4 answer buttons must always show 4
// DISTINCT moves (a 3-move pool duplicated the first button — the v13
// live test showed a doubled "Jumping Jack" and no Punch button).
// Coach Says starts at L2 so a new player meets it in their second
// round (v13 gated it to L4, where no first-session tester ever saw it).
const LEVELS = [
  { level: 1, moves: ['jack', 'squat', 'march', 'knees'], bpm: 90, coach: false },
  { level: 2, moves: ['jack', 'squat', 'march', 'knees', 'punch'], bpm: 100, coach: true },
  { level: 3, moves: ['jack', 'squat', 'march', 'knees', 'punch'], bpm: 110, coach: true },
  { level: 4, moves: ['jack', 'squat', 'march', 'knees', 'punch'], bpm: 120, coach: true },
  { level: 5, moves: ['jack', 'squat', 'march', 'knees', 'punch', 'star'], bpm: 130, coach: true },
];

const ACHIEVEMENTS = {
  'move-first-perfect': 'First Perfect in Move Master',
  'move-combo-10': 'Combo ×10 in Move Master',
  'move-coach-says': 'Answered Coach Says in Move Master',
};

function loadJSON(key, fallback) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const v = JSON.parse(raw);
    return v === null || v === undefined ? fallback : v;
  } catch (_e) {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_e) { /* storage blocked: game continues in memory */ }
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function pickOther(rng, pool, excludeId, count) {
  const others = pool.filter(function (id) { return id !== excludeId; });
  const out = [];
  while (others.length > 0 && out.length < count) {
    const i = Math.floor(rng() * others.length);
    out.push(others.splice(i, 1)[0]);
  }
  return out;
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

export class MoveMasterGame {
  constructor(canvas, hooks) {
    this.canvas = canvas || null;
    this.hooks = Object.assign({
      audio: null,
      onCoins: function () {},
      onToast: function () {},
      onAchievement: function () {},
      onEvent: function () {},
    }, hooks || {});
    this.running = false; // shell reads this: true while a round is active
    this._paused = false; // shell reads this via gameIsPaused()
    this._state = 'idle'; // idle | playing | paused | result
    this._save = this._loadSave();
    this._level = clamp(this._save.level || 1, 1, LEVELS.length);
    this._ctx = null;
    this._w = 0;
    this._h = 0;
    this._dpr = 1;
    this._rafId = 0;
    this._loopOn = false;
    this._lastT = null;
    this._elapsed = 0; // seconds since round start (drives pose phase)
    this._idleT = 0; // seconds on menu/result screens (idle animation)
    this._handlers = []; // { el, type, fn } for dispose()
    this._controlsEl = null;
    this._buttons = []; // { el, mini, label, keyEl, moveId }
    this._playBtn = null;
    this._playRect = null; // canvas PLAY hit rect (start screen)
    this._againRect = null; // canvas PLAY AGAIN hit rect (result screen)
    this._resetRound();
    this._tick = this._tick.bind(this);
    this._onResize = this._onResize.bind(this);
    this._onVisibility = this._onVisibility.bind(this);
  }

  // ---------- save ----------

  _loadSave() {
    const s = loadJSON(SAVE_KEY, {});
    return {
      best: typeof s.best === 'number' ? s.best : 0,
      bestCombo: typeof s.bestCombo === 'number' ? s.bestCombo
        : (typeof s.best_combo === 'number' ? s.best_combo : 0),
      level: typeof s.level === 'number' ? s.level : 1,
      achievements: Array.isArray(s.achievements) ? s.achievements.slice() : [],
    };
  }

  _persistSave() {
    saveJSON(SAVE_KEY, this._save);
  }

  _awardAchievement(id) {
    if (this._save.achievements.indexOf(id) >= 0) return;
    this._save.achievements.push(id);
    this._persistSave();
    try { this.hooks.onAchievement(id, ACHIEVEMENTS[id] || id); } catch (_e) { /* ignore */ }
  }

  // ---------- round state ----------

  _resetRound() {
    const cfg = LEVELS[this._level - 1];
    this._cfg = cfg;
    this._bpm = cfg.bpm;
    this._beatDur = 60 / cfg.bpm;
    // Child-fair perfect window: never as tight as the old Bodybuilding
    // ~1 s sweep. ±0.18 of a beat at L1, ±0.14 at L5 — Perfect stays
    // genuinely achievable at every level. (Lookup, not 0.18 - 0.01*n,
    // so the L5 value is exactly 0.14, not 0.13999….)
    this._perfectHalf = [0.18, 0.17, 0.16, 0.15, 0.14][this._level - 1];
    this._score = 0;
    this._combo = 0;
    this._bestCombo = 0;
    this._perfects = 0;
    this._goods = 0;
    this._misses = 0;
    this._timeLeft = ROUND_SECONDS;
    this._beatIndex = 0;
    this._beatT = 0;
    this._beatScored = false;
    this._currentMove = null;
    this._prevMove = null;
    this._coachCall = false; // this beat has a real "Coach says" call
    this._coachTrap = false; // this beat is a quiet trap beat: do not tap
    this._coachMove = null;
    this._trapTapped = false;
    this._options = [];
    this._buttonMoves = []; // the 4 moves on the buttons, stable per round
    this._movesSeen = [];
    this._elapsed = 0;
    this._flourishT = 0;
    this._flashT = 0;
    this._flashKind = '';
    this._roundEnded = false;
    this._endReason = '';
    this._stars = 0;
    this._coinsEarned = 0;
    this._resultFact = null;
    this._leveledUp = false;
  }

  // ---------- lifecycle ----------

  async init() {
    this._resize();
    this._buildControls();
    this._bindCanvasClick();
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', this._onResize);
      this._handlers.push({ el: window, type: 'resize', fn: this._onResize });
    }
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', this._onVisibility);
      this._handlers.push({ el: document, type: 'visibilitychange', fn: this._onVisibility });
    }
    this._refreshButtons();
    this._loopStart(); // idle screen animates (athlete waves idly)
    return true;
  }

  start() {
    // Fresh round at the highest unlocked level. The shell's Play /
    // Start buttons call this; Play Again on the result screen too.
    this._resetRound();
    this._state = 'playing';
    this.running = true;
    this._paused = false;
    this._nextBeat(true);
    this._refreshButtons();
    try {
      if (this.hooks.audio && typeof this.hooks.audio.ensure === 'function') {
        this.hooks.audio.ensure();
      }
    } catch (_e) { /* audio is best-effort */ }
    try { this.hooks.onToast('Level ' + this._level + ' — copy the coach! Tap the matching move on the beat.'); } catch (_e) { /* ignore */ }
    this._loopStart();
  }

  pause() {
    if (this._state !== 'playing') return;
    this._state = 'paused';
    this._paused = true;
    this._loopStop();
  }

  resume() {
    if (this._state !== 'paused') return;
    this._state = 'playing';
    this._paused = false;
    this._loopStart();
  }

  stop() {
    this._state = 'idle';
    this.running = false;
    this._paused = false;
    this._resetRound();
    this._refreshButtons();
    this._loopStop();
    this._draw();
  }

  dispose() {
    this._loopStop();
    this._state = 'idle';
    this.running = false;
    this._paused = false;
    const handlers = this._handlers.slice();
    this._handlers = [];
    handlers.forEach(function (h) {
      try {
        if (h.el && typeof h.el.removeEventListener === 'function') h.el.removeEventListener(h.type, h.fn);
      } catch (_e) { /* ignore */ }
    });
    try {
      if (this._controlsEl && this._controlsEl.parentNode) {
        this._controlsEl.parentNode.removeChild(this._controlsEl);
      }
    } catch (_e) { /* ignore */ }
    this._controlsEl = null;
    this._buttons = [];
    this._playBtn = null;
  }

  // Shell forwards keys 1-4 while a round is running. No own document
  // keydown listener: the shell dispatches onKeyDown, so a second
  // listener would double-fire every tap.
  onKeyDown(code) {
    if (this._state !== 'playing') return;
    const map = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };
    if (Object.prototype.hasOwnProperty.call(map, code)) {
      this._tapOption(map[code]);
    }
  }

  onKeyUp() { /* no held keys in this game */ }
  clearKeys() { /* no held keys in this game */ }

  // ---------- controls (own panel buttons) ----------

  _buildControls() {
    if (typeof document === 'undefined' || !document.createElement) return;
    let host = null;
    try {
      host = document.getElementById('panel-move-master')
        || (this.canvas && this.canvas.parentNode)
        || document.body;
    } catch (_e) { host = null; }
    if (!host || typeof host.appendChild !== 'function') return;
    const wrap = document.createElement('div');
    // NOTE: no id here — the HTML already owns id="move-master-controls"
    // for the slot; giving this wrapper the same id produced invalid
    // duplicate-id HTML. The wrapper is styled by class + inline style.
    wrap.className = 'mm-controls';
    wrap.setAttribute('style', 'display:flex;flex-direction:column;gap:8px;margin-top:8px;');
    const row = document.createElement('div');
    row.className = 'mm-btn-row';
    row.setAttribute('style', 'display:flex;gap:8px;');
    const self = this;
    for (let i = 0; i < 4; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mm-move-btn';
      btn.setAttribute('style', 'flex:1;min-height:56px;padding:4px 2px;font-size:15px;font-weight:700;border-radius:12px;border:2px solid #334155;background:#1e293b;color:#f8fafc;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;touch-action:manipulation;');
      const mini = document.createElement('canvas');
      mini.width = 48; mini.height = 48;
      mini.setAttribute('style', 'width:44px;height:44px;');
      const label = document.createElement('span');
      label.textContent = '—';
      const key = document.createElement('span');
      key.textContent = String(i + 1);
      key.setAttribute('style', 'font-size:11px;opacity:0.6;font-weight:400;');
      btn.appendChild(mini);
      btn.appendChild(label);
      btn.appendChild(key);
      const idx = i;
      const onClick = function () { self._tapOption(idx); };
      btn.addEventListener('click', onClick);
      this._handlers.push({ el: btn, type: 'click', fn: onClick });
      row.appendChild(btn);
      this._buttons.push({ el: btn, mini: mini, label: label, moveId: null });
    }
    wrap.appendChild(row);
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'mm-play-btn';
    play.textContent = '▶ Play';
    play.setAttribute('style', 'min-height:48px;font-size:17px;font-weight:800;border-radius:12px;border:0;background:#b7f34a;color:#0b1226;cursor:pointer;');
    const onPlay = function () { self.start(); };
    play.addEventListener('click', onPlay);
    this._handlers.push({ el: play, type: 'click', fn: onPlay });
    wrap.appendChild(play);
    this._playBtn = play;
    host.appendChild(wrap);
    this._controlsEl = wrap;
  }

  _bindCanvasClick() {
    if (!this.canvas || typeof this.canvas.addEventListener !== 'function') return;
    const self = this;
    const onClick = function (ev) {
      if (self._state === 'idle' && self._playRect && self._hit(ev, self._playRect)) {
        self.start();
      } else if (self._state === 'result' && self._againRect && self._hit(ev, self._againRect)) {
        self.start();
      }
    };
    this.canvas.addEventListener('click', onClick);
    this._handlers.push({ el: this.canvas, type: 'click', fn: onClick });
  }

  _hit(ev, rect) {
    if (!rect || !ev) return false;
    let x = 0; let y = 0;
    try {
      if (typeof ev.offsetX === 'number') { x = ev.offsetX; y = ev.offsetY; }
      else if (this.canvas && typeof this.canvas.getBoundingClientRect === 'function') {
        const r = this.canvas.getBoundingClientRect();
        x = ev.clientX - r.left; y = ev.clientY - r.top;
      }
    } catch (_e) { return false; }
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  // The 4 buttons show the round's stable move set (_buttonMoves,
  // built once per round in _nextBeat). Buttons are created once in
  // _buildControls and only their labels/state change here — the row
  // is never rebuilt, so mouse clicks can never hit a stale element,
  // and keys 1-4 keep their meaning for the whole round.
  _refreshButtons() {
    const pool = this._cfg.moves;
    let opts = this._options.length ? this._options.slice() : pool.slice(0, 4);
    // Guard: never show a duplicated move. The stable set is always 4
    // distinct moves; this only fires if a future level pool shrinks.
    for (const id of MOVE_IDS) {
      if (opts.length >= 4) break;
      if (opts.indexOf(id) < 0) opts.push(id);
    }
    const playing = this._state === 'playing';
    for (let i = 0; i < this._buttons.length; i++) {
      const b = this._buttons[i];
      const id = opts[i] || MOVE_IDS[i];
      b.moveId = id;
      const mv = MOVES[id];
      try {
        b.label.textContent = mv ? mv.name : '—';
        if (b.el) {
          b.el.disabled = !playing;
          b.el.style.opacity = playing ? '1' : '0.55';
          b.el.style.borderColor = (playing && this._currentMove === id && this._beatScored)
            ? '#22d3ee' : '#334155';
        }
      } catch (_e) { /* headless stub: ignore */ }
      this._drawMini(b, id);
    }
    try {
      if (this._playBtn) {
        this._playBtn.textContent = this._state === 'result' ? '↻ Play Again' : '▶ Play';
      }
    } catch (_e) { /* ignore */ }
  }

  _drawMini(b, moveId) {
    try {
      if (!b.mini || typeof b.mini.getContext !== 'function') return;
      const mctx = b.mini.getContext('2d');
      if (!mctx) return;
      mctx.clearRect(0, 0, 48, 48);
      const mv = MOVES[moveId];
      if (!mv) return;
      drawAthlete(mctx, { x: 24, y: 46, s: 22, pose: mv.pose, phase: 0.5, palette: 'gym-lime' });
    } catch (_e) { /* mini pictures are decoration: never break the game */ }
  }

  // ---------- beat engine ----------

  _nextBeat(first) {
    // Settle the beat that just ended: a quiet trap beat survived
    // without a tap earns a listening point.
    if (!first && this._coachTrap && !this._trapTapped && !this._beatScored) {
      this._score += 1;
      this._combo += 1;
      if (this._combo > this._bestCombo) this._bestCombo = this._combo;
      this._flash('good');
      try { this.hooks.onToast('Good ears! +1 — you waited for Coach Says.'); } catch (_e) { /* ignore */ }
      this._playSound('good');
    }
    this._beatIndex += 1;
    this._beatT = 0;
    this._beatScored = false;
    this._trapTapped = false;
    this._coachCall = false;
    this._coachTrap = false;
    this._coachMove = null;
    const pool = this._cfg.moves;
    const isCoachBeat = this._cfg.coach && (this._beatIndex % COACH_EVERY_BEATS === 0);
    if (isCoachBeat) {
      const called = Math.random() < COACH_CALL_CHANCE;
      const mv = pool[Math.floor(Math.random() * pool.length)];
      this._currentMove = mv;
      this._prevMove = mv;
      if (called) {
        this._coachCall = true;
        this._coachMove = mv;
      } else {
        this._coachTrap = true;
      }
    } else {
      let mv = pool[Math.floor(Math.random() * pool.length)];
      if (pool.length > 1) {
        let guard = 0;
        while (mv === this._prevMove && guard < 8) {
          mv = pool[Math.floor(Math.random() * pool.length)];
          guard += 1;
        }
      }
      this._currentMove = mv;
      this._prevMove = mv;
    }
    // The beat that just ended, for the stable button set (below).
    const prevMove = this._currentMove;
    if (this._movesSeen.indexOf(this._currentMove) < 0) this._movesSeen.push(this._currentMove);
    // Options: the 4 buttons keep a STABLE set of moves for the whole
    // round, so keys 1-4 (and the button positions) never change
    // meaning mid-round — the v13 live test showed the order
    // reshuffling every beat, so a key press hit a different move than
    // the one the player had just read. First beat of the round: the
    // current move + 3 others, shuffled once. Later beats: if the new
    // current move is not among the 4, swap out the previous beat's
    // move for it — only one button ever changes at a time, and the
    // answer is always among the 4.
    if (!this._buttonMoves.length) {
      const others = pickOther(Math.random, pool, this._currentMove, 3);
      const set = [this._currentMove].concat(others);
      // Safety net: never leave a button duplicated. A level pool is
      // always >= 4 now, so this only fires if a pool shrinks later.
      for (const id of MOVE_IDS) {
        if (set.length >= 4) break;
        if (set.indexOf(id) < 0) set.push(id);
      }
      this._buttonMoves = shuffle(set, Math.random);
    } else if (this._buttonMoves.indexOf(this._currentMove) < 0) {
      let slot = this._buttonMoves.indexOf(prevMove);
      if (slot < 0) slot = 0;
      this._buttonMoves[slot] = this._currentMove;
    }
    this._options = this._buttonMoves.slice();
    this._refreshButtons();
    if (!first) this._playSound('rep'); // beat tick
  }

  _tapOption(idx) {
    if (this._state !== 'playing') return;
    const b = this._buttons[idx];
    const moveId = (b && b.moveId) || (this._options[idx] || null);
    if (!moveId) return;
    this._tapMove(moveId);
  }

  _tapMove(moveId) {
    if (this._state !== 'playing' || this._roundEnded) return;
    // A tap on a quiet trap beat is a Miss — that is the whole point of
    // Coach Says: it stops button-mashing.
    if (this._coachTrap) {
      this._trapTapped = true;
      this._beatScored = true;
      this._miss(moveId, 'Oops — Coach didn\'t say it! Wait for "Coach says".');
      return;
    }
    if (this._beatScored) return; // one scored tap per beat
    this._beatScored = true;
    if (moveId === this._currentMove) {
      const phase = clamp(this._beatT / this._beatDur, 0, 1);
      const d = Math.abs(phase - 0.5);
      if (d <= this._perfectHalf) {
        this._score += 3;
        this._perfects += 1;
        this._combo += 1;
        if (this._combo > this._bestCombo) this._bestCombo = this._combo;
        this._flourishT = 0.6;
        this._flash('perfect');
        this._playSound('perfect');
        this._awardAchievement('move-first-perfect');
        if (this._coachCall) {
          this._awardAchievement('move-coach-says');
          try { this.hooks.onToast('Coach Says! PERFECT +3'); } catch (_e) { /* ignore */ }
        }
        if (this._combo >= 10) this._awardAchievement('move-combo-10');
      } else {
        this._score += 1;
        this._goods += 1;
        this._combo += 1;
        if (this._combo > this._bestCombo) this._bestCombo = this._combo;
        this._flash('good');
        this._playSound('good');
        if (this._coachCall) {
          this._awardAchievement('move-coach-says');
          try { this.hooks.onToast('Coach Says! GOOD +1'); } catch (_e) { /* ignore */ }
        }
        if (this._combo >= 10) this._awardAchievement('move-combo-10');
      }
      this._refreshButtons();
    } else {
      this._miss(moveId, 'Miss — that was ' + MOVES[this._currentMove].name + '!');
    }
  }

  _miss(moveId, msg) {
    this._combo = 0;
    this._misses += 1;
    this._flash('miss');
    this._playSound('thud');
    try { this.hooks.onToast(msg); } catch (_e) { /* ignore */ }
    this._refreshButtons();
    if (this._misses >= MAX_MISSES) this._endRound('misses');
  }

  _flash(kind) {
    this._flashKind = kind;
    this._flashT = kind === 'perfect' ? 0.45 : 0.3;
  }

  _playSound(name) {
    try {
      const a = this.hooks.audio;
      if (a && typeof a.play === 'function') a.play(name);
    } catch (_e) { /* audio is best-effort */ }
  }

  // ---------- round end ----------

  _endRound(reason) {
    if (this._roundEnded || this._state !== 'playing') return;
    this._roundEnded = true;
    this._endReason = reason;
    this._state = 'result';
    this.running = false;
    this._paused = false;
    this._stars = this._score >= STAR_3 ? 3 : this._score >= STAR_2 ? 2 : 1;
    this._coinsEarned = Math.floor(this._score / 5) + 5 * this._stars;
    // Level up: one new idea at a time, only on a decent round.
    this._leveledUp = false;
    if (this._score >= UNLOCK_SCORE && this._level < LEVELS.length) {
      this._level += 1;
      this._leveledUp = true;
    }
    // Persist bests (own save + shared bests, read-modify-write).
    if (this._score > this._save.best) this._save.best = this._score;
    if (this._bestCombo > this._save.bestCombo) this._save.bestCombo = this._bestCombo;
    this._save.level = this._level;
    this._persistSave();
    const bestObj = loadJSON(BEST_KEY, {});
    const prevBest = typeof bestObj['move-master'] === 'number' ? bestObj['move-master'] : 0;
    if (this._save.best > prevBest) {
      bestObj['move-master'] = this._save.best;
      saveJSON(BEST_KEY, bestObj);
    }
    // Coins: once per round only, after the round finished. Never negative.
    let total = 0;
    try {
      total = addCoins(this._coinsEarned);
    } catch (_e) {
      total = getCoins();
    }
    try { this.hooks.onCoins(total); } catch (_e) { /* ignore */ }
    try {
      this.hooks.onEvent('move-round-end', {
        score: this._score, bestCombo: this._bestCombo, perfects: this._perfects,
      });
    } catch (_e) { /* ignore */ }
    // Result-screen facts: one Move Fact + one body fact, from a move
    // actually played this round (or the level's first move).
    const factId = this._movesSeen.length
      ? this._movesSeen[Math.floor(Math.random() * this._movesSeen.length)]
      : this._cfg.moves[0];
    this._resultFact = MOVES[factId];
    this._playSound(this._stars >= 2 ? 'victory' : 'good');
    try {
      this.hooks.onToast('Round over! +' + this._coinsEarned + ' coins'
        + (this._leveledUp ? ' — Level ' + this._level + ' unlocked!' : ''));
    } catch (_e) { /* ignore */ }
    this._refreshButtons();
  }

  // ---------- main loop ----------

  _loopStart() {
    if (this._loopOn) return;
    this._loopOn = true;
    this._lastT = null;
    if (typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(this._tick);
    }
  }

  _loopStop() {
    this._loopOn = false;
    this._lastT = null;
    if (this._rafId && typeof cancelAnimationFrame === 'function') {
      try { cancelAnimationFrame(this._rafId); } catch (_e) { /* ignore */ }
    }
    this._rafId = 0;
  }

  _tick(t) {
    if (!this._loopOn) return;
    const now = typeof t === 'number' ? t : 0;
    let dt = 0;
    if (this._lastT !== null && now >= this._lastT) {
      dt = Math.min(0.1, (now - this._lastT) / 1000);
    }
    this._lastT = now;
    if (this._state === 'playing') {
      this._elapsed += dt;
      this._timeLeft -= dt;
      this._beatT += dt;
      if (this._flourishT > 0) this._flourishT = Math.max(0, this._flourishT - dt);
      if (this._flashT > 0) this._flashT = Math.max(0, this._flashT - dt);
      // Beat boundary: settle the old beat, start the next, tick.
      while (this._beatT >= this._beatDur && this._state === 'playing') {
        this._beatT -= this._beatDur;
        this._nextBeat(false);
      }
      if (this._timeLeft <= 0 && this._state === 'playing') {
        this._timeLeft = 0;
        this._endRound('time');
      }
    } else {
      this._idleT += dt;
      if (this._flashT > 0) this._flashT = Math.max(0, this._flashT - dt);
    }
    this._draw();
    if (this._loopOn && typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(this._tick);
    }
  }

  _onResize() {
    this._resize();
    this._draw();
  }

  _onVisibility() {
    try {
      if (typeof document !== 'undefined' && document.hidden && this._state === 'playing') {
        this.pause();
      }
    } catch (_e) { /* ignore */ }
  }

  _resize() {
    try {
      if (!this.canvas) return;
      const dpr = (typeof window !== 'undefined' && window.devicePixelRatio)
        ? Math.min(window.devicePixelRatio, 2) : 1;
      this._dpr = dpr;
      const cssW = (this.canvas.clientWidth && this.canvas.clientWidth > 0)
        ? this.canvas.clientWidth : (this.canvas.width || 360);
      const cssH = (this.canvas.clientHeight && this.canvas.clientHeight > 0)
        ? this.canvas.clientHeight : (this.canvas.height || 500);
      this._w = cssW;
      this._h = cssH;
      const pxW = Math.round(cssW * dpr);
      const pxH = Math.round(cssH * dpr);
      if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
        this.canvas.width = pxW;
        this.canvas.height = pxH;
      }
      if (typeof this.canvas.getContext === 'function') {
        this._ctx = this.canvas.getContext('2d');
      }
    } catch (_e) { /* headless stub: keep last size */ }
  }

  // ---------- drawing ----------

  _draw() {
    const ctx = this._ctx;
    if (!ctx || !this._w || !this._h) return;
    const W = this._w; const H = this._h;
    try { ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0); } catch (_e) { /* ignore */ }
    // Background: charcoal/navy arena.
    ctx.fillStyle = '#0b1226';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#111c33';
    ctx.fillRect(0, 0, W, 4);
    if (this._state === 'idle') { this._drawStart(ctx, W, H); return; }
    if (this._state === 'result') { this._drawResult(ctx, W, H); return; }
    this._drawGame(ctx, W, H);
  }

  _text(ctx, str, x, y, size, color, weight) {
    ctx.font = (weight || '700') + ' ' + size + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  _drawGame(ctx, W, H) {
    // HUD.
    this._text(ctx, 'Score ' + this._score, W * 0.16, 20, 17, '#f8fafc');
    this._text(ctx, 'Level ' + this._level, W * 0.5, 20, 17, '#b7f34a');
    this._text(ctx, 'Time ' + Math.ceil(this._timeLeft) + 's', W * 0.84, 20, 17, '#f8fafc');
    this._text(ctx, 'Combo ×' + this._combo, W * 0.16, 42, 14, '#22d3ee');
    this._text(ctx, 'Miss ' + this._misses + '/' + MAX_MISSES, W * 0.84, 42, 14, '#f87171');
    // Beat bar: the whole bar is GOOD, the centre band is PERFECT.
    const barX = W * 0.08; const barW = W * 0.84; const barY = 62; const barH = 18;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(barX, barY, barW, barH);
    const perfectW = barW * this._perfectHalf * 2;
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(barX + (barW - perfectW) / 2, barY, perfectW, barH);
    ctx.fillStyle = '#b7f34a';
    ctx.fillRect(barX, barY, barW, 3);
    ctx.fillRect(barX, barY + barH - 3, barW, 3);
    // Sweeping marker.
    const phase = clamp(this._beatT / this._beatDur, 0, 1);
    const mx = barX + phase * barW;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(mx, barY + barH / 2, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b1226';
    ctx.beginPath();
    ctx.arc(mx, barY + barH / 2, 5, 0, Math.PI * 2);
    ctx.fill();
    this._text(ctx, 'PERFECT', W * 0.5, barY + barH + 14, 11, '#22d3ee');
    // Coach banner.
    const bannerY = 116;
    if (this._coachCall && this._coachMove) {
      this._text(ctx, 'Coach says: ' + MOVES[this._coachMove].name.toUpperCase() + '!', W * 0.5, bannerY, 20, '#fbbf24');
    } else if (this._coachTrap) {
      this._text(ctx, 'Coach is quiet… don\'t tap!', W * 0.5, bannerY, 18, '#f87171');
    } else if (this._state === 'paused') {
      this._text(ctx, 'Paused — tap Play to keep going', W * 0.5, bannerY, 16, '#f8fafc');
    }
    // Stage floor.
    const groundY = H * 0.68;
    ctx.fillStyle = '#16213a';
    ctx.fillRect(0, groundY, W, H - groundY);
    ctx.fillStyle = '#b7f34a';
    ctx.fillRect(0, groundY, W, 3);
    // Athlete centre stage.
    const s = Math.min(W * 0.42, H * 0.30);
    let pose = 'idle'; let ph = 0;
    if (this._state === 'playing') {
      if (this._flourishT > 0) {
        pose = 'victory';
        ph = 1 - this._flourishT / 0.6;
      } else if (this._currentMove) {
        const mv = MOVES[this._currentMove];
        pose = mv.pose;
        ph = (this._elapsed * (this._bpm / 60) * mv.rate) % 1;
      }
    } else if (this._state === 'paused') {
      pose = this._currentMove ? MOVES[this._currentMove].pose : 'idle';
      ph = 0.5;
    }
    try {
      drawAthlete(ctx, {
        x: W / 2, y: groundY, s: s, pose: pose, phase: ph,
        palette: 'gym-lime', facing: 1, flex: 0,
        breathe: this._state === 'playing' ? 0 : (this._idleT % 2) / 2,
      });
    } catch (_e) { /* athlete draw is best-effort */ }
    // Perfect / good / miss flash.
    if (this._flashT > 0) {
      const a = clamp(this._flashT / 0.45, 0, 1) * 0.22;
      ctx.fillStyle = this._flashKind === 'perfect' ? 'rgba(34,211,238,' + a + ')'
        : this._flashKind === 'good' ? 'rgba(183,243,74,' + a + ')'
        : 'rgba(248,113,113,' + a + ')';
      ctx.fillRect(0, 0, W, H);
    }
    // Beat hint under the stage.
    this._text(ctx, 'Tap the matching move when the gold dot hits the blue zone!', W * 0.5, H - 14, 12, '#94a3b8', '400');
  }

  _drawStart(ctx, W, H) {
    this._text(ctx, 'MOVE MASTER', W * 0.5, H * 0.16, 34, '#b7f34a');
    this._text(ctx, 'Coach Says: copy the move!', W * 0.5, H * 0.16 + 34, 16, '#f8fafc');
    // Waving athlete.
    const s = Math.min(W * 0.42, H * 0.28);
    try {
      drawAthlete(ctx, {
        x: W / 2, y: H * 0.62, s: s, pose: 'victory',
        phase: (this._idleT % 2) / 2, palette: 'gym-lime', facing: 1,
      });
    } catch (_e) { /* ignore */ }
    this._text(ctx, 'Watch the coach do a move.', W * 0.5, H * 0.70, 15, '#f8fafc');
    this._text(ctx, 'Tap the matching button on the beat.', W * 0.5, H * 0.70 + 22, 15, '#f8fafc');
    this._text(ctx, 'PERFECT +3 · GOOD +1 · Wrong = Miss (3 misses end the round)', W * 0.5, H * 0.70 + 44, 12, '#94a3b8', '400');
    const fact = MOVES[this._cfg.moves[0]];
    this._text(ctx, fact.fact, W * 0.5, H * 0.70 + 68, 12, '#22d3ee', '400');
    if (this._save.best > 0) {
      this._text(ctx, 'Best: ' + this._save.best + ' pts · Best combo ×' + this._save.bestCombo + ' · Level ' + this._level, W * 0.5, H * 0.70 + 90, 12, '#fbbf24', '400');
    }
    // PLAY button (canvas hit-test + the DOM Play button both work).
    const bw = Math.min(220, W * 0.6); const bh = 52;
    const bx = (W - bw) / 2; const by = H * 0.86;
    this._playRect = { x: bx, y: by, w: bw, h: bh };
    ctx.fillStyle = '#b7f34a';
    ctx.fillRect(bx, by, bw, bh);
    this._text(ctx, '▶  PLAY', W * 0.5, by + bh / 2, 20, '#0b1226');
  }

  _drawResult(ctx, W, H) {
    this._text(ctx, this._endReason === 'misses' ? '3 misses — round over!' : 'Time! Round over!', W * 0.5, H * 0.10, 22, '#f8fafc');
    // Stars.
    let stars = '';
    for (let i = 0; i < 3; i++) stars += i < this._stars ? '★' : '☆';
    this._text(ctx, stars, W * 0.5, H * 0.10 + 36, 30, '#fbbf24');
    // Celebrating athlete for 2+ stars, idle otherwise. Small and low:
    // v13 drew it at y 0.52H with s up to 0.24H, so its head (figure is
    // ~1.8s tall above the feet) reached the title/stars row. Now the
    // head stays below the stars (stars bottom ~0.10H + 51 px) and the
    // feet stay above the score lines (0.58H).
    const s = Math.min(W * 0.30, H * 0.17);
    try {
      drawAthlete(ctx, {
        x: W / 2, y: H * 0.56, s: s,
        pose: this._stars >= 2 ? 'victory' : 'idle',
        phase: (this._idleT % 2) / 2, palette: 'gym-lime', facing: 1,
      });
    } catch (_e) { /* ignore */ }
    const y0 = H * 0.58;
    this._text(ctx, 'Score: ' + this._score + '  ·  Best combo ×' + this._bestCombo, W * 0.5, y0, 17, '#f8fafc');
    this._text(ctx, 'Perfect ×' + this._perfects + '  ·  Good ×' + this._goods, W * 0.5, y0 + 24, 15, '#22d3ee');
    this._text(ctx, 'Coins earned: +' + this._coinsEarned + '  ·  Best: ' + this._save.best, W * 0.5, y0 + 48, 15, '#fbbf24');
    if (this._leveledUp) {
      this._text(ctx, 'Level ' + this._level + ' unlocked!', W * 0.5, y0 + 72, 15, '#b7f34a');
    }
    if (this._resultFact) {
      this._text(ctx, this._resultFact.fact, W * 0.5, y0 + 98, 13, '#f8fafc', '400');
      this._text(ctx, this._resultFact.body, W * 0.5, y0 + 118, 13, '#94a3b8', '400');
    }
    const bw = Math.min(220, W * 0.6); const bh = 52;
    const bx = (W - bw) / 2; const by = H * 0.88;
    this._againRect = { x: bx, y: by, w: bw, h: bh };
    ctx.fillStyle = '#b7f34a';
    ctx.fillRect(bx, by, bw, bh);
    this._text(ctx, '↻  PLAY AGAIN', W * 0.5, by + bh / 2, 18, '#0b1226');
  }
}
