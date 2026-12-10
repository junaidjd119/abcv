// skip-star.js — GymTranning Arcade, Game 2 (round 3, v15)
// "Skip Star" (jump-rope timing). Canvas 2D one-button timing game for
// ages 6-12. No new dependencies, no binary assets, no audio files:
// sound comes from the AudioSynth instance passed in as hooks.audio
// (only the existing names click/good/perfect/thud/success/victory/
// jump are used). Coins go ONLY through economy.js (shared wallet).
//
// Contract (shell, arcade-shell.js GAME_REGISTRY 'skip-star'):
//   export class SkipStarGame; new SkipStarGame(canvas, hooks),
//   await game.init(), lifecycle start()/pause()/resume()/stop()/dispose().
//   game.running === true while a round is active (the shell reads it).
//   game._paused boolean is read by the shell's gameIsPaused().
//   Space / ArrowUp arrive via onKeyDown(code) (the shell dispatches
//   them); taps/clicks on the canvas jump too (pointerdown).
//   NO game-owned Play button: the shell owns btn-play-* /
//   btn-start-* and calls start(). (v14 lesson: Move Master built its
//   own "▶ Play" button that called start() directly, bypassing the
//   shell — the shell never knew a round was running, so keys were not
//   forwarded and pause/music/immersive mode stayed off. Skip Star
//   builds no Play button at all; the canvas PLAY rect on the start
//   screen is the only in-canvas start, and it is a backup — the shell
//   buttons are the primary path.)
// Saves: own key 'ge_gym_skip' {best, bestCombo, level, achievements};
// bests merge into 'ge_gym_best' under 'skip-star' as a NUMBER
// (read-modify-write, never clobber other keys) — the shell reads it
// as a number and re-applies the same max from the round-end event.
// (Plate Rush wrote an OBJECT there in v14 and the shell clobbered it;
// Skip Star writes a number, like Move Master did.)
//
// HOW TO PLAY: the rope sweeps around the athlete — the rope IS the
// timer (no timing bar; the old Bodybuilding timing bar is deliberately
// NOT repeated). Jump when the rope is at your feet: a jump timed so
// the rope passes near the middle of your jump is PERFECT (+3); a jump
// that clears the rope off-centre is GOOD (+1); standing on the ground
// when the rope sweeps under your feet is a TRIP (combo resets, soft
// 'thud', no harsh penalty). Round: 60 seconds OR 3 trips.
// The rope speeds up with level/time; a heart meter climbs with it —
// green is healthy effort, red is too fast — teaching heart-rate
// zones while you play.
//
// Anti-spam (by design, not by punishment): a jump has a landing +
// recovery window, so the jump cycle is shorter than the rope period
// at every level — blind jump-spam drifts out of phase with the rope
// and trips within a few passes. Timing wins; spamming loses.

import { drawAthlete } from './athlete2d.js?v=15';
import { addCoins, getCoins } from './economy.js?v=15';

const SAVE_KEY = 'ge_gym_skip';
const BEST_KEY = 'ge_gym_best';
const ROUND_SECONDS = 60;
const MAX_TRIPS = 3;
const UNLOCK_SCORE = 45; // score needed to unlock the next level
const STAR_3 = 90;
const STAR_2 = 45;

