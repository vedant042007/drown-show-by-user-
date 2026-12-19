"use strict";
/* ============================================================
   FILE: js/helpers.js
   SMALL HELPERS - $(id) shortcut, seeded random numbers, easing curve.
   Needs (loaded before): nothing
   ============================================================ */

const $ = id => document.getElementById(id);

/* =====================================================================
   2. SMALL HELPERS
   ===================================================================== */
// Random numbers that repeat the same way every run (so the show is stable)
let seed = 7;
function random() {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randomBetween = (a, b) => a + (b - a) * random();
const randomBell = () => Math.sqrt(-2 * Math.log(random() + 1e-9)) * Math.cos(6.2832 * random());
const clamp01 = x => Math.min(1, Math.max(0, x));
// Smooth 0 -> 1 curve (slow start, slow end)
function smooth(x) {
  x = clamp01(x);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

