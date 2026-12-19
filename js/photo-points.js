"use strict";
/* ============================================================
   FILE: js/photo-points.js
   PHOTO -> DRONE POINTS - person detection, blur/cleanup, photoToPoints().
   Needs (loaded before): helpers.js, config.js
   ============================================================ */

/* =====================================================================
   4. PHOTO -> DRONE POINTS
   Steps: find the person -> crop -> boost contrast -> place drones
   where the picture is bright (more drones = brighter area).
   ===================================================================== */

// Blurs a list of numbers (an image channel) by averaging neighbours
function boxBlur(values, w, h, radius, passes) {
  const clampTo = (v, max) => (v < 0 ? 0 : v > max ? max : v);
  const size = 2 * radius + 1;
  let current = values;
  for (let pass = 0; pass < passes; pass++) {
    const horizontal = new Float32Array(values.length), result = new Float32Array(values.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) sum += current[y * w + clampTo(x + k, w - 1)];
        horizontal[y * w + x] = sum / size;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) sum += horizontal[clampTo(y + k, h - 1) * w + x];
        result[y * w + x] = sum / size;
      }
    }
    current = result;
  }
  return current;
}

// Grows (useMax = true) or shrinks (useMax = false) the white area of a 0/255 mask
function growOrShrink(mask, w, h, radius, useMax) {
  const clampTo = (v, max) => (v < 0 ? 0 : v > max ? max : v);
  const pick = (a, b) => (useMax ? Math.max(a, b) : Math.min(a, b));
  const start = useMax ? 0 : 255;
  const horizontal = new Uint8Array(mask.length), result = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = start;
      for (let k = -radius; k <= radius; k++) v = pick(v, mask[y * w + clampTo(x + k, w - 1)]);
      horizontal[y * w + x] = v;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = start;
      for (let k = -radius; k <= radius; k++) v = pick(v, horizontal[clampTo(y + k, h - 1) * w + x]);
      result[y * w + x] = v;
    }
  }
  return result;
}

// Guesses which pixels are the person: paints the background from the edges
// (same colour = background), then cleans the result. Returns 255 = person.
function findPerson(ctx, w, h) {
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const channels = [0, 1, 2].map(c => {
    const values = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) values[i] = rgba[4 * i + c];
    return boxBlur(values, w, h, 1, 2);
  });
  const isBackground = new Uint8Array(w * h);

  // start painting from 36 points around the border
  const seeds = [];
  for (let k = 0; k <= 8; k++) {
    const f = k / 8;
    seeds.push([Math.round(f * (w - 1)), 0], [Math.round(f * (w - 1)), h - 1],
               [0, Math.round(f * (h - 1))], [w - 1, Math.round(f * (h - 1))]);
  }
  for (const [sx, sy] of seeds) {
    const start = sy * w + sx;
    if (isBackground[start]) continue;
    const ref = channels.map(c => c[start]);
    const todo = [start];
    while (todo.length) {
      const p = todo.pop();
      if (isBackground[p]) continue;
      const difference = Math.abs(channels[0][p] - ref[0]) + Math.abs(channels[1][p] - ref[1]) + Math.abs(channels[2][p] - ref[2]);
      if (difference > 48) continue;       // colour too different -> not background
      isBackground[p] = 1;
      const x = p % w, y = (p / w) | 0;
      if (x > 0) todo.push(p - 1);
      if (x < w - 1) todo.push(p + 1);
      if (y > 0) todo.push(p - w);
      if (y < h - 1) todo.push(p + w);
    }
  }

  // person = not background, then remove tiny specks (majority vote in a 5x5 square)
  const person = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) person[i] = isBackground[i] ? 0 : 255;
  const voted = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let count = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy));
          if (person[yy * w + xx]) count++;
        }
      }
      voted[y * w + x] = count > 12 ? 255 : 0;
    }
  }
  // fill small holes, then smooth the edges
  let cleaned = growOrShrink(growOrShrink(voted, w, h, 3, true), w, h, 3, false);
  cleaned = growOrShrink(growOrShrink(cleaned, w, h, 1, false), w, h, 1, true);
  return cleaned;
}

const DITHER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]; // for soft shading

