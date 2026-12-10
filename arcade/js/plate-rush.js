// plate-rush.js — Plate Rush (Gym Empire Arcade, new game 1 of 2)
// Foods rain from the sky — catch the healthy ones in the right part of
// your plate, and dodge the "sometimes foods"!
// Canvas 2D only, rAF + delta time, adaptive DPR, proper resize.
// No new dependencies, no binary assets, no emoji as final art.
// Food icons are original Canvas-drawn shapes (one consistent bold style).
//
// Contract (fixed by the build brief):
//   export class PlateRushGame — new PlateRushGame(canvas, hooks),
//   await game.init(), lifecycle start()/pause()/resume()/stop()/dispose().
//   hooks: { audio, onCoins(total), onToast(msg), onAchievement(id),
//            onEvent(name, data) }.
//   Coins via economy.js, awarded ONLY after a finished round:
//   +1 coin per 10 points, +10 per served plate, +5 per star.
//   Achievements: 'plate-first-serve', 'plate-100', 'plate-golden'.
//   Round-end event: 'plate-round-end' {score, stars, served} (once).
//   Save key 'ge_gym_plate'; bests merged into 'ge_gym_best' as 'plate-rush'.
//   Athlete (drawAthlete) is the supporting chef at the side — poses
//   'idle'/'victory'/'fail' only. This file never edits athlete2d.js.
//
// Kind framing: no food is ever called "bad". A wrong section is a gentle
// bounce + hint ("Roti is grains!"). Junk is "sometimes food" — dodge it.

import { drawAthlete } from './athlete2d.js?v=15';
import { addCoins, getCoins } from './economy.js?v=15';

// ---------------------------------------------------------------------------
// Food data — curated, standard groups only. Ambiguous foods are EXCLUDED
// (never guessed): potato, tomato, pizza, sandwich, corn, beans.
// "egg" and "anda" are the same food under two names kids both hear; both
// are listed (protein) and share one icon.
// ---------------------------------------------------------------------------

export const PLATE_RUSH_GROUPS = {
  vegetables: { label: 'Vegetables', color: '#22c55e', dark: '#15803d', light: '#bbf7d0' },
  fruit: { label: 'Fruit', color: '#ef4444', dark: '#b91c1c', light: '#fecaca' },
  grains: { label: 'Grains', color: '#f97316', dark: '#c2410c', light: '#fed7aa' },
  protein: { label: 'Protein', color: '#a855f7', dark: '#7e22ce', light: '#e9d5ff' },
  dairy: { label: 'Dairy', color: '#3b82f6', dark: '#1d4ed8', light: '#bfdbfe' },
};

export const GROUP_ORDER = ['vegetables', 'fruit', 'grains', 'protein'];
export const GROUP_FACTS = {
  vegetables: 'Vegetables give you vitamins to stay healthy and strong.',
  fruit: 'Fruit gives you vitamins and natural energy to play.',
  grains: 'Grains like roti and rice give you energy to play all day.',
  protein: 'Protein helps your muscles grow strong.',
  dairy: 'Dairy like milk and dahi helps your bones and teeth grow strong.',
};

// { id, name, group, icon, c1, c2, fact? } — icon is a key into drawFoodIcon.
export const PLATE_RUSH_FOODS = [
  // Vegetables (green) — 9
  { id: 'carrot', name: 'Carrot', group: 'vegetables', icon: 'carrot', c1: '#f97316', c2: '#22c55e', fact: 'Carrots help your eyes see well.' },
  { id: 'broccoli', name: 'Broccoli', group: 'vegetables', icon: 'broccoli', c1: '#16a34a', c2: '#4ade80' },
  { id: 'spinach', name: 'Spinach', group: 'vegetables', icon: 'spinach', c1: '#15803d', c2: '#4ade80' },
  { id: 'peas', name: 'Peas', group: 'vegetables', icon: 'peas', c1: '#22c55e', c2: '#86efac' },
  { id: 'sabzi', name: 'Sabzi', group: 'vegetables', icon: 'sabzi', c1: '#16a34a', c2: '#f97316' },
  { id: 'cauliflower', name: 'Cauliflower', group: 'vegetables', icon: 'cauliflower', c1: '#fefce8', c2: '#16a34a' },
  { id: 'cucumber', name: 'Cucumber', group: 'vegetables', icon: 'cucumber', c1: '#16a34a', c2: '#86efac' },
  { id: 'cabbage', name: 'Cabbage', group: 'vegetables', icon: 'cabbage', c1: '#86efac', c2: '#4ade80' },
  { id: 'okra', name: 'Okra', group: 'vegetables', icon: 'okra', c1: '#16a34a', c2: '#22c55e' },
  // Fruit (red) — 9
  { id: 'apple', name: 'Apple', group: 'fruit', icon: 'apple', c1: '#ef4444', c2: '#7f1d1d', fact: 'An apple a day keeps you playing all day!' },
  { id: 'banana', name: 'Banana', group: 'fruit', icon: 'banana', c1: '#facc15', c2: '#eab308' },
  { id: 'orange', name: 'Orange', group: 'fruit', icon: 'orange', c1: '#fb923c', c2: '#22c55e' },
  { id: 'grapes', name: 'Grapes', group: 'fruit', icon: 'grapes', c1: '#a855f7', c2: '#7e22ce' },
  { id: 'mango', name: 'Mango', group: 'fruit', icon: 'mango', c1: '#f59e0b', c2: '#facc15' },
  { id: 'strawberry', name: 'Strawberry', group: 'fruit', icon: 'strawberry', c1: '#f43f5e', c2: '#16a34a' },
  { id: 'watermelon', name: 'Watermelon', group: 'fruit', icon: 'watermelon', c1: '#16a34a', c2: '#f87171' },
  { id: 'papaya', name: 'Papaya', group: 'fruit', icon: 'papaya', c1: '#fb923c', c2: '#f59e0b' },
  { id: 'guava', name: 'Guava', group: 'fruit', icon: 'guava', c1: '#a3e635', c2: '#fda4af' },
  // Grains (orange) — 8
  { id: 'roti', name: 'Roti', group: 'grains', icon: 'roti', c1: '#e7c48a', c2: '#b45309', fact: 'Roti gives you energy to run and play.' },
  { id: 'rice', name: 'Rice', group: 'grains', icon: 'rice', c1: '#fefce8', c2: '#3b82f6' },
  { id: 'bread', name: 'Bread', group: 'grains', icon: 'bread', c1: '#e7c48a', c2: '#b45309' },
  { id: 'pasta', name: 'Pasta', group: 'grains', icon: 'pasta', c1: '#facc15', c2: '#eab308' },
  { id: 'oats', name: 'Oats', group: 'grains', icon: 'oats', c1: '#d6a05a', c2: '#92400e', fact: 'Oats give you slow energy that lasts all morning.' },
  { id: 'cereal', name: 'Cereal', group: 'grains', icon: 'cereal', c1: '#f59e0b', c2: '#ef4444' },
  { id: 'naan', name: 'Naan', group: 'grains', icon: 'naan', c1: '#e7c48a', c2: '#b45309' },
  { id: 'noodles', name: 'Noodles', group: 'grains', icon: 'noodles', c1: '#fde68a', c2: '#ef4444' },
  // Protein (purple) — 8
  { id: 'daal', name: 'Daal', group: 'protein', icon: 'daal', c1: '#f59e0b', c2: '#b45309', fact: 'Daal gives you protein to grow strong.' },
  { id: 'anda', name: 'Anda', group: 'protein', icon: 'egg', c1: '#fefce8', c2: '#facc15', fact: 'Anda gives you protein to grow strong.' },
  { id: 'egg', name: 'Egg', group: 'protein', icon: 'egg', c1: '#fefce8', c2: '#facc15' },
  { id: 'chicken', name: 'Chicken', group: 'protein', icon: 'chicken', c1: '#b45309', c2: '#fefce8' },
  { id: 'fish', name: 'Fish', group: 'protein', icon: 'fish', c1: '#38bdf8', c2: '#0369a1', fact: 'Fish helps your brain learn and grow.' },
  { id: 'peanuts', name: 'Peanuts', group: 'protein', icon: 'peanuts', c1: '#d6a05a', c2: '#92400e' },
  { id: 'almonds', name: 'Almonds', group: 'protein', icon: 'almonds', c1: '#92400e', c2: '#78350f' },
  { id: 'kebab', name: 'Kebab', group: 'protein', icon: 'kebab', c1: '#92400e', c2: '#d6d3d1' },
  // Dairy (blue) — 6
  { id: 'milk', name: 'Milk', group: 'dairy', icon: 'milk', c1: '#eff6ff', c2: '#3b82f6', fact: 'Milk helps your bones and teeth grow strong.' },
  { id: 'dahi', name: 'Dahi', group: 'dairy', icon: 'dahi', c1: '#ffffff', c2: '#3b82f6' },
  { id: 'yogurt', name: 'Yogurt', group: 'dairy', icon: 'yogurt', c1: '#ffffff', c2: '#f472b6' },
  { id: 'cheese', name: 'Cheese', group: 'dairy', icon: 'cheese', c1: '#facc15', c2: '#eab308' },
  { id: 'lassi', name: 'Lassi', group: 'dairy', icon: 'lassi', c1: '#fefce8', c2: '#3b82f6' },
  { id: 'paneer', name: 'Paneer', group: 'dairy', icon: 'paneer', c1: '#fefce8', c2: '#d6d3d1' },
];

// "Sometimes foods" — dodge them. Never called "bad".
export const PLATE_RUSH_JUNK = [
  { id: 'chips', name: 'Chips', icon: 'chips', c1: '#ef4444', c2: '#facc15' },
  { id: 'fizzy', name: 'Fizzy Drink', icon: 'fizzy', c1: '#7c3aed', c2: '#e5e7eb' },
  { id: 'candy', name: 'Candy', icon: 'candy', c1: '#f472b6', c2: '#facc15' },
  { id: 'burger', name: 'Burger', icon: 'burger', c1: '#e7c48a', c2: '#92400e' },
  { id: 'fries', name: 'Fries', icon: 'fries', c1: '#ef4444', c2: '#facc15' },
  { id: 'donut', name: 'Donut', icon: 'donut', c1: '#f472b6', c2: '#b45309' },
  { id: 'chocolate', name: 'Chocolate Bar', icon: 'chocolate', c1: '#78350f', c2: '#b45309' },
  { id: 'icecream', name: 'Ice Cream', icon: 'icecream', c1: '#fbcfe8', c2: '#b45309' },
];

// Rare golden foods.
export const PLATE_RUSH_GOLDEN = [
  { id: 'golden-apple', name: 'Golden Apple', icon: 'golden-apple', c1: '#facc15', c2: '#f59e0b' },
  { id: 'water', name: 'Water Bottle', icon: 'water', c1: '#38bdf8', c2: '#0369a1' },
];

// Foods that must NEVER appear (ambiguous group) — asserted in the harness.
export const PLATE_RUSH_EXCLUDED = ['potato', 'tomato', 'pizza', 'sandwich', 'corn', 'beans'];

