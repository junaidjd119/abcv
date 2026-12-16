/* Chest-pose engine (shared by the browser demo module
   and the Node verification harness — the build script inlines this file
   into the shipped HTML, so it must stay free of DOM/window references).
   Pure three.js: builds the rig from the model's own skeleton, then drives
   two chest exercises with procedural joint animation.

   Pose technique (same as the earlier 5-exercise demos): every frame we set
   each bone's LOCAL quaternion from a desired WORLD-space rotation delta,
   top-down through the hierarchy. That makes the pose independent of the
   rig's local axis convention. Arms use direction-based deltas (the
   quaternion rotating the rest segment direction onto a target direction),
   because axis rotations alone cannot bring the arms from T-pose to
   pointing straight forward — the lateral component never changes under
   rotation about the lateral axis.

   Bench press legs use 2-bone IK to a foot target computed from the
   desired DISPLAY-space foot position (feet flat on the floor, tucked
   under the hips — his legs are short: thigh 0.361 + shin 0.268 m — so
   the feet only just reach the floor past the bench end).

   Units: the skeleton is authored in centimetres (bone-local positions in
   cm, armature root carries a 0.01 scale), so bone-local offsets are in
   cm and world/armature-space positions in metres. buildRig measures
   everything; nothing is assumed. */
import * as THREE from './vendor/three.module.min.js';

export const normName = (n) => n.replace(/[^A-Za-z0-9]/g, '');

/* Bench design constants (display/world metres). The bench top is LOW
   (0.30 m) on purpose: his hips sit ~0.62 m up once the 0.32 m of torso
   behind the spine line rests on the pad, and his short legs (0.629 m)
   only just reach the floor — a standard 0.45 m bench would leave his
   feet dangling. Feet tuck under the hips at world z -0.60. */
export const BENCH = {
  topY: 0.30,
  centerZ: -1.20,
  length: 1.30,
  width: 0.38,
  posY: 0.52, // modelRoot.position.y for the bench exercise (back/butt on pad; lowered 2026-12-11 recheck — at 0.554 the hips bridged visibly above the pad)
  // Foot target: the FOOT JOINT sits 0.076 m above the boot sole
  // (bind bbox min y -0.006 vs ankle 0.070), so the joint target is
  // 0.07 m — the sole then lands at ~0.00 on the mat (overnight
  // 2026-12-11 batch 1: at 0.10 the sole floated 3 cm above the mat).
  footWorld: { x: 0.15, y: 0.07, z: -0.60 },
};

