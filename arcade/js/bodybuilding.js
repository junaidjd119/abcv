// bodybuilding.js — GymTranning Arcade, Game 2: Bodybuilding Champion
// Canvas 2D timing / posing game. No external URLs, no fetches, no models,
// no audio files: sound comes from the AudioSynth instance passed in as
// hooks.audio (play(name)). Coins go ONLY through economy.js.
// Save key (localStorage): ge_gym_bodybuilding (own stats/best only).
// The shell drives this game through the contract below; this module binds
// its OWN panel buttons in init() via document.getElementById, and works
// when the panel is hidden/shown by tab switching.

import { loadCoins, addCoins } from './economy.js';

const SAVE_KEY = 'ge_gym_bodybuilding';
const REPS_PER_SET = 10;
const PERFECT_HALF = 0.045; // |pos - 0.5| <= this = perfect rep
const GOOD_HALF = 0.18;     // |pos - 0.5| <= this = good rep
const WIN_SCORE = 150;      // judges' total needed to win a competition
const POSE_HOLD_SECONDS = 3;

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

    // Session state.
    this.mode = 'train'; // 'train' | 'posing' | 'result'
    this.muscle = 'chest';
    this.reps = 0;
    this.combo = 0;
    this.setsDone = 0;
    this._phase = 0.25; // sweep phase 0..1; marker pos is a triangle wave of it
    this._keysDown = new Set();

    // Posing state.
    this.poseIndex = 0;
    this.poseTime = 0;
    this.stability = 1;
    this.poseScores = [];
    this.result = null; // { total, win, scores }
    this._resultTimer = 0;

    // Visuals.
    this._popups = [];   // { x, y, text, color, life }
    this._confetti = []; // { x, y, vx, vy, color, life }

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

    // FPS stats.
    this._frameTimes = [];
    this._frameTimeSum = 0; // running sum — no per-frame reduce()
    this._lastFrameMs = 16.7;
    this._calls = 0;
    this._lastCalls = 0;

    this._bound = false;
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
    }
    this._achieved = new Set(this.achievements);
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
    });
  }

  // ---------- derived values ----------

  get level() {
    return 1 + Math.floor(this.totalPoints / 100);
  }

  trainedCount() {
    let n = 0;
    for (const m of MUSCLES) if (this.trained[m.id]) n++;
    return n;
  }

  physiqueScore() {
    // Average of the 5 stats, with the lowest stat counting double:
    // training everything matters, not just one muscle.
    let sum = 0;
    let min = 100;
    for (const m of MUSCLES) {
      sum += this.stats[m.id];
      if (this.stats[m.id] < min) min = this.stats[m.id];
    }
    return Math.round((sum + min) / 6);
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

  _sweepSpeed() {
    // Marker gets a little faster as the combo grows.
    return 0.85 + Math.min(this.combo, 20) * 0.02;
  }

  // ---------- init / lifecycle ----------

  async init() {
    this._loadSave();
    if (!this.canvas) throw new Error('Bodybuilding canvas not found.');
    this._ctx = this.canvas.getContext('2d');
    if (!this._ctx) throw new Error('Canvas 2D is not available in this browser.');
    this._resize();
    this._bindButtons();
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
      el.addEventListener(type, fn);
      this._handlers.push({ el: el, type: type, fn: fn });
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
    if (this.canvas && this.canvas.addEventListener) {
      const fn = function () {
        self._ensureAudio();
        self.doRep();
      };
      this.canvas.addEventListener('pointerdown', fn);
      this._handlers.push({ el: this.canvas, type: 'pointerdown', fn: fn });
    }
  }

  _ensureAudio() {
    const a = this.hooks.audio;
    if (a && typeof a.ensure === 'function') {
      try { a.ensure(); } catch (e) { /* ignore */ }
    }
  }

  start() {
    if (this.running && !this._paused) return;
    this._hideOverlay();
    this._resize();
    this.running = true;
    this._paused = false;
    this._lastT = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
    if (typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(this._tick);
    }
  }

  pause() {
    this._paused = true;
    this.running = false;
    if (this._rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
    }
    this._rafId = 0;
  }

  resume() {
    if (!this._paused && this.running) return;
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
    for (const h of this._handlers) {
      try { h.el.removeEventListener(h.type, h.fn); } catch (e) { /* ignore */ }
    }
    this._handlers = [];
    this._bound = false;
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
    return { level: this.level };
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
    if (id !== this.muscle) {
      // A set belongs to one muscle: switching starts a fresh set.
      if (this.reps > 0) {
        this.reps = 0;
        this.combo = 0;
        this.hooks.onToast('Set reset — training ' + this._muscleLabel(id) + ' now');
      }
      this.muscle = id;
      this._sfx('click');
      this._syncUI();
    }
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

    const pos = this._markerPos();
    const d = Math.abs(pos - 0.5);
    let pts = 0;
    let kind = 'miss';
    if (d <= PERFECT_HALF) {
      pts = 3;
      kind = 'perfect';
      this.combo += 1;
    } else if (d <= GOOD_HALF) {
      pts = 1;
      kind = 'good';
    } else {
      this.combo = 0;
    }
    // Readable timing feedback: what the last rep scored and how far
    // the marker was from the centre of the zone.
    this._lastRep = { kind: kind, pts: pts, offset: d };

    this.trained[this.muscle] = true;
    this.reps += 1;
    if (pts > 0) {
      this.stats[this.muscle] = clamp(this.stats[this.muscle] + pts, 0, 100);
      this.totalPoints += pts;
    }
    // Re-randomise the sweep so the next rep cannot be rhythm-tapped.
    this._phase = Math.random();

    if (kind === 'perfect') {
      this._sfx('rep');
      this._popup('PERFECT +' + pts, '#fbbf24');
      if (!this.hints.space) {
        this.hints.space = true; // first perfect rep: canvas hint retires
        this._save();
      }
    } else if (kind === 'good') {
      this._sfx('rep');
      this._popup('GOOD +' + pts, '#5eead4');
    } else {
      this._sfx('fail');
      this._popup('MISS', '#ef4444');
    }

    this._checkAchievement('points-100', this.totalPoints >= 100, 'First 100 muscle points');
    this._checkAchievement('combo-10', this.combo >= 10, 'Perfect 10 combo');
    this._checkAchievement('balanced', MUSCLES.every(function (m) { return this.stats[m.id] >= 50; }, this), 'Balanced physique — all muscles 50+');

    if (this.reps >= REPS_PER_SET) this._completeSet();
    this._maybeSymmetryHint();
    this._save();
    this._syncUI();
  }

  _completeSet() {
    const bonus = Math.min(this.combo, 10);
    const reward = 10 + bonus;
    this.setsDone += 1;
    const total = this._awardCoins(reward);
    this._sfx('coin');
    this.hooks.onToast('Set complete: +' + reward + ' coins' + (bonus > 0 ? ' (combo bonus +' + bonus + ')' : ''));
    this._popup('+' + reward + ' COINS', '#fbbf24');
    this.reps = 0;
    this.combo = 0;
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
    this.stability = clamp(this.stability + 0.18, 0, 1);
    this._sfx('click');
  }

  startCompetition() {
    if (!this.running || this._paused) return false;
    if (this.mode === 'posing') return false;
    if (this.mode === 'result') {
      this._toTrain();
      return false;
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
    this._sfx('click');
    this.hooks.onToast('Pose 1/3: ' + POSES[0].name + ' — tap REP / SPACE to steady yourself!');
    this._syncUI();
    return true;
  }

  _finishPose() {
    const pose = POSES[this.poseIndex];
    const score = Math.round(this._poseStat(pose) * this.stability);
    this.poseScores.push(score);
    if (score >= 60) this._sfx('success');
    else this._sfx('fail');
    this.hooks.onToast(pose.name + ': ' + score + ' points');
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
    if (total > this.bestScore) this.bestScore = total;
    if (win) this.bestWin = true;
    const reward = win ? 50 : 10;
    this._awardCoins(reward);
    this.mode = 'result';
    this.result = { total: total, win: win, scores: this.poseScores.slice() };
    this._resultTimer = 0;
    if (win) {
      this._sfx('success');
      this.hooks.onToast('🏆 You won the competition! +' + reward + ' coins');
      this._checkAchievement('comp-win', true, 'Competition won');
      if (this._details) this._spawnConfetti();
    } else {
      this._sfx('fail');
      this.hooks.onToast('Total ' + total + ' — need ' + WIN_SCORE + ' to win. Train more and try again! +' + reward + ' coins');
    }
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
        this.hooks.onToast('Train all 5 groups for symmetry — your weakest muscle counts double!');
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
      if (bar) bar.style.width = this.stats[m.id] + '%';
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
        last.textContent =
          lr.kind === 'miss'
            ? 'Last rep: MISS — marker was ' + lr.offset.toFixed(2) + ' from centre'
            : 'Last rep: ' + lr.kind.toUpperCase() + ' +' + lr.pts + ' — ' +
              lr.offset.toFixed(2) + ' from centre';
      } else {
        last.textContent = '';
      }
    }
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
  }

  // ---------- frame loop ----------

  _tick(t) {
    if (!this.running) return;
    if (typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(this._tick);
    }
    const dtMs = clamp(t - this._lastT, 0.1, 50);
    this._lastT = t;
    const dt = dtMs / 1000;
    this._lastFrameMs = dtMs;
    this._frameTimes.push(dtMs);
    this._frameTimeSum += dtMs;
    while (this._frameTimes.length > 0 && this._frameTimeSum > 5000) {
      this._frameTimeSum -= this._frameTimes.shift();
    }

    if (this.mode === 'train') {
      this._phase = (this._phase + dt * this._sweepSpeed()) % 1;
    } else if (this.mode === 'posing') {
      this.poseTime += dt;
      // The hold gets harder the longer it goes without a steady tap.
      this.stability = clamp(this.stability - dt * (0.10 + this.poseIndex * 0.02) + (Math.random() - 0.5) * dt * 0.08, 0, 1);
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

  _popup(text, color) {
    this._popups.push({
      x: this._cssW / 2,
      y: this._cssH * 0.72,
      text: text,
      color: color,
      life: 1.1,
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

    // Background: navy gradient + floor.
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a1628');
    bg.addColorStop(1, '#0f2240');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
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

    // Physique figure.
    const pose = this.mode === 'posing' ? POSES[this.poseIndex].id : this.mode === 'result' && this.result && this.result.win ? 'win' : 'idle';
    const u = Math.min(h * 0.52 / 7.2, w * 0.88 / 5.0);
    const groundY = h * 0.68;
    this._drawFigure(g, w / 2, groundY, u, pose, this.stats);

    // Top HUD.
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.font = '700 15px system-ui, sans-serif';
    g.fillStyle = '#5eead4';
    g.fillText('Physique ' + this.physiqueScore(), 12, 10);
    this._calls++;
    g.fillStyle = '#e2e8f0';
    g.textAlign = 'center';
    g.fillText(this._muscleLabel(this.muscle) + '  •  Set ' + this.reps + '/' + REPS_PER_SET, w / 2, 10);
    this._calls++;
    g.textAlign = 'right';
    g.fillStyle = this.combo >= 5 ? '#fbbf24' : '#94a3b8';
    g.fillText('Combo ×' + this.combo, w - 12, 10);
    this._calls++;
    g.textAlign = 'left';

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

    // Coin / score popups.
    g.textAlign = 'center';
    g.font = '800 18px system-ui, sans-serif';
    for (const p of this._popups) {
      g.globalAlpha = clamp(p.life, 0, 1);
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

    this._lastCalls = this._calls;
  }

  _drawPowerBar(g, w, h) {
    const barX = w * 0.08;
    const barW = w * 0.84;
    const barY = h * 0.80;
    const barH = 26;
    const toX = function (p) { return barX + p * barW; };

    g.font = '600 13px system-ui, sans-serif';
    g.fillStyle = '#94a3b8';
    g.textAlign = 'left';
    g.fillText('POWER', barX, barY - 20);
    this._calls++;
    g.textAlign = 'right';
    g.fillStyle = '#5eead4';
    g.fillText('Tap REP / SPACE to stop the marker', barX + barW, barY - 20);
    this._calls++;
    g.textAlign = 'left';

    // Track.
    g.fillStyle = '#1e3a5f';
    this._rrect(g, barX, barY, barW, barH, 13);
    g.fill();
    this._calls++;
    // Good zone.
    g.fillStyle = '#0d9488';
    g.fillRect(toX(0.5 - GOOD_HALF), barY, barW * GOOD_HALF * 2, barH);
    this._calls++;
    // Perfect zone.
    g.fillStyle = '#22c55e';
    g.fillRect(toX(0.5 - PERFECT_HALF), barY, barW * PERFECT_HALF * 2, barH);
    this._calls++;
    g.font = '800 11px system-ui, sans-serif';
    g.fillStyle = '#04211d';
    g.textAlign = 'center';
    g.fillText('PERFECT', toX(0.5), barY + barH / 2 + 4);
    this._calls++;
    g.textAlign = 'left';

    // Sweeping marker.
    const mx = toX(this._markerPos());
    g.fillStyle = '#ffffff';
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
    g.fillStyle = this.stability > 0.6 ? '#ffffff' : '#fbbf24';
    g.fillRect(nx - 2, barY - 6, 4, barH + 12);
    this._calls++;

    g.font = '700 14px system-ui, sans-serif';
    g.fillStyle = this.stability > 0.6 ? '#5eead4' : '#fbbf24';
    g.textAlign = 'center';
    g.fillText('Steadiness ' + Math.round(this.stability * 100) + '%', w / 2, barY + barH + 10);
    this._calls++;
    g.textAlign = 'left';
  }

  _drawResult(g, w, h) {
    const r = this.result;
    const boxW = Math.min(w * 0.86, 420);
    const boxH = 132;
    const x = (w - boxW) / 2;
    const y = h * 0.74;
    g.fillStyle = 'rgba(5, 11, 20, 0.88)';
    this._rrect(g, x, y, boxW, boxH, 12);
    g.fill();
    this._calls++;
    g.strokeStyle = r.win ? '#fbbf24' : '#33507a';
    g.lineWidth = 2;
    this._rrect(g, x, y, boxW, boxH, 12);
    g.stroke();
    this._calls++;
    g.textAlign = 'center';
    g.font = '800 20px system-ui, sans-serif';
    g.fillStyle = r.win ? '#fbbf24' : '#e2e8f0';
    g.fillText(r.win ? '🏆 Competition Won!' : 'Not quite — total ' + r.total, w / 2, y + 22);
    this._calls++;
    g.font = '600 15px system-ui, sans-serif';
    g.fillStyle = '#94a3b8';
    g.fillText('Poses: ' + r.scores.join('  •  ') + '   =   ' + r.total + ' / ' + WIN_SCORE + ' to win', w / 2, y + 54);
    this._calls++;
    g.fillStyle = '#5eead4';
    g.fillText(r.win ? 'Best score: ' + this.bestScore + '   •   +50 coins' : 'Keep training — best score: ' + this.bestScore + '   •   +10 coins', w / 2, y + 82);
    this._calls++;
    g.font = '600 13px system-ui, sans-serif';
    g.fillStyle = '#94a3b8';
    g.fillText('Press SPACE to keep training', w / 2, y + 106);
    this._calls++;
    g.textAlign = 'left';
  }

  // ---------- physique figure ----------

  _drawFigure(g, cx, groundY, u, pose, st) {
    const skin = '#e2a878';
    const skinDark = '#c98d5f';
    const hair = '#1f2937';
    const shorts = '#14b8a6';

    const shoulderHalf = 1.12 * u * (1 + st.shoulders / 100 * 0.45);
    const chestHalf = 0.92 * u * (1 + st.chest / 100 * 0.5);
    const waistHalf = 0.60 * u * (1 + st.back / 100 * 0.25);
    const narrow = pose === 'side' ? 0.6 : 1; // profile view is narrower
    const headR = 0.52 * u;
    const headY = groundY - 6.55 * u;
    const shoulderY = groundY - 5.75 * u;
    const chestY = groundY - 4.9 * u;
    const waistY = groundY - 3.55 * u;
    const hipY = groundY - 3.0 * u;
    const kneeY = groundY - 1.55 * u;
    const armW = Math.max(3, 0.17 * u * (1 + st.arms / 100 * 0.7));
    const legW = Math.max(3, 0.22 * u * (1 + st.legs / 100 * 0.7));
    const bicR = 0.20 * u * (1 + st.arms / 100 * 0.8);

    // Ground shadow.
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.beginPath();
    g.ellipse(cx, groundY + 2, 1.6 * u, 0.22 * u, 0, 0, Math.PI * 2);
    g.fill();
    this._calls++;

    // Legs (thigh + calf) with quad bulge.
    g.strokeStyle = skin;
    g.lineCap = 'round';
    g.lineWidth = legW;
    for (const s of [-1, 1]) {
      const hipX = cx + s * 0.32 * u;
      const kneeX = cx + s * 0.36 * u;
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

    if (pose === 'lat') {
      // Lat spread: wide triangles from waist to armpits, wider with back stat.
      g.fillStyle = skinDark;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + s * waistHalf * 0.9, waistY);
        g.lineTo(cx + s * shoulderHalf * 1.08, shoulderY + 0.35 * u);
        g.lineTo(cx + s * shoulderHalf * 0.7, shoulderY + 0.1 * u);
        g.closePath();
        g.fill();
        this._calls++;
      }
      // Spine line.
      g.strokeStyle = skinDark;
      g.lineWidth = Math.max(2, 0.05 * u);
      g.beginPath();
      g.moveTo(cx, shoulderY + 0.1 * u);
      g.lineTo(cx, waistY);
      g.stroke();
      this._calls++;
    } else {
      // Pecs + abs (front views).
      g.fillStyle = skinDark;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(cx + s * chestHalf * 0.45 * narrow, chestY + 0.15 * u, chestHalf * 0.40 * narrow, 0, Math.PI * 2);
        g.fill();
        this._calls++;
      }
      g.strokeStyle = skinDark;
      g.lineWidth = Math.max(2, 0.05 * u);
      g.beginPath();
      g.moveTo(cx - waistHalf * 0.5 * narrow, waistY - 0.55 * u);
      g.lineTo(cx + waistHalf * 0.5 * narrow, waistY - 0.55 * u);
      g.moveTo(cx, chestY + 0.5 * u);
      g.lineTo(cx, waistY - 0.15 * u);
      g.stroke();
      this._calls++;
    }

    // Shorts.
    g.fillStyle = shorts;
    this._rrect(g, cx - waistHalf * narrow - 0.18 * u, waistY - 0.15 * u, (waistHalf * narrow + 0.18 * u) * 2, 1.05 * u, 0.18 * u);
    g.fill();
    this._calls++;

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
    if (pose !== 'lat') {
      g.fillStyle = '#0f172a';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(cx + s * headR * 0.36, headY - 0.05 * u, Math.max(1.5, 0.05 * u), 0, Math.PI * 2);
        g.fill();
        this._calls++;
      }
      g.strokeStyle = '#0f172a';
      g.lineWidth = Math.max(1.5, 0.04 * u);
      g.beginPath();
      g.arc(cx, headY + 0.12 * u, headR * 0.4, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
      this._calls++;
    }

    // Arms — per-pose joint offsets (dx, dy from shoulder; hand from elbow).
    const armPose = {
      idle: { elbow: [0.5, 0.95], hand: [-0.18, 0.9] },
      fdb: { elbow: [1.05, 0.05], hand: [0.05, -1.05] },
      side: { elbow: [0.72, 0.6], hand: [-0.05, -0.9] },
      lat: { elbow: [1.2, 0.4], hand: [0.3, 0.8] },
      win: { elbow: [0.55, -1.0], hand: [0.2, -0.95] },
    };
    const ap = armPose[pose] || armPose.idle;
    const drawArm = (s, color) => {
      const shX = cx + s * shoulderHalf * 0.92 * narrow;
      const shY = shoulderY + 0.12 * u;
      const elX = shX + s * ap.elbow[0] * u;
      const elY = shY + ap.elbow[1] * u;
      const haX = elX + s * ap.hand[0] * u;
      const haY = elY + ap.hand[1] * u;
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
