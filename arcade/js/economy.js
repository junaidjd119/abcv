// economy.js — GymTranning Arcade shared coins wallet.
// Both arcade games (Plate Rush, Move Master) read/write the SAME coin
// balance through this module.
// Single storage key: 'ge_gym_coins'. No other module may read/write that
// key directly. The legacy 'ge_points' migration lives in the arcade shell
// (arcade-shell.js runs it first at boot); it is untouched here.
// Safe in browsers without localStorage (in-memory fallback).

const COINS_KEY = 'ge_gym_coins';

let memCoins = 0;
let storageOK = true;

function storageGet() {
  try {
    return localStorage.getItem(COINS_KEY);
  } catch (e) {
    storageOK = false;
    return null;
  }
}

function storageSet(value) {
  try {
    localStorage.setItem(COINS_KEY, String(value));
  } catch (e) {
    storageOK = false;
  }
}

export function loadCoins() {
  const raw = storageGet();
  if (raw === null) {
    // Key absent while storage works (e.g. the shell's Clear Save removed
    // it): the in-memory cache is stale and must NOT resurrect the old
    // balance — reset it. When storage itself is broken (storageOK false)
    // the cache is the only copy, so keep it.
    if (storageOK) memCoins = 0;
    return memCoins;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  memCoins = Math.floor(n);
  return memCoins;
}

export function saveCoins(total) {
  memCoins = Math.max(0, Math.floor(total) || 0);
  storageSet(memCoins);
  return memCoins;
}

export function addCoins(amount) {
  const total = loadCoins() + (Math.floor(amount) || 0);
  return saveCoins(total);
}

export function getCoins() {
  return loadCoins();
}

export function storageAvailable() {
  return storageOK;
}