export function buildRig(model, skinned) {
  const bones = new Map();
  for (const b of skinned.skeleton.bones) bones.set(normName(b.name), b);

  const need = ['mixamorigHips', 'mixamorigSpine', 'mixamorigSpine1', 'mixamorigSpine2',
    'mixamorigNeck', 'mixamorigHead',
    'mixamorigLeftArm', 'mixamorigRightArm',
    'mixamorigLeftForeArm', 'mixamorigRightForeArm',
    'mixamorigLeftUpLeg', 'mixamorigRightUpLeg',
    'mixamorigLeftLeg', 'mixamorigRightLeg',
    'mixamorigLeftFoot', 'mixamorigRightFoot',
    'mixamorigLeftHand', 'mixamorigRightHand',
    'mixamorigLeftToeBase', 'mixamorigRightToeBase'];
  for (const n of need) {
    if (!bones.has(n)) throw new Error('Missing bone: ' + n);
  }

  // Rest pose with the wrapper transform at identity, so all measurements
  // below are in the model's own (armature) units.
  model.updateMatrixWorld(true);
  const restLocalQ = new Map();
  const restWorldQ = new Map();
  const jointPos = new Map();
  const tmpQ = new THREE.Quaternion();
  const tmpV = new THREE.Vector3();
  for (const b of skinned.skeleton.bones) {
    restLocalQ.set(normName(b.name), b.quaternion.clone());
    b.getWorldQuaternion(tmpQ);
    restWorldQ.set(normName(b.name), tmpQ.clone());
    b.getWorldPosition(tmpV);
    jointPos.set(normName(b.name), tmpV.clone());
  }
  const hips = bones.get('mixamorigHips');
  const hipsParentQuat = new THREE.Quaternion();
  hips.parent.getWorldQuaternion(hipsParentQuat);
  const hipRestLocal = hips.position.clone();
  // The hips' world-space shift must be converted into the hips' LOCAL
  // space with the FULL linear inverse (rotation AND scale) of the
  // parent's world matrix: this skeleton is authored in cm with a 0.01
  // root scale, so a quaternion-only conversion would apply the shift
  // 100x too small (the trap the v2 demo hit).
  const hipsParentLinearInv = new THREE.Matrix3().setFromMatrix4(
    new THREE.Matrix4().copy(hips.parent.matrixWorld).invert());

  // Facing: toes point forward — average (toe base - ankle) over both feet.
  const fwd = new THREE.Vector3();
  const midToe = jointPos.get('mixamorigLeftToeBase').clone()
    .add(jointPos.get('mixamorigRightToeBase')).multiplyScalar(0.5);
  const midFoot = jointPos.get('mixamorigLeftFoot').clone()
    .add(jointPos.get('mixamorigRightFoot')).multiplyScalar(0.5);
  fwd.copy(midToe).sub(midFoot);
  fwd.y = 0;
  if (fwd.lengthSq() < 0.0004) fwd.set(0, 0, 1);
  fwd.normalize();
  const lateral = new THREE.Vector3(0, 1, 0).cross(fwd).normalize();
  const up = new THREE.Vector3(0, 1, 0);

  const dist = (a, b) => jointPos.get(a).distanceTo(jointPos.get(b));
  const L1 = (dist('mixamorigLeftUpLeg', 'mixamorigLeftLeg')
    + dist('mixamorigRightUpLeg', 'mixamorigRightLeg')) / 2;
  const L2 = (dist('mixamorigLeftLeg', 'mixamorigLeftFoot')
    + dist('mixamorigRightLeg', 'mixamorigRightFoot')) / 2;
  const ankleY = (jointPos.get('mixamorigLeftFoot').y
    + jointPos.get('mixamorigRightFoot').y) / 2;
  const hipRest = jointPos.get('mixamorigHips');
  const restForeArmLen = (dist('mixamorigLeftForeArm', 'mixamorigLeftHand')
    + dist('mixamorigRightForeArm', 'mixamorigRightHand')) / 2;
  const restUpperArmLen = (dist('mixamorigLeftArm', 'mixamorigLeftForeArm')
    + dist('mixamorigRightArm', 'mixamorigRightForeArm')) / 2;

  // Rest segment directions (world space): child joint minus joint.
  const restDir = new Map();
  const dirPairs = [
    ['mixamorigLeftArm', 'mixamorigLeftForeArm'],
    ['mixamorigRightArm', 'mixamorigRightForeArm'],
    ['mixamorigLeftForeArm', 'mixamorigLeftHand'],
    ['mixamorigRightForeArm', 'mixamorigRightHand'],
    ['mixamorigLeftUpLeg', 'mixamorigLeftLeg'],
    ['mixamorigRightUpLeg', 'mixamorigRightLeg'],
    ['mixamorigLeftLeg', 'mixamorigLeftFoot'],
    ['mixamorigRightLeg', 'mixamorigRightFoot'],
  ];
  for (const [from, to] of dirPairs) {
    restDir.set(from, jointPos.get(to).clone().sub(jointPos.get(from)).normalize());
  }

  // Torso half-depth (back surface behind the spine line), measured from
  // the skinned mesh at rest: used to seat the back on the bench pad.
  skinned.computeBoundingBox();
  const bb = new THREE.Box3().copy(skinned.boundingBox).applyMatrix4(skinned.matrixWorld);
  const bindHeight = bb.max.y - bb.min.y;
  const torsoBack = jointPos.get('mixamorigSpine2').z - bb.min.z; // spine line to back surface
  const torsoFront = bb.max.z - jointPos.get('mixamorigSpine2').z; // spine line to belly front

  // BFS order, parents before children, starting at the skeleton root.
  const ordered = [];
  const queue = [hips];
  const seen = new Set([hips]);
  while (queue.length) {
    const b = queue.shift();
    ordered.push(b);
    for (const ch of b.children) {
      if (bones.has(normName(ch.name)) && !seen.has(ch)) { seen.add(ch); queue.push(ch); }
    }
  }

  // Grip: hand-local handle axis per hand (same geometry as the demo
  // module's gripFor: the handle is perpendicular to the finger
  // direction, in the palm plane) + the palm normal, for the curled-
  // finger grip. The fingers in the GLB rest open and splayed, so the
  // pose functions curl them around the handle (see curlGrip).
  const grip = {};
  for (const side of ['Left', 'Right']) {
    const handQ = restWorldQ.get('mixamorig' + side + 'Hand');
    const inv = handQ.clone().invert();
    const dirLocal = (name) => {
      const p = jointPos.get(name);
      if (!p) return null;
      const d = p.clone()
        .sub(jointPos.get('mixamorig' + side + 'Hand')).normalize();
      return d.applyQuaternion(inv);
    };
    // Some rigs export only thumb+index fingers (e.g. Hunyuan/Mixamo
    // 41-joint export: no Middle/Ring/Pinky) — fall back to whichever
    // fingertip exists instead of crashing setup on undefined.clone().
    const firstDir = (fingers) => {
      for (const f of fingers) {
        const d = dirLocal('mixamorig' + side + 'Hand' + f + '4')
          || dirLocal('mixamorig' + side + 'Hand' + f + '1');
        if (d) return d;
      }
      return new THREE.Vector3(0, 1, 0);
    };
    const fingerDir = firstDir(['Middle', 'Index', 'Ring', 'Pinky']);
    const thumbDir = firstDir(['Thumb', 'Index']);
    const palmN = new THREE.Vector3().crossVectors(fingerDir, thumbDir);
    if (palmN.lengthSq() < 1e-8) palmN.set(0, 0, 1); else palmN.normalize();
    const handle = new THREE.Vector3().crossVectors(palmN, fingerDir);
    if (handle.lengthSq() < 1e-8) handle.set(1, 0, 0); else handle.normalize();
    grip[side] = { handleLocal: handle, palmN, fingerDir };
  }

  // Display scale: show him 1.75 m tall (bind height is ~1.86 m).
  const displayScale = 1.75 / bindHeight;

  return {
    bones, restLocalQ, restWorldQ, ordered, jointPos, restDir,
    hips, hipsParentQuat, hipsParentLinearInv,
    hipRestLocal, hipRest, L1, L2, ankleY, fwd, lateral, up,
    restForeArmLen, restUpperArmLen, bindHeight, displayScale,
    torsoBack, torsoFront, grip,
  };
}

