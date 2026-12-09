// athlete2d.js — GymTranning Gym Empire Arcade (AAA redesign, worker C)
// Shared Canvas 2D layered athlete: every 2D game (Bodybuilding, Workout
// Challenge, Fitness Adventure) draws the same figure through this module,
// with a different palette per game. No imports, no DOM, no console output.
// Pure canvas drawing, so it runs headlessly under a stub ctx too.
//
// API (exact, DESIGN.md §3):
//   import { drawAthlete } from './athlete2d.js?v=14';
//   drawAthlete(ctx, { x, y, s, pose, phase, palette, facing, flex, breathe })
//     x, y     ground centre (feet) in canvas px
//     s        scale, px per body unit; the figure is ~1.9 units tall,
//              so s ≈ 47 draws a ~90 px athlete
//     pose     'idle'|'run'|'jump'|'land'|'curl'|'squat'|'bench'|'press'|
//              'victory'|'fail'|'slide'|'climb'|'jack'|'knees'|'punch'|
//              'march'|'star' (unknown -> 'idle')
//     phase    0..1 cycle phase (run/jump/curl/squat/bench/press/climb)
//     palette  {skin, skinDark, hair, shirt, shorts, shoes, band} object,
//              or an ATHLETE_PALETTES id string
//     facing   1 | -1 (default 1)
//     flex     0..1 muscle flex amount (BB per-muscle rep; widens the
//              torso/arms and adds pec definition)
//     breathe  0..1 idle breathing phase
// Draw order: shadow ellipse, legs (2-segment capsules + shoes), torso
// (filled polygon shirt + shorts), arms (2-segment capsules + hands),
// head (skin + hair cap + simple face), band (headband).
// Limbs are stroked capsules (round caps, lineWidth ~0.16*s) with joint
// circles — NEVER stick figures. Poses are parametric (joint angles from
// phase), not sprite frames.
//
// Geometry note: angles are measured from straight-down (0 = limb hanging
// vertically, positive = swung forward toward `facing`). Knee flexion
// swings the shin backward (shin angle = thigh angle - kneeFlex); elbow
// flexion swings the forearm forward/up (forearm angle = upper-arm angle
// + elbowFlex). The torso leans by `lean` (spine angle from vertical).

const TAU = Math.PI * 2;

// Body proportions, in body units (hip height 0.95 at rest).
const THIGH = 0.42;
const SHIN = 0.40;
const UPPER_ARM = 0.30;
const FOREARM = 0.28;
const TORSO = 0.55;
const HEAD_R = 0.115;
const NECK = 0.08;

export const ATHLETE_POSES = [
  'idle', 'run', 'jump', 'land', 'curl', 'squat', 'bench', 'press',
  'victory', 'fail', 'slide', 'climb',
  'jack', 'knees', 'punch', 'march', 'star',
];

// Named palettes. gym-lime / bb-gold / wc-cyan are the per-game defaults;
// fa-runner is the default FA runner; fa-rookie/fa-blaze/fa-summit/fa-iron
// are the 4 FA runner palettes (shirt/shorts/skin/band/shoes copied exactly
// from the FA CHARACTERS table in fitness-adventure.js; hair/skinDark are
// filled from the shared skin-tone set).
export const ATHLETE_PALETTES = {
  'gym-lime': { skin: '#f1c27d', skinDark: '#c98d5f', hair: '#1c1410', shirt: '#b7f34a', shorts: '#232c3d', shoes: '#111827', band: '#b7f34a' },
  'bb-gold': { skin: '#e0ac69', skinDark: '#c98d5f', hair: '#1c1410', shirt: '#fbbf24', shorts: '#0b1226', shoes: '#111827', band: '#fbbf24' },
  'wc-cyan': { skin: '#f1c27d', skinDark: '#c98d5f', hair: '#1c1410', shirt: '#22d3ee', shorts: '#0b1226', shoes: '#111827', band: '#22d3ee' },
  'fa-runner': { skin: '#f1c27d', skinDark: '#c98d5f', hair: '#1c1410', shirt: '#14b8a6', shorts: '#1e3a5f', shoes: '#f8fafc', band: '#14b8a6' },
  'fa-rookie': { skin: '#f1c27d', skinDark: '#c98d5f', hair: '#1c1410', shirt: '#14b8a6', shorts: '#1e3a5f', shoes: '#f8fafc', band: '#14b8a6' },
  'fa-blaze': { skin: '#e8b07d', skinDark: '#c98d64', hair: '#1c1410', shirt: '#f43f5e', shorts: '#111827', shoes: '#fde68a', band: '#fbbf24' },
  'fa-summit': { skin: '#c98d64', skinDark: '#8d5524', hair: '#1c1410', shirt: '#8b5cf6', shorts: '#1e293b', shoes: '#ede9fe', band: '#a78bfa' },
  'fa-iron': { skin: '#8d5a3b', skinDark: '#5f3a22', hair: '#1c1410', shirt: '#f59e0b', shorts: '#78350f', shoes: '#fef3c7', band: '#fbbf24' },
};

