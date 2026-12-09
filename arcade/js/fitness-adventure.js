// fitness-adventure.js — GymTranning Fitness Adventure (Game 4)
// Side-scrolling auto-runner: run through a park / gym street / track,
// jump obstacles, grab coins and protein shakes. Canvas 2D, no WebGL,
// no image assets, no external URLs, no fetches.
// Sound comes from the AudioSynth instance passed in as hooks.audio.
// Coins go through the shared wallet ONLY via economy.js.
// Own save (best distance, achievements, hints, quality) lives under
// localStorage key 'ge_gym_adventure' and nothing else.

import { loadCoins, addCoins } from './economy.js';

const SAVE_KEY = 'ge_gym_adventure';
const PX_PER_METRE = 50; // world pixels per metre of distance
const MAX_HEARTS = 3;
const BASE_SPEED = 270; // px/s at the start (before scale)
const MAX_SPEED = 540; // px/s cap
const MILESTONE_EVERY = 250; // metres between theme shifts + toasts
const GRAVITY = 2400;
const JUMP_VELOCITY = 880;
const INVULN_MS = 1200;
const SHAKE_GLOW_MS = 3000;

// Course themes, cycled every 250 m: park -> gym street -> track.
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
];

// Obstacles: different height/width each, so jumps must be timed.
const OBSTACLE_TYPES = {
  cone:     { w: 46, h: 36, label: 'Traffic cone' },
  bench:    { w: 78, h: 50, label: 'Bench' },
  puddle:   { w: 96, h: 16, label: 'Puddle' },
  rack:     { w: 66, h: 66, label: 'Dumbbell rack' },
  hurdle:   { w: 30, h: 78, label: 'Hurdle' },
  kettlebell: { w: 54, h: 30, label: 'Kettlebell' },
};
const OBSTACLE_KEYS = ['cone', 'bench', 'puddle', 'rack', 'hurdle', 'kettlebell'];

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

    // Player physics (CSS px, scaled by this._s)
    this.player = { x: 0, y: 0, w: 40, h: 58, vy: 0, grounded: true, runPhase: 0 };
    this._invulnUntil = 0;
    this._glowUntil = 0;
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

    // Loop / stats
    this._rafId = 0;
    this._lastT = 0;
    this._frameTimes = [];
    this._frameTimeSum = 0; // running sum — no per-frame reduce()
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
    }
    this._achieved = new Set(this.save.achievements);
    this.quality = this.save.quality;
  }

  _saveAll() {
    this.save.achievements = Array.from(this._achieved);
    this.save.quality = this.quality;
    saveJSON(SAVE_KEY, this.save);
  }

  // ---------- init / DOM binding ----------

  async init() {
    this._loadSave();
    this._bindPanel();
    this._onResize();
    window.addEventListener('resize', this._onResize);
    if (this.canvas) this.canvas.addEventListener('pointerdown', this._onCanvasPointer);
    this._showInstructions();
    this._updateHud(true);
    this._drawIdle();
    return this;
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
      'fa-go-distance', 'fa-go-coins', 'fa-go-best', 'fa-new-best',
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
    if (this._els['fa-go-coins']) this._els['fa-go-coins'].textContent = '+' + this.coinsRun + ' coins';
    if (this._els['fa-go-best']) this._els['fa-go-best'].textContent = 'Best: ' + Math.floor(this.save.best) + ' m';
    if (this._els['fa-new-best']) {
      const isNew = this._lastRunWasBest;
      this._els['fa-new-best'].classList.toggle('fa-hidden', !isNew);
    }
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
      this._setHint('SPACE / TAP to jump!');
    }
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
    this.pause();
    this.paused = false;
    this.state = 'idle';
    window.removeEventListener('resize', this._onResize);
    if (this.canvas && typeof this.canvas.removeEventListener === 'function') {
      this.canvas.removeEventListener('pointerdown', this._onCanvasPointer);
    }
  }

  dispose() {
    this.stop();
    for (const h of this._btnHandlers) {
      try {
        if (h.el && typeof h.el.removeEventListener === 'function') {
          h.el.removeEventListener(h.evt, h.fn);
        }
      } catch (e) { /* ignore */ }
    }
    this._btnHandlers = [];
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
    this._entities = [];
    this._particles = [];
    this._nextSpawn = 480 * s;
    this._nextMilestone = MILESTONE_EVERY;
    this._themeIndex = 0;
    this._shakeHintShown = false;
    this._hintJumpActive = false;
    this._hintShakeActive = false;
    this._invulnUntil = 0;
    this._glowUntil = 0;
    this._lastRunWasBest = false;
    this.player.x = Math.max(56 * s, w * 0.18);
    this.player.w = 40 * s;
    this.player.h = 58 * s;
    this.player.y = this._groundY - this.player.h;
    this.player.vy = 0;
    this.player.grounded = true;
    this.player.runPhase = 0;
    this._setHint(null);
  }

  // ---------- input ----------

  jump() {
    if (this.state !== 'running' || this.paused) return false;
    if (!this.player.grounded) return false; // no double jump
    this.player.vy = -JUMP_VELOCITY * this._s;
    this.player.grounded = false;
    this._sfx('rep');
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
  }

  onKeyUp(_code) { /* nothing held in an auto-runner */ }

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
    const times = this._frameTimes;
    const avg = times.length ? this._frameTimeSum / times.length : 16.7;
    const worst = times.length ? Math.max.apply(null, times) : 16.7;
    return {
      fps: Math.round(1000 / Math.max(avg, 0.01)),
      fpsMin: Math.round(1000 / Math.max(worst, 0.01)),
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

  _spawnPattern() {
    const s = this._s;
    const w = this._cssW();
    const x = w + 80;
    const roll = Math.random();
    if (roll < 0.55) {
      // Obstacle, often with a coin arc over it (rewards a well-timed jump).
      const type = pick(OBSTACLE_KEYS);
      const def = OBSTACLE_TYPES[type];
      this._addObstacle(type, x);
      if (Math.random() < 0.65) {
        const top = this._groundY - def.h * s - 96 * s;
        for (let i = 0; i < 5; i++) {
          const cx = x + def.w * s / 2 + (i - 2) * 34 * s;
          const cy = top + Math.abs(i - 2) * 16 * s;
          this._addCoin(cx, cy);
        }
      }
    } else if (roll < 0.8) {
      // Flat line of coins on the ground (easy grab).
      for (let i = 0; i < 4; i++) this._addCoin(x + i * 40 * s, this._groundY - 30 * s);
    } else if (roll < 0.94) {
      // Protein shake high up — needs a full jump.
      this._addShake(x, this._groundY - 150 * s);
      if (!this.save.hintsSeen.shake && !this._shakeHintShown) {
        this._shakeHintShown = true;
        this._hintShakeActive = true;
        this._setHint('Grab the shakes for +5 coins!');
      }
    } else if (roll < 0.97) {
      // Rare heart pickup high up — needs a full jump.
      this._addHeart(x, this._groundY - 150 * s);
    } else {
      // Two low obstacles with a speed-scaled gap between them, so
      // faster runs stay fair.
      const gap = clamp(this.speed * 0.55, 190 * s, 340 * s);
      this._addObstacle('cone', x);
      this._addObstacle(pick(['cone', 'puddle']), x + gap);
    }
    this._nextSpawn = rand(360, 640) * s;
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

  // ---------- update ----------

  _tick(t) {
    if (!this.running) return;
    this._rafId = requestAnimationFrame(this._tick);
    const dtMs = clamp(t - this._lastT, 0.1, 50);
    this._lastT = t;
    const dt = dtMs / 1000;
    this._now = t;
    this._lastFrameMs = dtMs;
    this._frameTimes.push(dtMs);
    this._frameTimeSum += dtMs;
    while (this._frameTimes.length > 0 && this._frameTimeSum > 5000) {
      this._frameTimeSum -= this._frameTimes.shift();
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

    // Milestones: theme shift + toast every 250 m.
    while (this.distance >= this._nextMilestone) {
      const m = this._nextMilestone;
      this._nextMilestone += MILESTONE_EVERY;
      this._themeIndex = (this._themeIndex + 1) % THEMES.length;
      this.hooks.onToast(m + ' m!');
      if (this._els['fa-theme']) this._els['fa-theme'].textContent = THEMES[this._themeIndex].name;
    }
    this._checkAchievements();

    // Spawn + scroll.
    this._nextSpawn -= dx;
    if (this._nextSpawn <= 0) this._spawnPattern();
    for (const e of this._entities) e.x -= dx;
    this._entities = this._entities.filter((e) => e.x + e.w > -80);

    // Player physics.
    const p = this.player;
    if (!p.grounded) {
      p.vy += GRAVITY * s * dt;
      p.y += p.vy * dt;
      if (p.y + p.h >= this._groundY) {
        p.y = this._groundY - p.h;
        p.vy = 0;
        p.grounded = true;
        this._sfx('thud');
        this._burst(p.x + p.w / 2, this._groundY, '#d6d3d1', 8);
      }
    }

    this._checkCollisions(now);
    this._updateParticles(dt);
    this._updateHud(false);
  }

  _playerBox() {
    const p = this.player;
    // Forgiving hitbox: shrink a little so near-misses feel fair.
    return { x: p.x + 6 * this._s, y: p.y + 4 * this._s, w: p.w - 12 * this._s, h: p.h - 6 * this._s };
  }

  _overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  _checkCollisions(now) {
    const box = this._playerBox();
    for (const e of this._entities) {
      if (e.kind === 'obstacle') {
        if (e.hit || now < this._invulnUntil) continue;
        // Slightly forgiving obstacle box too.
        const ob = { x: e.x + 4 * this._s, y: e.y + 3 * this._s, w: e.w - 8 * this._s, h: e.h - 3 * this._s };
        if (this._overlaps(box, ob)) {
          e.hit = true;
          e.hitAt = now;
          this._hitObstacle(now);
        }
      } else if (!e.taken) {
        const cx = e.x + e.w / 2;
        const cy = e.y + e.h / 2;
        const near = cx > box.x - 6 && cx < box.x + box.w + 6 &&
          cy > box.y - 6 && cy < box.y + box.h + 6;
        if (near) {
          e.taken = true;
          if (e.kind === 'coin') this._collectCoin(e);
          else if (e.kind === 'heart') this._collectHeart(e);
          else this._collectShake(e, now);
        }
      }
    }
    this._entities = this._entities.filter((e) => e.kind === 'obstacle' || !e.taken);
  }

  _hitObstacle(now) {
    this.hearts -= 1;
    this._invulnUntil = now + INVULN_MS;
    this._sfx('thud');
    this._burst(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, '#ef4444', 10);
    this.hooks.onToast(this.hearts > 0 ? 'Ouch! ' + this.hearts + (this.hearts === 1 ? ' heart' : ' hearts') + ' left' : 'Run over!');
    this._updateHud(true);
    if (this.hearts <= 0) this._gameOver();
  }

  _collectCoin(e) {
    this.coinsRun += 1;
    this.save.totalCoinsEarned += 1;
    const total = addCoins(1); // shared wallet, live HUD update
    this.hooks.onCoins(total);
    this._sfx('coin');
    this._burst(e.x + e.w / 2, e.y + e.h / 2, '#fbbf24', 8);
    this._updateHud(true);
  }

  _collectHeart(e) {
    this.hearts = Math.min(MAX_HEARTS, this.hearts + 1);
    this._sfx('success');
    this._burst(e.x + e.w / 2, e.y + e.h / 2, '#ef4444', 10);
    this.hooks.onToast('+1 heart!');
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
    this.hooks.onToast('+5 coins — protein power!');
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
    this.save.totalRuns += 1;
    const d = Math.floor(this.distance);
    this._lastRunWasBest = d > this.save.best;
    if (this._lastRunWasBest) this.save.best = d;
    // Last run, for the daily "run 250 m" mission.
    this.save.lastRun = { distance: d, date: todayStr() };
    this._saveAll();
    this._sfx('fail');
    this.hooks.onCoins(loadCoins());
    this._showGameOver();
    this.pause();
  }

  _checkAchievements() {
    const earn = (id, text) => {
      if (this._achieved.has(id)) return;
      this._achieved.add(id);
      this._saveAll();
      this.hooks.onAchievement(id, text);
    };
    if (this.distance >= 500) earn('first-500', 'First 500 m run');
    if (this.distance >= 1000) earn('club-1000', '1,000 m club');
    if (this.shakesRun >= 10) earn('shakes-10', '10 shakes in one run');
  }

  _burst(x, y, color, n) {
    if (this.quality === 'low') return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(60, 220) * this._s;
      this._particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60 * this._s,
        life: 0.5, max: 0.5, color: color, r: rand(2, 4.5) * this._s,
      });
    }
  }

  _updateParticles(dt) {
    for (const pt of this._particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 500 * this._s * dt;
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
        this._els['fa-milestone'].textContent = 'Next: ' + Math.floor(this._nextMilestone) + ' m';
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
    this._drawParticles(ctx);
    if (this.speed > 420 * this._s && this.quality !== 'low') this._drawSpeedLines(ctx, w, h);
    this._lastDrawCalls = this._calls;
  }

  _drawBackground(ctx, scrollPx) {
    const w = this._cssW();
    const h = this._cssH();
    const s = this._s;
    const theme = THEMES[this._themeIndex];
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = sky;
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
    }

    // Far layer: trees (park) or buildings (street/track), parallax 0.25.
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
      } else {
        // Building with windows.
        const bh = (this._themeIndex === 1 ? 120 : 84) * s;
        ctx.fillRect(bx, this._groundY - bh, 120 * s, bh);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        for (let wy = 0; wy < 3; wy++) {
          for (let wx = 0; wx < 4; wx++) {
            ctx.fillRect(bx + (14 + wx * 26) * s, this._groundY - bh + (16 + wy * 30) * s, 12 * s, 14 * s);
          }
        }
        ctx.fillStyle = theme.far;
      }
      this._calls++;
    }

    // Near layer: bushes / fence posts, parallax 0.5.
    const nearOff = (scrollPx * 0.5) % (160 * s);
    ctx.fillStyle = theme.near;
    for (let i = -1; i < w / (160 * s) + 1; i++) {
      const bx = i * 160 * s - nearOff;
      ctx.beginPath();
      ctx.arc(bx + 40 * s, this._groundY - 8 * s, 22 * s, Math.PI, 0);
      ctx.fill();
      this._calls++;
    }

    // Ground.
    ctx.fillStyle = theme.ground;
    ctx.fillRect(0, this._groundY, w, h - this._groundY);
    this._calls++;
    ctx.fillStyle = theme.groundTop;
    ctx.fillRect(0, this._groundY, w, 8 * s);
    this._calls++;
    // Moving lane dashes.
    const dashOff = scrollPx % (90 * s);
    ctx.fillStyle = theme.line;
    for (let x = -dashOff; x < w; x += 90 * s) {
      ctx.fillRect(x, this._groundY + (h - this._groundY) / 2 - 2 * s, 44 * s, 4 * s);
      this._calls++;
    }
  }

  _drawEntities(ctx) {
    const s = this._s;
    for (const e of this._entities) {
      if (e.kind === 'obstacle') this._drawObstacle(ctx, e);
      else if (e.kind === 'coin') {
        const bob = Math.sin((this._now || 0) / 240 + e.x * 0.01) * 3 * s;
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(e.x + e.w / 2, e.y + e.h / 2 + bob, e.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(e.x + e.w / 2, e.y + e.h / 2 + bob, e.w / 2 - 4 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#b45309';
        ctx.font = 'bold ' + Math.round(13 * s) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('G', e.x + e.w / 2, e.y + e.h / 2 + bob + 1);
        this._calls += 3;
      } else if (e.kind === 'shake') {
        const bob = Math.sin((this._now || 0) / 200 + e.x * 0.01) * 4 * s;
        const x = e.x;
        const y = e.y + bob;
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
        this._calls += 3;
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
    }
    // Red flash on the obstacle that just hit the player.
    if (e.hit && typeof e.hitAt === 'number' && (this._now || 0) - e.hitAt < 300) {
      ctx.fillStyle = 'rgba(239,68,68,0.45)';
      ctx.fillRect(e.x, e.y, e.w, e.h);
    }
    this._calls += 3;
  }

  _drawPlayer(ctx, now, idle) {
    const s = this._s;
    const p = this.player;
    // Blink while invulnerable.
    if (now < this._invulnUntil && Math.floor(now / 120) % 2 === 0) return;
    const phase = idle ? 0 : p.runPhase;
    const legSwing = p.grounded ? Math.sin(phase) * 10 * s : 0;
    const x = p.x;
    const y = p.y;
    const w = p.w;
    const h = p.h;

    // Shake glow aura.
    if (now < this._glowUntil) {
      ctx.fillStyle = 'rgba(45,212,191,0.25)';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, h * 0.75, 0, Math.PI * 2);
      ctx.fill();
      this._calls++;
    }

    // Blob shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, this._groundY + 6 * s, w * 0.55, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    this._calls++;

    const legY = y + h * 0.55;
    const footY = p.grounded ? this._groundY : y + h;
    // Legs.
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 7 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.42, legY);
    ctx.lineTo(x + w * 0.42 + (p.grounded ? legSwing : 8 * s), footY);
    ctx.moveTo(x + w * 0.58, legY);
    ctx.lineTo(x + w * 0.58 + (p.grounded ? -legSwing : -6 * s), footY);
    ctx.stroke();
    this._calls++;

    // Torso (teal GymTranning shirt).
    ctx.fillStyle = '#14b8a6';
    this._rr(ctx, x + w * 0.22, y + h * 0.3, w * 0.56, h * 0.3, 6 * s);
    ctx.fill();
    this._calls++;

    // Arms.
    ctx.strokeStyle = '#f1c27d';
    ctx.lineWidth = 5 * s;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.3, y + h * 0.36);
    ctx.lineTo(x + w * 0.3 + (p.grounded ? -legSwing * 0.7 : 6 * s), y + h * 0.55);
    ctx.moveTo(x + w * 0.7, y + h * 0.36);
    ctx.lineTo(x + w * 0.7 + (p.grounded ? legSwing * 0.7 : -4 * s), y + h * 0.55);
    ctx.stroke();
    this._calls++;

    // Head.
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath();
    ctx.arc(x + w * 0.52, y + h * 0.14, h * 0.15, 0, Math.PI * 2);
    ctx.fill();
    // Hair / headband.
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x + w * 0.52, y + h * 0.11, h * 0.15, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#14b8a6';
    ctx.fillRect(x + w * 0.36, y + h * 0.1, w * 0.34, 3 * s);
    this._calls += 3;
  }

  _drawParticles(ctx) {
    for (const pt of this._particles) {
      ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      this._calls++;
    }
    ctx.globalAlpha = 1;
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