// World-space rotation deltas about the character's own axes.
export function rotLat(rig, rad) {
  return new THREE.Quaternion().setFromAxisAngle(rig.lateral, rad);
}
export function rotFwd(rig, rad) {
  return new THREE.Quaternion().setFromAxisAngle(rig.fwd, rad);
}
export function rotUp(rig, rad) {
  return new THREE.Quaternion().setFromAxisAngle(rig.up, rad);
}

// World delta rotating a bone's rest segment direction onto targetDir.
export function dirDelta(rig, boneName, targetDir) {
  const rest = rig.restDir.get(boneName);
  if (!rest) throw new Error('No rest direction for bone: ' + boneName);
  return new THREE.Quaternion().setFromUnitVectors(rest, targetDir.clone().normalize());
}

// Apply a pose: deltas map (bone -> world rotation delta), hipsShift in
// armature space (null = no shift, hips stay at rest).
// Returns the posed world-quaternion map (bone -> world quat), so callers
// can run a post-pass such as curlGrip.
export function applyPose(rig, deltas, hipsShift) {
  rig.hips.position.copy(rig.hipRestLocal);
  if (hipsShift) rig.hips.position.add(hipsShift.clone().applyMatrix3(rig.hipsParentLinearInv));

  const posed = new Map();
  posed.set(rig.hips.parent, rig.hipsParentQuat);
  for (const bone of rig.ordered) {
    const parentW = posed.get(bone.parent);
    const delta = deltas.get(normName(bone.name));
    let target;
    if (delta) {
      target = delta.clone().multiply(rig.restWorldQ.get(normName(bone.name)));
    } else {
      target = parentW.clone().multiply(rig.restLocalQ.get(normName(bone.name)));
    }
    bone.quaternion.copy(parentW.clone().invert().multiply(target));
    posed.set(bone, target);
  }
  return posed;
}