// Main function: image -> { x,y,z of every drone, brightness of every drone }
function photoToPoints(img) {
  // 1. draw the photo on a canvas (max 900 px)
  const scale = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
  let w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;

  // 2. find the person on a small copy (faster), then enlarge the answer
  let person = null;
  try {
    const sw = Math.max(2, Math.round(w * Math.min(1, 320 / Math.max(w, h))));
    const sh = Math.max(2, Math.round(h * Math.min(1, 320 / Math.max(w, h))));
    const small = document.createElement("canvas");
    small.width = sw; small.height = sh;
    const smallCtx = small.getContext("2d", { willReadFrequently: true });
    smallCtx.drawImage(canvas, 0, 0, sw, sh);
    const smallMask = findPerson(smallCtx, sw, sh);
    let count = 0;
    smallMask.forEach(v => { if (v > 127) count++; });
    const share = count / (sw * sh);
    if (share >= 0.08 && share <= 0.97) {          // only trust a believable result
      person = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          person[y * w + x] = smallMask[Math.min(sh - 1, (y * sh / h) | 0) * sw + Math.min(sw - 1, (x * sw / w) | 0)] > 127 ? 1 : 0;
        }
      }
    }
  } catch (e) { /* if anything fails we use an oval instead */ }

  // 3. crop around the person (or the whole photo if none was found)
  let left = 0, top = 0, right = w, bottom = h;
  if (person) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (person[y * w + x]) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
      }
    }
    const pad = Math.floor(0.03 * Math.max(w, h));
    left = Math.max(0, minX - pad); top = Math.max(0, minY - pad);
    right = Math.min(w, maxX + 1 + pad); bottom = Math.min(h, maxY + 1 + pad);
  }
  const cw = right - left, ch = bottom - top;
  const brightness = new Float32Array(cw * ch), inside = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = 4 * ((y + top) * w + x + left);
      brightness[y * cw + x] = (0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]) / 255;
      const inOval = ((x - cw / 2) / (cw / 2)) ** 2 + ((y - ch / 2) / (ch / 2)) ** 2 <= 1;
      inside[y * cw + x] = person ? person[(y + top) * w + x + left] : (inOval ? 1 : 0);
    }
  }
  w = cw; h = ch;

  // 4. boost contrast: stretch the range, then add back local detail
  const percentile = (list, p) => {
    const sorted = Float32Array.from(list).sort();
    return sorted[Math.min(sorted.length - 1, Math.floor(p / 100 * (sorted.length - 1)))];
  };
  const personBrightness = [];
  for (let i = 0; i < w * h; i++) if (inside[i]) personBrightness.push(brightness[i]);
  const dark = percentile(personBrightness, 2), light = percentile(personBrightness, 98);
  let tone = brightness.map(v => clamp01((v - dark) / Math.max(light - dark, 1e-3)));
  const sigma = Math.max(w, h) / 45;
  const blurred = boxBlur(tone, w, h, Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2)), 3);
  tone = tone.map((v, i) => clamp01(v + 1.1 * (v - blurred[i])));
  const personTone = [];
  for (let i = 0; i < w * h; i++) if (inside[i]) personTone.push(tone[i]);
  const cutoff = percentile(personTone, 16);   // darkest 16% gets no drones

  // 5. place drones on a honeycomb grid; spacing is tuned until we have ~DRONE_COUNT
  function placeDrones(spacing, output) {
    const rowHeight = spacing * 0.8660254, rows = Math.floor(h / rowHeight) + 1, columns = Math.floor(w / spacing) + 2;
    let count = 0;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const x = col * spacing + (row % 2) * spacing * 0.5, y = row * rowHeight;
        if (!(x < w - 1 && y < h - 1)) continue;
        const i = (y | 0) * w + (x | 0);
        if (inside[i] && tone[i] + (DITHER[row % 4][col % 4] / 16 - 0.5) * 0.35 > cutoff) {
          count++;
          if (output) output.push([x, y, tone[i]]);
        }
      }
    }
    return count;
  }
  let tooMany = 1, enough = Math.max(w, h);       // binary search for the spacing
  for (let i = 0; i < 28; i++) {
    const middle = (tooMany + enough) / 2;
    if (placeDrones(middle) > DRONE_COUNT) tooMany = middle; else enough = middle;
  }
  const dots = [];
  placeDrones(enough, dots);

  // 6. convert to 3D: centre it, scale to height ~1.18, add a little face-like depth
  const worldScale = Math.min(1.18 / h, 0.9 / w);
  let xs = dots.map(d => (d[0] - w / 2) * worldScale), ys = dots.map(d => -(d[1] - h / 2) * worldScale);
  const midX = (Math.max(...xs) + Math.min(...xs)) / 2, midY = (Math.max(...ys) + Math.min(...ys)) / 2;
  xs = xs.map(v => v - midX); ys = ys.map(v => v - midY);
  const maxX = Math.max(...xs.map(Math.abs), 1e-3), maxY = Math.max(...ys.map(Math.abs), 1e-3);
  const xyz = [], bright = [];
  dots.forEach((dot, i) => {
    const nx = xs[i] / maxX, ny = ys[i] / maxY;
    const bulge = 0.11 * Math.sqrt(clamp01(1 - 0.55 * nx * nx - 0.35 * ny * ny));
    xyz.push(xs[i], ys[i], -(bulge + 0.035 * dot[2]));
    bright.push(0.45 + 0.55 * clamp01(dot[2]));
  });
  return { xyz, bright };
}

