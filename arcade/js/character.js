// character.js — GymTranning Gym Simulator (Game 1)
// Procedural low-poly humanoid with code-driven exercise clips.
// No external assets, no fetches, no audio, no console output.
// THREE is injected by the caller: buildCharacter(THREE).
// Clip pose convention: rotation.x negative swings a limb forward/up,
// knee rotation.x positive flexes the shin backward. Angles in radians.

const DEG = Math.PI / 180;

// Rep durations (seconds per full rep / cycle).
const DURATIONS = {
  idle: 2.4,
  walk: 0.9,
  curl: 1.2,
  bench: 1.5,
  squat: 1.5,
  jump: 1.0,
};

const JOINT_NAMES = [
  'hips', 'spine', 'neck', 'head',
  'shoulderL', 'elbowL', 'wristL',
  'shoulderR', 'elbowR', 'wristR',
  'hipL', 'kneeL', 'ankleL',
  'hipR', 'kneeR', 'ankleR',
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

function clipPose(name, phase) {
  const p = basePose();
  const TAU = Math.PI * 2;
  if (name === 'idle') {
    const s = Math.sin(phase * TAU);
    p.spine = [0.03 * s, 0, 0];
    p.shoulderL = [0.06 * s, 0, 0.07];
    p.shoulderR = [-0.06 * s, 0, -0.07];
    p.elbowL = [-0.12, 0, 0];
    p.elbowR = [-0.12, 0, 0];
    p._bodyY = 0.012 * s;
  } else if (name === 'walk') {
    const a = phase * TAU;
    const sw = Math.sin(a);
    p.hipL = [-0.55 * sw, 0, 0];
    p.hipR = [0.55 * sw, 0, 0];
    p.kneeL = [0.85 * Math.max(0, -sw), 0, 0];
    p.kneeR = [0.85 * Math.max(0, sw), 0, 0];
    p.ankleL = [0.25 * Math.max(0, sw), 0, 0];
    p.ankleR = [0.25 * Math.max(0, -sw), 0, 0];
    p.shoulderL = [0.5 * sw, 0, 0.06];
    p.shoulderR = [-0.5 * sw, 0, -0.06];
    p.elbowL = [-0.35, 0, 0];
    p.elbowR = [-0.35, 0, 0];
    p.spine = [0.06, 0, 0.03 * sw];
    p._bodyY = 0.03 * Math.abs(Math.cos(a));
  } else if (name === 'curl') {
    // One rep: elbow flexes 0 -> 130 deg -> 0. Dumbbell in right hand.
    const rep = Math.sin(Math.PI * phase);
    p.elbowR = [-130 * DEG * rep, 0, 0];
    p.shoulderR = [-0.30 - 0.25 * rep, 0, -0.10];
    p.shoulderL = [0.05, 0, 0.08];
    p.elbowL = [-0.15, 0, 0];
    p.spine = [0.04 * rep, 0, 0];
    p._bodyY = 0.01 * rep;
  } else if (name === 'bench') {
    // Lying back on the bench; barbell descends to chest and presses up.
    const rep = Math.sin(Math.PI * phase);
    p._pitch = -1.35;
    p.hipL = [1.30, 0, 0.05];
    p.hipR = [1.30, 0, -0.05];
    p.kneeL = [-1.05, 0, 0];
    p.kneeR = [-1.05, 0, 0];
    p.ankleL = [0.25, 0, 0];
    p.ankleR = [0.25, 0, 0];
    p.shoulderL = [-1.45, 0, 0.35];
    p.shoulderR = [-1.45, 0, -0.35];
    // Elbows nearly straight at lockout (rep=1), flexed at chest (rep=0).
    p.elbowL = [-(0.25 + 1.15 * (1 - rep)), 0, 0];
    p.elbowR = [-(0.25 + 1.15 * (1 - rep)), 0, 0];
    p._bar = rep;
  } else if (name === 'squat') {
    // Hip + knee flexion to ~90 deg, torso near-upright.
    const d = Math.sin(Math.PI * phase);
    p.hipL = [-1.50 * d, 0, 0.04];
    p.hipR = [-1.50 * d, 0, -0.04];
    p.kneeL = [1.55 * d, 0, 0];
    p.kneeR = [1.55 * d, 0, 0];
    p.ankleL = [-0.35 * d, 0, 0];
    p.ankleR = [-0.35 * d, 0, 0];
    p.spine = [0.22 * d, 0, 0];
    p.shoulderL = [-0.85 * d, 0, 0.15];
    p.shoulderR = [-0.85 * d, 0, -0.15];
    p.elbowL = [-0.30 * d, 0, 0];
    p.elbowR = [-0.30 * d, 0, 0];
    p._bodyY = -0.38 * d;
  } else if (name === 'jump') {
    // Crouch (0-0.4), extend + arms up (0.4-0.65), land soft (0.65-1).
    if (phase < 0.4) {
      const c = Math.sin((Math.PI / 2) * (phase / 0.4));
      p.hipL = [-0.90 * c, 0, 0];
      p.hipR = [-0.90 * c, 0, 0];
      p.kneeL = [1.10 * c, 0, 0];
      p.kneeR = [1.10 * c, 0, 0];
      p.spine = [0.18 * c, 0, 0];
      p._bodyY = -0.26 * c;
    } else if (phase < 0.65) {
      const e = Math.sin(Math.PI * ((phase - 0.4) / 0.25));
      p.shoulderL = [-2.60 * e, 0, 0.25];
      p.shoulderR = [-2.60 * e, 0, -0.25];
      p.hipL = [-0.15 * e, 0, 0];
      p.hipR = [-0.15 * e, 0, 0];
      p.kneeL = [0.10 * e, 0, 0];
      p.kneeR = [0.10 * e, 0, 0];
      p._bodyY = 0.28 * e;
    } else {
      const l = 1 - (phase - 0.65) / 0.35;
      p.hipL = [-0.55 * l, 0, 0];
      p.hipR = [-0.55 * l, 0, 0];
      p.kneeL = [0.70 * l, 0, 0];
      p.kneeR = [0.70 * l, 0, 0];
      p._bodyY = -0.14 * l;
    }
  }
  return p;
}

export function buildCharacter(THREE) {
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
  // Displayed (smoothed) pose; lerped toward the target pose every frame.
  const displayed = basePose();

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
    barbell.visible = name === 'bench';
  }

  function setPhase(p) {
    phase = ((p % 1) + 1) % 1;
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
    phase = (phase + dt / dur) % 1;
    const target = clipPose(clip, phase);
    // Smooth toward the target pose (~0.15 s blend, no snapping).
    const k = 1 - Math.exp(-dt / 0.12);
    for (const j of JOINT_NAMES) {
      const d = displayed[j];
      const t = target[j];
      d[0] += (t[0] - d[0]) * k;
      d[1] += (t[1] - d[1]) * k;
      d[2] += (t[2] - d[2]) * k;
    }
    displayed._bodyY += (target._bodyY - displayed._bodyY) * k;
    displayed._pitch += (target._pitch - displayed._pitch) * k;
    displayed._bar += (target._bar - displayed._bar) * k;
    applyPose(displayed);
  }

  return { group, joints, setLevel, setClip, setPhase, update };
}
