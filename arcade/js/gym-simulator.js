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

const UPGRADE_PRICES = { dumbbell: [100, 250], bench: [200], squat: [200] };
const UNLOCK_PRICES = { cardio: 500, posing: 1000 };

const CHALLENGES = {
  1: { id: 'curl-30', equipment: 'dumbbell', clip: 'curl', seconds: 30, label: '10 curls in 30 s', goTo: 'dumbbell rack' },
  2: { id: 'bench-25', equipment: 'bench', clip: 'bench', seconds: 25, label: '10 bench presses in 25 s', goTo: 'bench' },
  3: { id: 'squat-25', equipment: 'squat', clip: 'squat', seconds: 25, label: '10 squats in 25 s', goTo: 'squat rack' },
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

    // Player state
    this.pos = new THREE.Vector3(0, 0, 1.6);
    this.charYaw = 0;
    this.camYaw = 0;
    this.camPitch = 0.18;
    this.moveVec = { x: 0, y: 0 };
    this._keys = new Set();
    this._vy = 0;
    this._grounded = true;
    this._wasJumping = false;

    // Exercise / challenge state
    this.exercising = null; // { equipment, clip, reps, total, anchor }
    this.challenge = null;  // { tier, def, startedAt }
    this.pendingChallenge = null;
    this._achieved = new Set();

    // Interaction / zones
    this._anchors = [];
    this._colliders = [];
    this._promptKey = null;
    this._lastZoneToast = 0;
    this._benchPadGroup = null;

    // FPS stats
    this._frameTimes = []; // ms, last ~5 s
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

    // Pointer-drag look state (pointer lock is requested by the shell).
    this._dragging = false;
    this._lastPX = 0;
    this._lastPY = 0;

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
    }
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
    // 1 directional shadow light + 1 hemisphere light. Nothing else.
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
    addMesh(cyl(0.025, 0.025, 1.8, 8, -3.5, 0.98, -2, 0, 0, Math.PI / 2), steel);
    addMesh(mergeGeometries([
      cyl(0.16, 0.16, 0.05, 14, -3.5 - 0.72, 0.98, -2, 0, 0, Math.PI / 2),
      cyl(0.16, 0.16, 0.05, 14, -3.5 + 0.72, 0.98, -2, 0, 0, Math.PI / 2),
    ]), plateMat);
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
    addMesh(cyl(0.025, 0.025, 1.9, 8, 0, 1.45, -3.3, 0, 0, Math.PI / 2), steel);
    addMesh(mergeGeometries([
      cyl(0.19, 0.19, 0.06, 14, -0.8, 1.45, -3.3, 0, 0, Math.PI / 2),
      cyl(0.19, 0.19, 0.06, 14, 0.8, 1.45, -3.3, 0, 0, Math.PI / 2),
    ]), plateMat);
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
    this._addCollider(-5.9, -4.7, 0.7, 2.3);
    this._anchors.push({
      id: 'dumbbell', equipment: 'dumbbell', clip: 'curl',
      pos: new THREE.Vector3(-4.3, 0, 1.5),
      exercisePos: new THREE.Vector3(-4.3, 0, 1.5), facingYaw: -Math.PI / 2,
      prompt: 'Press E — Dumbbell Curl',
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

    // ---- Bench 2 barbell + plates (visual parity with bench 1) ----
    addMesh(cyl(0.025, 0.025, 1.8, 8, 3.5, 0.98, -2, 0, 0, Math.PI / 2), steel);
    addMesh(mergeGeometries([
      cyl(0.16, 0.16, 0.05, 14, 3.5 - 0.72, 0.98, -2, 0, 0, Math.PI / 2),
      cyl(0.16, 0.16, 0.05, 14, 3.5 + 0.72, 0.98, -2, 0, 0, Math.PI / 2),
    ]), plateMat);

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

  _buildZones() {
    // Floor markings only in the prototype — the areas themselves are empty.
    const cardio = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.6),
      new THREE.MeshBasicMaterial({ map: this._zoneTexture('CARDIO ZONE', '#2dd4bf'), transparent: true, depthWrite: false })
    );
    cardio.rotation.x = -Math.PI / 2;
    cardio.position.set(4.7, 0.01, 2.5);
    this.scene.add(cardio);
    const posing = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.6),
      new THREE.MeshBasicMaterial({ map: this._zoneTexture('POSING ROOM', '#fbbf24'), transparent: true, depthWrite: false })
    );
    posing.rotation.x = -Math.PI / 2;
    posing.position.set(-4.7, 0.01, 3.0);
    this.scene.add(posing);
    this._zones = [
      { id: 'cardio', minX: 3.5, maxX: 5.9, minZ: 1.7, maxZ: 3.3, price: 500, label: 'Cardio Zone' },
      { id: 'posing', minX: -5.9, maxX: -3.5, minZ: 2.2, maxZ: 3.8, price: 1000, label: 'Posing Room' },
    ];
  }

  // Visual payoff for unlocked zones: a stationary bike appears in the
  // cardio zone, a mirror + platform in the posing room. Built once per
  // unlock, including for saves that already own the unlock at init.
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
    }
  }

  _applyBenchIncline() {
    if (this._benchPadGroup) this._benchPadGroup.rotation.x = -0.35;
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
      this._pausedAt = 0;
    }
    this.running = true;
    this._lastT = performance.now();
    this._rafId = requestAnimationFrame(this._tick);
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
    const prevAntialias = this._antialias;
    this.quality = next;
    this.settings.quality = next;
    this._saveAll();
    // Antialias is fixed at renderer creation: recreate only if it changes.
    if (this.renderer && (next === 'low') !== !prevAntialias) {
      try {
        const old = this.renderer;
        this._createRenderer(next);
        old.dispose();
        this._applyQuality();
        this._onResize();
      } catch (e) {
        this.quality = prevAntialias ? 'high' : 'low';
      }
    } else {
      this._applyQuality();
    }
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
    if (this.quality === 'low' || this._frameTimes.length < 10) return;
    const avg = this._frameTimeSum / this._frameTimes.length;
    const fps = 1000 / Math.max(avg, 0.01);
    if (fps < 28) {
      if (!this._lowFpsSince) {
        this._lowFpsSince = now;
        return;
      }
      if (now - this._lowFpsSince >= 4000) {
        const next = this.quality === 'high' ? 'medium' : 'low';
        this._lowFpsSince = 0;
        this._frameTimes.length = 0; // drop stale slow frames after stepping down
        this._frameTimeSum = 0;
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
    if (len < 0.01) {
      if (this._grounded) this.character.setClip('idle');
      return;
    }
    if (!this._moved) {
      this._moved = true;
      this._tutorialHint('moved');
    }
    // Hold Shift for a slow walk (0.55x) — precise positioning at a
    // machine anchor without overshooting into its collider.
    const slow = (this._keys.has('ShiftLeft') || this._keys.has('ShiftRight')) ? 0.55 : 1;
    const sin = Math.sin(this.camYaw);
    const cos = Math.cos(this.camYaw);
    // fwd = (sin, cos); camera-right is -x at camYaw 0 (camera looks
    // +z): the strafe vector must point screen-right, so D moves right,
    // A moves left. Scalar math — no per-frame object allocations.
    const mx = sin * iy - cos * ix;
    const mz = cos * iy + sin * ix;
    this.pos.x += mx * WALK_SPEED * slow * dt;
    this.pos.z += mz * WALK_SPEED * slow * dt;
    this._resolveCollisions();
    const targetYaw = Math.atan2(mx, mz);
    let diff = targetYaw - this.charYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.charYaw += diff * Math.min(1, dt * 12);
    if (this._grounded) this.character.setClip('walk');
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
    const pz = tz + oz * s;
    // Min-distance guard: if the scaled camera is closer than 2.0 m to
    // the target, raise it so the character stays fully framed.
    const dx = px - tx;
    const dz = pz - tz;
    const dy = py - ty;
    if (Math.hypot(dx, dy, dz) < 2.0) {
      const horiz = Math.hypot(dx, dz);
      const needY = Math.sqrt(Math.max(0, 2.0 * 2.0 - horiz * horiz));
      py = Math.min(HALL.h - 0.45, ty + needY);
    }
    py = Math.max(0.5, py);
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
    }
    if (key !== this._promptKey) {
      this._promptKey = key;
      this.hooks.onPrompt(text);
    }
  }

  _updateZones(now) {
    if (!this._zones) return;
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
    if (!a) return false;
    this._tutorialHint('interacted');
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
    // Stand on the belt (belt centre x 5.0, top y 0.18), facing the room.
    this.pos.set(5.0, 0.18, 2.5);
    this.charYaw = anchor.facingYaw;
    this.camYaw = anchor.facingYaw + Math.PI;
    this._treadmillBonus = 0;
    this._treadmillStartedAt = performance.now();
    this._setStartedAt = this._treadmillStartedAt;
    this._tmNextMilestone = 50;
    this.exercising = { equipment: 'treadmill', clip: 'walk', reps: 0, total: 100, label: 'Distance' };
    this.character.setClip('walk');
    this.character.setPhase(0);
    this._sfx('click');
    this.settings.usedEquipment.treadmill = true;
    this._saveAll();
    this._checkAchievement('all-equipment');
    this.hooks.onExercise({ equipment: 'treadmill', label: 'Distance', reps: 0, total: 100 });
  }

  _updateTreadmill(now) {
    const ex = this.exercising;
    if (!ex || ex.equipment !== 'treadmill') return;
    const elapsed = (now - this._treadmillStartedAt) / 1000;
    const distance = Math.floor(elapsed * 3.5 + (this._treadmillBonus || 0));
    if (distance !== ex.reps) {
      ex.reps = distance;
      this.hooks.onExercise({ equipment: 'treadmill', label: 'Distance', reps: distance, total: 100 });
    }
    if (distance >= this._tmNextMilestone) {
      this.hooks.onToast(this._tmNextMilestone + ' m — keep going!');
      this._tmNextMilestone += 50;
    }
    if (elapsed >= 30) {
      const reward = 5 + Math.floor(distance / 20);
      if (distance > (this.setStats.treadmillBestM || 0)) this.setStats.treadmillBestM = distance;
      this.setStats.treadmillRuns = (this.setStats.treadmillRuns || 0) + 1;
      this.coins += reward;
      this._saveAll();
      this._sfx('coin');
      this.hooks.onCoins(this.coins);
      this.hooks.onToast('Treadmill run complete: ' + distance + ' m, +' + reward + ' coins');
      this._endExercise();
    }
  }

  _startExercise(anchor) {
    // P0: remember where the player stood / looked before the set. The
    // bench spot is INSIDE the bench collider, and camYaw is rotated to
    // frame the machine — both are restored by _endExercise.
    this._savedPos = this.pos.clone();
    this._savedCamYaw = this.camYaw;
    this._setStartedAt = performance.now();
    this.pos.copy(anchor.exercisePos);
    this.pos.y = anchor.equipment === 'bench' ? 0.42 : 0;
    this.charYaw = anchor.facingYaw;
    this.camYaw = anchor.facingYaw + Math.PI; // camera behind the character
    this.exercising = { equipment: anchor.equipment, clip: anchor.clip, reps: 0, total: SET_REPS, anchor: anchor };
    this.character.setClip(anchor.clip);
    this.character.setPhase(0);
    this._sfx('click');
    this.settings.usedEquipment[anchor.equipment] = true;
    this._saveAll();
    this._checkAchievement('all-equipment');
    if (this.pendingChallenge && this.pendingChallenge.equipment === anchor.equipment) {
      this.challenge = { tier: this.pendingChallenge.tier, def: CHALLENGES[this.pendingChallenge.tier], startedAt: performance.now() };
      this.pendingChallenge = null;
      this._challengeWarned = false;
      this.hooks.onToast('Challenge started: ' + this.challenge.def.label);
    } else if (this.pendingChallenge) {
      this.hooks.onToast('Challenge needs the ' + CHALLENGES[this.pendingChallenge.tier].goTo + ' — this is the ' + (EQUIPMENT_LABEL[anchor.equipment] || anchor.equipment));
    }
    this.hooks.onExercise({ equipment: anchor.equipment, reps: 0, total: SET_REPS });
  }

  doRep() {
    if (!this.exercising) return;
    const ex = this.exercising;
    // Treadmill: Rep is a sprint burst, not a counted rep.
    if (ex.equipment === 'treadmill') {
      this._treadmillBonus = (this._treadmillBonus || 0) + 3;
      this._sfx('rep');
      return;
    }
    ex.reps += 1;
    this.settings.totalReps += 1;
    // Rep rhythm: a rep 0.4-1.8 s after the previous one extends the
    // streak; too fast or too slow restarts it at 1.
    const nowMs = performance.now();
    const gap = this._lastRepAt ? nowMs - this._lastRepAt : 0;
    this._repStreak = (this._lastRepAt && gap >= 400 && gap <= 1800) ? this._repStreak + 1 : 1;
    this._lastRepAt = nowMs;
    this.character.setPhase(0); // restart the rep animation
    this._sfx('rep');
    this.hooks.onExercise({ equipment: ex.equipment, reps: ex.reps, total: SET_REPS });
    this._checkAchievement('reps-100');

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
      this.hooks.onCoins(this.coins);
      let setMsg = 'Set complete: +' + reward + ' coins';
      if (rhythm) setMsg += ' (incl. +2 steady-rhythm bonus)';
      if (isBest) setMsg += ' — new best ' + (EQUIPMENT_LABEL[ex.equipment] || ex.equipment) + ' set: ' + (setMs / 1000).toFixed(1) + ' s';
      this.hooks.onToast(setMsg);
      this.character.setLevel(this._levelFromReps());
      this._checkAchievement('first-workout');
      this._endExercise();
    } else {
      this._saveAll();
    }
  }

  finishSet() {
    if (!this.exercising) return;
    if (this.challenge) {
      this.challenge = null;
      this.hooks.onToast('Challenge ended');
    }
    this._endExercise();
  }

  _endExercise() {
    this.exercising = null;
    this.challenge = null;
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
    this._saveAll();
    this._sfx('success');
    this.hooks.onCoins(this.coins);
    this.hooks.onToast('Challenge complete: +50 coins (' + elapsed.toFixed(1) + ' s)');
    this._checkAchievement('first-workout');
    this._endExercise();
  }

  _updateChallenge(now) {
    if (!this.challenge) return;
    const elapsed = (now - this.challenge.startedAt) / 1000;
    if (!this._challengeWarned && elapsed > this.challenge.def.seconds - 10) {
      this._challengeWarned = true;
      this.hooks.onToast('10 seconds left!');
    }
    if (elapsed > this.challenge.def.seconds) {
      this.challenge = null;
      this._sfx('fail');
      this.hooks.onToast('Time up — challenge failed');
      this._endExercise();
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
    this.hooks.onToast((id === 'cardio' ? 'Cardio Zone' : 'Posing Room') + ' unlocked');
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
      kind: 'unlock', id: 'cardio', name: 'Cardio Zone',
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
    return {
      moved: this._moved,
      interacted: Object.keys(this.settings.usedEquipment || {}).length > 0,
      'set-done': (this.settings.totalReps || 0) >= 10,
      // Extra keys for a future instructions-overlay row (the shell only
      // renders the three rows above today; these are ignored, not errors).
      treadmill: !!(this.settings.usedEquipment || {}).treadmill,
      'challenge-done': Object.keys(this.best || {}).length > 0,
    };
  }

  // ---------- stats / frame loop ----------

  getStats() {
    const times = this._frameTimes;
    const avg = times.length ? this._frameTimeSum / times.length : 16.7;
    const worst = times.length ? Math.max.apply(null, times) : 16.7;
    return {
      fps: Math.round(1000 / Math.max(avg, 0.01)),
      fpsMin: Math.round(1000 / Math.max(worst, 0.01)),
      frameMs: Math.round(this._lastFrameMs * 10) / 10,
      calls: this.renderer ? this.renderer.info.render.calls : 0,
      triangles: this.renderer ? this.renderer.info.render.triangles : 0,
    };
  }

  _sfx(name) {
    const audio = this.hooks.audio;
    if (audio && typeof audio.play === 'function') {
      try { audio.play(name); } catch (e) { /* ignore */ }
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
      this.camYaw = 0;
    }
    this._lastFrameMs = dtMs;
    this._frameTimes.push(dtMs);
    this._frameTimeSum += dtMs;
    while (this._frameTimes.length > 0 && this._frameTimeSum > 5000) {
      this._frameTimeSum -= this._frameTimes.shift();
    }
    this._adaptQuality(t);

    this._updateMovement(dt);
    this._updateJump(dt);
    this._updateChallenge(t);
    this._updateTreadmill(t);
    this._updatePrompt();
    this._updateZones(t);

    this.character.group.position.copy(this.pos);
    this.character.group.rotation.y = this.charYaw;
    this.character.update(dt);
    if (this.blobShadow) {
      this.blobShadow.position.x = this.pos.x;
      this.blobShadow.position.z = this.pos.z;
    }
    this._updateCamera();
    this.renderer.render(this.scene, this.camera);
  }
}