// Curl the fingers around the dumbbell handle. The GLB's fingers rest
// open and splayed, so without this the dumbbell floats beside an open
// hand (v1 bug — the user saw it on his phone). Each finger joint
// rotates about the handle axis (world space, from the hand's posed
// world quaternion), so the fingers wrap the handle like a fist; the
// thumb closes over the front of the fingers with smaller angles.
// Sign: the fingertips must sweep toward the PALM. The palm normal from
// cross(fingerDir, thumbDir) flips between hands — the thumbs are
// mirrored, so for the Right hand it points at the BACK of the hand
// (its z-component is -0.85 while the thumb base sits at +z, same as the
// Left). So the curl sign is mirrored too: Left -1, Right +1 (times the
// caller's gripSign, so flipping gripSign flips both hands for testing).
// Verified numerically: the correct sign puts the middle fingertip
// 0.08 m from the handle centre (wrapped around it); the wrong sign
// puts it 0.11 m away, on the back-of-hand side.
const FINGER_NAMES = ['Index', 'Middle', 'Ring', 'Pinky'];
const CURL_DEG = [58, 72, 60, 32];   // finger joints 1..4 (proximal..tip; tightened overnight 2026-12-11 batch 1 — fingertips sat off the handle)
const THUMB_DEG = [36, 44, 34, 22];  // thumb joints 1..4
export function curlGrip(rig, posed, gripSign = -1) {
  for (const side of ['Left', 'Right']) {
    const handName = 'mixamorig' + side + 'Hand';
    const handBone = rig.bones.get(handName);
    const handW = posed.get(handBone);
    if (!handW) continue;
    const sign = gripSign * (side === 'Left' ? 1 : -1);
    const axisW = rig.grip[side].handleLocal.clone().applyQuaternion(handW).normalize();
    const curlChain = (names, degs) => {
      for (let i = 0; i < names.length; i++) {
        const bone = rig.bones.get(names[i]);
        if (!bone) continue;
        const parentW = posed.get(bone.parent);
        if (!parentW) continue;
        // The bone's CURRENT world quat is parentW x its rest local quat:
        // the parent may already have curled, so the stale posed.get(bone)
        // (set by applyPose before any curl) is WRONG here — using it made
        // the joint angles fail to accumulate (each segment read ~50-70 deg
        // instead of 50/115/170). Recompute from the updated parent.
        const oldW = parentW.clone()
          .multiply(rig.restLocalQ.get(normName(bone.name)));
        const rot = new THREE.Quaternion().setFromAxisAngle(
          axisW, sign * THREE.MathUtils.degToRad(degs[i]));
        const newW = rot.clone().multiply(oldW);
        bone.quaternion.copy(parentW.clone().invert().multiply(newW));
        posed.set(bone, newW);
      }
    };
    for (const f of FINGER_NAMES) {
      curlChain([1, 2, 3, 4].map((n) => 'mixamorig' + side + 'Hand' + f + n), CURL_DEG);
    }
    curlChain([1, 2, 3, 4].map((n) => 'mixamorig' + side + 'HandThumb' + n), THUMB_DEG);
  }
}

// Feet: identity delta — the foot's world orientation stays at its rest
// pose, so the feet stay flat on the mat.
export function flatFeet(rig, deltas) {
  deltas.set('mixamorigLeftFoot', new THREE.Quaternion());
  deltas.set('mixamorigRightFoot', new THREE.Quaternion());
}

// 2-bone IK for one leg: world deltas taking the thigh/shin from rest
// onto the directions that put the foot at target D (armature space).
// The knee bends toward +fwd (knees point up when he lies on the bench).
export function legIK(rig, side, D) {
  const U = rig.jointPos.get('mixamorig' + side + 'UpLeg');
  const K0 = rig.jointPos.get('mixamorig' + side + 'Leg');
  const F0 = rig.jointPos.get('mixamorig' + side + 'Foot');
  const L1 = U.distanceTo(K0);
  const L2 = K0.distanceTo(F0);
  const v = D.clone().sub(U);
  let d = v.length();
  d = Math.min(d, L1 + L2 - 0.001);
  const dir = v.clone().normalize();
  const cosA = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const a = Math.acos(cosA);
  // Knee offset direction: component of +fwd perpendicular to the U->D line.
  const fwdPerp = rig.fwd.clone().sub(dir.clone().multiplyScalar(dir.dot(rig.fwd)));
  if (fwdPerp.lengthSq() < 1e-6) fwdPerp.copy(rig.up);
  fwdPerp.normalize();
  const kneeDir = dir.clone().multiplyScalar(Math.cos(a))
    .add(fwdPerp.clone().multiplyScalar(Math.sin(a)));
  const K = U.clone().add(kneeDir.multiplyScalar(L1));
  const thighDir = K.clone().sub(U).normalize();
  const shinDir = D.clone().sub(K).normalize();
  const restThighDir = K0.clone().sub(U).normalize();
  const restShinDir = F0.clone().sub(K0).normalize();
  return {
    qThigh: new THREE.Quaternion().setFromUnitVectors(restThighDir, thighDir),
    qShin: new THREE.Quaternion().setFromUnitVectors(restShinDir, shinDir),
    knee: K,
  };
}

