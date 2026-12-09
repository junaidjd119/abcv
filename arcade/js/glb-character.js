// glb-character.js — GymTranning Gym Simulator (Game 1)
// GLB player character: Quaternius "Casual Character" (CC0), loaded via the
// vendored GLTFLoader, driven by the SAME code-driven exercise clips as the
// procedural character (character.js). The shipped GLB animations are NOT
// used: they are not gym clips, and they were stripped from the vendored
// file to save ~668 KB (see arcade/models/LICENSE.txt).
//
// Retargeting: the procedural clip poses are rotations in character space
// (character faces +Z, up is +Y — same as the GLB root). Each procedural
// joint maps to one GLB bone; per frame the pose delta D (a character-space
// quaternion built from the procedural Euler angles) is conjugated into the
// bone's rest parent frame:
//   bone.quaternion = P * D * S
// where S is the bone's rest WORLD quaternion and P is the inverse of its
// parent's rest world quaternion. Extra GLB bones (fingers, toes, twist
// bones) are left at their rest pose.
// The GLB's authored rest pose is an A-pose (upper arms ~49 deg out,
// forearms already vertical) with a staggered stance and the left foot
// twisted ~90 deg outward, so constant rest corrections are computed at
// load: shoulders + elbows bring the arms to hang straight down, and each
// ankle is yawed (measured from the rendered foot geometry) so the foot
// points forward. The corrections are folded into S (and the parent rest
// frames), so the character stands with arms hanging and feet flat at rest.
// The feet are reparented under the shin bones first (their authored parent
// is the armature root, so they would never follow the legs): the ankle
// pivot sits exactly at the end of the shin, so the reparent is exact.
//
// API shape is identical to buildCharacter(THREE) in character.js:
//   { group, joints, setLevel, setClip, setPhase, setPaused, setRate,
//     update, getVariant, getCharacterOptions, selectCharacter,
//     applyCharacterVariant, getVariantSupport }
// THREE is injected by the caller: buildCharacterAsync(THREE, opts).
// No console output. Throws (rejects) if the GLB fails to load or any of
// the 16 mapped bones is missing, so the caller can fall back to the
// procedural character.

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const DEG = Math.PI / 180;

// Rep durations (seconds per full rep / cycle). Same as character.js.
// The four AAA clips (run/treadmill/victory/fail) use IDENTICAL durations
// in both files — keep the two tables in sync.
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
// Same tables as character.js (the two modules are independent; keep in
// sync). Skin tones (4), hairstyles (3), outfits (3: shirt + shorts).
// Outfit 3 unlocks at 100 total reps (ge_gym_sim_settings.totalReps);
// cosmetics never gate gameplay. Choice persists in
// ge_gym_sim_settings.character (sub-object only; other keys untouched).
//
// GLB tint mapping (verified against the GLB JSON chunk — material names
// + per-primitive position bounds, Z is up in the file):
//   Skin / Skin_Darker -> skin tone (Skin_Darker = tone x0.79, matching
//     the authored Skin_Darker/Skin ratio)
//   Hair / Eyebrows    -> hair (tint only; the GLB keeps its hair geometry
//     — there is no hair-colour option in the variant spec, so the hair
//     materials are left at their authored colour and only the recorded
//     hairstyle choice is kept for the procedural fallback + 2D athlete)
//   LightBrown         -> shirt (Casual2_Body upper-garment primitive,
//     Z 0.0102..0.0156 = upper body)
//   LightBlue          -> shorts/trousers (Casual2_Legs primitive,
//     Z 0.0013..0.0104 = lower body)
// If a material name is ever missing, that part keeps the GLB default
// and getVariantSupport() reports it (see below).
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

export function getCharacterOptions(totalReps) {
  const reps = typeof totalReps === 'number' ? totalReps : readTotalReps();
  return CHARACTER_OUTFITS.map((o) => ({
    id: o.id,
    label: o.label,
    locked: reps < o.unlockReps,
    unlockRule: o.unlockReps === 0 ? 'Free' : 'Unlocks at ' + o.unlockReps + ' total reps',
  }));
}

// GLB bone names as authored in the file. NOTE: three.js GLTFLoader strips
// '.' from node names at load time (Shoulder.L -> ShoulderL), so lookups try
// the authored name first, then the dot-stripped name.
const BONE_MAP = {
  hips: 'Hips',
  spine: 'Torso',
  neck: 'Neck',
  head: 'Head',
  shoulderL: 'Shoulder.L',
  elbowL: 'LowerArm.L',
  wristL: 'Wrist.L',
  shoulderR: 'Shoulder.R',
  elbowR: 'LowerArm.R',
  wristR: 'Wrist.R',
  hipL: 'UpperLeg.L',
  kneeL: 'LowerLeg.L',
  ankleL: 'Foot.L',
  hipR: 'UpperLeg.R',
  kneeR: 'LowerLeg.R',
  ankleR: 'Foot.R',
};