// One new idea at a time (staircase). sweepsPerMin is the rope speed;
// perfectHalf is the PERFECT window (seconds either side of the jump's
// centre) — generous early, and NEVER below 0.12 s (120 ms) at any
// level, so a perfect stays child-fair. airDur is how long one jump
// keeps the athlete off the ground; recovery is the landing pause
// before the next jump is allowed (the anti-spam gap — see header).
// L2 double-unders: airDur (0.90 s) spans TWO rope passes (0.80 s
// apart), so one well-timed jump clears both. L3 high knees: the
// airborne pose switches to 'knees' and the feet alternate. L4 speed
// round: a 10 s burst mid-round (t = 20–30 s) at 2x points and a
// faster rope. L5: the fastest rope + the narrowest perfect window.
const LEVELS = [
  { level: 1, name: 'Warm-up', sweepsPerMin: 60, perfectHalf: 0.16, airDur: 0.45, recovery: 0.30, doubleUnder: false, speedBurst: false },
  { level: 2, name: 'Double-unders', sweepsPerMin: 75, perfectHalf: 0.15, airDur: 0.90, recovery: 0.40, doubleUnder: true, speedBurst: false },
  { level: 3, name: 'High knees', sweepsPerMin: 90, perfectHalf: 0.14, airDur: 0.45, recovery: 0.30, doubleUnder: false, speedBurst: false },
  { level: 4, name: 'Speed round', sweepsPerMin: 100, perfectHalf: 0.13, airDur: 0.40, recovery: 0.25, doubleUnder: false, speedBurst: true },
  { level: 5, name: 'Star speed', sweepsPerMin: 120, perfectHalf: 0.12, airDur: 0.38, recovery: 0.25, doubleUnder: false, speedBurst: false },
];
const BURST_START = 20; // seconds into an L4 round
const BURST_END = 30; // seconds into an L4 round
const BURST_POINTS = 2;
const BURST_SPEED = 0.8; // rope period multiplier during the burst
const FIRST_PASS_AT = 1.2; // seconds: the first rope pass, so the
// player watches a full rope cycle before the first jump is needed.

const ACHIEVEMENTS = {
  'skip-first-jump': 'First jump cleared in Skip Star',
  'skip-50': 'Scored 50 in Skip Star',
  'skip-perfect-10': '10 Perfect jumps in Skip Star',
};

// Round-end facts: general healthy-habit facts only (skipping,
// heart zones, sleep). Nothing medical, no numbers that need a
// source, no claims about any named person.
const ROUND_FACTS = [
  'Skipping is real cardio — it makes your heart stronger, just like running!',
  'Your heart beats faster when you exercise. That is normal — it means your heart is working!',
  'Sleep 7–9 hours helps your muscles grow and your body recover.',
  'A good warm-up wakes up your whole body before you play.',
  'Drinking water helps you keep going when you exercise.',
  'Skipping a little every day builds rhythm and coordination.',
];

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

