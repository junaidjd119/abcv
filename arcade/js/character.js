// character.js — GymTranning Gym Simulator (Game 1)
// Procedural low-poly humanoid with code-driven exercise clips.
// No external assets, no fetches, no audio, no console output.
// THREE is injected by the caller: buildCharacter(THREE).
// Clip pose convention: rotation.x negative swings a limb forward/up,
// knee rotation.x positive flexes the shin backward. Angles in radians.

const DEG = Math.PI / 180;

// Rep durations (seconds per full rep / cycle). The four AAA clips
// (run/treadmill/victory/fail) use IDENTICAL durations in glb-character.js
// — keep the two tables in sync; the gym game switches clips by name.
const DURATIONS = {
  idle: 2.4,
  walk: 0.9,
  curl: 1.2,
  bench: 1.5,
  squat: 1.5,
  jump: 1.0,
  run: 1.0,
  treadmill: 0.9,
  victory: 1.6,
  fail: 1.2,
};

const JOINT_NAMES = [
  'hips', 'spine', 'neck', 'head',
  'shoulderL', 'elbowL', 'wristL',
  'shoulderR', 'elbowR', 'wristR',
  'hipL', 'kneeL', 'ankleL',
  'hipR', 'kneeR', 'ankleR',
];

// ---- Character variants (AAA redesign, worker C) ----
// Skin tones (4), hairstyles (3, procedural meshes), outfits (3: shirt +
// shorts colours). Outfit 3 unlocks at 100 total reps (read from
// ge_gym_sim_settings.totalReps); cosmetics never gate gameplay.
// The choice persists in ge_gym_sim_settings.character as a sub-object;
// no other key in that record is touched.
export const CHARACTER_SKINS = [
  { id: 'skin-1', label: 'Light', css: '#f1c27d' },
  { id: 'skin-2', label: 'Tan', css: '#e0ac69' },
  { id: 'skin-3', label: 'Brown', css: '#c98d5f' },
  { id: 'skin-4', label: 'Deep', css: '#8d5524' },
];
export const CHARACTER_HAIRSTYLES = [
  { id: 'short', label: 'Short' },
  { id: 'buzz', label: 'Buzz' },
  { id: 'tied-back', label: 'Tied back' },
];
export const CHARACTER_OUTFITS = [
  { id: 'lime', label: 'Lime / Charcoal', shirt: '#b7f34a', shorts: '#232c3d', unlockReps: 0 },
  { id: 'navy', label: 'Navy / Cyan', shirt: '#1e3a8a', shorts: '#22d3ee', unlockReps: 0 },
  { id: 'gold', label: 'Gold / Charcoal', shirt: '#fbbf24', shorts: '#232c3d', unlockReps: 100 },
];
export const CHARACTER_VARIANT_UNLOCK_REPS = 100;
export const DEFAULT_CHARACTER_VARIANT = { skin: 'skin-1', hair: 'short', outfit: 'lime' };

const CHARACTER_SETTINGS_KEY = 'ge_gym_sim_settings';

function readSimSettings() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CHARACTER_SETTINGS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function readTotalReps() {
  const s = readSimSettings();
  return s && typeof s.totalReps === 'number' ? s.totalReps : 0;
}

function readSavedVariant() {
  const s = readSimSettings();
  return s && s.character && typeof s.character === 'object' ? s.character : null;
}

// Write ONLY the .character sub-object back, preserving every other key
// in ge_gym_sim_settings. Returns false when storage is unavailable.
function saveVariant(variant) {
  try {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(CHARACTER_SETTINGS_KEY);
    const s = raw ? JSON.parse(raw) : {};
    s.character = { skin: variant.skin, hair: variant.hair, outfit: variant.outfit };
    localStorage.setItem(CHARACTER_SETTINGS_KEY, JSON.stringify(s));
    return true;
  } catch (e) { return false; }
}