export const FOOD_BY_ID = {};
for (const f of PLATE_RUSH_FOODS) FOOD_BY_ID[f.id] = f;
export const JUNK_BY_ID = {};
for (const f of PLATE_RUSH_JUNK) JUNK_BY_ID[f.id] = f;
export const GOLDEN_BY_ID = {};
for (const f of PLATE_RUSH_GOLDEN) GOLDEN_BY_ID[f.id] = f;

const SAVE_KEY = 'ge_gym_plate';
const BEST_KEY = 'ge_gym_best';
const ROUND_SECONDS = 90;
const MAX_HEARTS = 3;
const POINTS_CORRECT = 10;
const POINTS_GOLDEN_APPLE = 25;
const SERVE_EVERY = 25;
const COINS_PER_SERVE = 10;
const LEVELS = {
  1: ['fruit', 'vegetables'],
  2: ['fruit', 'vegetables', 'grains'],
  3: ['fruit', 'vegetables', 'grains', 'protein'],
  4: ['fruit', 'vegetables', 'grains', 'protein', 'dairy'],
  5: ['fruit', 'vegetables', 'grains', 'protein', 'dairy'],
};
const LEVEL_NAMES = {
  1: 'Level 1 — Fruit + Veg',
  2: 'Level 2 — + Grains',
  3: 'Level 3 — + Protein',
  4: 'Level 4 — + Dairy',
  5: 'Level 5 — Mixed + Faster',
};

const CHEF_PALETTE = {
  skin: '#f1c27d', skinDark: '#c98d5f', hair: '#1c1410',
  shirt: '#f8fafc', shorts: '#334155', shoes: '#111827', band: '#f59e0b',
};

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function storageGet(key) {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch (_e) { return null; }
}
function storageSet(key, value) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, value);
    return true;
  } catch (_e) { return false; }
}