// Bones whose authored rest pose needs a constant correction so the limb
// hangs straight down at rest. `end` is the descendant whose world position
// defines the segment direction (elbow for the shoulder, wrist for the
// elbow). Hips/knees are NOT corrected: the authored stance (legs slightly
// apart, one foot forward) is a natural relaxed stance, and the feet must
// stay exactly as authored (flat, on the ground).
const REST_CORRECTIONS = [
  { joint: 'shoulderL', end: 'LowerArm.L' },
  { joint: 'shoulderR', end: 'LowerArm.R' },
  { joint: 'elbowL', end: 'Wrist.L' },
  { joint: 'elbowR', end: 'Wrist.R' },
];

// A pose is a map joint -> [rx, ry, rz] plus special keys:
//   _bodyY  vertical offset of the body group (squat dip, walk bob)
//   _pitch  body-group pitch (bench lying-back)
//   _bar    barbell lift offset (bench only, 0..1)
function basePose() {
  const p = { _bodyY: 0, _pitch: 0, _bar: 0 };
  for (const j of JOINT_NAMES) p[j] = [0, 0, 0];
  return p;
}

// Identical clip math to character.js (same angles, same conventions:
// rotation.x negative swings a limb forward/up, knee rotation.x positive
// flexes the shin backward. Angles in radians).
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

