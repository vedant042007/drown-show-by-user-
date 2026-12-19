"use strict";
/* ============================================================
   FILE: js/text-points.js
   NAME -> DRONE LETTERS - letter shapes (GLYPHS) and textToPoints(). Add new characters in GLYPHS.
   Needs (loaded before): helpers.js
   ============================================================ */

/* =====================================================================
   3. NAME -> DRONE LETTERS
   Each letter is drawn with lines on a grid 4 wide and 6 tall.
   ===================================================================== */
const ROUND = "1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0";
const P_SHAPE = "0,6 0,0 3,0 4,1 4,2 3,3 0,3";
const GLYPHS = {
  A: ["0,6 2,0 4,6", ".7,4 3.3,4"], B: [P_SHAPE, "3,3 4,4 4,5 3,6 0,6"],
  C: ["4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5"], D: ["0,0 0,6 2.5,6 4,4.5 4,1.5 2.5,0 0,0"],
  E: ["4,0 0,0 0,6 4,6", "0,3 3,3"], F: ["4,0 0,0 0,6", "0,3 3,3"],
  G: ["4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3.5 2.5,3.5"], H: ["0,0 0,6", "4,0 4,6", "0,3 4,3"],
  I: ["1,0 3,0", "2,0 2,6", "1,6 3,6"], J: ["4,0 4,5 3,6 1,6 0,5"],
  K: ["0,0 0,6", "4,0 0,3.5", "1.3,2.6 4,6"], L: ["0,0 0,6 4,6"],
  M: ["0,6 0,0 2,3 4,0 4,6"], N: ["0,6 0,0 4,6 4,0"], O: [ROUND], P: [P_SHAPE],
  Q: [ROUND, "2.5,4.5 4,6"], R: [P_SHAPE, "2,3 4,6"],
  S: ["4,1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,5"], T: ["0,0 4,0", "2,0 2,6"],
  U: ["0,0 0,5 1,6 3,6 4,5 4,0"], V: ["0,0 2,6 4,0"], W: ["0,0 1,6 2,3 3,6 4,0"],
  X: ["0,0 4,6", "4,0 0,6"], Y: ["0,0 2,3 4,0", "2,3 2,6"], Z: ["0,0 4,0 0,6 4,6"],
  "0": [ROUND], "1": ["1,1 2,0 2,6", "1,6 3,6"], "2": ["0,1 1,0 3,0 4,1 4,2 0,6 4,6"],
  "3": ["0,1 1,0 3,0 4,1 4,2 3,3 1.5,3", "3,3 4,4 4,5 3,6 1,6 0,5"], "4": ["3,6 3,0 0,4 4,4"],
  "5": ["4,0 0,0 0,3 3,3 4,4 4,5 3,6 0,6"], "6": ["4,.5 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,4 3,3 0,3"],
  "7": ["0,0 4,0 1.5,6"], "8": ["1,3 0,2 0,1 1,0 3,0 4,1 4,2 3,3 1,3 0,4 0,5 1,6 3,6 4,5 4,4 3,3"],
  "9": ["4,3 1,3 0,2 0,1 1,0 3,0 4,1 4,5 3,6 1,6"], "-": ["1,3 3,3"], "!": ["2,0 2,4.2", "2,6 2,6"],
  ".": ["2,6 2,6"], "\u2665": ["2,6 0,3 0,1 1,0 2,1 3,0 4,1 4,3 2,6"]
};

// Returns the point on a polyline (list of [x,y]) after walking `distance` along it
function pointAlong(line, distance) {
  for (let i = 1; i < line.length; i++) {
    const [x1, y1] = line[i - 1], [x2, y2] = line[i];
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (distance <= length || i === line.length - 1) {
      const f = length === 0 ? 0 : Math.min(1, distance / length);
      return [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f];
    }
    distance -= length;
  }
  return line[0];
}

// Turns text into a flat list [x, y, x, y ...] of drone positions, centred on (0, 0)
function textToPoints(text, height) {
  const chars = [...text.toUpperCase()].slice(0, 24).filter(c => GLYPHS[c] || c === " ");
  if (!chars.length) return [];

  const unit = height / 6;        // size of one grid square
  const spacing = 0.78 * unit;    // distance between neighbouring drones
  const points = [];
  const addPoint = (x, y) => {    // skip points that sit too close to an existing one
    if (!points.some(p => Math.hypot(p[0] - x, p[1] - y) < 0.7 * spacing)) points.push([x, y]);
  };

  let x = 0;
  chars.forEach((char, index) => {
    if (index > 0) x += 1.6 * unit;                    // gap between letters
    if (char === " ") { x += 2.6 * unit; return; }
    for (const stroke of GLYPHS[char]) {
      const line = stroke.split(" ")
                         .map(pair => pair.split(",").map(Number))
                         .map(([gx, gy]) => [x + gx * unit, gy * unit]);
      let length = 0;
      for (let i = 1; i < line.length; i++) length += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      if (length === 0) { addPoint(...line[0]); continue; }
      const steps = Math.floor(length / spacing);
      for (let k = 0; k <= steps; k++) addPoint(...pointAlong(line, k * spacing));
      if (length - steps * spacing > spacing * 0.4) addPoint(...pointAlong(line, length));
    }
    x += 4 * unit;
  });

  // flip y (screen y goes down, world y goes up) and centre everything
  const flipped = points.map(([px, py]) => [px, height / 2 - py]);
  const xs = flipped.map(p => p[0]), ys = flipped.map(p => p[1]);
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
  return flipped.flatMap(([px, py]) => [px - centerX, py - centerY]);
}