// ---------------------------------------------------------------------------
// Original Canvas food icons — bold simple shapes, one consistent style.
// (x, y) is the icon centre, r the outer radius. No emoji, no copied art.
// ---------------------------------------------------------------------------
function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function leaf(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.45, -0.6, 0, Math.PI * 2);
  ctx.fill();
}
function drawFoodIcon(ctx, food, x, y, r) {
  if (!ctx || !food) return;
  const c1 = food.c1 || '#cccccc';
  const c2 = food.c2 || '#999999';
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  switch (food.icon) {
    case 'apple':
    case 'golden-apple': {
      circle(ctx, 0, r * 0.1, r * 0.78, c1);
      ctx.fillStyle = c2;
      ctx.fillRect(-r * 0.07, -r * 0.95, r * 0.14, r * 0.45);
      leaf(ctx, r * 0.42, -r * 0.62, r * 0.34, '#22c55e');
      if (food.icon === 'golden-apple') {
        ctx.fillStyle = '#fff7cc';
        ctx.beginPath();
        ctx.arc(-r * 0.3, -r * 0.2, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'banana': {
      ctx.strokeStyle = c1;
      ctx.lineWidth = r * 0.5;
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * 0.72, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.fillStyle = c2;
      circle(ctx, -r * 0.62, -r * 0.5, r * 0.12);
      circle(ctx, r * 0.62, -r * 0.5, r * 0.12);
      break;
    }
    case 'orange': {
      circle(ctx, 0, 0, r * 0.8, c1);
      leaf(ctx, r * 0.3, -r * 0.72, r * 0.3, '#22c55e');
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.28, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'grapes': {
      const offs = [[-0.35, -0.35], [0.35, -0.35], [0, 0], [-0.35, 0.35], [0.35, 0.35], [0, 0.62]];
      for (const o of offs) circle(ctx, o[0] * r, o[1] * r, r * 0.34, c1);
      leaf(ctx, r * 0.35, -r * 0.75, r * 0.3, '#22c55e');
      break;
    }
    case 'mango': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.62, r * 0.78, 0.25, 0, Math.PI * 2);
      ctx.fill();
      leaf(ctx, r * 0.3, -r * 0.68, r * 0.3, '#22c55e');
      break;
    }
    case 'strawberry': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.85);
      ctx.quadraticCurveTo(-r * 0.85, -r * 0.1, -r * 0.55, -r * 0.55);
      ctx.quadraticCurveTo(0, -r * 0.85, r * 0.55, -r * 0.55);
      ctx.quadraticCurveTo(r * 0.85, -r * 0.1, 0, r * 0.85);
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.6, r * 0.55, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      for (const o of [[-0.3, 0], [0.3, 0], [0, 0.3], [-0.15, 0.45], [0.15, 0.45]]) {
        circle(ctx, o[0] * r, o[1] * r, r * 0.07);
      }
      break;
    }
    case 'watermelon': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(0, -r * 0.25, r * 0.85, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.arc(0, -r * 0.25, r * 0.68, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1c1410';
      for (const o of [[-0.35, 0.15], [0.35, 0.15], [0, 0.35]]) circle(ctx, o[0] * r, o[1] * r, r * 0.06);
      break;
    }
    case 'papaya': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.6, r * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.1, r * 0.3, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'guava': {
      circle(ctx, 0, 0, r * 0.8, c1);
      circle(ctx, 0, 0, r * 0.5, c2);
      ctx.fillStyle = '#fde68a';
      for (const o of [[-0.15, -0.1], [0.15, 0.05], [0, 0.2]]) circle(ctx, o[0] * r, o[1] * r, r * 0.06);
      break;
    }
    case 'carrot': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.35);
      ctx.lineTo(r * 0.45, -r * 0.35);
      ctx.lineTo(0, r * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#c2410c';
      ctx.lineWidth = r * 0.08;
      for (const yy of [-0.1, 0.2, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.28 * (1 - yy), yy * r);
        ctx.lineTo(r * 0.28 * (1 - yy), yy * r);
        ctx.stroke();
      }
      ctx.fillStyle = c2;
      leaf(ctx, -r * 0.25, -r * 0.62, r * 0.4, c2);
      leaf(ctx, r * 0.25, -r * 0.62, r * 0.4, c2);
      break;
    }
    case 'broccoli': {
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-r * 0.12, r * 0.1, r * 0.24, r * 0.7);
      circle(ctx, -r * 0.35, -r * 0.25, r * 0.42, c1);
      circle(ctx, r * 0.35, -r * 0.25, r * 0.42, c1);
      circle(ctx, 0, -r * 0.55, r * 0.48, c2);
      break;
    }
    case 'spinach': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(-r * 0.3, -r * 0.1, r * 0.4, r * 0.6, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(r * 0.3, -r * 0.1, r * 0.4, r * 0.6, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.35, r * 0.4, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'peas': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.85, r * 0.45, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c2;
      for (const o of [[-0.45, -0.05], [0, 0.08], [0.45, -0.12]]) circle(ctx, o[0] * r, o[1] * r, r * 0.22);
      break;
    }
    case 'sabzi': {
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.arc(0, r * 0.1, r * 0.8, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      circle(ctx, -r * 0.3, -r * 0.25, r * 0.28, '#f97316');
      circle(ctx, r * 0.25, -r * 0.3, r * 0.26, '#22c55e');
      circle(ctx, 0, -r * 0.05, r * 0.24, '#ef4444');
      break;
    }
    case 'cauliflower': {
      circle(ctx, -r * 0.3, -r * 0.1, r * 0.4, c1);
      circle(ctx, r * 0.3, -r * 0.1, r * 0.4, c1);
      circle(ctx, 0, -r * 0.4, r * 0.45, c1);
      leaf(ctx, -r * 0.4, r * 0.45, r * 0.35, c2);
      leaf(ctx, r * 0.4, r * 0.45, r * 0.35, c2);
      break;
    }
    case 'cucumber': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.35, r * 0.85, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c2;
      ctx.lineWidth = r * 0.1;
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, -r * 0.7);
      ctx.lineTo(-r * 0.1, r * 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 0.15, -r * 0.7);
      ctx.lineTo(r * 0.15, r * 0.7);
      ctx.stroke();
      break;
    }
    case 'cabbage': {
      circle(ctx, 0, 0, r * 0.78, c1);
      ctx.strokeStyle = c2;
      ctx.lineWidth = r * 0.09;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'okra': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.3, r * 0.85, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c2;
      circle(ctx, 0, -r * 0.75, r * 0.22);
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = r * 0.08;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.6);
      ctx.lineTo(0, r * 0.6);
      ctx.stroke();
      break;
    }
    case 'roti':
    case 'naan': {
      circle(ctx, 0, 0, r * 0.82, c1);
      ctx.fillStyle = c2;
      for (const o of [[-0.35, -0.2], [0.3, -0.35], [0.1, 0.25], [-0.1, 0.45], [0.45, 0.2]]) {
        circle(ctx, o[0] * r, o[1] * r, r * 0.09);
      }
      if (food.icon === 'naan') {
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = r * 0.07;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.6, r * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'rice': {
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.arc(0, r * 0.25, r * 0.75, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(0, r * 0.05, r * 0.62, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d6d3d1';
      for (const o of [[-0.3, -0.15], [0.1, -0.3], [0.35, -0.1]]) circle(ctx, o[0] * r, o[1] * r, r * 0.07);
      break;
    }
    case 'bread': {
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * 0.75, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c1;
      ctx.fillRect(-r * 0.75, -r * 0.1, r * 1.5, r * 0.75);
      ctx.beginPath();
      ctx.arc(-r * 0.75, r * 0.65, r * 0.18, 0, Math.PI * 2);
      ctx.arc(r * 0.75, r * 0.65, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'pasta': {
      ctx.strokeStyle = c1;
      ctx.lineWidth = r * 0.28;
      for (const yy of [-0.45, 0, 0.45]) {
        ctx.beginPath();
        ctx.arc(0, yy * r, r * 0.3, 0, Math.PI * 1.5);
        ctx.stroke();
      }
      break;
    }
    case 'oats':
    case 'cereal': {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, r * 0.2, r * 0.75, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.05, r * 0.6, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#92400e';
      for (const o of [[-0.3, -0.1], [0.05, -0.2], [0.3, 0]]) circle(ctx, o[0] * r, o[1] * r, r * 0.08);
      break;
    }
    case 'noodles': {
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.arc(0, r * 0.2, r * 0.75, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c1;
      ctx.lineWidth = r * 0.16;
      for (const yy of [-0.35, -0.1, 0.15]) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, yy * r);
        ctx.quadraticCurveTo(0, (yy - 0.25) * r, r * 0.55, yy * r);
        ctx.stroke();
      }
      break;
    }
    case 'daal': {
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(0, r * 0.15, r * 0.8, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.05, r * 0.6, r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#16a34a';
      leaf(ctx, r * 0.3, -r * 0.3, r * 0.22, '#16a34a');
      break;
    }
    case 'egg': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.62, r * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      circle(ctx, 0, r * 0.15, r * 0.34, c2);
      break;
    }
    case 'chicken': {
      circle(ctx, -r * 0.1, -r * 0.15, r * 0.55, c1);
      ctx.strokeStyle = c2;
      ctx.lineWidth = r * 0.16;
      ctx.beginPath();
      ctx.moveTo(r * 0.3, r * 0.2);
      ctx.lineTo(r * 0.7, r * 0.65);
      ctx.stroke();
      circle(ctx, r * 0.62, r * 0.45, r * 0.16, c2);
      circle(ctx, r * 0.8, r * 0.68, r * 0.16, c2);
      break;
    }
    case 'fish': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.7, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, 0);
      ctx.lineTo(-r * 1.0, -r * 0.4);
      ctx.lineTo(-r * 1.0, r * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0c4a6e';
      circle(ctx, r * 0.35, -r * 0.08, r * 0.09);
      break;
    }
    case 'peanuts': {
      ctx.fillStyle = c1;
      circle(ctx, -r * 0.28, -r * 0.15, r * 0.38);
      circle(ctx, r * 0.28, r * 0.2, r * 0.38);
      ctx.strokeStyle = c2;
      ctx.lineWidth = r * 0.07;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.35);
      ctx.lineTo(r * 0.5, r * 0.4);
      ctx.stroke();
      break;
    }
    case 'almonds': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(-r * 0.25, -r * 0.15, r * 0.3, r * 0.5, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(r * 0.3, r * 0.15, r * 0.3, r * 0.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'kebab': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.8, r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c2;
      ctx.lineWidth = r * 0.12;
      ctx.beginPath();
      ctx.moveTo(-r * 1.0, 0);
      ctx.lineTo(r * 1.0, 0);
      ctx.stroke();
      ctx.fillStyle = '#16a34a';
      circle(ctx, -r * 0.45, -r * 0.05, r * 0.1);
      circle(ctx, r * 0.4, 0.05 * r, r * 0.1);
      break;
    }
    case 'milk': {
      ctx.fillStyle = c2;
      ctx.fillRect(-r * 0.45, -r * 0.7, r * 0.9, r * 1.4);
      ctx.fillStyle = c1;
      ctx.fillRect(-r * 0.35, -r * 0.55, r * 0.7, r * 1.1);
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.7);
      ctx.lineTo(r * 0.45, -r * 0.7);
      ctx.lineTo(r * 0.25, -r * 0.95);
      ctx.lineTo(-r * 0.25, -r * 0.95);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'dahi':
    case 'yogurt': {
      ctx.fillStyle = c2;
      ctx.fillRect(-r * 0.55, -r * 0.3, r * 1.1, r * 0.85);
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.3, r * 0.55, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      if (food.icon === 'yogurt') {
        circle(ctx, -r * 0.2, -r * 0.32, r * 0.12, '#ef4444');
        circle(ctx, r * 0.18, -r * 0.32, r * 0.12, '#ef4444');
      }
      break;
    }
    case 'cheese': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(-r * 0.8, r * 0.4);
      ctx.lineTo(r * 0.8, r * 0.4);
      ctx.lineTo(r * 0.8, -r * 0.1);
      ctx.lineTo(-r * 0.8, -r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      circle(ctx, -r * 0.3, 0, r * 0.12);
      circle(ctx, r * 0.25, r * 0.12, r * 0.12);
      circle(ctx, r * 0.45, -r * 0.05, r * 0.08);
      break;
    }
    case 'lassi': {
      ctx.fillStyle = 'rgba(59,130,246,0.9)';
      ctx.fillRect(-r * 0.4, -r * 0.5, r * 0.8, r * 1.1);
      ctx.fillStyle = c1;
      ctx.fillRect(-r * 0.32, -r * 0.35, r * 0.64, r * 0.85);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = r * 0.12;
      ctx.beginPath();
      ctx.moveTo(r * 0.15, -r * 0.4);
      ctx.lineTo(r * 0.35, -r * 0.95);
      ctx.stroke();
      break;
    }
    case 'paneer': {
      ctx.fillStyle = c1;
      ctx.strokeStyle = c2;
      ctx.lineWidth = r * 0.08;
      ctx.fillRect(-r * 0.55, -r * 0.5, r * 0.5, r * 0.5);
      ctx.strokeRect(-r * 0.55, -r * 0.5, r * 0.5, r * 0.5);
      ctx.fillRect(r * 0.05, -r * 0.1, r * 0.5, r * 0.5);
      ctx.strokeRect(r * 0.05, -r * 0.1, r * 0.5, r * 0.5);
      ctx.fillRect(-r * 0.35, r * 0.25, r * 0.5, r * 0.5);
      ctx.strokeRect(-r * 0.35, r * 0.25, r * 0.5, r * 0.5);
      break;
    }
    case 'chips': {
      ctx.fillStyle = c1;
      ctx.fillRect(-r * 0.55, -r * 0.7, r * 1.1, r * 1.4);
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.7);
      ctx.lineTo(r * 0.55, -r * 0.7);
      ctx.lineTo(r * 0.55, -r * 0.25);
      ctx.lineTo(-r * 0.55, -r * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff7cc';
      ctx.font = 'bold ' + Math.round(r * 0.5) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, r * 0.25);
      break;
    }
    case 'fizzy': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.15, r * 0.45, r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c2;
      ctx.fillRect(-r * 0.18, -r * 0.95, r * 0.36, r * 0.35);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.15, r * 0.45, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c1;
      circle(ctx, -r * 0.12, r * 0.3, r * 0.08);
      circle(ctx, r * 0.15, r * 0.5, r * 0.08);
      break;
    }
    case 'candy': {
      circle(ctx, 0, 0, r * 0.5, c1);
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, 0);
      ctx.lineTo(-r * 0.95, -r * 0.35);
      ctx.lineTo(-r * 0.95, r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.45, 0);
      ctx.lineTo(r * 0.95, -r * 0.35);
      ctx.lineTo(r * 0.95, r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = r * 0.08;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'burger': {
      ctx.fillStyle = '#e7c48a';
      ctx.beginPath();
      ctx.arc(0, -r * 0.25, r * 0.7, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-r * 0.7, -r * 0.2, r * 1.4, r * 0.3);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(-r * 0.7, r * 0.1, r * 1.4, r * 0.18);
      ctx.fillStyle = '#e7c48a';
      ctx.fillRect(-r * 0.7, r * 0.28, r * 1.4, r * 0.28);
      break;
    }
    case 'fries': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.2);
      ctx.lineTo(r * 0.55, -r * 0.2);
      ctx.lineTo(r * 0.4, r * 0.75);
      ctx.lineTo(-r * 0.4, r * 0.75);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c2;
      for (const xx of [-0.35, 0, 0.35]) ctx.fillRect((xx - 0.09) * r, -r * 0.85, r * 0.18, r * 0.75);
      break;
    }
    case 'donut': {
      circle(ctx, 0, 0, r * 0.8, '#b45309');
      circle(ctx, 0, 0, r * 0.62, c1);
      circle(ctx, 0, 0, r * 0.24, '#0b1226');
      ctx.fillStyle = '#ffffff';
      for (const o of [[-0.35, -0.3], [0.3, -0.35], [0.4, 0.25], [-0.3, 0.35]]) {
        ctx.fillRect(o[0] * r, o[1] * r, r * 0.16, r * 0.06);
      }
      break;
    }
    case 'chocolate': {
      ctx.fillStyle = c1;
      ctx.fillRect(-r * 0.6, -r * 0.8, r * 1.2, r * 1.6);
      ctx.fillStyle = c2;
      for (const yy of [-0.45, 0.05]) ctx.fillRect(-r * 0.45, yy * r, r * 0.9, r * 0.3);
      break;
    }
    case 'icecream': {
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.1);
      ctx.lineTo(r * 0.45, -r * 0.1);
      ctx.lineTo(0, r * 0.85);
      ctx.closePath();
      ctx.fill();
      circle(ctx, 0, -r * 0.35, r * 0.55, c1);
      circle(ctx, -r * 0.3, -r * 0.1, r * 0.25, '#f9a8d4');
      break;
    }
    case 'water': {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.1, r * 0.4, r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-r * 0.4, -r * 0.05, r * 0.8, r * 0.35);
      ctx.fillStyle = c2;
      ctx.fillRect(-r * 0.16, -r * 0.95, r * 0.32, r * 0.3);
      break;
    }
    default: {
      circle(ctx, 0, 0, r * 0.7, c1);
      break;
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------

export class PlateRushGame {
  constructor(canvas, hooks) {
    this.canvas = canvas || null;
    this.ctx = null;
    this.hooks = hooks || {};
    this._audio = this.hooks.audio || null;
    // Safe hook defaults (headless / stub shells).
    if (typeof this.hooks.onCoins !== 'function') this.hooks.onCoins = function () {};
    if (typeof this.hooks.onToast !== 'function') this.hooks.onToast = function () {};
    if (typeof this.hooks.onAchievement !== 'function') this.hooks.onAchievement = function () {};
    if (typeof this.hooks.onEvent !== 'function') this.hooks.onEvent = function () {};

    this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'result'
    this.running = false;
    this._active = false; // true between start() and stop()
    this._paused = false;
    this._rafId = 0;
    this._lastT = 0;
    this._bound = []; // {el, ev, fn} for dispose()
    this._dprCap = 2;
    this.quality = 'high';
    this._w = 480;
    this._h = 640;

    this.level = 1;
    this.save = { best: {}, stars: {}, unlocked: 1, achievements: [], lastLevel: 1 };

    // Round state (reset by startRound).
    this.score = 0;
    this.combo = 0;
    this.hearts = MAX_HEARTS;
    this._elapsed = 0;
    this._foods = [];
    this._landed = []; // foods visibly sitting on the plate
    this._particles = [];
    this._popups = [];
    this._spawnTimer = 0;
    this._spawnedCount = 0;
    this._served = 0;
    this._wrong = 0;
    this._correctByGroup = {};
    this._roundEnded = false;
    this._result = null;
    this._hint = null; // {text, until}
    this._flash = 0; // red flash 0..1 after junk
    this._halfwayPlayed = false;
    this._frenzyPlayed = false; // last-10-seconds Frenzy cue (E6)
    this._chefPose = 'idle';
    this._chefPoseUntil = 0;
    this._chefPhase = 0;
    this._serveFlash = 0;
    this._plateSquash = 0; // plate squash timer after a catch (E7, ~120 ms)
    this._shake = 0; // screen-shake timer after a junk catch (E7, ~150 ms)
    this._shield = false; // combo shield: blocks one junk catch (E11)
    this._quest = null; // { group, count } — one goal per round (E10)
    this._flashSection = null; // { group, until, color } — section flash
    this._lastPointerX = null; // last x for relative touch drag (E8)

    // Plate: centre x; target x for pointer/keyboard steering.
    this._plateCX = 240;
    this._plateTargetX = 240;
    this._keys = { left: false, right: false };
    this._dragging = false;
    this._buttons = []; // canvas buttons for the current state
    this._hudEls = {};
  }

  // ---- lifecycle ----------------------------------------------------------

  async init() {
    this._loadSave();
    this.level = clamp(this.save.lastLevel || 1, 1, this.save.unlocked || 1);
    if (!this.canvas) throw new Error('Plate Rush canvas not found.');
    this.ctx = this.canvas.getContext ? this.canvas.getContext('2d') : null;
    if (!this.ctx) throw new Error('Canvas 2D is not available in this browser.');
    this._bindPanel();
    this._bindCanvasInput();
    this._bindWindow();
    this._resize();
    this._plateCX = this._w / 2;
    this._plateTargetX = this._plateCX;
    this._render();
    return this;
  }

  start() {
    if (!this.ctx) return;
    if (this.state === 'paused') { this.resume(); return; }
    if (this.state === 'menu' || this.state === 'result') {
      // Shell Play / overlay START begins a round at once (same as Move
      // Master): one click from the menu or the result screen starts
      // playing. (Previously start() only started the loop, so a second
      // click was needed to begin a round.)
      this.running = true;
      this._active = true;
      this._paused = false;
      this.startRound(this.level);
      this._lastT = this._now();
      this._scheduleLoop();
      this._render();
      return;
    }
    if (this.running) return;
    this.running = true;
    this._active = true;
    this._paused = false;
    this._lastT = this._now();
    this._scheduleLoop();
    this._render();
  }

  pause() {
    if (!this.running || this._paused) return;
    if (this.state !== 'playing') return;
    this._paused = true;
    this.state = 'paused';
    this._cancelLoop();
    this._save();
    this._render();
  }

  resume() {
    if (!this.running || !this._paused) return;
    this._paused = false;
    if (this.state === 'paused') this.state = 'playing';
    this._lastT = this._now();
    this._scheduleLoop();
    this._render();
  }

  stop() {
    this.running = false;
    this._active = false;
    this._paused = false;
    this._cancelLoop();
  }

  dispose() {
    this.stop();
    for (const b of this._bound) {
      try {
        if (b.el && typeof b.el.removeEventListener === 'function') {
          b.el.removeEventListener(b.ev, b.fn);
        }
      } catch (_e) { /* ignore */ }
    }
    this._bound = [];
    this.ctx = null;
  }

  setQuality(q) {
    const next = q === 'low' || q === 'medium' ? q : 'high';
    this.quality = next;
    this._dprCap = next === 'low' ? 1 : next === 'medium' ? 1.5 : 2;
    this._resize();
  }

  // ---- saves --------------------------------------------------------------

  _loadSave() {
    let parsed = null;
    try {
      const raw = storageGet(SAVE_KEY);
      if (raw) parsed = JSON.parse(raw);
    } catch (_e) { parsed = null; }
    if (parsed && typeof parsed === 'object') {
      this.save = {
        best: parsed.best && typeof parsed.best === 'object' ? parsed.best : {},
        stars: parsed.stars && typeof parsed.stars === 'object' ? parsed.stars : {},
        unlocked: clamp(Number(parsed.unlocked) || 1, 1, 5),
        achievements: Array.isArray(parsed.achievements) ? parsed.achievements.slice() : [],
        lastLevel: clamp(Number(parsed.lastLevel) || 1, 1, 5),
      };
    }
  }

  _save() {
    try { storageSet(SAVE_KEY, JSON.stringify(this.save)); } catch (_e) { /* in-memory only */ }
  }

  _awardAchievement(id) {
    if (this.save.achievements.indexOf(id) !== -1) return;
    this.save.achievements.push(id);
    this._save();
    try { this.hooks.onAchievement(id); } catch (_e) { /* ignore */ }
  }

  // ---- panel / input binding ----------------------------------------------

  _el(id) {
    if (typeof document === 'undefined' || !document.getElementById) return null;
    try { return document.getElementById(id); } catch (_e) { return null; }
  }

  _on(el, ev, fn) {
    if (!el || typeof el.addEventListener !== 'function') return;
    el.addEventListener(ev, fn);
    this._bound.push({ el: el, ev: ev, fn: fn });
  }

  // Bind the shell's panel buttons when they exist (the shell owns the
  // HTML). All ids are optional — the canvas buttons always work too.
  // Expected ids (for the shell worker): btn-play-plate-rush,
  // pr-btn-pause, pr-btn-again, pr-level-1..pr-level-5, and HUD spans
  // pr-score, pr-timer, pr-hearts, pr-level, pr-best.
  _bindPanel() {
    const self = this;
    // NOTE: the shell owns the Play / START buttons (btn-play-plate-rush,
    // btn-start-plate-rush) — this game must not bind them. Shell Play
    // calls start(), which now begins a round at once from menu/result.
    this._on(this._el('pr-btn-pause'), 'click', function () {
      self._ensureAudio();
      self._sfx('click');
      if (self.state === 'playing') self.pause();
      else if (self.state === 'paused') self.resume();
    });
    this._on(this._el('pr-btn-again'), 'click', function () {
      self._ensureAudio();
      self._sfx('click');
      self.startRound(self.level);
    });
    for (let lv = 1; lv <= 5; lv++) {
      (function (l) {
        self._on(self._el('pr-level-' + l), 'click', function () {
          self._ensureAudio();
          self._sfx('click');
          self.selectLevel(l);
        });
      })(lv);
    }
    const hudIds = ['pr-score', 'pr-timer', 'pr-hearts', 'pr-level', 'pr-best'];
    for (const id of hudIds) this._hudEls[id] = this._el(id);
  }

  _bindCanvasInput() {
    const self = this;
    const cv = this.canvas;
    if (!cv || typeof cv.addEventListener !== 'function') return;
    this._on(cv, 'pointerdown', function (ev) {
      self._ensureAudio();
      const p = self._pointerPos(ev);
      if (p && self._clickButton(p.x, p.y)) return;
      self._dragging = true;
      if (p) {
        if (ev.pointerType === 'touch' || ev.pointerType === 'pen') {
          // E8: touch/pen steers by DELTA — the plate must not jump to
          // the finger (the thumb would cover the plate). Remember
          // where the finger landed; moves add the finger's delta.
          self._lastPointerX = p.x;
        } else {
          self._plateTargetX = p.x;
        }
      }
      try { if (cv.setPointerCapture && ev.pointerId !== undefined) cv.setPointerCapture(ev.pointerId); } catch (_e) { /* ignore */ }
    });
    this._on(cv, 'pointermove', function (ev) {
      const p = self._pointerPos(ev);
      if (!p) return;
      if (ev.pointerType === 'touch' || ev.pointerType === 'pen') {
        // Relative drag: move the plate by how far the finger moved
        // since the last event, so the thumb stays clear of the plate.
        if (self._dragging && self._lastPointerX !== null && self._lastPointerX !== undefined) {
          self._plateTargetX = clamp(
            self._plateTargetX + (p.x - self._lastPointerX),
            self._plateMinCX(), self._plateMaxCX());
        }
        self._lastPointerX = p.x;
      } else if (ev.pointerType === 'mouse' || !ev.pointerType) {
        // Mouse keeps absolute follow (it works — the cursor is small).
        self._plateTargetX = p.x;
      }
    });
    const endDrag = function () { self._dragging = false; self._lastPointerX = null; };
    this._on(cv, 'pointerup', endDrag);
    this._on(cv, 'pointercancel', endDrag);
    this._on(cv, 'pointerleave', endDrag);
  }

  _bindWindow() {
    const self = this;
    if (typeof window !== 'undefined' && window.addEventListener) {
      this._on(window, 'resize', function () { self._resize(); });
      this._on(window, 'keydown', function (ev) { self._onKey(ev, true); });
      this._on(window, 'keyup', function (ev) { self._onKey(ev, false); });
      if (typeof document !== 'undefined' && document.addEventListener) {
        this._on(document, 'visibilitychange', function () {
          if (document.hidden && self.state === 'playing') self.pause();
        });
      }
    }
  }

  _onKey(ev, down) {
    if (!ev || !this._active) return;
    const k = ev.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      if (this.state === 'playing') {
        if (typeof ev.preventDefault === 'function') ev.preventDefault();
        if (k === 'ArrowLeft') this._keys.left = down;
        else this._keys.right = down;
      }
      return;
    }
    if (down && (k === ' ' || k === 'Enter')) {
      if (this.state === 'menu' || this.state === 'result') {
        if (typeof ev.preventDefault === 'function') ev.preventDefault();
        this._ensureAudio();
        this.startRound(this.level);
      } else if (this.state === 'paused') {
        this.resume();
      }
    }
  }

  _pointerPos(ev) {
    if (!ev || !this.canvas) return null;
    let rect = null;
    try {
      rect = this.canvas.getBoundingClientRect ? this.canvas.getBoundingClientRect() : null;
    } catch (_e) { rect = null; }
    const left = rect ? rect.left : 0;
    const top = rect ? rect.top : 0;
    const cx = (ev.clientX !== undefined ? ev.clientX : 0) - left;
    const cy = (ev.clientY !== undefined ? ev.clientY : 0) - top;
    return { x: cx, y: cy };
  }

  // ---- audio / toast ------------------------------------------------------

  _ensureAudio() {
    try {
      if (this._audio && typeof this._audio.ensure === 'function') this._audio.ensure();
    } catch (_e) { /* ignore */ }
  }

  _sfx(name, opts) {
    try {
      if (this._audio && typeof this._audio.play === 'function') this._audio.play(name, opts);
    } catch (_e) { /* ignore */ }
  }

  _toast(msg) {
    try { this.hooks.onToast(msg); } catch (_e) { /* ignore */ }
  }

  // ---- geometry -----------------------------------------------------------

  _now() {
    try {
      if (typeof performance !== 'undefined' && performance.now) return performance.now();
    } catch (_e) { /* ignore */ }
    return Date.now();
  }

  _resize() {
    const cv = this.canvas;
    if (!cv) return;
    let cssW = 480;
    let cssH = 640;
    try {
      if (cv.clientWidth > 0) cssW = cv.clientWidth;
      if (cv.clientHeight > 0) cssH = cv.clientHeight;
    } catch (_e) { /* keep defaults */ }
    this._w = cssW;
    this._h = cssH;
    let dpr = 1;
    try {
      if (typeof window !== 'undefined' && window.devicePixelRatio) dpr = window.devicePixelRatio;
    } catch (_e) { /* ignore */ }
    dpr = clamp(dpr || 1, 1, this._dprCap);
    this._dpr = dpr;
    try {
      cv.width = Math.round(cssW * dpr);
      cv.height = Math.round(cssH * dpr);
    } catch (_e) { /* ignore */ }
    if (this.ctx && this.ctx.setTransform) {
      try { this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); } catch (_e) { /* ignore */ }
    }
    this._plateCX = clamp(this._plateCX, this._plateMinCX(), this._plateMaxCX());
    this._plateTargetX = clamp(this._plateTargetX, this._plateMinCX(), this._plateMaxCX());
  }

  _plateDims() {
    // Wide plate: v13 used 0.40 of the width, so each of the 4 sections
    // was only ~36 px on a 360 px canvas — too narrow to read a label
    // or to land a food in the right section (the v13 live test saw
    // correct-looking catches score nothing). 0.52 gives ~47 px
    // sections at 360 px and ~95 px on desktop. v15: the dairy glass
    // is gone — dairy is a 5th plate section from L4, so the plate
    // travels the full width and no spawn can sit past its reach.
    const plateW = clamp(this._w * 0.52, 180, 380);
    const plateH = clamp(this._h * 0.075, 34, 56);
    const plateY = this._h - plateH - 14;
    return { plateW: plateW, plateH: plateH, plateY: plateY };
  }

  _plateMinCX() {
    return this._plateDims().plateW / 2 + 6;
  }

  _plateMaxCX() {
    // v15: no dairy glass hanging off the right end, so the plate
    // reaches the full width (E1/E5 — this also closes the right-edge
    // dead zone where foods spawned past the plate's reach).
    const d = this._plateDims();
    return Math.max(
      this._plateMinCX(),
      this._w - 6 - d.plateW / 2
    );
  }

  _plateTop() {
    return this._plateDims().plateY;
  }

  // Plate sections for the current level: 4 up to L3, 5 from L4 when
  // dairy unlocks (E1). The order is always GROUP_ORDER + dairy last,
  // so the section a food belongs in never moves between levels.
  _sectionGroups() {
    return this.level >= 4
      ? ['vegetables', 'fruit', 'grains', 'protein', 'dairy']
      : GROUP_ORDER;
  }

  // Centre x of a plate section. Used by the harness and by hints.
  _sectionCenter(group) {
    const d = this._plateDims();
    const groups = this._sectionGroups();
    let idx = groups.indexOf(group);
    if (idx === -1) idx = 0;
    const n = groups.length;
    return {
      x: this._plateCX - d.plateW / 2 + (d.plateW / n) * (idx + 0.5),
      y: d.plateY + d.plateH / 2,
      r: d.plateW / (n * 2),
    };
  }

  // Furthest x a food can spawn at and still be catchable: the plate's
  // rightmost centre + half its width + the edge forgiveness in
  // _targetAt (6 px + 0.6 * food radius). Spawns are clamped to this
  // band (E5) so no future geometry change can spawn an unreachable
  // food. `r` is the food radius (default: the standard spawn radius).
  _maxCatchX(r) {
    const d = this._plateDims();
    const radius = typeof r === 'number' ? r : clamp(this._w * 0.045, 16, 26);
    return this._plateMaxCX() + d.plateW / 2 + 6 + radius * 0.6;
  }

  // ---- round flow ---------------------------------------------------------

  selectLevel(lv) {
    const n = clamp(Math.floor(lv) || 1, 1, 5);
    if (n > this.save.unlocked) {
      this._toast('Finish Level ' + this.save.unlocked + ' to unlock Level ' + n + '!');
      return false;
    }
    this.level = n;
    this.save.lastLevel = n;
    this._save();
    if (this.state === 'menu' || this.state === 'result') this._render();
    return true;
  }

  startRound(level) {
    const lv = clamp(Math.floor(level) || this.level || 1, 1, 5);
    if (lv > this.save.unlocked) {
      this._toast('Finish Level ' + this.save.unlocked + ' to unlock Level ' + lv + '!');
      return false;
    }
    this.level = lv;
    this.save.lastLevel = lv;
    this.score = 0;
    this.combo = 0;
    this.hearts = MAX_HEARTS;
    this._elapsed = 0;
    this._foods = [];
    this._landed = [];
    this._particles = [];
    this._popups = [];
    this._spawnTimer = 0.6;
    this._spawnedCount = 0;
    this._served = 0;
    this._wrong = 0;
    this._correctByGroup = {};
    this._roundEnded = false;
    this._result = null;
    this._hint = null;
    this._flashSection = null; // { group, until, color } — correct section flash
    this._flash = 0;
    this._halfwayPlayed = false;
    this._frenzyPlayed = false;
    this._chefPose = 'idle';
    this._chefPoseUntil = 0;
    this._serveFlash = 0;
    this._plateSquash = 0;
    this._shake = 0;
    this._shield = false;
    // E10: one simple quest per round — catch 3 foods of one group the
    // level actually spawns. Worth +10 bonus coins at round end.
    const qGroups = (LEVELS[lv] || LEVELS[1]).slice();
    this._quest = { group: pick(qGroups), count: 3 };
    this.state = 'playing';
    this._paused = false;
    this._ensureAudio();
    if (!this.running) this.start();
    else {
      this._lastT = this._now();
      this._scheduleLoop();
    }
    this._updateHud();
    this._render();
    return true;
  }

  // One served plate = every 25 points. Coins are NOT paid here — they are
  // tallied into the round-end award (never mid-round).
  _checkServe() {
    const served = Math.floor(this.score / SERVE_EVERY);
    if (served <= this._served) return;
    this._served = served;
    this._chefPose = 'victory';
    this._chefPoseUntil = this._elapsed + 2.2;
    this._serveFlash = 1;
    this._burstConfetti(this._w / 2, this._h * 0.35, 46);
    this._sfx('success');
    this._sfx('coin');
    this._toast('Plate served! +' + COINS_PER_SERVE + ' bonus coins at the end!');
    if (this.save.achievements.indexOf('plate-first-serve') === -1) {
      this._awardAchievement('plate-first-serve');
    }
  }

  _burstConfetti(x, y, n, colors) {
    const palette = colors && colors.length
      ? colors
      : ['#b7f34a', '#22d3ee', '#fbbf24', '#f472b6', '#a855f7', '#ffffff'];
    for (let i = 0; i < n; i++) {
      this._particles.push({
        x: x + rand(-30, 30), y: y + rand(-10, 10),
        vx: rand(-140, 140), vy: rand(-260, -40),
        color: pick(palette), life: rand(0.7, 1.4), maxLife: 1.4,
        size: rand(4, 8), rot: rand(0, Math.PI * 2), vr: rand(-6, 6),
      });
    }
  }

  _popup(x, y, text, color, size) {
    this._popups.push({ x: x, y: y, text: text, color: color || '#ffffff', life: 1.1, size: size || 20 });
  }

  // ---- spawning -----------------------------------------------------------

  _poolForLevel(level) {
    const groups = LEVELS[level] || LEVELS[1];
    return PLATE_RUSH_FOODS.filter(function (f) { return groups.indexOf(f.group) !== -1; });
  }

  _junkShare() {
    let share = 0.15 + (this._elapsed / ROUND_SECONDS) * 0.15;
    if (this.level === 5) share += 0.05;
    return Math.min(0.35, share);
  }

  _speedMul() {
    // E6: tension arrives by ~30 s, not ~60 s. At 30 s the multiplier
    // is 1.30, so with the 0.32xH base speed a food falls in ~2.4 s.
    let m = 1 + 0.15 * Math.floor(this._elapsed / 15);
    if (this.level === 5) m *= 1.12;
    return m;
  }

  _spawnInterval() {
    // E6: 0.95 s at the start, tightening to 0.50 s by ~30 s.
    return Math.max(0.50, 0.95 - this._elapsed * 0.015);
  }

  // True in the last 10 seconds of the round: double points, golden
  // foods twice as likely, timer bar pulses gold (E6 Frenzy).
  _isFrenzy() {
    return this.state === 'playing' && this._elapsed >= ROUND_SECONDS - 10;
  }

  // Points for a correct catch at the current combo (E3): 10 base,
  // +5 every 3 combo, capped at 25 (x3 -> 15, x6 -> 20, x9+ -> 25).
  _comboPoints() {
    return Math.min(25, POINTS_CORRECT + 5 * Math.floor(this.combo / 3));
  }

  // Spawn one falling food. `def` overrides (used by the harness):
  // { id, kind:'food'|'junk'|'golden', x, y, vy, r }.
  _spawnFood(def) {
    def = def || {};
    const d = this._plateDims();
    const firstThree = this._spawnedCount < 3;
    let kind = def.kind || null;
    let entry = null;
    if (def.id) {
      entry = FOOD_BY_ID[def.id] || JUNK_BY_ID[def.id] || GOLDEN_BY_ID[def.id] || null;
      if (!kind) {
        if (FOOD_BY_ID[def.id]) kind = 'food';
        else if (JUNK_BY_ID[def.id]) kind = 'junk';
        else if (GOLDEN_BY_ID[def.id]) kind = 'golden';
      }
    }
    if (!entry) {
      const roll = Math.random();
      // Frenzy (last 10 s): golden foods are twice as likely (E6).
      const goldenChance = this._isFrenzy() ? 0.06 : 0.03;
      if (!firstThree && this._elapsed > 10 && roll < goldenChance) {
        kind = 'golden';
        entry = pick(PLATE_RUSH_GOLDEN);
      } else if (!firstThree && roll < this._junkShare()) {
        // Junk never spawns among the first 3 foods: the opening must be
        // a guaranteed first win (fruit/veg only), never a lost heart.
        kind = 'junk';
        entry = pick(PLATE_RUSH_JUNK);
      } else {
        kind = 'food';
        // First 3 foods: fruit/veg only, so the first win is guaranteed.
        const pool = firstThree
          ? PLATE_RUSH_FOODS.filter(function (f) {
              return f.group === 'fruit' || f.group === 'vegetables';
            })
          : this._poolForLevel(this.level);
        entry = pick(pool);
      }
    }
    if (!kind) kind = 'food';
    const baseR = clamp(this._w * 0.045, 16, 26);
    // E5: clamp random spawns to the plate's reachable band, so no food
    // can ever spawn past where the plate can catch it. Harness-given
    // x values (def.x) are left alone — the harness places foods.
    const maxSpawnX = this._maxCatchX(baseR);
    const food = {
      id: entry.id,
      name: entry.name,
      group: entry.group || null,
      kind: kind,
      icon: entry.icon,
      c1: entry.c1,
      c2: entry.c2,
      x: def.x !== undefined ? def.x : rand(30, Math.max(31, Math.min(this._w - 30, maxSpawnX))),
      y: def.y !== undefined ? def.y : -30,
      vy: def.vy !== undefined
        ? def.vy
        : this._h * 0.32 * this._speedMul() * (firstThree ? 0.55 : 1),
      r: def.r !== undefined ? def.r : baseR * (firstThree ? 1.3 : 1),
      rot: rand(-0.2, 0.2),
      vr: rand(-0.6, 0.6),
      bounced: false,
      fade: 1,
    };
    this._foods.push(food);
    this._spawnedCount++;
    return food;
  }

  _spawnBatch() {
    // E6: two foods per batch arrive by ~30 s (a second food starts
    // appearing from 15 s and is the norm by 30 s).
    const n = 1 +
      (this._elapsed > 15 && Math.random() < (this._elapsed >= 30 ? 0.75 : 0.4) ? 1 : 0) +
      (this._elapsed > 60 && Math.random() < 0.35 ? 1 : 0);
    for (let i = 0; i < n; i++) this._spawnFood();
  }

  // ---- update -------------------------------------------------------------

  _update(dt) {
    if (this.state !== 'playing') return;
    this._elapsed += dt;
    this._chefPhase = (this._chefPhase + dt * 0.5) % 1;

    // Keyboard steering.
    const keySpeed = this._w * 1.1;
    if (this._keys.left) this._plateTargetX -= keySpeed * dt;
    if (this._keys.right) this._plateTargetX += keySpeed * dt;
    this._plateTargetX = clamp(this._plateTargetX, this._plateMinCX(), this._plateMaxCX());
    // The plate chases its target fast (feels direct, never laggy).
    const dx = this._plateTargetX - this._plateCX;
    this._plateCX += dx * Math.min(1, dt * 18);
    this._plateCX = clamp(this._plateCX, this._plateMinCX(), this._plateMaxCX());

    // Spawning.
    this._spawnTimer -= dt;
    if (this._spawnTimer <= 0) {
      this._spawnBatch();
      this._spawnTimer = this._spawnInterval();
    }

    // Halfway cue.
    if (!this._halfwayPlayed && this._elapsed >= ROUND_SECONDS / 2) {
      this._halfwayPlayed = true;
      this._sfx('halfway');
    }

    // Frenzy cue (last 10 s): double points, more golden foods.
    if (!this._frenzyPlayed && this._elapsed >= ROUND_SECONDS - 10) {
      this._frenzyPlayed = true;
      this._sfx('halfway');
      this._toast('Frenzy! Double points for the last 10 seconds!');
    }

    // Foods fall; catches resolve at the plate band.
    const d = this._plateDims();
    const plateTop = d.plateY;
    for (let i = this._foods.length - 1; i >= 0; i--) {
      const f = this._foods[i];
      if (f.bounced) {
        f.y += f.vy * dt;
        f.vy += 900 * dt; // gentle gravity pulls the bounce back down
        f.fade -= dt * 1.4;
        if (f.fade <= 0 || f.y > this._h + 40) this._foods.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.rot += f.vr * dt;
      if (f.y >= plateTop - f.r * 0.4 && f.y <= plateTop + d.plateH + f.r) {
        const target = this._targetAt(f.x, f.y, f.r);
        if (target) {
          const remove = this._resolveCatch(f, target);
          if (remove) this._foods.splice(i, 1);
          if (this.state !== 'playing') break; // round ended on this catch
          continue;
        }
      }
      if (f.y > this._h + 40) {
        // E4: a missed healthy food breaks the combo — no heart loss,
        // just a small grey "Missed!" at the bottom edge. Junk falling
        // past stays free (dodging it is already the right play).
        // Bounced foods never reach here: their own branch above
        // removes them, so a wrong-section bounce is NOT a miss.
        if (f.kind === 'food' || f.kind === 'golden') {
          this.combo = 0;
          this._popup(clamp(f.x, 40, this._w - 40), this._h - 60, 'Missed!', '#94a3b8', 14);
        }
        this._foods.splice(i, 1);
      }
    }

    // Particles / popups / flashes decay.
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
      p.rot += p.vr * dt;
      p.life -= dt;
      if (p.life <= 0) this._particles.splice(i, 1);
    }
    for (let i = this._popups.length - 1; i >= 0; i--) {
      const p = this._popups[i];
      p.y -= 42 * dt;
      p.life -= dt;
      if (p.life <= 0) this._popups.splice(i, 1);
    }
    if (this._flash > 0) this._flash = Math.max(0, this._flash - dt * 1.8);
    if (this._serveFlash > 0) this._serveFlash = Math.max(0, this._serveFlash - dt * 0.8);
    if (this._plateSquash > 0) this._plateSquash = Math.max(0, this._plateSquash - dt);
    if (this._shake > 0) this._shake = Math.max(0, this._shake - dt);
    if (this._hint && this._elapsed > this._hint.until) this._hint = null;
    if (this._chefPose !== 'idle' && this._elapsed > this._chefPoseUntil) {
      this._chefPose = 'idle';
    }

    // Round end: 90 seconds.
    if (this._elapsed >= ROUND_SECONDS) this._endRound('time');
  }

  // Which plate section (if any) sits under x at the catch band.
  // `r` is the food's radius: a food whose circle visually overlaps
  // the plate still resolves (to the section under its centre, clamped)
  // instead of silently falling through — v13 required the food's
  // CENTRE to be over the plate, so a food touching the plate edge
  // scored nothing and looked like a broken catch. From L4 there are
  // 5 sections (dairy is the 5th); L1–L3 have 4.
  _targetAt(x, _y, r) {
    const d = this._plateDims();
    const groups = this._sectionGroups();
    const n = groups.length;
    const left = this._plateCX - d.plateW / 2;
    const right = this._plateCX + d.plateW / 2;
    const reach = (typeof r === 'number' ? r : 0) * 0.6;
    if (x < left - 6 - reach || x > right + 6 + reach) return null;
    const idx = clamp(Math.floor((x - left) / (d.plateW / n)), 0, n - 1);
    return groups[idx];
  }

  // Returns true when the food should be removed, false when it stays
  // (wrong-section bounce: the food stays in _foods and floats back up).
  _resolveCatch(food, target) {
    const d = this._plateDims();
    if (food.kind === 'junk') {
      this.combo = 0;
      this._flash = 1;
      this._shake = 0.15; // E7: a junk catch shakes the screen briefly
      this._chefPose = 'fail';
      this._chefPoseUntil = this._elapsed + 1.2;
      // E11: a combo shield absorbs one junk catch instead of a heart.
      if (this._shield) {
        this._shield = false;
        this._sfx('coin');
        this._popup(food.x, d.plateY - 30, 'Shield saved you!', '#38bdf8');
        this._toast('Your shield blocked ' + food.name + '!');
      } else {
        this.hearts = Math.max(0, this.hearts - 1);
        this._sfx('hurt');
        this._popup(food.x, d.plateY - 30, 'Oops!', '#f87171');
        this._toast(food.name + ' is a sometimes food — let it fall!');
      }
      this._updateHud();
      if (this.hearts <= 0) this._endRound('hearts');
      return true;
    }
    if (food.kind === 'golden') {
      this.combo++;
      if (food.id === 'golden-apple') {
        this.score += POINTS_GOLDEN_APPLE;
        this._popup(food.x, d.plateY - 30, '+' + POINTS_GOLDEN_APPLE, '#facc15');
        this._sfx('perfect');
        this._burstConfetti(food.x, d.plateY - 20, 14);
        this._awardAchievement('plate-golden');
        this._toast('Golden apple! +' + POINTS_GOLDEN_APPLE + ' points!');
      } else {
        // Water bottle: refill one heart (never above 3).
        this.hearts = Math.min(MAX_HEARTS, this.hearts + 1);
        this._popup(food.x, d.plateY - 30, '+1 heart', '#38bdf8');
        this._sfx('coin');
        this._toast('Water! +1 heart. Water helps you play!');
      }
      // E7 juice on golden catches too: squash + chef bounce.
      this._plateSquash = 0.12;
      this._chefPose = 'victory';
      this._chefPoseUntil = this._elapsed + 0.6;
      this._afterScore();
      this._updateHud();
      return true;
    }
    // Healthy food.
    if (food.group === target) {
      this.combo++;
      // E3: the combo pays — 10, then +5 every 3 combo, capped at 25.
      // E6 Frenzy (last 10 s): double points. E9: a dead-centre catch
      // (middle 40% of its section) pays +5 more.
      let pts = this._comboPoints();
      if (this._isFrenzy()) pts *= 2;
      const sec = this._sectionCenter(target);
      const secW = this._plateDims().plateW / this._sectionGroups().length;
      const perfect = Math.abs(food.x - sec.x) <= secW * 0.2;
      if (perfect) pts += 5;
      this.score += pts;
      this._correctByGroup[food.group] = (this._correctByGroup[food.group] || 0) + 1;
      this._landed.push({ food: food, group: food.group });
      if (this._landed.length > 12) this._landed.shift();
      // E7 juice: particle burst in the food's group colour, plate
      // squash, the caught section flashes its group colour, and the
      // chef does a small happy bounce on every catch.
      const g = PLATE_RUSH_GROUPS[food.group];
      this._burstConfetti(food.x, d.plateY - 20, 9, g ? [g.color, g.light, '#ffffff'] : undefined);
      this._plateSquash = 0.12;
      this._flashSection = { group: food.group, until: this._elapsed + 0.3, color: g ? g.color : undefined };
      this._chefPose = 'victory';
      this._chefPoseUntil = this._elapsed + 0.6;
      if (perfect) {
        this._popup(food.x, d.plateY - 30, 'PERFECT! +' + pts, '#facc15', 22);
        this._sfx('perfect');
      } else {
        this._popup(food.x, d.plateY - 30, '+' + pts, '#b7f34a');
        // E3: the catch sound rises in pitch as the combo builds.
        this._sfx('good', { pitch: 1 + Math.min(this.combo, 12) * 0.05 });
      }
      // E3: big popup + chime at combo milestones.
      if (this.combo === 3 || this.combo === 5 || this.combo === 10) {
        this._popup(this._w / 2, this._h * 0.3, 'COMBO x' + this.combo + '!', '#22d3ee', 28);
        this._sfx('perfect');
      }
      // E11: at combo x5 earn a shield (once per streak — it is spent
      // on the next junk catch, so a new one only comes with a new x5).
      if (this.combo === 5 && !this._shield) {
        this._shield = true;
        this._toast('Shield earned! It will block the next sometimes food.');
      }
      this._afterScore();
      this._updateHud();
      return true;
    }
    // Wrong section: gentle bounce + hint. No points, no harsh penalty.
    // The rejection must be UNMISTAKABLE: v13 only showed a small hint
    // toast, so a bounced food looked like a catch that scored nothing.
    // Now the food pops "Wrong part!", and the section it BELONGS in
    // flashes lime for ~1.2 s.
    this._wrong++;
    this.combo = 0;
    this._sfx('fail');
    const label = PLATE_RUSH_GROUPS[food.group]
      ? PLATE_RUSH_GROUPS[food.group].label
      : food.group;
    const hint = food.name + ' is ' + label + '!';
    this._hint = { text: hint, until: this._elapsed + 2.2 };
    this._toast(hint);
    this._popup(food.x, d.plateY - 30, 'Wrong part!', '#f87171');
    this._flashSection = { group: food.group, until: this._elapsed + 1.2 };
    // Bounce the food back up so the child sees it was not caught.
    // It stays in _foods (bounced) and fades out; _update does not
    // remove it — _resolveCatch returns false for this case.
    food.bounced = true;
    food.vy = -260;
    food.y = d.plateY - food.r - 2;
    food.fade = 1;
    this._updateHud();
    return false;
  }

  _afterScore() {
    this._checkServe();
    if (this.score >= 100) this._awardAchievement('plate-100');
  }

  // ---- round end ----------------------------------------------------------

  _endRound(reason) {
    if (this._roundEnded) return null; // guard: coins/event fire once
    this._roundEnded = true;
    this.state = 'result';
    const stars = this._wrong === 0 ? 3 : this._wrong <= 2 ? 2 : 1;
    // E10: a completed round quest pays +10 bonus coins.
    const questDone = this._quest
      && (this._correctByGroup[this._quest.group] || 0) >= this._quest.count;
    const questBonus = questDone ? 10 : 0;
    const coins = Math.floor(this.score / 10) + COINS_PER_SERVE * this._served + 5 * stars + questBonus;
    // Bests per level.
    const prevBest = this.save.best[this.level] || 0;
    if (this.score > prevBest) this.save.best[this.level] = this.score;
    const prevStars = this.save.stars[this.level] || 0;
    if (stars > prevStars) this.save.stars[this.level] = stars;
    // Unlock the next level on finishing (any stars).
    if (this.level < 5 && this.save.unlocked < this.level + 1) {
      this.save.unlocked = this.level + 1;
    }
    this._save();
    // Merge into the shared bests key — read-modify-write, never clobber.
    // BEST-SCORE FIX (v15): ge_gym_best['plate-rush'] must be a NUMBER
    // (the max score), like Move Master writes. v14 wrote an OBJECT
    // {score, stars} here, but every shell reader (updateBest,
    // stageSideProgressText, the HUD best line, the progress table)
    // expects a number — so the shell read the object as prev=0 and
    // overwrote it with the latest round's score, and the next round
    // read prev.score off a number (undefined) and did the same.
    // Legacy object values are migrated on read (take .score).
    // Stars already live in this.save.stars — nothing is lost.
    try {
      let bests = {};
      const raw = storageGet(BEST_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') bests = parsed;
      }
      const prev = bests['plate-rush'];
      let prevScore = 0;
      if (typeof prev === 'number' && Number.isFinite(prev)) prevScore = prev;
      else if (prev && Number.isFinite(prev.score)) prevScore = prev.score;
      bests['plate-rush'] = Math.max(prevScore, this.score);
      storageSet(BEST_KEY, JSON.stringify(bests));
    } catch (_e) { /* bests are best-effort */ }
    // Coins: only now, only once.
    let total = null;
    try {
      total = addCoins(coins);
      this.hooks.onCoins(getCoins());
    } catch (_e) { /* wallet is best-effort in a stub */ }
    // Best food group + food fact for the result screen.
    let bestGroup = null;
    let bestCount = 0;
    for (const g of Object.keys(this._correctByGroup)) {
      if (this._correctByGroup[g] > bestCount) {
        bestCount = this._correctByGroup[g];
        bestGroup = g;
      }
    }
    let fact = null;
    for (let i = this._landed.length - 1; i >= 0; i--) {
      const f = FOOD_BY_ID[this._landed[i].food.id];
      if (f && f.fact) { fact = f.fact; break; }
    }
    if (!fact && bestGroup) fact = GROUP_FACTS[bestGroup];
    if (!fact) fact = 'Eating foods from every group helps you grow strong.';
    this._result = {
      score: this.score, stars: stars, served: this._served,
      coins: coins, total: total, bestGroup: bestGroup,
      bestCount: bestCount, fact: fact, reason: reason,
      wrong: this._wrong, level: this.level,
      questDone: questDone, questBonus: questBonus,
    };
    try { this.hooks.onEvent('plate-round-end', { score: this.score, stars: stars, served: this._served }); } catch (_e) { /* ignore */ }
    if (stars === 3) this._sfx('victory');
    else if (reason === 'hearts') this._sfx('failsting');
    else this._sfx('success');
    if (stars === 3) this._burstConfetti(this._w / 2, this._h * 0.3, 60);
    this._cancelLoop();
    this._updateHud();
    this._render();
    return this._result;
  }

  // ---- HUD (shell spans, optional) ----------------------------------------

  _updateHud() {
    const setText = function (el, text) {
      if (el && typeof el === 'object') {
        try { el.textContent = text; } catch (_e) { /* ignore */ }
      }
    };
    setText(this._hudEls['pr-score'], 'Score: ' + this.score);
    const remain = this.state === 'playing' || this.state === 'paused'
      ? Math.max(0, Math.ceil(ROUND_SECONDS - this._elapsed))
      : ROUND_SECONDS;
    setText(this._hudEls['pr-timer'], 'Time: ' + remain + 's');
    setText(this._hudEls['pr-hearts'], 'Hearts: ' + this.hearts);
    setText(this._hudEls['pr-level'], LEVEL_NAMES[this.level] || ('Level ' + this.level));
    const best = this.save.best[this.level] || 0;
    setText(this._hudEls['pr-best'], 'Best: ' + best);
  }

  // ---- loop ---------------------------------------------------------------

  _scheduleLoop() {
    if (!this.running || this._paused) return;
    if (this._rafId) return;
    const self = this;
    const step = function (t) {
      self._rafId = 0;
      if (!self.running || self._paused) return;
      const now = (typeof t === 'number') ? t : self._now();
      let dt = (now - self._lastT) / 1000;
      self._lastT = now;
      if (!Number.isFinite(dt) || dt < 0) dt = 0;
      if (dt > 0.05) dt = 0.05; // clamp tab-switch jumps
      self._update(dt);
      self._render();
      if (self.running && !self._paused && self.state !== 'result') self._scheduleLoop();
    };
    try {
      if (typeof requestAnimationFrame === 'function') {
        this._rafId = requestAnimationFrame(step);
      } else if (typeof window !== 'undefined' && window.requestAnimationFrame) {
        this._rafId = window.requestAnimationFrame(step);
      } else {
        this._rafId = setTimeout(function () { step(self._now()); }, 16);
      }
    } catch (_e) { /* headless: no loop */ }
  }

  _cancelLoop() {
    if (!this._rafId) return;
    try {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this._rafId);
      else clearTimeout(this._rafId);
    } catch (_e) { /* ignore */ }
    this._rafId = 0;
  }

  // ---- rendering ----------------------------------------------------------

  _render() {
    const ctx = this.ctx;
    if (!ctx) return;
    const W = this._w;
    const H = this._h;
    // Background: charcoal/navy arcade identity.
    const grad = ctx.createLinearGradient ? ctx.createLinearGradient(0, 0, 0, H) : null;
    if (grad) {
      grad.addColorStop(0, '#0b1226');
      grad.addColorStop(1, '#16213a');
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = '#0b1226';
    }
    ctx.fillRect(0, 0, W, H);

    // E7: a junk catch shakes the screen briefly (~150 ms, a few px).
    ctx.save();
    if (this._shake > 0) {
      ctx.translate(rand(-4, 4), rand(-3, 3));
    }
    this._drawChef(ctx);
    if (this.state === 'playing' || this.state === 'paused') {
      this._drawFoods(ctx);
      this._drawPlate(ctx);
      this._drawParticles(ctx);
      this._drawPopups(ctx);
      this._drawHud(ctx);
      if (this._hint) this._drawHint(ctx);
      if (this._flash > 0) {
        ctx.fillStyle = 'rgba(239,68,68,' + (0.22 * this._flash) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (this._serveFlash > 0) {
        ctx.fillStyle = 'rgba(251,191,36,' + (0.14 * this._serveFlash) + ')';
        ctx.fillRect(0, 0, W, H);
      }
    }
    if (this.state === 'menu') this._drawMenu(ctx);
    else if (this.state === 'result') this._drawResult(ctx);
    else if (this.state === 'paused') this._drawPaused(ctx);
    ctx.restore();
  }

  _drawChef(ctx) {
    const s = clamp(this._w * 0.055, 20, 30);
    const x = 46;
    const y = 108;
    try {
      drawAthlete(ctx, {
        x: x, y: y, s: s,
        pose: this._chefPose, phase: this._chefPhase,
        palette: CHEF_PALETTE, facing: 1, flex: 0,
        breathe: (Math.sin(this._chefPhase * Math.PI * 2) + 1) / 2,
      });
    } catch (_e) { /* athlete is decorative */ }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Chef', x, y - s * 1.9 - 6);
  }

  _drawHud(ctx) {
    const W = this._w;
    ctx.textBaseline = 'middle';
    // Score (top-left).
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Score ' + this.score, 12, 22);
    if (this.combo >= 2) {
      // E3: the combo grows with the streak, so a long streak looks
      // bigger than a short one.
      const comboSize = 14 + Math.min(10, this.combo);
      ctx.fillStyle = '#22d3ee';
      ctx.font = 'bold ' + comboSize + 'px sans-serif';
      ctx.fillText('Combo x' + this.combo, 12, 46);
    }
    // Timer bar (top-centre).
    const barW = Math.min(220, W * 0.42);
    const barX = (W - barW) / 2;
    const remain = clamp(1 - this._elapsed / ROUND_SECONDS, 0, 1);
    const frenzy = this._isFrenzy();
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(barX, 12, barW, 12);
    // E6 Frenzy: the timer bar pulses gold in the last 10 seconds.
    ctx.fillStyle = frenzy
      ? (Math.floor(this._elapsed * 4) % 2 === 0 ? '#facc15' : '#f59e0b')
      : (remain > 0.33 ? '#b7f34a' : '#ef4444');
    ctx.fillRect(barX, 12, barW * remain, 12);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(Math.max(0, Math.ceil(ROUND_SECONDS - this._elapsed)) + 's', W / 2, 42);
    // E6 Frenzy label, else the E10 quest, under the timer.
    if (frenzy) {
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FRENZY! 2x points', W / 2, 60);
    } else if (this._quest) {
      const qg = PLATE_RUSH_GROUPS[this._quest.group];
      const got = Math.min(this._quest.count, this._correctByGroup[this._quest.group] || 0);
      const done = got >= this._quest.count;
      ctx.fillStyle = done ? '#b7f34a' : '#cbd5e1';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Quest: Catch ' + this._quest.count + ' ' + (qg ? qg.label : '') + ' (' + got + '/' + this._quest.count + ')', W / 2, 60);
    }
    // Hearts (top-right): canvas hearts, never emoji.
    const heartY = 22;
    for (let i = 0; i < MAX_HEARTS; i++) {
      const hx = W - 18 - i * 30;
      this._drawHeart(ctx, hx, heartY, 10, i < this.hearts ? '#ef4444' : 'rgba(255,255,255,0.18)');
    }
    // E11: a held combo shield shows as a small blue shield by the hearts.
    if (this._shield) {
      const sx = W - 18 - MAX_HEARTS * 30 - 16;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(sx, heartY - 10);
      ctx.lineTo(sx + 9, heartY - 7);
      ctx.lineTo(sx + 9, heartY + 2);
      ctx.quadraticCurveTo(sx + 9, heartY + 10, sx, heartY + 13);
      ctx.quadraticCurveTo(sx - 9, heartY + 10, sx - 9, heartY + 2);
      ctx.lineTo(sx - 9, heartY - 7);
      ctx.closePath();
      ctx.fill();
    }
    // Level label (top-right, under hearts).
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(LEVEL_NAMES[this.level] || '', W - 12, 46);
  }

  _drawHeart(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.9);
    ctx.bezierCurveTo(x - r * 1.3, y, x - r * 0.6, y - r, x, y - r * 0.3);
    ctx.bezierCurveTo(x + r * 0.6, y - r, x + r * 1.3, y, x, y + r * 0.9);
    ctx.fill();
  }

  _drawPlate(ctx) {
    const d = this._plateDims();
    const left = this._plateCX - d.plateW / 2;
    const top = d.plateY;
    // E7: plate squash — scale Y to 0.85 around the plate's bottom edge
    // for ~120 ms after a catch.
    ctx.save();
    if (this._plateSquash > 0) {
      const bottomY = top + d.plateH;
      ctx.translate(0, bottomY);
      ctx.scale(1, 0.85);
      ctx.translate(0, -bottomY);
    }
    const groups = this._sectionGroups();
    const n = groups.length;
    const secW = d.plateW / n;
    // Landed foods sit on the plate (visible progress).
    const perSection = {};
    for (const l of this._landed) {
      perSection[l.group] = (perSection[l.group] || 0) + 1;
    }
    for (let i = 0; i < n; i++) {
      const group = groups[i];
      const g = PLATE_RUSH_GROUPS[group];
      ctx.fillStyle = g.color;
      ctx.fillRect(left + secW * i, top, secW, d.plateH);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Full group name, never truncated: v13 sliced labels to 6 chars
      // ("Vegeta", "Protei"). The font shrinks until the whole name
      // fits the section (min 8 px at 4 sections, 7 px at 5 — the
      // 5-section plate on a narrow phone is tight, so the longest
      // names may bleed a couple of px into the next section).
      const label = g.label;
      const minLabelSize = n === 5 ? 7 : 8;
      let labelSize = 12;
      ctx.font = 'bold ' + labelSize + 'px sans-serif';
      const maxLabelW = secW - 4;
      try {
        while (labelSize > minLabelSize && ctx.measureText && ctx.measureText(label).width > maxLabelW) {
          labelSize -= 1;
          ctx.font = 'bold ' + labelSize + 'px sans-serif';
        }
      } catch (_e) { /* measureText unavailable: keep 12 px */ }
      ctx.fillText(label, left + secW * (i + 0.5), top + 10);
      // Mini icons of landed foods in this section.
      const landedHere = this._landed.filter(function (l) { return l.group === group; });
      const shown = landedHere.slice(n === 5 ? -2 : -3);
      const gap = n === 5 ? 13 : 16;
      for (let j = 0; j < shown.length; j++) {
        const sx = left + secW * (i + 0.5) + (j - (shown.length - 1) / 2) * gap;
        drawFoodIcon(ctx, shown[j].food, sx, top + d.plateH - 14, 11);
      }
    }
    // Plate rim.
    ctx.strokeStyle = '#b7f34a';
    ctx.lineWidth = 3;
    ctx.strokeRect(left, top, d.plateW, d.plateH);
    // Section flash: after a wrong-section bounce, outline the section
    // the food belonged in (lime, ~1.2 s); after a correct catch, flash
    // the caught section in its own group colour briefly (E7).
    if (this._flashSection && this._elapsed < this._flashSection.until) {
      const fi = groups.indexOf(this._flashSection.group);
      if (fi >= 0) {
        ctx.strokeStyle = this._flashSection.color || '#b7f34a';
        ctx.lineWidth = 4;
        ctx.strokeRect(left + secW * fi, top, secW, d.plateH);
      }
    }
    ctx.restore();
  }

  _drawFoods(ctx) {
    for (const f of this._foods) {
      ctx.save();
      if (f.bounced) ctx.globalAlpha = Math.max(0, f.fade);
      // E2: every falling food wears its group colour — the plate
      // sections are colour-coded, so matching by colour must work.
      // Healthy foods get a thick ring in their group colour, golden
      // keeps gold, junk gets a dark-grey ring with a small "!".
      let ring = null;
      if (f.kind === 'food' && f.group && PLATE_RUSH_GROUPS[f.group]) {
        ring = PLATE_RUSH_GROUPS[f.group].color;
      } else if (f.kind === 'golden') {
        ring = '#facc15';
      } else if (f.kind === 'junk') {
        ring = '#475569';
      }
      if (ring) {
        ctx.strokeStyle = ring;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawFoodIcon(ctx, f, f.x, f.y, f.r);
      if (f.kind === 'junk') {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', f.x + f.r + 8, f.y - f.r - 4);
      }
      // Name under the icon — the learning is in the name + group.
      // The label sits on a pill tinted the same group colour (E2).
      ctx.font = 'bold 12px sans-serif';
      const tw = ctx.measureText ? ctx.measureText(f.name).width : f.name.length * 7;
      ctx.fillStyle = ring || 'rgba(15,23,42,0.85)';
      ctx.fillRect(f.x - tw / 2 - 6, f.y + f.r + 2, tw + 12, 16);
      ctx.fillStyle = f.kind === 'golden' ? '#0b1226' : '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.name, f.x, f.y + f.r + 10);
      ctx.restore();
    }
  }

  _drawParticles(ctx) {
    for (const p of this._particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
  }

  _drawPopups(ctx) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of this._popups) {
      ctx.save();
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.fillStyle = p.color;
      ctx.font = 'bold ' + (p.size || 20) + 'px sans-serif';
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  _drawHint(ctx) {
    const W = this._w;
    ctx.fillStyle = 'rgba(11,18,38,0.85)';
    const tw = ctx.measureText ? ctx.measureText(this._hint.text).width : 160;
    const bw = Math.min(W - 24, tw + 28);
    ctx.fillRect((W - bw) / 2, this._plateDims().plateY - 64, bw, 30);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this._hint.text, W / 2, this._plateDims().plateY - 49);
  }

  // starRow: when true, the caller draws a row of stars at py+62, so
  // the text lines start 26 px lower (py+92) instead of py+66 — v13
  // drew stars ON the first line ("Score: 20" was hidden behind a star).
  _overlayPanel(ctx, title, lines, buttons, starRow) {
    const W = this._w;
    const H = this._h;
    ctx.fillStyle = 'rgba(5,8,20,0.72)';
    ctx.fillRect(0, 0, W, H);
    const pw = Math.min(W - 32, 420);
    const lineTop = starRow ? 92 : 66;
    const ph = Math.min(H - 40, 96 + lines.length * 24 + (starRow ? 26 : 0) + 150);
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    ctx.fillStyle = '#16213a';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#b7f34a';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, W / 2, py + 34);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#cbd5e1';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], W / 2, py + lineTop + i * 22);
    }
    return { px: px, py: py, pw: pw, ph: ph };
  }

  _drawButton(ctx, b) {
    ctx.fillStyle = b.primary ? '#b7f34a' : '#334155';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = b.primary ? '#84cc16' : '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = b.primary ? '#0b1226' : '#f8fafc';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
  }

  _drawMenu(ctx) {
    const W = this._w;
    const best = this.save.best[this.level] || 0;
    const panel = this._overlayPanel(ctx, 'Plate Rush', [
      'Catch foods in the right part of your plate!',
      'Slide the plate: drag, mouse, or arrow keys.',
      'Dodge the sometimes foods — they cost a heart.',
      'Golden apple +25 · Water refills a heart.',
      LEVEL_NAMES[this.level] + (best ? '   Best: ' + best : ''),
    ], []);
    this._buttons = [];
    // Level chips.
    const chipW = 44;
    const gap = 8;
    const totalW = 5 * chipW + 4 * gap;
    let cx = (W - totalW) / 2;
    const chipY = panel.py + panel.ph - 108;
    for (let lv = 1; lv <= 5; lv++) {
      const locked = lv > this.save.unlocked;
      const b = {
        id: 'level-' + lv, x: cx, y: chipY, w: chipW, h: 34,
        label: 'L' + lv + (locked ? ' x' : ''), primary: lv === this.level,
        action: 'level-' + lv,
      };
      this._buttons.push(b);
      ctx.fillStyle = locked ? '#334155' : (lv === this.level ? '#b7f34a' : '#1e293b');
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = lv === this.level ? '#84cc16' : '#64748b';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = locked ? '#94a3b8' : (lv === this.level ? '#0b1226' : '#f8fafc');
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
      cx += chipW + gap;
    }
    const playBtn = {
      id: 'play', x: W / 2 - 90, y: panel.py + panel.ph - 62, w: 180, h: 46,
      label: 'PLAY', primary: true, action: 'play',
    };
    this._buttons.push(playBtn);
    this._drawButton(ctx, playBtn);
  }

  _drawResult(ctx) {
    const r = this._result || { score: 0, stars: 1, served: 0, coins: 0, fact: '' };
    const W = this._w;
    const bestGroupLabel = r.bestGroup && PLATE_RUSH_GROUPS[r.bestGroup]
      ? PLATE_RUSH_GROUPS[r.bestGroup].label
      : null;
    const lines = [
      'Score: ' + r.score + '   ·   Plates served: ' + r.served,
      'Coins earned: +' + r.coins,
      bestGroupLabel ? 'You filled ' + bestGroupLabel + ' best!' : 'You filled your plate!',
      'Food fact: ' + r.fact,
    ];
    if (r.questDone) lines.push('Quest complete! +10 bonus coins');
    const panel = this._overlayPanel(ctx, 'Round over!', lines, [], true);
    // Stars (drawn, gold for earned, grey for missing). They sit in
    // the reserved row at py+62 — the score line starts at py+92 now,
    // so no star can cover any text.
    const starY = panel.py + 62;
    for (let i = 0; i < 3; i++) {
      this._drawStar(ctx, W / 2 + (i - 1) * 52, starY, 18, i < r.stars ? '#fbbf24' : 'rgba(255,255,255,0.2)');
    }
    this._buttons = [];
    const againBtn = {
      id: 'again', x: W / 2 - 90, y: panel.py + panel.ph - 62, w: 180, h: 46,
      label: 'PLAY AGAIN', primary: true, action: 'play',
    };
    this._buttons.push(againBtn);
    this._drawButton(ctx, againBtn);
  }

  _drawStar(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r : r * 0.45;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  _drawPaused(ctx) {
    const W = this._w;
    const panel = this._overlayPanel(ctx, 'Paused', [
      'Take a breath — your plate is waiting.',
      'Score: ' + this.score + '   ·   ' + Math.max(0, Math.ceil(ROUND_SECONDS - this._elapsed)) + 's left',
    ], []);
    this._buttons = [];
    const resumeBtn = {
      id: 'resume', x: W / 2 - 90, y: panel.py + panel.ph - 62, w: 180, h: 46,
      label: 'RESUME', primary: true, action: 'resume',
    };
    this._buttons.push(resumeBtn);
    this._drawButton(ctx, resumeBtn);
  }

  _clickButton(x, y) {
    for (const b of this._buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        this._sfx('click');
        if (b.action === 'play') this.startRound(this.level);
        else if (b.action === 'resume') this.resume();
        else if (b.action && b.action.indexOf('level-') === 0) {
          this.selectLevel(parseInt(b.action.slice(6), 10));
        }
        return true;
      }
    }
    return false;
  }

  // Test/deep-link helper: current plate geometry for the harness.
  getPlate() {
    const d = this._plateDims();
    return {
      cx: this._plateCX, w: d.plateW, h: d.plateH, top: d.plateY,
      sectionCenter: (function (self) {
        return function (g) { return self._sectionCenter(g); };
      })(this),
    };
  }
}