// Normalise any partial/unknown variant input to a valid triple.
// skin accepts an id ('skin-2') or a css hex ('#e0ac69'); unknown values
// fall back to the default instead of throwing.
export function normalizeCharacterVariant(v) {
  const src = v && typeof v === 'object' ? v : {};
  let skin = DEFAULT_CHARACTER_VARIANT.skin;
  if (typeof src.skin === 'string') {
    const byId = CHARACTER_SKINS.find((s) => s.id === src.skin);
    if (byId) skin = byId.id;
    else if (/^#[0-9a-fA-F]{6}$/.test(src.skin)) skin = src.skin;
  }
  const hair = CHARACTER_HAIRSTYLES.some((h) => h.id === src.hair) ? src.hair : DEFAULT_CHARACTER_VARIANT.hair;
  const outfit = CHARACTER_OUTFITS.some((o) => o.id === src.outfit) ? src.outfit : DEFAULT_CHARACTER_VARIANT.outfit;
  return { skin, hair, outfit };
}

export function skinCss(skin) {
  const found = CHARACTER_SKINS.find((s) => s.id === skin);
  if (found) return found.css;
  return /^#[0-9a-fA-F]{6}$/.test(skin || '') ? skin : CHARACTER_SKINS[0].css;
}

function outfitById(id) {
  return CHARACTER_OUTFITS.find((o) => o.id === id) || CHARACTER_OUTFITS[0];
}

// Picker options: one entry per outfit. totalReps may be passed in (the
// game knows it) or read from ge_gym_sim_settings.totalReps.
export function getCharacterOptions(totalReps) {
  const reps = typeof totalReps === 'number' ? totalReps : readTotalReps();
  return CHARACTER_OUTFITS.map((o) => ({
    id: o.id,
    label: o.label,
    locked: reps < o.unlockReps,
    unlockRule: o.unlockReps === 0 ? 'Free' : 'Unlocks at ' + o.unlockReps + ' total reps',
  }));
}

// A pose is a map joint -> [rx, ry, rz] plus special keys:
//   _bodyY  vertical offset of the body group (squat dip, walk bob)
//   _pitch  body-group pitch (bench lying-back)
//   _bar    barbell lift offset (bench only, 0..1)
function basePose() {
  const p = { _bodyY: 0, _pitch: 0, _bar: 0 };
  for (const j of JOINT_NAMES) p[j] = [0, 0, 0];
  return p;
}

// Write one joint's angles into a pose object in place (no allocation).
function setJ(p, j, x, y, z) {
  const a = p[j];
  a[0] = x; a[1] = y; a[2] = z;
}

function clipPose(name, phase, out) {
  const p = out || basePose();
  // Reused target pose (rebuild 2026-12-09): reset every joint to rest
  // first, then apply the clip's keys in place. The pose object + joint
  // arrays are preallocated by the caller and reused every frame, so
  // update() no longer allocates a fresh pose + 16 arrays per frame
  // (GC churn on low-end phones).
  for (const j of JOINT_NAMES) {
    const a = p[j];
    a[0] = 0; a[1] = 0; a[2] = 0;
  }
  p._bodyY = 0; p._pitch = 0; p._bar = 0;
  const TAU = Math.PI * 2;
  if (name === 'idle') {
    const s = Math.sin(phase * TAU);
    setJ(p, 'spine', 0.03 * s, 0, 0);
    setJ(p, 'shoulderL', 0.06 * s, 0, 0.07);
    setJ(p, 'shoulderR', -0.06 * s, 0, -0.07);
    setJ(p, 'elbowL', -0.12, 0, 0);
    setJ(p, 'elbowR', -0.12, 0, 0);
    p._bodyY = 0.012 * s;
  } else if (name === 'walk') {
    const a = phase * TAU;
    const sw = Math.sin(a);
    setJ(p, 'hipL', -0.55 * sw, 0, 0);
    setJ(p, 'hipR', 0.55 * sw, 0, 0);
    setJ(p, 'kneeL', 0.85 * Math.max(0, -sw), 0, 0);
    setJ(p, 'kneeR', 0.85 * Math.max(0, sw), 0, 0);
    setJ(p, 'ankleL', 0.25 * Math.max(0, sw), 0, 0);
    setJ(p, 'ankleR', 0.25 * Math.max(0, -sw), 0, 0);
    setJ(p, 'shoulderL', 0.5 * sw, 0, 0.06);
    setJ(p, 'shoulderR', -0.5 * sw, 0, -0.06);
    setJ(p, 'elbowL', -0.35, 0, 0);
    setJ(p, 'elbowR', -0.35, 0, 0);
    setJ(p, 'spine', 0.06, 0, 0.03 * sw);
    p._bodyY = 0.03 * Math.abs(Math.cos(a));
  } else if (name === 'run') {
    // Faster, bigger walk: high knees, pumping arms, slight forward lean.
    const a = phase * TAU;
    const sw = Math.sin(a);
    setJ(p, 'hipL', -0.75 * sw, 0, 0);
    setJ(p, 'hipR', 0.75 * sw, 0, 0);
    setJ(p, 'kneeL', 1.10 * Math.max(0, -sw), 0, 0);
    setJ(p, 'kneeR', 1.10 * Math.max(0, sw), 0, 0);
    setJ(p, 'ankleL', 0.30 * Math.max(0, sw), 0, 0);
    setJ(p, 'ankleR', 0.30 * Math.max(0, -sw), 0, 0);
    setJ(p, 'shoulderL', 0.85 * sw, 0, 0.06);
    setJ(p, 'shoulderR', -0.85 * sw, 0, -0.06);
    setJ(p, 'elbowL', -1.00, 0, 0);
    setJ(p, 'elbowR', -1.00, 0, 0);
    setJ(p, 'spine', 0.15, 0, 0.03 * sw);
    p._bodyY = 0.05 * Math.abs(Math.cos(a));
  } else if (name === 'treadmill') {
    // Running in place: same cycle as run but a faster arm pump and a
    // deeper forward lean, with a smaller leg swing (the belt moves, not
    // the runner). Duration 0.9 s vs run 1.0 s, so it reads quicker even
    // at rate 1. (Replaces the old walk-at-1.8x treadmill reuse.)
    const a = phase * TAU;
    const sw = Math.sin(a);
    setJ(p, 'hipL', -0.60 * sw, 0, 0);
    setJ(p, 'hipR', 0.60 * sw, 0, 0);
    setJ(p, 'kneeL', 1.00 * Math.max(0, -sw), 0, 0);
    setJ(p, 'kneeR', 1.00 * Math.max(0, sw), 0, 0);
    setJ(p, 'ankleL', 0.30 * Math.max(0, sw), 0, 0);
    setJ(p, 'ankleR', 0.30 * Math.max(0, -sw), 0, 0);
    setJ(p, 'shoulderL', 1.00 * sw, 0, 0.06);
    setJ(p, 'shoulderR', -1.00 * sw, 0, -0.06);
    setJ(p, 'elbowL', -1.10, 0, 0);
    setJ(p, 'elbowR', -1.10, 0, 0);
    setJ(p, 'spine', 0.20, 0, 0.03 * sw);
    p._bodyY = 0.04 * Math.abs(Math.cos(a));
  } else if (name === 'victory') {
    // Arms raised high with a small celebratory bounce; the raise holds
    // through most of the 1.6 s cycle, then settles.
    const raise = phase < 0.25 ? phase / 0.25 : 1 - 0.5 * Math.max(0, (phase - 0.75) / 0.25);
    const wave = 0.15 * Math.sin(phase * TAU * 2) * raise;
    setJ(p, 'shoulderL', -2.55 * raise + wave, 0, 0.25);
    setJ(p, 'shoulderR', -2.55 * raise - wave, 0, -0.25);
    setJ(p, 'elbowL', -0.25 * raise, 0, 0);
    setJ(p, 'elbowR', -0.25 * raise, 0, 0);
    setJ(p, 'spine', -0.06 * raise, 0, 0);
    setJ(p, 'hipL', -0.10 * raise, 0, 0.04);
    setJ(p, 'hipR', -0.10 * raise, 0, -0.04);
    p._bodyY = 0.05 * Math.abs(Math.sin(phase * TAU)) * raise;
  } else if (name === 'fail') {
    // Slumped: head bowed, shoulders drooped, arms hanging, slight sway.
    const sway = Math.sin(phase * TAU);
    setJ(p, 'spine', 0.35, 0, 0.03 * sway);
    setJ(p, 'neck', 0.35, 0, 0);
    setJ(p, 'head', 0.15, 0, 0);
    setJ(p, 'shoulderL', 0.30, 0, 0.12);
    setJ(p, 'shoulderR', 0.30, 0, -0.12);
    setJ(p, 'elbowL', -0.15, 0, 0);
    setJ(p, 'elbowR', -0.15, 0, 0);
    setJ(p, 'hipL', -0.12, 0, 0);
    setJ(p, 'hipR', -0.12, 0, 0);
    setJ(p, 'kneeL', 0.18, 0, 0);
    setJ(p, 'kneeR', 0.18, 0, 0);
    p._bodyY = -0.06 + 0.008 * sway;
  } else if (name === 'curl') {
    // One rep: BOTH elbows flex 0 -> 130 deg -> 0, a dumbbell in each
    // hand. (Rebuild 2026-12-09: the old one-armed curl left the staged
    // dumbbell pair bobbing in mid-air by the rack.)
    const rep = Math.sin(Math.PI * phase);
    setJ(p, 'elbowR', -130 * DEG * rep, 0, 0);
    setJ(p, 'elbowL', -130 * DEG * rep, 0, 0);
    setJ(p, 'shoulderR', -0.30 - 0.25 * rep, 0, -0.10);
    setJ(p, 'shoulderL', -0.30 - 0.25 * rep, 0, 0.10);
    setJ(p, 'spine', 0.04 * rep, 0, 0);
    p._bodyY = 0.01 * rep;
  } else if (name === 'bench') {
    // Lying back on the bench; barbell descends to chest and presses up.
    const rep = Math.sin(Math.PI * phase);
    p._pitch = -1.35;
    setJ(p, 'hipL', 1.30, 0, 0.05);
    setJ(p, 'hipR', 1.30, 0, -0.05);
    setJ(p, 'kneeL', -1.05, 0, 0);
    setJ(p, 'kneeR', -1.05, 0, 0);
    setJ(p, 'ankleL', 0.25, 0, 0);
    setJ(p, 'ankleR', 0.25, 0, 0);
    setJ(p, 'shoulderL', -1.45, 0, 0.35);
    setJ(p, 'shoulderR', -1.45, 0, -0.35);
    // Elbows nearly straight at lockout (rep=1), flexed at chest (rep=0).
    setJ(p, 'elbowL', -(0.25 + 1.15 * (1 - rep)), 0, 0);
    setJ(p, 'elbowR', -(0.25 + 1.15 * (1 - rep)), 0, 0);
    p._bar = rep;
  } else if (name === 'squat') {
    // Hip + knee flexion to ~90 deg, torso near-upright.
    const d = Math.sin(Math.PI * phase);
    setJ(p, 'hipL', -1.50 * d, 0, 0.04);
    setJ(p, 'hipR', -1.50 * d, 0, -0.04);
    setJ(p, 'kneeL', 1.55 * d, 0, 0);
    setJ(p, 'kneeR', 1.55 * d, 0, 0);
    setJ(p, 'ankleL', -0.35 * d, 0, 0);
    setJ(p, 'ankleR', -0.35 * d, 0, 0);
    setJ(p, 'spine', 0.22 * d, 0, 0);
    setJ(p, 'shoulderL', -0.85 * d, 0, 0.15);
    setJ(p, 'shoulderR', -0.85 * d, 0, -0.15);
    setJ(p, 'elbowL', -0.30 * d, 0, 0);
    setJ(p, 'elbowR', -0.30 * d, 0, 0);
    p._bodyY = -0.38 * d;
  } else if (name === 'jump') {
    // Crouch (0-0.4), extend + arms up (0.4-0.65), land soft (0.65-1).
    if (phase < 0.4) {
      const c = Math.sin((Math.PI / 2) * (phase / 0.4));
      setJ(p, 'hipL', -0.90 * c, 0, 0);
      setJ(p, 'hipR', -0.90 * c, 0, 0);
      setJ(p, 'kneeL', 1.10 * c, 0, 0);
      setJ(p, 'kneeR', 1.10 * c, 0, 0);
      setJ(p, 'spine', 0.18 * c, 0, 0);
      p._bodyY = -0.26 * c;
    } else if (phase < 0.65) {
      const e = Math.sin(Math.PI * ((phase - 0.4) / 0.25));
      setJ(p, 'shoulderL', -2.60 * e, 0, 0.25);
      setJ(p, 'shoulderR', -2.60 * e, 0, -0.25);
      setJ(p, 'hipL', -0.15 * e, 0, 0);
      setJ(p, 'hipR', -0.15 * e, 0, 0);
      setJ(p, 'kneeL', 0.10 * e, 0, 0);
      setJ(p, 'kneeR', 0.10 * e, 0, 0);
      p._bodyY = 0.28 * e;
    } else {
      const l = 1 - (phase - 0.65) / 0.35;
      setJ(p, 'hipL', -0.55 * l, 0, 0);
      setJ(p, 'hipR', -0.55 * l, 0, 0);
      setJ(p, 'kneeL', 0.70 * l, 0, 0);
      setJ(p, 'kneeR', 0.70 * l, 0, 0);
      p._bodyY = -0.14 * l;
    }
  }
  return p;
}

export function buildCharacter(THREE, opts) {
  // opts: optional { skin, hair, outfit } variant (see CHARACTER_* tables
  // above). Without opts, the saved ge_gym_sim_settings.character choice
  // is used, else DEFAULT_CHARACTER_VARIANT.
  // ---- Materials (flat colours, GymTranning navy/teal) ----
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.75 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x14264a, roughness: 0.85 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });
  const shoeAccentMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 0.9 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.35, metalness: 0.8 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.5, metalness: 0.6 });

  const group = new THREE.Group(); // root: position/yaw owned by the game
  group.name = 'character';
  const poseG = new THREE.Group(); // body pitch (bench) + bob applied here
  poseG.name = 'pose';
  group.add(poseG);

  function mesh(geo, mat, x, y, z, parent) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  // ---- Hips / pelvis ----
  const hipsG = new THREE.Group();
  hipsG.position.set(0, 0.95, 0);
  poseG.add(hipsG);
  mesh(new THREE.BoxGeometry(0.34, 0.18, 0.21), shortsMat, 0, 0, 0, hipsG);

  // ---- Legs ----
  function buildLeg(side) {
    const sx = side === 'L' ? -1 : 1;
    const hip = new THREE.Group();
    hip.position.set(0.09 * sx, -0.06, 0);
    hipsG.add(hip);
    mesh(new THREE.CapsuleGeometry(0.075, 0.26, 4, 8), skinMat, 0, -0.20, 0, hip);
    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    hip.add(knee);
    mesh(new THREE.CapsuleGeometry(0.06, 0.26, 4, 8), skinMat, 0, -0.19, 0, knee);
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.40, 0);
    knee.add(ankle);
    mesh(new THREE.BoxGeometry(0.11, 0.07, 0.25), shoeMat, 0, -0.035, 0.05, ankle);
    mesh(new THREE.BoxGeometry(0.112, 0.025, 0.06), shoeAccentMat, 0, -0.02, 0.16, ankle);
    return { hip, knee, ankle };
  }
  const legL = buildLeg('L');
  const legR = buildLeg('R');

  // ---- Spine / torso ----
  const spineG = new THREE.Group();
  spineG.position.set(0, 0.10, 0);
  hipsG.add(spineG);
  const chestMesh = mesh(new THREE.BoxGeometry(0.38, 0.50, 0.22), shirtMat, 0, 0.28, 0, spineG);
  // Slight shoulder cap so the torso reads as a shirt, not a box edge.
  mesh(new THREE.BoxGeometry(0.40, 0.10, 0.23), shirtMat, 0, 0.50, 0, spineG);

  // ---- Neck / head ----
  const neckG = new THREE.Group();
  neckG.position.set(0, 0.56, 0);
  spineG.add(neckG);
  mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.09, 8), skinMat, 0, 0.03, 0, neckG);
  const headG = new THREE.Group();
  headG.position.set(0, 0.09, 0);
  neckG.add(headG);
  mesh(new THREE.SphereGeometry(0.115, 12, 10), skinMat, 0, 0.10, 0, headG);
  const hairMesh = mesh(new THREE.SphereGeometry(0.118, 12, 8), hairMat, 0, 0.125, -0.015, headG);
  hairMesh.scale.set(1, 0.75, 1);
  // Tied-back bun (hidden unless the 'tied-back' hairstyle is selected).
  const bunMesh = mesh(new THREE.SphereGeometry(0.055, 8, 8), hairMat, 0, 0.16, -0.11, headG);
  bunMesh.visible = false;

  // ---- Arms ----
  function buildArm(side) {
    const sx = side === 'L' ? -1 : 1;
    const shoulder = new THREE.Group();
    shoulder.position.set(0.235 * sx, 0.48, 0);
    spineG.add(shoulder);
    const upperArmMesh = mesh(new THREE.CapsuleGeometry(0.055, 0.20, 4, 8), shirtMat, 0, -0.15, 0, shoulder);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.30, 0);
    shoulder.add(elbow);
    const forearmMesh = mesh(new THREE.CapsuleGeometry(0.048, 0.20, 4, 8), skinMat, 0, -0.14, 0, elbow);
    const wrist = new THREE.Group();
    wrist.position.set(0, -0.29, 0);
    elbow.add(wrist);
    mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat, 0, -0.03, 0, wrist);
    return { shoulder, elbow, wrist, upperArmMesh, forearmMesh };
  }
  const armL = buildArm('L');
  const armR = buildArm('R');

  // ---- Dumbbell in right hand (visible only during the curl clip) ----
  const dumbbell = new THREE.Group();
  dumbbell.position.set(0, -0.05, 0.02);
  armR.wrist.add(dumbbell);
  const handle = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), steelMat, 0, 0, 0, dumbbell);
  handle.rotation.z = Math.PI / 2;
  const plateGeoL = new THREE.CylinderGeometry(0.075, 0.075, 0.035, 12);
  const plateL = mesh(plateGeoL, plateMat, -0.11, 0, 0, dumbbell);
  plateL.rotation.z = Math.PI / 2;
  const plateR = mesh(plateGeoL.clone(), plateMat, 0.11, 0, 0, dumbbell);
  plateR.rotation.z = Math.PI / 2;
  dumbbell.visible = false;

  // ---- Dumbbell in left hand (visible only during the curl clip) ----
  // Rebuild 2026-12-09: the curl is now two-armed, so the left hand
  // carries a matching dumbbell; the staged pair by the rack is gone.
  const dumbbellL = new THREE.Group();
  dumbbellL.position.set(0, -0.05, 0.02);
  armL.wrist.add(dumbbellL);
  const handleL = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), steelMat, 0, 0, 0, dumbbellL);
  handleL.rotation.z = Math.PI / 2;
  const plateLL = mesh(plateGeoL, plateMat, -0.11, 0, 0, dumbbellL);
  plateLL.rotation.z = Math.PI / 2;
  const plateLR = mesh(plateGeoL.clone(), plateMat, 0.11, 0, 0, dumbbellL);
  plateLR.rotation.z = Math.PI / 2;
  dumbbellL.visible = false;

  // ---- Barbell (visible only during the bench clip) ----
  const barbell = new THREE.Group();
  barbell.position.set(0, 0.42, 0.55);
  poseG.add(barbell);
  const bar = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 8), steelMat, 0, 0, 0, barbell);
  bar.rotation.z = Math.PI / 2;
  const benchPlateGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14);
  const bpL = mesh(benchPlateGeo, plateMat, -0.72, 0, 0, barbell);
  bpL.rotation.z = Math.PI / 2;
  const bpR = mesh(benchPlateGeo.clone(), plateMat, 0.72, 0, 0, barbell);
  bpR.rotation.z = Math.PI / 2;
  barbell.visible = false;

  const joints = {
    hips: hipsG, spine: spineG, neck: neckG, head: headG,
    shoulderL: armL.shoulder, elbowL: armL.elbow, wristL: armL.wrist,
    shoulderR: armR.shoulder, elbowR: armR.elbow, wristR: armR.wrist,
    hipL: legL.hip, kneeL: legL.knee, ankleL: legL.ankle,
    hipR: legR.hip, kneeR: legR.knee, ankleR: legR.ankle,
  };

  // ---- Clip state ----
  let clip = 'idle';
  let phase = 0;
  let level = 1;
  // Rep-driven motion (rebuild 2026-12-09): while paused, update() holds
  // the clip at its rest pose instead of free-running — the game unpauses
  // for exactly one rep cycle per Rep press, so the motion on screen is
  // caused by the player's press (three.js webgl_animation_keyframes
  // pattern: a clip plays when triggered, it does not loop by itself).
  let paused = false;
  // Phase-rate multiplier: >1 runs the clip faster (e.g. the gym game
  // can run the walk clip faster for a hurry-up; the treadmill has its
  // own dedicated 'treadmill' clip now, no walk reuse).
  let rate = 1;
  // Displayed (smoothed) pose; lerped toward the target pose every frame.
  const displayed = basePose();
  // Preallocated target pose: clipPose fills this every frame instead of
  // allocating a fresh pose object + 16 joint arrays per frame.
  const targetPose = basePose();

  function applyPose(p) {
    for (const j of JOINT_NAMES) {
      const a = p[j];
      joints[j].rotation.set(a[0], a[1], a[2]);
    }
    poseG.position.y = p._bodyY;
    poseG.rotation.x = p._pitch;
    barbell.position.z = 0.55 + 0.30 * p._bar;
  }

  function setClip(name) {
    if (!DURATIONS[name]) return;
    if (name === clip) return;
    clip = name;
    dumbbell.visible = name === 'curl';
    dumbbellL.visible = name === 'curl';
    barbell.visible = name === 'bench';
  }

  function setPhase(p) {
    phase = ((p % 1) + 1) % 1;
  }

  // Hold the clip at its rest pose (phase 0) until the game unpauses it
  // for one rep cycle. Pausing also resets the phase so the rest pose is
  // exact, never a frozen mid-rep.
  function setPaused(p) {
    paused = Boolean(p);
    if (paused) phase = 0;
  }

  function setRate(r) {
    rate = Number.isFinite(r) && r > 0 ? r : 1;
  }

  function setLevel(lv) {
    level = Math.max(1, Math.min(5, Math.round(lv) || 1));
    // +/-20% across levels 1..5: level 1 = baseline, level 5 = +20%.
    const f = 1 + (level - 1) * 0.05;
    chestMesh.scale.set(f, 1, f);
    armL.upperArmMesh.scale.set(f, 1, f);
    armR.upperArmMesh.scale.set(f, 1, f);
    armL.forearmMesh.scale.set(f, 1, f);
    armR.forearmMesh.scale.set(f, 1, f);
  }

  function update(dt) {
    const dur = DURATIONS[clip] || DURATIONS.idle;
    if (!paused) phase = (phase + dt / dur * rate) % 1;
    const target = clipPose(clip, phase, targetPose);
    // Smooth toward the target pose (~0.15 s blend, no snapping).
    const k = 1 - Math.exp(-dt / 0.12);
    // The bench lie-down is a big whole-body pitch: blend it slower
    // (~0.3 s) so lying down reads as lying down, not flopping.
    const kPitch = 1 - Math.exp(-dt / 0.3);
    for (const j of JOINT_NAMES) {
      const d = displayed[j];
      const t = target[j];
      d[0] += (t[0] - d[0]) * k;
      d[1] += (t[1] - d[1]) * k;
      d[2] += (t[2] - d[2]) * k;
    }
    displayed._bodyY += (target._bodyY - displayed._bodyY) * k;
    displayed._pitch += (target._pitch - displayed._pitch) * kPitch;
    displayed._bar += (target._bar - displayed._bar) * k;
    applyPose(displayed);
  }

  // ---- Character variants (AAA redesign) ----
  // Procedural fallback: full variants — skin tone tints every skin
  // mesh, hairstyle swaps the hair meshes, outfit tints shirt + shorts
  // (shoe accent follows the shirt colour).
  let variant = normalizeCharacterVariant(opts || readSavedVariant() || DEFAULT_CHARACTER_VARIANT);

  function applyVariantInternal(v) {
    const outfit = outfitById(v.outfit);
    skinMat.color.set(skinCss(v.skin));
    shirtMat.color.set(outfit.shirt);
    shortsMat.color.set(outfit.shorts);
    shoeAccentMat.color.set(outfit.shirt);
    if (v.hair === 'buzz') {
      hairMesh.scale.set(0.98, 0.45, 0.98);
      bunMesh.visible = false;
    } else if (v.hair === 'tied-back') {
      hairMesh.scale.set(1, 0.75, 1);
      bunMesh.visible = true;
    } else { // 'short'
      hairMesh.scale.set(1, 0.75, 1);
      bunMesh.visible = false;
    }
    variant = { skin: v.skin, hair: v.hair, outfit: v.outfit };
  }

  // Apply a full { skin, hair, outfit } variant and persist it in
  // ge_gym_sim_settings.character. Returns the applied variant.
  function applyCharacterVariant(v) {
    const next = normalizeCharacterVariant(v);
    applyVariantInternal(next);
    saveVariant(next);
    return { ...next };
  }

  // Outfit picker: one entry per outfit ({ id, label, locked, unlockRule }).
  // A locked outfit is NOT applied and selectCharacter returns false.
  function getCharacterOptionsLocal(totalReps) {
    return getCharacterOptions(totalReps);
  }

  // Select one outfit by id ('lime' | 'navy' | 'gold'; 'outfit-<id>'
  // accepted too). Keeps the current skin + hair. Returns false for an
  // unknown or locked id.
  function selectCharacter(id) {
    const clean = typeof id === 'string' ? id.replace(/^outfit-/, '') : '';
    const outfit = CHARACTER_OUTFITS.find((o) => o.id === clean);
    if (!outfit) return false;
    if (readTotalReps() < outfit.unlockReps) return false;
    applyCharacterVariant({ skin: variant.skin, hair: variant.hair, outfit: outfit.id });
    return true;
  }

  function getVariant() {
    return { ...variant };
  }

  function getVariantSupport() {
    return { skin: true, hairStyle: true, hairTint: true, outfit: true };
  }

  applyVariantInternal(variant);

  return { group, joints, setLevel, setClip, setPhase, setPaused, setRate, update, getVariant, getCharacterOptions: getCharacterOptionsLocal, selectCharacter, applyCharacterVariant, getVariantSupport };
}