// Hips shift putting both feet exactly at their targets (armature space),
// given the thigh/shin world deltas. The foot joint itself is the target,
// so the foot delta does not move it.
export function hipsShiftToFeet(rig, qTL, qSL, qTR, qSR, DL, DR) {
  const shiftFor = (side, qT, qS, D) => {
    const U = rig.jointPos.get('mixamorig' + side + 'UpLeg');
    const K = rig.jointPos.get('mixamorig' + side + 'Leg');
    const F = rig.jointPos.get('mixamorig' + side + 'Foot');
    const foot = U.clone()
      .add(K.clone().sub(U).applyQuaternion(qT))
      .add(F.clone().sub(K).applyQuaternion(qS));
    return D.clone().sub(foot);
  };
  return shiftFor('Left', qTL, qSL, DL)
    .add(shiftFor('Right', qTR, qSR, DR)).multiplyScalar(0.5);
}

// Standard solver: hips shift keeping the feet at their REST positions.
export function solveHips(rig, qThighL, qShinL, qThighR, qShinR, qFootL, qFootR) {
  const ident = new THREE.Quaternion();
  const shiftFor = (side, qT, qS, qF) => {
    const U = rig.jointPos.get('mixamorig' + side + 'UpLeg');
    const K = rig.jointPos.get('mixamorig' + side + 'Leg');
    const F = rig.jointPos.get('mixamorig' + side + 'Foot');
    const T = rig.jointPos.get('mixamorig' + side + 'Foot');
    return T.clone().sub(U)
      .sub(K.clone().sub(U).applyQuaternion(qT))
      .sub(F.clone().sub(K).applyQuaternion(qS))
      .sub(T.clone().sub(F).applyQuaternion(qF || ident));
  };
  return shiftFor('Left', qThighL, qShinL, qFootL)
    .add(shiftFor('Right', qThighR, qShinR, qFootR)).multiplyScalar(0.5);
}

// Foot target for the bench press, in armature space, from the desired
// display-space foot position and the bench root transform
// (world = pos + R * (scale * local), R = lie-down about the lateral axis).
export function benchFootTarget(rig) {
  const s = rig.displayScale;
  const w = BENCH.footWorld;
  return new THREE.Vector3(
    w.x / s, // x is lateral: same side sign in both frames
    -w.z / s,
    (w.y - BENCH.posY) / s,
  );
}

/* ------------------------------------------------------------------ */
/* Exercises — depth 0..1                                              */
/* ------------------------------------------------------------------ */

function slerpQ(a, b, t) {
  return new THREE.Quaternion().slerpQuaternions(a, b, t);
}