export class SkipStarGame {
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
    this.quality = 'medium';
    this._ctx = null;
    this._w = 0;
    this._h = 0;
    this._dpr = 1;
    this._rafId = 0;
    this._loopOn = false;
    this._lastT = null;
    this._elapsed = 0; // seconds since round start (drives rope + jumps)
    this._idleT = 0; // seconds on menu/result screens (idle animation)
    this._handlers = []; // { el, type, fn } for dispose()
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
    this._score = 0;
    this._combo = 0;
    this._bestCombo = 0;
    this._perfects = 0;
    this._goods = 0;
    this._trips = 0;
    this._timeLeft = ROUND_SECONDS;
    this._elapsed = 0;
    // Rope: first pass at FIRST_PASS_AT, then one per period.
    this._nextPassT = FIRST_PASS_AT;
    this._lastPassT = 0; // elapsed time of the most recent pass (round
    // start counts as one, so the rope starts at the pass position)
    this._passIndex = 0;
    // Jump: t0 = takeoff (elapsed s), airUntil = landing (elapsed s),
    // recoverUntil = next jump allowed (elapsed s). No jump in flight.
    this._jumpT0 = -1;
    this._jumpAirUntil = -1;
    this._jumpRecoverUntil = 0;
    this._jumpVerdict = ''; // verdict of the in-flight jump, decided at
    // its first covered pass and reused for its later passes (L2 double)
    this._jumpPasses = 0; // passes cleared by the in-flight jump
    this._airborne = false;
    this._landT = -1; // elapsed time of the last landing (land pose)
    this._tripT = -1; // elapsed time of the last trip (fail pose)
    this._popup = null; // { text, color, t } — shown ~0.8 s
    this._burstAnnounced = false;
    this._roundEnded = false;
    this._endReason = '';
    this._stars = 0;
    this._coinsEarned = 0;
    this._resultFacts = null;
    this._leveledUp = false;
  }

  // ---------- lifecycle ----------

  async init() {
    this._resize();
    this._bindCanvasInput();
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', this._onResize);
      this._handlers.push({ el: window, type: 'resize', fn: this._onResize });
    }
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', this._onVisibility);
      this._handlers.push({ el: document, type: 'visibilitychange', fn: this._onVisibility });
    }
    this._loopStart(); // idle screen animates (athlete waves idly)
    return true;
  }

  // The shell's Play / START buttons call this — it MUST start the
  // round directly, in one call, with no second click and no canvas
  // click needed. State flips FIRST (so a failure further down can
  // never leave the game half-started), then the round is reset and
  // the loop is (re)started. Idempotent: calling start() while already
  // playing restarts the round, same as Move Master.
  start() {
    this._resetRound();
    this._state = 'playing';
    this.running = true;
    this._paused = false;
    try {
      if (this.hooks.audio && typeof this.hooks.audio.ensure === 'function') {
        this.hooks.audio.ensure();
      }
    } catch (_e) { /* audio is best-effort */ }
    try { this.hooks.onToast('Level ' + this._level + ' — ' + this._cfg.name + '! Jump when the rope is at your feet!'); } catch (_e) { /* ignore */ }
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
  }

  setQuality(q) {
    if (q === 'low' || q === 'medium' || q === 'high') this.quality = q;
    this._resize();
  }

  resize(w, h) {
    this._resize();
    this._draw();
  }

  // Shell forwards Space / ArrowUp while a round is running. No own
  // document keydown listener: the shell dispatches onKeyDown, so a
  // second listener would double-fire every jump.
  onKeyDown(code) {
    if (this._state !== 'playing') return;
    if (code === 'Space' || code === 'ArrowUp') this._jump();
  }

  onKeyUp() { /* no held keys in this game */ }
  clearKeys() { /* no held keys in this game */ }

  // ---------- input ----------

  _bindCanvasInput() {
    if (!this.canvas || typeof this.canvas.addEventListener !== 'function') return;
    const self = this;
    // pointerdown (not click): a jump must fire the instant the finger
    // lands — a click waits for the release, which is a whole beat late
    // at L5. One handler serves all three states: PLAY rect (idle),
    // jump (playing), PLAY AGAIN rect (result).
    const onDown = function (ev) {
      if (self._state === 'idle' && self._playRect && self._hit(ev, self._playRect)) {
        self.start();
      } else if (self._state === 'result' && self._againRect && self._hit(ev, self._againRect)) {
        self.start();
      } else if (self._state === 'playing') {
        self._jump();
      }
    };
    this.canvas.addEventListener('pointerdown', onDown);
    this._handlers.push({ el: this.canvas, type: 'pointerdown', fn: onDown });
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
    // Rects are stored in CSS pixels and input events arrive in CSS
    // pixels — no DPR scaling (the backing store is larger, but the
    // hit-test geometry lives in CSS space, like Move Master's).
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  // ---------- rope + jump engine ----------

  // Current rope period (seconds per sweep). During the L4 burst the
  // rope runs BURST_SPEED x faster.
  _period() {
    const base = 60 / this._cfg.sweepsPerMin;
    return this._inBurst() ? base * BURST_SPEED : base;
  }

  _inBurst() {
    return Boolean(this._cfg.speedBurst) &&
      this._elapsed >= BURST_START && this._elapsed < BURST_END;
  }

  // Rope phase 0..1 at the current elapsed time: 0 at a pass (the
  // rope under the feet), 1 at the next pass. Derived from the pass
  // schedule (via _lastPassT), not from a free-running clock, so the
  // drawn rope and the scored passes can never disagree.
  _ropePhase() {
    const p = this._period();
    return clamp((this._elapsed - this._lastPassT) / p, 0, 1);
  }

  // Heart rate (beats per minute) for the heart meter: climbs with
  // level, with time in the round, and during the L4 burst. Zones:
  // under 150 green (healthy effort), 150–170 amber (working hard),
  // over 170 red (too fast).
  _heartBpm() {
    return Math.round(
      85 + (this._level - 1) * 12 +
      Math.min(45, this._elapsed * 0.7) +
      (this._inBurst() ? 12 : 0)
    );
  }

  _heartZone() {
    const bpm = this._heartBpm();
    if (bpm > 170) return { label: 'Too fast — catch your breath!', color: '#ef4444' };
    if (bpm > 150) return { label: 'Working hard', color: '#f59e0b' };
    if (bpm >= 120) return { label: 'Healthy effort', color: '#22c55e' };
    return { label: 'Warming up', color: '#22c55e' };
  }

  _jump() {
    if (this._state !== 'playing') return;
    if (this._airborne) return; // already in the air
    if (this._elapsed < this._jumpRecoverUntil) return; // landing recovery
    this._jumpT0 = this._elapsed;
    this._jumpAirUntil = this._elapsed + this._cfg.airDur;
    this._jumpRecoverUntil = this._jumpAirUntil + this._cfg.recovery;
    this._jumpVerdict = '';
    this._jumpPasses = 0;
    this._airborne = true;
    this._playSound('jump');
  }

  // One rope pass (the rope swept under the feet) resolves now, at
  // pass time P = this._nextPassT. The athlete clears it iff a jump's
  // air window covers P. Verdict: PERFECT when P sits within
  // perfectHalf of the jump's centre — for a double-under (two passes
  // in one jump) the centre is judged against the MIDPOINT of the two
  // passes, decided at the first pass and reused for the second.
  _resolvePass() {
    const P = this._nextPassT;
    this._passIndex += 1;
    if (!this._jumpCovering(P)) {
      this._trip();
      return;
    }
    // The verdict is decided at the first covered pass of this jump
    // and stored on the instance (this._jumpVerdict), so a double-under's
    // second pass reuses it instead of re-deciding from its own time.
    let verdict = this._jumpVerdict;
    if (!verdict) {
      const passes = this._passesInJump();
      let target = P;
      if (passes.length === 2) target = (passes[0] + passes[1]) / 2;
      const centre = this._jumpT0 + this._cfg.airDur / 2;
      verdict = Math.abs(target - centre) <= this._cfg.perfectHalf ? 'perfect' : 'good';
      this._jumpVerdict = verdict;
    }
    this._jumpPasses += 1;
    const mult = this._inBurst() ? BURST_POINTS : 1;
    const pts = (verdict === 'perfect' ? 3 : 1) * mult;
    this._score += pts;
    this._combo += 1;
    if (this._combo > this._bestCombo) this._bestCombo = this._combo;
    if (verdict === 'perfect') {
      this._perfects += 1;
      this._popup = { text: 'PERFECT! +' + pts, color: '#22d3ee', t: this._elapsed };
      this._playSound('perfect');
    } else {
      this._goods += 1;
      this._popup = { text: 'Good! +' + pts, color: '#b7f34a', t: this._elapsed };
      this._playSound('good');
    }
    if (this._perfects === 1 && this._goods === 0) this._awardAchievement('skip-first-jump');
    else if (this._goods === 1 && this._perfects === 0) this._awardAchievement('skip-first-jump');
    if (this._perfects >= 10) this._awardAchievement('skip-perfect-10');
    if (this._score >= 50) this._awardAchievement('skip-50');
  }

  // Does the in-flight jump's air window cover pass time P? The air
  // window is what matters, not the _airborne flag — a pass resolving
  // exactly as the window ends still counts.
  _jumpCovering(P) {
    if (this._jumpT0 < 0) return false;
    return P >= this._jumpT0 && P <= this._jumpT0 + this._cfg.airDur;
  }

  // All pass times inside the in-flight jump's air window (1 normally,
  // 2 for a well-timed L2 double-under). Computed from the pass
  // schedule, so it is exact even before the second pass has happened.
  // this._nextPassT is the pass being resolved now (the first in the
  // window); the following pass is one period later.
  _passesInJump() {
    const out = [];
    const t = this._nextPassT;
    if (t >= this._jumpT0 && t <= this._jumpT0 + this._cfg.airDur) out.push(t);
    const next = t + this._period();
    if (next <= this._jumpT0 + this._cfg.airDur) out.push(next);
    return out;
  }

  _trip() {
    this._combo = 0;
    this._trips += 1;
    this._tripT = this._elapsed;
    this._popup = { text: 'Trip!', color: '#ef4444', t: this._elapsed };
    this._playSound('thud');
    try { this.hooks.onToast('Oops — the rope caught your feet! Jump when it sweeps under you.'); } catch (_e) { /* ignore */ }
    if (this._trips >= MAX_TRIPS) this._endRound('trips');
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
    // ge_gym_best['skip-star'] is a NUMBER (the max score), like Move
    // Master wrote. A legacy non-number value is migrated on read
    // (take .score), never clobbered, never overwritten with less.
    try {
      const bestObj = loadJSON(BEST_KEY, {});
      const prev = bestObj['skip-star'];
      let prevScore = 0;
      if (typeof prev === 'number' && Number.isFinite(prev)) prevScore = prev;
      else if (prev && Number.isFinite(prev.score)) prevScore = prev.score;
      if (this._save.best > prevScore) {
        bestObj['skip-star'] = this._save.best;
        saveJSON(BEST_KEY, bestObj);
      }
    } catch (_e) { /* bests are best-effort */ }
    // Coins: once per round only, after the round finished. Never negative.
    let total = 0;
    try {
      total = addCoins(this._coinsEarned);
    } catch (_e) {
      total = getCoins();
    }
    try { this.hooks.onCoins(total); } catch (_e) { /* ignore */ }
    try {
      this.hooks.onEvent('skip-round-end', {
        score: this._score, bestCombo: this._bestCombo, perfects: this._perfects,
      });
    } catch (_e) { /* ignore */ }
    // Result-screen facts: the heart-zone fact + the sleep fact, plus
    // one rotating fact — general healthy-habit facts only.
    const others = ROUND_FACTS.filter(function (f) {
      return f.indexOf('heart beats faster') === -1 && f.indexOf('Sleep 7') === -1;
    });
    const extra = others[Math.floor(Math.random() * others.length)];
    this._resultFacts = [
      'Your heart beats faster when you exercise. That is normal — it means your heart is working!',
      'Sleep 7–9 hours helps your muscles grow and your body recover.',
      extra,
    ];
    this._playSound(this._stars >= 2 ? 'victory' : 'good');
    try {
      this.hooks.onToast('Round over! +' + this._coinsEarned + ' coins'
        + (this._leveledUp ? ' — Level ' + this._level + ' unlocked!' : ''));
    } catch (_e) { /* ignore */ }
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
    this._update(dt);
    this._draw();
    if (this._loopOn && typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(this._tick);
    }
  }

  // The whole round simulation, driven off this._elapsed so a harness
  // can drive it deterministically with a manual clock (call
  // _update(dt) directly after _loopStop()).
  _update(dt) {
    if (this._state === 'playing') {
      this._elapsed += dt;
      this._timeLeft -= dt;
      // Landing: the air window ended — the athlete is back on the
      // ground (land pose, briefly). The covering check uses the air
      // window, not this flag, so a pass landing exactly on the edge
      // still resolves from the window.
      if (this._airborne && this._elapsed >= this._jumpAirUntil) {
        this._airborne = false;
        this._landT = this._elapsed;
      }
      // Burst banner: announce the L4 speed round once, when it starts.
      if (this._cfg.speedBurst && !this._burstAnnounced && this._elapsed >= BURST_START) {
        this._burstAnnounced = true;
        try { this.hooks.onToast('SPEED ROUND! Double points for 10 seconds!'); } catch (_e) { /* ignore */ }
      }
      // Rope passes: resolve every pass whose time has come.
      while (this._nextPassT <= this._elapsed && this._state === 'playing') {
        const passT = this._nextPassT;
        this._resolvePass();
        this._lastPassT = passT;
        if (this._state !== 'playing') break; // trip ended the round
        this._nextPassT += this._period();
      }
      if (this._timeLeft <= 0 && this._state === 'playing') {
        this._timeLeft = 0;
        this._endRound('time');
      }
    } else {
      this._idleT += dt;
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

  _text(ctx, str, x, y, size, color, weight) {
    try {
      ctx.font = (weight || '700') + ' ' + size + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(str, x, y);
    } catch (_e) { /* ignore */ }
  }

  _draw() {
    const ctx = this._ctx;
    if (!ctx) return;
    const W = this._w;
    const H = this._h;
    try {
      ctx.clearRect(0, 0, W, H);
    } catch (_e) { /* ignore */ }
    if (this._state === 'idle') this._drawStart(ctx, W, H);
    else if (this._state === 'result') this._drawResult(ctx, W, H);
    else this._drawGame(ctx, W, H);
  }

  // Athlete geometry (shared by the game, start and result screens).
  _athleteGeom(W, H) {
    const s = Math.min(W * 0.30, H * 0.30);
    const groundY = H * 0.78;
    return { x: W / 2, groundY: groundY, s: s };
  }

  // Jump height (px): how high the athlete's feet rise at the apex.
  // L2 double-unders jump visibly higher (the jump is longer).
  _jumpHeight() {
    return this._cfg.doubleUnder ? this._h * 0.22 : this._h * 0.13;
  }

  // Current feet lift (px) from the ground: 0 on the ground, a
  // parabola up to _jumpHeight() mid-jump.
  _feetLift() {
    if (!this._airborne || this._jumpT0 < 0) return 0;
    const p = clamp((this._elapsed - this._jumpT0) / this._cfg.airDur, 0, 1);
    return this._jumpHeight() * Math.sin(Math.PI * p);
  }

  _drawStart(ctx, W, H) {
    // Sky: soft vertical gradient, ground strip at the bottom.
    try {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0b1226');
      g.addColorStop(0.7, '#16213a');
      g.addColorStop(1, '#1e293b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } catch (_e) { /* ignore */ }
    const geom = this._athleteGeom(W, H);
    this._drawGround(ctx, W, H, geom.groundY);
    this._text(ctx, 'SKIP STAR', W * 0.5, H * 0.13, 34, '#b7f34a');
    this._text(ctx, 'Jump the rope every time it sweeps under your feet — don\'t trip!', W * 0.5, H * 0.13 + 32, 14, '#f8fafc', '400');
    // Waving athlete + a slowly turning rope (idle animation).
    try {
      drawAthlete(ctx, {
        x: geom.x, y: geom.groundY, s: geom.s, pose: 'victory',
        phase: (this._idleT % 2) / 2, palette: 'gym-lime', facing: 1,
      });
    } catch (_e) { /* ignore */ }
    this._drawRope(ctx, geom, (this._idleT % 1.6) / 1.6, false);
    this._text(ctx, 'Tap, click or press Space to jump when the rope is at your feet.', W * 0.5, H * 0.70, 14, '#f8fafc', '400');
    this._text(ctx, 'PERFECT +3 · GOOD +1 · Trip = miss (3 trips end the round)', W * 0.5, H * 0.70 + 22, 12, '#94a3b8', '400');
    if (this._save.best > 0) {
      this._text(ctx, 'Best: ' + this._save.best + ' pts · Best combo ×' + this._save.bestCombo + ' · Level ' + this._level + ' — ' + this._cfg.name, W * 0.5, H * 0.70 + 44, 12, '#fbbf24', '400');
    } else {
      this._text(ctx, 'Level 1 — Warm-up · 60 seconds or 3 trips', W * 0.5, H * 0.70 + 44, 12, '#fbbf24', '400');
    }
    // PLAY button (canvas hit-test + the shell Play buttons both work).
    const bw = Math.min(220, W * 0.6); const bh = 52;
    const bx = (W - bw) / 2; const by = H * 0.86;
    this._playRect = { x: bx, y: by, w: bw, h: bh };
    ctx.fillStyle = '#b7f34a';
    ctx.fillRect(bx, by, bw, bh);
    this._text(ctx, '▶  PLAY', W * 0.5, by + bh / 2, 20, '#0b1226');
  }

  _drawGame(ctx, W, H) {
    try {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0b1226');
      g.addColorStop(0.7, '#16213a');
      g.addColorStop(1, '#1e293b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } catch (_e) { /* ignore */ }
    const geom = this._athleteGeom(W, H);
    this._drawGround(ctx, W, H, geom.groundY);
    this._drawHud(ctx, W, H);
    this._drawHeartMeter(ctx, W, H);
    // The rope IS the timer: drawn sweeping around the athlete, with
    // a ground marker showing where it will pass.
    const phase = this._ropePhase();
    this._drawRope(ctx, geom, phase, true);
    // Athlete: jump in the air, land on landing, fail on trip,
    // victory never mid-round; idle on the ground between jumps.
    const lift = this._feetLift();
    let pose = 'idle';
    let posePhase = (this._elapsed % 1) / 1;
    if (this._state === 'paused') {
      pose = 'idle';
    } else if (this._tripT >= 0 && this._elapsed - this._tripT < 0.6) {
      pose = 'fail';
    } else if (this._airborne) {
      pose = this._cfg.doubleUnder ? 'jump' : (this._level === 3 ? 'knees' : 'jump');
      posePhase = clamp((this._elapsed - this._jumpT0) / this._cfg.airDur, 0, 1);
    } else if (this._landT >= 0 && this._elapsed - this._landT < 0.35) {
      pose = 'land';
    } else if (this._level === 3) {
      // L3 alternating feet: a gentle high-knees bounce on the ground.
      pose = 'knees';
      posePhase = (this._elapsed % 0.5) / 0.5;
    }
    try {
      drawAthlete(ctx, {
        x: geom.x, y: geom.groundY - lift, s: geom.s, pose: pose,
        phase: posePhase, palette: 'gym-lime', facing: 1,
      });
    } catch (_e) { /* ignore */ }
    // Combo + popup.
    if (this._combo >= 2) {
      this._text(ctx, 'Combo ×' + this._combo, W * 0.5, H * 0.16, 18, '#fbbf24');
    }
    if (this._popup && this._elapsed - this._popup.t < 0.9) {
      const age = this._elapsed - this._popup.t;
      const alpha = age < 0.6 ? 1 : 1 - (age - 0.6) / 0.3;
      try { ctx.globalAlpha = clamp(alpha, 0, 1); } catch (_e) { /* ignore */ }
      this._text(ctx, this._popup.text, W * 0.5, H * 0.30, 24, this._popup.color);
      try { ctx.globalAlpha = 1; } catch (_e) { /* ignore */ }
    }
    if (this._inBurst()) {
      this._text(ctx, 'SPEED ROUND ×2!', W * 0.5, H * 0.22, 20, '#f59e0b');
    }
    if (this._state === 'paused') {
      this._text(ctx, 'Paused', W * 0.5, H * 0.5, 28, '#f8fafc');
    }
  }

  _drawGround(ctx, W, H, groundY) {
    try {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, groundY, W, H - groundY);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, groundY, W, 3);
    } catch (_e) { /* ignore */ }
  }

  _drawHud(ctx, W, H) {
    const secs = Math.max(0, Math.ceil(this._timeLeft));
    this._text(ctx, 'Score ' + this._score, W * 0.5, 22, 18, '#f8fafc');
    this._text(ctx, 'Time ' + secs + 's', W * 0.5, 44, 14, '#94a3b8', '400');
    // Trips: three hearts, lost ones grey.
    for (let i = 0; i < MAX_TRIPS; i++) {
      const lost = i < this._trips;
      this._heart(ctx, W - 24 - i * 26, 22, 8, lost ? '#334155' : '#ef4444');
    }
    this._text(ctx, 'Level ' + this._level, 52, 22, 14, '#fbbf24');
  }

  // Heart-rate meter: a heart, the bpm number, the zone label, and a
  // bar with green / amber / red segments and a marker at the current
  // bpm. Green is healthy effort; red is too fast.
  _drawHeartMeter(ctx, W, H) {
    const bpm = this._heartBpm();
    const zone = this._heartZone();
    const y = H * 0.10;
    this._heart(ctx, 30, y, 10, zone.color);
    this._text(ctx, String(bpm) + ' bpm', 78, y, 14, '#f8fafc');
    this._text(ctx, zone.label, 78, y + 18, 11, zone.color, '400');
    // Bar: 60–190 bpm mapped across 120 px.
    const bx = 24; const bw = 120; const bh = 8; const by = y + 30;
    const frac = clamp((bpm - 60) / 130, 0, 1);
    try {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(bx, by, bw * clamp((150 - 60) / 130, 0, 1), bh);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(bx + bw * ((150 - 60) / 130), by, bw * (20 / 130), bh);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bx + bw * ((170 - 60) / 130), by, bw * (20 / 130), bh);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(bx + bw * frac - 1, by - 2, 2, bh + 4);
    } catch (_e) { /* ignore */ }
  }

  _heart(ctx, x, y, s, color) {
    try {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.9);
      ctx.bezierCurveTo(x - s * 1.2, y, x - s * 0.6, y - s, x, y - s * 0.25);
      ctx.bezierCurveTo(x + s * 0.6, y - s, x + s * 1.2, y, x, y + s * 0.9);
      ctx.fill();
    } catch (_e) { /* ignore */ }
  }

  // The rope, drawn as a loop around the athlete: two handles at the
  // athlete's sides, the rope itself a curve through a control point
  // that orbits the athlete — under the feet at the pass (phase 0/1),
  // behind (0.25), over the head (0.5), in front (0.75), then under
  // again. The rope is lime; a gold bead rides the control point so
  // the rope's position reads at a glance. A ground marker under the
  // feet glows gold while the rope is near the pass, so the timing
  // cue is on the ground where the player looks.
  _drawRope(ctx, geom, phase, live) {
    const cx = geom.x;
    const cy = geom.groundY - geom.s * 0.9;
    const rx = geom.s * 0.95;
    const ry = geom.s * 1.05;
    // Canvas y grows downward, so angle PI/2 points DOWN: the pass
    // (rope under the feet) is at phase 0.
    const theta = Math.PI / 2 + phase * Math.PI * 2;
    const ctrlX = cx + Math.cos(theta) * rx;
    const ctrlY = cy + Math.sin(theta) * ry;
    const handY = geom.groundY - geom.s * 0.55;
    const handSpread = geom.s * 0.28;
    // Ground marker: glows as the rope nears the feet (phase within
    // 0.2 of the pass, on either side).
    if (live) {
      const near = phase >= 0.8 || phase <= 0.2;
      const glow = near ? 1 : 0.35;
      try {
        ctx.fillStyle = near ? 'rgba(251, 191, 36, 0.35)' : 'rgba(148, 163, 184, 0.18)';
        ctx.beginPath();
        ctx.ellipse(cx, geom.groundY + 6, geom.s * (0.35 + 0.25 * glow), 7, 0, 0, Math.PI * 2);
        ctx.fill();
      } catch (_e) { /* ignore */ }
    }
    try {
      // Rope: left hand -> control point -> right hand.
      ctx.strokeStyle = '#b7f34a';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - handSpread, handY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, cx + handSpread, handY);
      ctx.stroke();
      // Handles.
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(cx - handSpread - 3, handY - 8, 6, 16);
      ctx.fillRect(cx + handSpread - 3, handY - 8, 6, 16);
      // Gold bead on the rope's lowest (leading) point.
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(ctrlX, ctrlY, 6, 0, Math.PI * 2);
      ctx.fill();
    } catch (_e) { /* ignore */ }
  }

  _drawResult(ctx, W, H) {
    try {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0b1226');
      g.addColorStop(1, '#1e293b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } catch (_e) { /* ignore */ }
    this._text(ctx, this._endReason === 'trips' ? '3 trips — round over!' : 'Time! Round over!', W * 0.5, H * 0.10, 22, '#f8fafc');
    let stars = '';
    for (let i = 0; i < 3; i++) stars += i < this._stars ? '★' : '☆';
    this._text(ctx, stars, W * 0.5, H * 0.10 + 36, 30, '#fbbf24');
    const geom = this._athleteGeom(W, H);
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
    if (this._resultFacts) {
      this._text(ctx, this._resultFacts[0], W * 0.5, y0 + 98, 13, '#f8fafc', '400');
      this._text(ctx, this._resultFacts[1], W * 0.5, y0 + 118, 13, '#94a3b8', '400');
    }
    const bw = Math.min(220, W * 0.6); const bh = 52;
    const bx = (W - bw) / 2; const by = H * 0.88;
    this._againRect = { x: bx, y: by, w: bw, h: bh };
    ctx.fillStyle = '#b7f34a';
    ctx.fillRect(bx, by, bw, bh);
    this._text(ctx, '↻  PLAY AGAIN', W * 0.5, by + bh / 2, 18, '#0b1226');
  }
}