export const DEFAULT_ATHLETE_PALETTE = ATHLETE_PALETTES['gym-lime'];

function resolvePalette(palette) {
  if (typeof palette === 'string' && ATHLETE_PALETTES[palette]) return ATHLETE_PALETTES[palette];
  if (palette && typeof palette === 'object') {
    const d = DEFAULT_ATHLETE_PALETTE;
    return {
      skin: palette.skin || d.skin, skinDark: palette.skinDark || d.skinDark,
      hair: palette.hair || d.hair, shirt: palette.shirt || d.shirt,
      shorts: palette.shorts || d.shorts, shoes: palette.shoes || d.shoes,
      band: palette.band || d.band,
    };
  }
  return DEFAULT_ATHLETE_PALETTE;
}

function clamp01(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

// Parametric pose table: returns joint angles for one pose at one phase.
// lean = spine angle from vertical (positive = leaning forward).
// hipY = hip height in body units. hipL/hipR = thigh angles from
// straight-down (+ = forward). kneeL/kneeR = knee flexion. shL/shR =
// upper-arm angles from straight-down (+ = forward). elL/elR = elbow
// flexion (forearm swings forward/up). headTilt bows the head (fail).
function poseAngles(pose, phase, breathe) {
  const p = ((phase % 1) + 1) % 1;
  const b = breathe;
  const a = {
    lean: 0, hipY: 0.95, hipL: 0, hipR: 0, kneeL: 0.05, kneeR: 0.05,
    shL: 0, shR: 0, elL: 0.12, elR: 0.12, headTilt: 0,
  };
  if (pose === 'run') {
    const sw = Math.sin(p * TAU);
    a.hipL = -0.75 * sw; a.hipR = 0.75 * sw;
    a.kneeL = 1.10 * Math.max(0, -sw); a.kneeR = 1.10 * Math.max(0, sw);
    a.shL = 0.85 * sw; a.shR = -0.85 * sw;
    a.elL = 1.0; a.elR = 1.0;
    a.lean = 0.15; a.hipY = 0.95 + 0.05 * Math.abs(Math.cos(p * TAU));
  } else if (pose === 'jump') {
    if (p < 0.4) {
      const c = Math.sin((Math.PI / 2) * (p / 0.4));
      a.hipL = -0.90 * c; a.hipR = -0.90 * c;
      a.kneeL = 1.10 * c; a.kneeR = 1.10 * c;
      a.lean = 0.18 * c; a.hipY = 0.95 - 0.26 * c;
      a.shL = 0.20 * c; a.shR = 0.20 * c; a.elL = 0.30; a.elR = 0.30;
    } else if (p < 0.65) {
      const e = Math.sin(Math.PI * ((p - 0.4) / 0.25));
      a.shL = -2.60 * e; a.shR = -2.60 * e;
      a.hipL = -0.15 * e; a.hipR = -0.15 * e;
      a.kneeL = 0.10 * e; a.kneeR = 0.10 * e;
      a.hipY = 0.95 + 0.28 * e;
    } else {
      const l = 1 - (p - 0.65) / 0.35;
      a.hipL = -0.55 * l; a.hipR = -0.55 * l;
      a.kneeL = 0.70 * l; a.kneeR = 0.70 * l;
      a.hipY = 0.95 - 0.14 * l;
      a.shL = 0.10 * l; a.shR = 0.10 * l;
    }
  } else if (pose === 'land') {
    const t = 1 - p;
    a.hipL = -0.55 * t; a.hipR = -0.55 * t;
    a.kneeL = 0.70 * t; a.kneeR = 0.70 * t;
    a.hipY = 0.95 - 0.14 * t; a.lean = 0.15 * t;
    a.shL = 0.30 * t; a.shR = 0.30 * t;
  } else if (pose === 'curl') {
    const rep = Math.sin(Math.PI * p);
    a.elL = 2.27 * rep; a.elR = 2.27 * rep; // 130 deg
    a.shL = -0.30 - 0.25 * rep; a.shR = -0.30 - 0.25 * rep;
    a.lean = 0.04 * rep; a.hipY = 0.95 + 0.01 * rep;
  } else if (pose === 'squat') {
    // Deep-crouch hold: the depth NEVER drops to standing (v13 used a
    // pure sine, so half the cycle the figure stood upright with its
    // arms forward and read as a jumping jack in a still frame). The
    // squat is always at least 65% deep: hips low, thighs near
    // horizontal, arms reaching forward for balance — a silhouette no
    // other move has.
    const d = 0.65 + 0.35 * Math.sin(Math.PI * p);
    a.hipL = 1.50 * d; a.hipR = 1.50 * d;
    a.kneeL = 1.55 * d; a.kneeR = 1.55 * d;
    a.shL = 0.85 * d; a.shR = 0.85 * d;
    a.elL = 0.30 * d; a.elR = 0.30 * d;
    a.lean = 0.22 * d; a.hipY = 0.95 - 0.38 * d;
  } else if (pose === 'bench') {
    // Push-up / bench-press position: body near-horizontal, head forward,
    // hands planted near the ground under the shoulders.
    const rep = Math.sin(Math.PI * p);
    a.lean = 1.35; a.hipY = 0.34;
    a.hipL = -1.25; a.hipR = -1.25;
    a.kneeL = 0.25; a.kneeR = 0.25;
    a.shL = 0.35; a.shR = 0.35;
    a.elL = -(0.60 + 0.80 * (1 - rep)); a.elR = -(0.60 + 0.80 * (1 - rep));
  } else if (pose === 'press') {
    const rep = Math.sin(Math.PI * p);
    a.shL = -(2.30 + 0.30 * rep); a.shR = -(2.30 + 0.30 * rep);
    a.elL = 0.25; a.elR = 0.25;
    a.lean = 0.05; a.hipY = 0.95 + 0.02 * rep;
    a.hipL = -0.08; a.hipR = -0.08; a.kneeL = 0.15; a.kneeR = 0.15;
  } else if (pose === 'victory') {
    const raise = p < 0.25 ? p / 0.25 : 1 - 0.5 * Math.max(0, (p - 0.75) / 0.25);
    const wave = 0.15 * Math.sin(p * TAU * 2) * raise;
    a.shL = -2.55 * raise + wave; a.shR = -2.55 * raise - wave;
    a.elL = 0.25 * raise; a.elR = 0.25 * raise;
    a.lean = -0.06 * raise; a.hipY = 0.95 + 0.05 * Math.abs(Math.sin(p * TAU)) * raise;
    a.hipL = -0.10 * raise; a.hipR = -0.10 * raise;
  } else if (pose === 'fail') {
    const sway = Math.sin(p * TAU);
    a.lean = 0.35; a.headTilt = 0.50;
    a.shL = 0.30; a.shR = 0.30;
    a.elL = 0.15; a.elR = 0.15;
    a.hipL = -0.12; a.hipR = -0.12;
    a.kneeL = 0.18; a.kneeR = 0.18;
    a.hipY = 0.89 + 0.008 * sway;
  } else if (pose === 'slide') {
    // Low crouch, legs forward, arms trailing: passes under high obstacles.
    a.lean = 0.50; a.hipY = 0.55;
    a.hipL = 1.20; a.hipR = 1.20;
    a.kneeL = 1.50; a.kneeR = 1.50;
    a.shL = -0.80; a.shR = -0.80;
    a.elL = 0.30; a.elR = 0.30;
  } else if (pose === 'climb') {
    // Mountain-climber plank: body near-horizontal, arms planted, legs
    // alternate driving forward (front leg swaps with phase).
    const frontLeft = Math.sin(p * TAU) >= 0;
    a.lean = 1.15; a.hipY = 0.45;
    a.shL = -0.15; a.shR = -0.15;
    a.elL = 0.10; a.elR = 0.10;
    a.hipL = frontLeft ? 0.90 : -1.20;
    a.hipR = frontLeft ? -1.20 : 0.90;
    a.kneeL = frontLeft ? -0.40 : 0.30;
    a.kneeR = frontLeft ? 0.30 : -0.40;
  } else if (pose === 'jack') {
    // Jumping jack (Move Master): arms sweep overhead and legs split
    // wide, symmetric, grounded. The spread NEVER closes to standing
    // (v13 used a pure sine, so at the cycle ends the figure stood
    // with arms down and read as idle/squat). Arms stay at least 45%
    // raised and legs at least 45% split, so the jack reads at any
    // sampled phase — upright, arms overhead, legs split.
    const s = 0.45 + 0.55 * Math.sin(Math.PI * p);
    a.shL = -2.75 * s; a.shR = -2.75 * s;
    a.elL = 0.15; a.elR = 0.15;
    a.hipL = 0.75 * s; a.hipR = -0.75 * s;
    a.kneeL = 0.15 * s; a.kneeR = 0.15 * s;
    a.hipY = 0.95 + 0.04 * s;
  } else if (pose === 'knees') {
    // High knees (Move Master): alternating thighs driven near horizontal,
    // arms pumping opposite, slight bounce. drive is +1 at phase 0.5
    // (left knee up) so the pose reads at any sampled phase.
    const drive = -Math.cos(p * TAU);
    const upL = Math.max(0, drive); const upR = Math.max(0, -drive);
    a.hipL = 1.35 * upL; a.hipR = 1.35 * upR;
    a.kneeL = 1.85 * upL + 0.10; a.kneeR = 1.85 * upR + 0.10;
    a.shL = -0.85 * drive; a.shR = 0.85 * drive;
    a.elL = 1.0; a.elR = 1.0;
    a.lean = 0.12; a.hipY = 0.95 + 0.05 * Math.abs(Math.sin(p * TAU));
  } else if (pose === 'punch') {
    // Punch (Move Master): one arm extended straight forward, the other
    // guarding the chin; feet planted in a staggered boxer's stance.
    const drive = -Math.cos(p * TAU);
    const pR = Math.max(0, drive); const pL = Math.max(0, -drive);
    a.shR = 1.45 * pR + 0.85 * pL; a.shL = 0.85 * pR + 1.45 * pL;
    a.elR = 0.05 * pR + 1.90 * pL; a.elL = 1.90 * pR + 0.05 * pL;
    a.hipL = 0.35; a.hipR = -0.35;
    a.kneeL = 0.20; a.kneeR = 0.25;
    a.lean = 0.12; a.hipY = 0.93;
  } else if (pose === 'march') {
    // March (Move Master): alternating knees lifted to ~90 deg with
    // opposite arm swings, upright torso, gentle and slow — clearly
    // lower and calmer than high knees (straighter elbows, no bounce,
    // shin hangs near-vertical instead of folding back).
    const drive = -Math.cos(p * TAU);
    const upL = Math.max(0, drive); const upR = Math.max(0, -drive);
    a.hipL = 1.30 * upL; a.hipR = 1.30 * upR;
    a.kneeL = 1.25 * upL + 0.08; a.kneeR = 1.25 * upR + 0.08;
    a.shL = -0.45 * drive; a.shR = 0.45 * drive;
    a.elL = 0.20; a.elR = 0.20;
    a.lean = 0; a.hipY = 0.95 + 0.01 * Math.abs(Math.sin(p * TAU));
  } else if (pose === 'star') {
    // Star jump (Move Master): mid-air X — arms up-out, legs wide,
    // body lifted. Distinct from 'jump' (which tucks) and 'jack'
    // (which stays grounded).
    const spread = 0.35 + 0.65 * Math.sin(Math.PI * p);
    a.shL = -2.45 * spread; a.shR = -2.05 * spread;
    a.elL = 0.10; a.elR = 0.10;
    a.hipL = 0.85 * spread; a.hipR = -0.85 * spread;
    a.kneeL = 0.25 * spread; a.kneeR = 0.25 * spread;
    a.hipY = 0.95 + 0.30 * spread;
  } else { // 'idle' + unknown poses fall back to idle
    const s = Math.sin(b * TAU);
    a.lean = 0.03 * s; a.hipY = 0.95 + 0.012 * s;
    a.shL = 0.06 * s; a.shR = -0.06 * s;
    a.hipL = -0.03; a.hipR = 0.03;
  }
  return a;
}

// Segment endpoint: from (x, y), direction angle from straight-down,
// length len. Positive angle = forward.
function segEnd(x, y, angle, len) {
  return [x + Math.sin(angle) * len, y - Math.cos(angle) * len];
}

export function drawAthlete(ctx, opts) {
  if (!ctx || !opts) return false;
  const s = Number(opts.s);
  if (!Number.isFinite(s) || s <= 0) return false;
  const x = Number(opts.x) || 0;
  const y = Number(opts.y) || 0;
  const pose = ATHLETE_POSES.indexOf(opts.pose) >= 0 ? opts.pose : 'idle';
  const phase = Number.isFinite(opts.phase) ? opts.phase : 0;
  const pal = resolvePalette(opts.palette);
  const facing = opts.facing === -1 ? -1 : 1;
  const flex = clamp01(opts.flex);
  const breathe = clamp01(opts.breathe);
  const a = poseAngles(pose, phase, breathe);

  // ---- Joint positions (body units, y up, origin at ground centre) ----
  const hip = [0, a.hipY];
  const torsoDir = [Math.sin(a.lean), Math.cos(a.lean)];
  const shoulder = [hip[0] + torsoDir[0] * TORSO, hip[1] + torsoDir[1] * TORSO];
  const head = [
    shoulder[0] + torsoDir[0] * (NECK + HEAD_R) + a.headTilt * 0.08,
    shoulder[1] + torsoDir[1] * (NECK + HEAD_R) - a.headTilt * 0.03,
  ];
  // Legs: hip joints slightly out from the centre line.
  const hipL = [hip[0] - 0.09, hip[1]];
  const hipR = [hip[0] + 0.09, hip[1]];
  const kneeL = segEnd(hipL[0], hipL[1], a.hipL, THIGH);
  const kneeR = segEnd(hipR[0], hipR[1], a.hipR, THIGH);
  const ankleL = segEnd(kneeL[0], kneeL[1], a.hipL - a.kneeL, SHIN);
  const ankleR = segEnd(kneeR[0], kneeR[1], a.hipR - a.kneeR, SHIN);
  // Arms: shoulder joints at the torso top corners.
  const shL = [shoulder[0] - 0.20, shoulder[1]];
  const shR = [shoulder[0] + 0.20, shoulder[1]];
  const elbL = segEnd(shL[0], shL[1], a.shL, UPPER_ARM);
  const elbR = segEnd(shR[0], shR[1], a.shR, UPPER_ARM);
  const handL = segEnd(elbL[0], elbL[1], a.shL + a.elL, FOREARM);
  const handR = segEnd(elbR[0], elbR[1], a.shR + a.elR, FOREARM);

  // ---- Shadow (canvas px space, before the y-up transform) ----
  const air = Math.max(0, a.hipY - 0.95);
  const shadowScale = 1 - Math.min(0.45, air * 1.2);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,' + (0.28 * (1 - Math.min(0.5, air))) + ')';
  ctx.beginPath();
  ctx.ellipse(x, y + 0.03 * s, 0.30 * s * shadowScale, 0.06 * s * shadowScale, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // ---- Body space: origin at ground centre, y up, 1 unit = s px ----
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * s, -s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  function capsule(x1, y1, x2, y2, width, colour) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  function joint(x0, y0, r, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x0, y0, r, 0, TAU);
    ctx.fill();
  }

  // ---- Legs (2-segment capsules + shoes) ----
  capsule(hipL[0], hipL[1], kneeL[0], kneeL[1], 0.16, pal.skin);
  capsule(kneeL[0], kneeL[1], ankleL[0], ankleL[1], 0.14, pal.skin);
  capsule(hipR[0], hipR[1], kneeR[0], kneeR[1], 0.16, pal.skin);
  capsule(kneeR[0], kneeR[1], ankleR[0], ankleR[1], 0.14, pal.skin);
  joint(kneeL[0], kneeL[1], 0.08, pal.skin);
  joint(kneeR[0], kneeR[1], 0.08, pal.skin);
  // Shoes: forward-pointing ellipses just below the ankles.
  ctx.fillStyle = pal.shoes;
  ctx.beginPath();
  ctx.ellipse(ankleL[0] + 0.05, ankleL[1] - 0.02, 0.10, 0.045, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(ankleR[0] + 0.05, ankleR[1] - 0.02, 0.10, 0.045, 0, 0, TAU);
  ctx.fill();

  // ---- Torso (filled shirt polygon + shorts; flex widens the chest) ----
  const w = 1 + 0.25 * flex;
  ctx.fillStyle = pal.shirt;
  ctx.beginPath();
  ctx.moveTo(-0.17, a.hipY - 0.02);
  ctx.lineTo(0.17, a.hipY - 0.02);
  ctx.lineTo(0.20 * w, shoulder[1]);
  ctx.lineTo(-0.20 * w, shoulder[1]);
  ctx.closePath();
  ctx.fill();
  // Shorts over the hips / upper thighs.
  ctx.fillStyle = pal.shorts;
  ctx.beginPath();
  ctx.moveTo(-0.18, a.hipY + 0.03);
  ctx.lineTo(0.18, a.hipY + 0.03);
  ctx.lineTo(0.16, a.hipY - 0.17);
  ctx.lineTo(-0.16, a.hipY - 0.17);
  ctx.closePath();
  ctx.fill();
  // Flex definition: pec seam + shoulder bulges, alpha scales with flex.
  if (flex > 0.05) {
    ctx.strokeStyle = pal.skinDark;
    ctx.globalAlpha = 0.35 * flex;
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    ctx.moveTo(0, shoulder[1] - 0.05);
    ctx.lineTo(0, a.hipY + 0.05);
    ctx.stroke();
    ctx.globalAlpha = 1;
    joint(shL[0], shL[1] - 0.08, 0.085 + 0.05 * flex, pal.shirt);
    joint(shR[0], shR[1] - 0.08, 0.085 + 0.05 * flex, pal.shirt);
  }

  // ---- Arms (2-segment capsules + hands) ----
  const armW = 0.15 * (1 + 0.3 * flex);
  capsule(shL[0], shL[1], elbL[0], elbL[1], armW, pal.shirt); // short sleeve
  capsule(elbL[0], elbL[1], handL[0], handL[1], 0.13, pal.skin);
  capsule(shR[0], shR[1], elbR[0], elbR[1], armW, pal.shirt);
  capsule(elbR[0], elbR[1], handR[0], handR[1], 0.13, pal.skin);
  joint(elbL[0], elbL[1], 0.07, pal.skin);
  joint(elbR[0], elbR[1], 0.07, pal.skin);
  joint(handL[0], handL[1], 0.06, pal.skin);
  joint(handR[0], handR[1], 0.06, pal.skin);
  joint(shL[0], shL[1], 0.08, pal.shirt);
  joint(shR[0], shR[1], 0.08, pal.shirt);

  // ---- Head (skin + hair cap + simple face) ----
  joint(head[0], head[1], HEAD_R, pal.skin);
  // Hair cap: upper half-disc of the head circle.
  ctx.fillStyle = pal.hair;
  ctx.beginPath();
  ctx.arc(head[0], head[1], HEAD_R, Math.PI * 0.08, Math.PI * 0.92);
  ctx.closePath();
  ctx.fill();
  // Simple face: one eye dot + a short mouth line (facing = +x here).
  joint(head[0] + 0.045, head[1] + 0.02, 0.013, pal.hair);
  ctx.strokeStyle = pal.skinDark;
  ctx.lineWidth = 0.015;
  ctx.beginPath();
  ctx.moveTo(head[0] + 0.02, head[1] - 0.045);
  ctx.lineTo(head[0] + 0.07, head[1] - 0.045);
  ctx.stroke();

  // ---- Band (headband stripe across the forehead + knot at the back) ----
  ctx.strokeStyle = pal.band;
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(head[0] - 0.10, head[1] + 0.03);
  ctx.lineTo(head[0] + 0.10, head[1] + 0.03);
  ctx.stroke();
  joint(head[0] - 0.11, head[1] + 0.03, 0.03, pal.band);

  ctx.restore();
  return true;
}