export function poseBenchPress(rig, depth, gripSign = -1) {
  // Arms: bottom = elbows out to the sides, forearms vertical (dumbbells
  // at chest level); top = arms straight up from the chest. Forearm
  // direction stays +Z (world up when lying) through the whole rep — the
  // elbow opens from ~70 deg bent to straight.
  const armTop = new THREE.Vector3(0, 0, 1);
  const armBottomL = new THREE.Vector3(0.922, -0.126, -0.367);
  const armBottomR = new THREE.Vector3(-0.922, -0.126, -0.367);
  const foreDir = new THREE.Vector3(0, 0, 1);
  const deltas = new Map();
  deltas.set('mixamorigLeftArm', slerpQ(
    dirDelta(rig, 'mixamorigLeftArm', armBottomL),
    dirDelta(rig, 'mixamorigLeftArm', armTop), depth));
  deltas.set('mixamorigRightArm', slerpQ(
    dirDelta(rig, 'mixamorigRightArm', armBottomR),
    dirDelta(rig, 'mixamorigRightArm', armTop), depth));
  deltas.set('mixamorigLeftForeArm', dirDelta(rig, 'mixamorigLeftForeArm', foreDir));
  deltas.set('mixamorigRightForeArm', dirDelta(rig, 'mixamorigRightForeArm', foreDir));
  // Spine: tiny arch that grows with the press; head stays on the bench.
  deltas.set('mixamorigSpine', rotLat(rig, -0.03 * depth));
  deltas.set('mixamorigSpine1', rotLat(rig, -0.02 * depth));

  // Legs: IK to the floor targets, feet flat on the floor. The foot's
  // world delta rotates the sole onto the floor: rest sole faces -Y
  // (armature), flat on the world floor means sole faces local -Z.
  const DL = benchFootTarget(rig);
  const DR = DL.clone(); DR.x = -DL.x;
  const ikL = legIK(rig, 'Left', DL);
  const ikR = legIK(rig, 'Right', DR);
  deltas.set('mixamorigLeftUpLeg', ikL.qThigh);
  deltas.set('mixamorigRightUpLeg', ikR.qThigh);
  deltas.set('mixamorigLeftLeg', ikL.qShin);
  deltas.set('mixamorigRightLeg', ikR.qShin);
  deltas.set('mixamorigLeftFoot', rotLat(rig, Math.PI / 2));
  deltas.set('mixamorigRightFoot', rotLat(rig, Math.PI / 2));

  const posed = applyPose(rig, deltas,
    hipsShiftToFeet(rig, ikL.qThigh, ikL.qShin, ikR.qThigh, ikR.qShin, DL, DR));
  curlGrip(rig, posed, gripSign);
}

export function poseFly(rig, depth, gripSign = -1) {
  // Standing dumbbell chest fly: open = arms wide at shoulder height
  // (deep pass: hand height lowered from chin/face level to chest),
  // slightly forward; closed = arms squeezed in front of the chest,
  // hands ~0.52 m apart (overnight 2026-12-11 batch 1: at ~0.27 m
  // apart the dumbbell plates crossed/collided in front of the chest).
  // Elbow stays slightly bent throughout.
  const armOpenL = new THREE.Vector3(0.92, 0.02, 0.35);
  const armOpenR = new THREE.Vector3(-0.92, 0.02, 0.35);
  const armClosedL = new THREE.Vector3(-0.18, -0.02, 0.98);
  const armClosedR = new THREE.Vector3(0.18, -0.02, 0.98);
  const foreOpenL = new THREE.Vector3(0.72, 0.10, 0.62);
  const foreOpenR = new THREE.Vector3(-0.72, 0.10, 0.62);
  const foreClosedL = new THREE.Vector3(-0.10, 0.02, 0.99);
  const foreClosedR = new THREE.Vector3(0.10, 0.02, 0.99);
  const deltas = new Map();
  deltas.set('mixamorigLeftArm', slerpQ(
    dirDelta(rig, 'mixamorigLeftArm', armOpenL),
    dirDelta(rig, 'mixamorigLeftArm', armClosedL), depth));
  deltas.set('mixamorigRightArm', slerpQ(
    dirDelta(rig, 'mixamorigRightArm', armOpenR),
    dirDelta(rig, 'mixamorigRightArm', armClosedR), depth));
  deltas.set('mixamorigLeftForeArm', slerpQ(
    dirDelta(rig, 'mixamorigLeftForeArm', foreOpenL),
    dirDelta(rig, 'mixamorigLeftForeArm', foreClosedL), depth));
  deltas.set('mixamorigRightForeArm', slerpQ(
    dirDelta(rig, 'mixamorigRightForeArm', foreOpenR),
    dirDelta(rig, 'mixamorigRightForeArm', foreClosedR), depth));
  // Legs: soft knees, feet planted.
  const knee = 0.14; // slight bend, same through the rep
  const qT = rotLat(rig, -knee);
  const qS = rotLat(rig, 0.06);
  deltas.set('mixamorigLeftUpLeg', qT);
  deltas.set('mixamorigRightUpLeg', qT);
  deltas.set('mixamorigLeftLeg', qS);
  deltas.set('mixamorigRightLeg', qS);
  flatFeet(rig, deltas);
  const posed = applyPose(rig, deltas, solveHips(rig, qT, qS, qT, qS));
  curlGrip(rig, posed, gripSign);
}