export async function buildCharacterAsync(THREE, opts) {
  // opts: optional { skin, hair, outfit } variant (see CHARACTER_* tables
  // above). Without opts, the saved ge_gym_sim_settings.character choice
  // is used, else DEFAULT_CHARACTER_VARIANT.
  // Versioned like the arcade modules (?v=12, see the import map in
  // gym-empire-arcade.html): the service worker is cache-first, so an
  // unversioned GLB URL could serve a stale model after a deploy.
  const url = new URL('../models/casual-character.glb?v=12', import.meta.url);
  const gltf = await new GLTFLoader().loadAsync(url.href);

  const group = new THREE.Group(); // root: position/yaw owned by the game
  group.name = 'character';
  const poseG = new THREE.Group(); // body pitch (bench) + bob applied here
  poseG.name = 'pose';
  group.add(poseG);
  // modelG carries the GLB scene so setLevel can scale the character alone
  // (the barbell below stays unscaled, like the procedural one).
  const modelG = new THREE.Group();
  modelG.name = 'model';
  poseG.add(modelG);
  modelG.add(gltf.scene);

  // Look up every node by name (GLTFLoader strips '.' from names).
  const byName = {};
  gltf.scene.traverse((o) => { if (o.name) byName[o.name] = o; });
  function findBone(authored) {
    return byName[authored] || byName[authored.replace(/\./g, '')] || null;
  }

  const joints = {};
  for (const j of JOINT_NAMES) {
    const bone = findBone(BONE_MAP[j]);
    if (!bone) throw new Error('glb-character: bone not found for joint ' + j + ' (' + BONE_MAP[j] + ')');
    joints[j] = bone;
  }
  let skinnedCount = 0;
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      if (o.isSkinnedMesh) skinnedCount++;
    }
  });
  if (skinnedCount === 0) throw new Error('glb-character: no skinned meshes in GLB');

  // ---- Tintable materials (variant system, see header mapping) ----
  // Collected once by material name; shared instances deduped.
  const tint = { skin: [], skinDark: [], hair: [], shirt: [], shorts: [] };
  {
    const seen = new Set();
    gltf.scene.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (seen.has(m)) continue;
        seen.add(m);
        const n = (m.name || '').toLowerCase();
        if (n === 'skin') tint.skin.push(m);
        else if (n === 'skin_darker') tint.skinDark.push(m);
        else if (n === 'hair' || n === 'eyebrows') tint.hair.push(m);
        else if (n === 'lightbrown') tint.shirt.push(m);
        else if (n === 'lightblue') tint.shorts.push(m);
      }
    });
  }

  // ---- Reparent the feet under the shins ----
  // In the authored rig the foot bones are children of the armature root, so
  // they never follow the legs (the walk clip would leave the feet behind
  // while the shins swing). The ankle pivot sits exactly at the end of the
  // shin (verified: distance 0), so reparenting with the world transform
  // preserved (Object3D.attach) is exact: at rest nothing moves, and when
  // the hip/knee rotate the foot follows the shin. The toe bones (PT.L/R)
  // carry zero skin weight, so they are left where they are.
  joints.kneeL.attach(joints.ankleL);
  joints.kneeR.attach(joints.ankleR);

  // ---- Rest corrections (shoulders/elbows hang straight down) ----
  // Parents first: shoulders before elbows.
  const DOWN = new THREE.Vector3(0, -1, 0);
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _q1 = new THREE.Quaternion();
  const _q2 = new THREE.Quaternion();
  // Apply a character-space rest rotation to a bone, preserving the
  // correction in its local quaternion: q_rest = parent^-1 * rest * qWorld.
  function applyRestCorrection(bone, rest) {
    const qWorld = bone.getWorldQuaternion(_q1);
    const qParentWorld = bone.parent.getWorldQuaternion(_q2);
    bone.quaternion.copy(qParentWorld.clone().invert().multiply(rest).multiply(qWorld));
  }
  for (const { joint, end } of REST_CORRECTIONS) {
    const bone = joints[joint];
    const endBone = findBone(end);
    if (!endBone) throw new Error('glb-character: rest-correction end bone not found: ' + end);
    gltf.scene.updateMatrixWorld(true);
    // Segment direction with ancestors already corrected, this bone at bind.
    bone.getWorldPosition(_v1);
    endBone.getWorldPosition(_v2);
    const d0 = _v2.sub(_v1).normalize();
    if (!Number.isFinite(d0.x + d0.y + d0.z)) {
      throw new Error('glb-character: degenerate rest segment for joint ' + joint);
    }
    // Shortest-arc rotation taking the segment to straight down.
    applyRestCorrection(bone, new THREE.Quaternion().setFromUnitVectors(d0, DOWN));
  }

  // ---- Level the feet: yaw each foot to point forward (+Z) ----
  // The authored bind pose has the left foot twisted ~90 deg outward (the
  // baked clips correct it with a ~59 deg Foot.L rotation at Idle t=0).
  // Measure each foot's long axis from the rendered (skinned) vertices and
  // yaw the ankle so the foot points forward. Pure yaw: the feet stay flat.
  function footToeDirection(footBone) {
    const pts = [];
    let mx = 0, mz = 0, n = 0;
    const sk = new THREE.Vector3();
    gltf.scene.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const pos = o.geometry.getAttribute('position');
      const si = o.geometry.getAttribute('skinIndex');
      const sw = o.geometry.getAttribute('skinWeight');
      if (!pos || !si || !sw) return;
      for (let i = 0; i < pos.count; i++) {
        let dom = -1, dw = 0;
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(i, k);
          if (w > dw) { dw = w; dom = si.getComponent(i, k); }
        }
        if (o.skeleton.bones[dom] !== footBone) continue;
        o.getVertexPosition(i, sk);
        sk.applyMatrix4(o.matrixWorld);
        pts.push(sk.x, sk.z);
        mx += sk.x; mz += sk.z; n++;
      }
    });
    if (n < 8) return null;
    mx /= n; mz /= n;
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < pts.length; i += 2) {
      const dx = pts[i] - mx, dz = pts[i + 1] - mz;
      a += dx * dx; b += dx * dz; c += dz * dz;
    }
    // Principal axis angle in the XZ plane.
    const theta = 0.5 * Math.atan2(2 * b, a - c);
    let ax = Math.cos(theta), az = Math.sin(theta);
    // Sign: the toe is the far end from the ankle.
    const ap = footBone.getWorldPosition(new THREE.Vector3());
    if (ax * (mx - ap.x) + az * (mz - ap.z) < 0) { ax = -ax; az = -az; }
    return new THREE.Vector3(ax, 0, az).normalize();
  }
  gltf.scene.updateMatrixWorld(true);
  for (const j of ['ankleL', 'ankleR']) {
    const toe = footToeDirection(joints[j]);
    if (!toe || !Number.isFinite(toe.x + toe.y + toe.z)) {
      throw new Error('glb-character: could not measure foot axis for ' + j);
    }
    applyRestCorrection(joints[j], new THREE.Quaternion().setFromUnitVectors(toe, new THREE.Vector3(0, 0, 1)));
  }
  gltf.scene.updateMatrixWorld(true);

  // ---- Per-joint retarget frames: q = P * D * S ----
  // S = bone rest WORLD quaternion, P = inverse of parent rest world quaternion.
  const frames = {};
  for (const j of JOINT_NAMES) {
    const bone = joints[j];
    const s = bone.getWorldQuaternion(new THREE.Quaternion());
    const p = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    frames[j] = { p, s };
  }

  // ---- Dumbbell in right hand (visible only during the curl clip) ----
  // Wrist-local frame (measured): fingers extend along +Y, palm faces -Z.
  // Handle lies across the palm (local X), centred on the palm.
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.35, metalness: 0.8 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.5, metalness: 0.6 });
  function mesh(geo, mat, x, y, z, parent) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  }
  const dumbbell = new THREE.Group();
  // Position is in the wrist bone's local (centimetre) units: 0.0005 = 5 cm
  // along the fingers (palm centre), 0.0001 toward the palm (-Z local).
  dumbbell.position.set(0, 0.0005, -0.0001);
  // The wrist bone lives under the armature's x100 scale, so the dumbbell
  // group is built in metres and counter-scaled x0.01 to come out life-size.
  dumbbell.scale.setScalar(0.01);
  joints.wristR.add(dumbbell);
  const handle = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), steelMat, 0, 0, 0, dumbbell);
  handle.rotation.z = Math.PI / 2;
  const plateGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.035, 12);
  const plateL = mesh(plateGeo, plateMat, -0.11, 0, 0, dumbbell);
  plateL.rotation.z = Math.PI / 2;
  const plateR = mesh(plateGeo.clone(), plateMat, 0.11, 0, 0, dumbbell);
  plateR.rotation.z = Math.PI / 2;
  dumbbell.visible = false;

  // ---- Dumbbell in left hand (visible only during the curl clip) ----
  // Rebuild 2026-12-09: the curl is now two-armed, so the left hand
  // carries a matching dumbbell (same wrist-local frame as the right).
  const dumbbellL = new THREE.Group();
  dumbbellL.position.set(0, 0.0005, -0.0001);
  dumbbellL.scale.setScalar(0.01);
  joints.wristL.add(dumbbellL);
  const handleL = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), steelMat, 0, 0, 0, dumbbellL);
  handleL.rotation.z = Math.PI / 2;
  const plateLL = mesh(plateGeo, plateMat, -0.11, 0, 0, dumbbellL);
  plateLL.rotation.z = Math.PI / 2;
  const plateLR = mesh(plateGeo.clone(), plateMat, 0.11, 0, 0, dumbbellL);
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

  // ---- Clip state (same shape as character.js) ----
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

  const _euler = new THREE.Euler();
  const _d = new THREE.Quaternion();
  const _q = new THREE.Quaternion();

  function applyPose(p) {
    for (const j of JOINT_NAMES) {
      const a = p[j];
      _euler.set(a[0], a[1], a[2]); // XYZ, same as procedural rotation.set()
      _d.setFromEuler(_euler);
      const f = frames[j];
      // q = P * D * S
      _q.copy(f.p).multiply(_d).multiply(f.s);
      joints[j].quaternion.copy(_q);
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
    // The GLB meshes are skinned (no separable upper-body meshes to scale),
    // so the whole character scales subtly instead: level 1 = 1.00,
    // level 5 = 1.08 (+2% per level).
    const f = 1 + (level - 1) * 0.02;
    modelG.scale.setScalar(f);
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

  // Start at the rest pose (all clip angles zero).
  applyPose(basePose());

  // ---- Character variants (AAA redesign) ----
  // GLB: skin tone tints Skin (+ a 0.79x darker shade on Skin_Darker);
  // outfit tints the shirt (LightBrown) + shorts/trousers (LightBlue)
  // materials. Hairstyle: the GLB keeps its authored hair geometry and
  // colour (no hair-colour option exists in the variant spec) — the
  // choice is recorded + persisted so the procedural fallback and the
  // 2D athlete honour it. getVariantSupport() reports what tinted.
  let variant = normalizeCharacterVariant(opts || readSavedVariant() || DEFAULT_CHARACTER_VARIANT);

  function applyVariantInternal(v) {
    const outfit = outfitById(v.outfit);
    const skin = new THREE.Color(skinCss(v.skin));
    for (const m of tint.skin) m.color.set(skin);
    const dark = skin.clone().multiplyScalar(0.79);
    for (const m of tint.skinDark) m.color.set(dark);
    for (const m of tint.shirt) m.color.set(outfit.shirt);
    for (const m of tint.shorts) m.color.set(outfit.shorts);
    // Hair materials intentionally untouched (see header note).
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
    return {
      skin: tint.skin.length > 0,
      hairStyle: false, // GLB keeps its authored hair geometry
      hairTint: tint.hair.length > 0, // tintable, but no hair-colour option exists
      outfit: tint.shirt.length > 0 && tint.shorts.length > 0,
      tintedMaterials: {
        skin: tint.skin.length, skinDark: tint.skinDark.length,
        hair: tint.hair.length, shirt: tint.shirt.length, shorts: tint.shorts.length,
      },
    };
  }

  applyVariantInternal(variant);

  return { group, joints, setLevel, setClip, setPhase, setPaused, setRate, update, getVariant, getCharacterOptions: getCharacterOptionsLocal, selectCharacter, applyCharacterVariant, getVariantSupport };
}
