"use strict";
/* ============================================================
   FILE: js/show.js
   THE SHOW - createShow(): timeline, 3D drawing, glow layer, recording frame, main loop.
   Needs (loaded before): helpers.js, config.js, text-points.js, photo-points.js, fireworks.js
   ============================================================ */

/* =====================================================================
   6. THE SHOW
   createShow(photoData, letters) starts the animation and returns
   { pause, restart, stop, isPaused }.
   ===================================================================== */
function createShow(photo, letters) {
  const portraitCount = photo.bright.length;
  const letterCount = letters.length / 2;
  const N = portraitCount + letterCount;            // total number of drones

  // --- canvases ---
  const droneCanvas = $("droneLayer"), fireCanvas = $("fireLayer"), glowCanvas = $("glowLayer"), skylineCanvas = $("skylineLayer");
  const droneCtx = droneCanvas.getContext("2d"), fireCtx = fireCanvas.getContext("2d");
  const glowCtx = glowCanvas.getContext("2d"), skylineCtx = skylineCanvas.getContext("2d");
  let W, H, scale, dotSize, avoidBox, fireworks;     // filled in by resize()

  // --- per-drone data that never changes (random start, swirl, ball) ---
  const F32 = n => new Float32Array(n);
  const groundPos = F32(3 * N), swirlRadius = F32(N), swirlAngle = F32(N), swirlHeight = F32(N), wobble = F32(N);
  const launchDelay = F32(N), sphereDelay = F32(N);                      // each drone leaves at its own moment
  const launchArc = F32(3 * N), sphereArc = F32(3 * N), portraitArc = F32(3 * N);  // curved flight paths
  const swarmColor = F32(3 * N), ballPoint = F32(3 * N);
  seed = 7;
  for (let i = 0; i < N; i++) {
    groundPos[3 * i] = randomBetween(-0.5, 0.5); groundPos[3 * i + 1] = -0.8 + randomBetween(0, 0.02); groundPos[3 * i + 2] = randomBetween(-0.25, 0.5);
    let a = randomBell(), b = randomBell(), c = randomBell();
    const len = Math.hypot(a, b, c) || 1, spread = Math.cbrt(random());
    a = a / len * spread * 0.52; b = b / len * spread * 0.5; c = c / len * spread * 0.36;
    swirlRadius[i] = Math.hypot(a, c); swirlAngle[i] = Math.atan2(c, a); swirlHeight[i] = b;
    wobble[i] = randomBetween(0, 6.283); launchDelay[i] = random(); sphereDelay[i] = random();
    for (let k = 0; k < 3; k++) { launchArc[3 * i + k] = randomBell() * 0.05; sphereArc[3 * i + k] = randomBell() * 0.18; portraitArc[3 * i + k] = randomBell() * 0.22; }
    // random pastel colour for the swarm (rainbow, sometimes icy white-blue)
    const hue = random() * 6, frac = hue - Math.floor(hue), q = 1 - 0.38 * frac, t = 1 - 0.38 * (1 - frac), p = 0.62;
    const rgb = [[1, t, p], [q, 1, p], [p, 1, t], [p, q, 1], [t, p, 1], [1, p, q]][Math.floor(hue) % 6];
    if (random() < 0.4) { rgb[0] = 0.8; rgb[1] = 0.9; rgb[2] = 1; }
    swarmColor.set(rgb, 3 * i);
  }
  // Ball: spread points evenly over a sphere (Fibonacci spiral), then sort rows so they match the portrait order
  const rowsInBall = Math.max(20, Math.floor(Math.sqrt(N) * 0.8));
  const ball = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + 0.5) / N, ring = Math.acos(y), around = Math.PI * (1 + Math.sqrt(5)) * (i + 0.5);
    const x = Math.sin(ring) * Math.cos(around), z = Math.sin(ring) * Math.sin(around);
    ball.push([Math.floor((1 - y) / 2 * (rowsInBall - 0.001)), Math.atan2(x, z), x, y, z]);
  }
  ball.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  ball.forEach((p, i) => { ballPoint[3 * i] = p[2]; ballPoint[3 * i + 1] = p[3]; ballPoint[3 * i + 2] = p[4]; });

  // --- per-drone data that depends on the screen shape (final picture) ---
  const finalPos = F32(3 * N), finalColor = F32(3 * N), finalBright = F32(N), finalDelay = F32(N);
  const isLetter = new Uint8Array(N);

  // Puts the portrait and the name on screen: side by side on wide screens, name below on tall ones
  function layoutFinalPicture() {
    const P = photo.xyz;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, sumX = 0;
    for (let i = 0; i < portraitCount; i++) {
      minX = Math.min(minX, P[3 * i]); maxX = Math.max(maxX, P[3 * i]);
      minY = Math.min(minY, P[3 * i + 1]); maxY = Math.max(maxY, P[3 * i + 1]); sumX += P[3 * i];
    }
    const photoW = maxX - minX, photoH = maxY - minY, gap = letterCount ? 0.2 : 0;
    let textW = 0, textH = 0, textScale = 1;
    if (letterCount) {
      const lx = letters.filter((_, i) => i % 2 === 0), ly = letters.filter((_, i) => i % 2 === 1);
      textW = Math.max(...lx) - Math.min(...lx); textH = Math.max(...ly) - Math.min(...ly);
    }
    const baseScale = Math.min(W, H * 9 / 16), tallScreen = W / H < 0.85;
    if (letterCount) {                                  // shrink the name if it does not fit
      if (!tallScreen) { const room = 0.96 * W / (baseScale * 1.1) - photoW - gap; if (textW > room) textScale = Math.max(0.55, room / textW); }
      else if (textW > photoW * 1.15) textScale = photoW * 1.15 / textW;
      textW *= textScale; textH *= textScale;
    }
    let photoShiftX, photoShiftY = 0, textCenterX, textCenterY;
    if (!tallScreen) {                                  // wide: [portrait] [name]
      const total = photoW + gap + textW, leftEdge = -total / 2;
      scale = Math.min(baseScale, 0.96 * W / (total * 1.1));
      const photoLeansLeft = sumX / portraitCount <= (minX + maxX) / 2 + 1e-4;
      if (photoLeansLeft) { photoShiftX = leftEdge - minX; textCenterX = leftEdge + photoW + gap + textW / 2; }
      else { photoShiftX = leftEdge + textW + gap - minX; textCenterX = leftEdge + textW / 2; }
      textCenterY = (minY + maxY) / 2;
    } else {                                            // tall: [portrait] above [name]
      const total = photoH + gap + textH, halfTotal = total / 2;
      scale = Math.min(0.96 * W / (Math.max(photoW, textW) * 1.1), 0.9 * H / (total * 1.1));
      photoShiftX = -(minX + maxX) / 2; photoShiftY = halfTotal - maxY;
      textCenterX = 0; textCenterY = -halfTotal + textH / 2;
    }

    // list every drone's final spot, then sort them top-to-bottom, left-to-right
    const spots = [];   // [x, y, z, indexInSource, isLetter]
    for (let i = 0; i < portraitCount; i++) spots.push([P[3 * i] + photoShiftX, P[3 * i + 1] + photoShiftY + 0.03, P[3 * i + 2], i, 0]);
    for (let i = 0; i < letterCount; i++) spots.push([letters[2 * i] * textScale + textCenterX, letters[2 * i + 1] * textScale + textCenterY, -0.08, i, 1]);
    const top = Math.max(...spots.map(s => s[1])), bottom = Math.min(...spots.map(s => s[1]));
    const rowOf = s => Math.floor((top - s[1]) / (top - bottom + 1e-6) * (rowsInBall - 0.001));
    spots.sort((a, b) => rowOf(a) - rowOf(b) || a[0] - b[0]);
    const letterXs = spots.filter(s => s[4]).map(s => s[0]);
    const letterLeft = Math.min(...letterXs), letterRight = Math.max(...letterXs);

    seed = 99;
    spots.forEach((s, i) => {
      finalPos.set([s[0], s[1], s[2]], 3 * i);
      isLetter[i] = s[4];
      if (s[4]) {                                       // letters: gold, arrive left to right
        finalColor.set(NAME_COLOR, 3 * i); finalBright[i] = 1;
        finalDelay[i] = 0.3 + 0.62 * (s[0] - letterLeft) / (letterRight - letterLeft + 1e-6) + 0.08 * random();
      } else {                                          // portrait: warm, arrive top to bottom
        finalColor.set(WARM_COLOR, 3 * i); finalBright[i] = photo.bright[s[3]];
        finalDelay[i] = 0.72 * (top - s[1]) / (top - bottom + 1e-6) + 0.28 * random();
      }
    });

    // rectangle where fireworks must not explode (over the picture)
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < N; i++) {
      const k = CAMERA_DISTANCE / (CAMERA_DISTANCE + finalPos[3 * i + 2]);
      const sx = W / 2 + finalPos[3 * i] * k * scale, sy = H * 0.47 - finalPos[3 * i + 1] * k * scale;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    const margin = 0.1 * Math.min(W, H);
    avoidBox = [x0 - margin, y0 - margin, x1 + margin, y1 + margin];
  }

  // --- movement for each stage of the timeline ---
  const fromPos = F32(3 * N), toPos = F32(3 * N), pos = F32(3 * N);   // pos = where every drone is right now

  function swirlPositions(out, t) {                     // drones circle around a slowly moving centre
    const cx = 0.12 * Math.sin(0.5 * t), cy = 0.06 * Math.sin(0.37 * t) + 0.02;
    for (let i = 0; i < N; i++) {
      const angle = swirlAngle[i] + 0.55 / (0.22 + swirlRadius[i]) * t;   // inner drones spin faster
      out[3 * i] = swirlRadius[i] * Math.cos(angle) + cx;
      out[3 * i + 1] = swirlHeight[i] + 0.04 * Math.sin(1.7 * t + wobble[i]) + cy;
      out[3 * i + 2] = swirlRadius[i] * Math.sin(angle);
    }
  }
  function ballPositions(out, t) {                      // rotating (and slightly tilted) breathing ball
    const radius = 0.355 * (1 + 0.012 * Math.sin(2.2 * t)), turn = 0.75 * t, tilt = 0.32;
    for (let i = 0; i < N; i++) {
      const px = ballPoint[3 * i], py = ballPoint[3 * i + 1], pz = ballPoint[3 * i + 2];
      const x = px * Math.cos(turn) + pz * Math.sin(turn), z = -px * Math.sin(turn) + pz * Math.cos(turn);
      out[3 * i] = x * radius;
      out[3 * i + 1] = (py * Math.cos(tilt) - z * Math.sin(tilt)) * radius + 0.03;
      out[3 * i + 2] = (py * Math.sin(tilt) + z * Math.cos(tilt)) * radius;
    }
  }
  // Moves every drone from `from` to `to`; each leaves at its own delay and flies a small curve
  function blend(from, to, progress, delays, arcs, spread) {
    for (let i = 0; i < N; i++) {
      const e = smooth((progress - delays[i] * spread) / (1 - spread)), bump = Math.sin(Math.PI * e);
      for (let k = 0; k < 3; k++) { const j = 3 * i + k; pos[j] = from[j] + (to[j] - from[j]) * e + arcs[j] * bump; }
    }
  }
  function updatePositions(t) {
    if (t < LAUNCH_END) { swirlPositions(toPos, t); blend(groundPos, toPos, t / LAUNCH_END, launchDelay, launchArc, 0.7); }
    else if (t < SWIRL_END) swirlPositions(pos, t);
    else if (t < SPHERE_END) { swirlPositions(fromPos, t); ballPositions(toPos, t); blend(fromPos, toPos, (t - SWIRL_END) / (SPHERE_END - SWIRL_END), sphereDelay, sphereArc, 0.6); }
    else if (t < BALL_END) ballPositions(pos, t);
    else if (t < PORTRAIT_END) { ballPositions(fromPos, t); blend(fromPos, finalPos, (t - BALL_END) / (PORTRAIT_END - BALL_END), finalDelay, portraitArc, 0.65); }
    else for (let i = 0; i < N; i++) {                  // final picture: tiny floating motion
      pos[3 * i] = finalPos[3 * i] + 0.0015 * Math.sin(2 * t + wobble[i]);
      pos[3 * i + 1] = finalPos[3 * i + 1] + 0.0015 * Math.cos(2.3 * t + 2 * wobble[i]);
      pos[3 * i + 2] = finalPos[3 * i + 2];
    }
  }

  // --- screen size, stars, skyline ---
  let stars = [];
  const colorStrings = [];                              // 16 levels per colour channel, made once
  for (let i = 0; i < 4096; i++) colorStrings.push(`rgb(${(i >> 8 & 15) * 17},${(i >> 4 & 15) * 17},${(i & 15) * 17})`);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const shrink = Math.min(1, Math.sqrt(1.4e6 / (innerWidth * dpr * innerHeight * dpr)));   // limit pixels for speed
    W = Math.round(innerWidth * dpr * shrink) & ~1; H = Math.round(innerHeight * dpr * shrink) & ~1;
    [droneCanvas, fireCanvas, skylineCanvas].forEach(c => { c.width = W; c.height = H; });
    glowCanvas.width = Math.ceil(W / 6); glowCanvas.height = Math.ceil(H / 6);
    layoutFinalPicture();
    dotSize = Math.max(1, Math.round(scale / 720 * 1.1)) * 1.6 + 1;

    seed = 5;
    stars = [];
    for (let i = 0; i < Math.floor(W * H / 5200); i++) stars.push([randomBetween(2, W - 2), randomBetween(2, H * 0.78), randomBetween(25, 120), randomBetween(0, 6.28)]);

    const ground = Math.floor(H * 0.965);               // city silhouette with lit windows
    for (let x = 0; x < W;) {
      const bw = randomBetween(0.035, 0.09) * W, bh = randomBetween(0.012, 0.055) * H;
      skylineCtx.fillStyle = "#020206"; skylineCtx.fillRect(x, ground - bh, bw, H - ground + bh);
      skylineCtx.fillStyle = "rgba(255,200,120,.75)";
      const stepY = Math.max(6, H * 0.008), stepX = Math.max(6, W * 0.012), windowSize = Math.max(1, W / 360);
      for (let wy = ground - bh + 6; wy < ground - 4; wy += stepY)
        for (let wx = x + 4; wx < x + bw - 4; wx += stepX) if (random() < 0.12) skylineCtx.fillRect(wx, wy, windowSize, windowSize);
      x += bw + randomBetween(0, 0.01) * W;
    }
    skylineCtx.fillStyle = "#020206"; skylineCtx.fillRect(0, ground + H * 0.012, W, H);
    if (!fireworks) fireworks = new Fireworks(() => ({ width: W, height: H, avoidBox }));
  }

  // --- draw one frame ---
  function drawFrame(t, dt) {
    updatePositions(t);
    // slow camera sway once the picture has formed
    const sway = smooth((t - BALL_END - 1) / 3);
    const yaw = 0.17 * Math.sin(0.55 * (t - BALL_END)) * sway + 0.05 * Math.sin(0.4 * t), pitch = 0.04 * Math.sin(0.43 * t) * sway;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw), cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const toWarm = smooth((t - 4.6) / 1.8);             // swarm colours fade to warm gold
    const toFinal = smooth((t - BALL_END - 1) / (PORTRAIT_END - BALL_END));
    const fadeIn = Math.min(1, t / 0.6);
    const glint = t > PORTRAIT_END - 1 ? Math.exp(-Math.pow((t - PORTRAIT_END - 0.3) / 0.7, 2)) : 0;   // sparkle on the name
    const sweepY = 0.75 - ((t - PORTRAIT_END) % 3.5) * 0.66;   // light line moving down the portrait

    // fade old frame (this makes the trails)
    droneCtx.globalCompositeOperation = "destination-out";
    droneCtx.fillStyle = `rgba(0,0,0,${1 - Math.pow(0.7, dt * 60)})`;
    droneCtx.fillRect(0, 0, W, H);
    droneCtx.globalCompositeOperation = "lighter";

    const letterSize = dotSize + 1.5;
    for (let i = 0; i < N; i++) {
      // 3D rotate, then perspective
      const px = pos[3 * i], py = pos[3 * i + 1], pz = pos[3 * i + 2];
      const x = px * cosY + pz * sinY;
      let z = -px * sinY + pz * cosY;
      const y = py * cosP - z * sinP;
      z = py * sinP + z * cosP;
      const k = CAMERA_DISTANCE / (CAMERA_DISTANCE + z);
      const sx = W / 2 + x * k * scale, sy = H * 0.47 - y * k * scale;
      if (sx < 4 || sx > W - 4 || sy < 4 || sy > H - 4) continue;

      // colour: swarm colour -> warm -> final colour
      const j = 3 * i;
      let r = swarmColor[j] + (WARM_COLOR[0] - swarmColor[j]) * toWarm;
      let g = swarmColor[j + 1] + (WARM_COLOR[1] - swarmColor[j + 1]) * toWarm;
      let b = swarmColor[j + 2] + (WARM_COLOR[2] - swarmColor[j + 2]) * toWarm;
      r += (finalColor[j] - r) * toFinal; g += (finalColor[j + 1] - g) * toFinal; b += (finalColor[j + 2] - b) * toFinal;

      // brightness: twinkle, glint, depth, moving light line
      const letter = isLetter[i] === 1;
      let light = 1 + (finalBright[i] - 1) * toFinal;
      const twinkle = letter ? 0.04 : 0.14;
      light *= 1 - twinkle + twinkle * Math.sin(t * 6 + wobble[i] * 3);
      if (letter) light *= 1 + 0.45 * glint;
      light *= 1 - 0.4 * clamp01((z + 0.4) / 0.8);
      if (t > PORTRAIT_END) light *= 1 + 0.32 * Math.exp(-Math.pow((py - sweepY) / 0.09, 2));
      light *= fadeIn * 255;

      droneCtx.fillStyle = colorStrings[Math.min(15, r * light / 17 | 0) << 8 | Math.min(15, g * light / 17 | 0) << 4 | Math.min(15, b * light / 17 | 0)];
      const size = letter ? letterSize : dotSize;
      droneCtx.fillRect(sx - size / 2, sy - size / 2, size, size);
    }

    // fireworks + stars
    fireCtx.globalCompositeOperation = "destination-out";
    fireCtx.fillStyle = `rgba(0,0,0,${1 - Math.pow(0.6, dt * 60)})`;
    fireCtx.fillRect(0, 0, W, H);
    fireCtx.globalCompositeOperation = "lighter";
    fireworks.update(t, dt);
    fireworks.draw(fireCtx, dotSize);
    for (const s of stars) {
      fireCtx.fillStyle = `rgba(210,210,255,${(0.55 + 0.45 * Math.sin(t * 2 + s[3])) * s[2] / 255})`;
      fireCtx.fillRect(s[0], s[1], 1.5, 1.5);
    }

    // glow: a small blurry copy of everything, drawn on top with "screen" blending
    glowCtx.globalCompositeOperation = "source-over";
    glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
    glowCtx.drawImage(droneCanvas, 0, 0, glowCanvas.width, glowCanvas.height);
    glowCtx.globalCompositeOperation = "lighter";
    glowCtx.drawImage(fireCanvas, 0, 0, glowCanvas.width, glowCanvas.height);
    for (const f of fireworks.flashes) {                // soft light flash when a firework explodes
      const radius = 0.32 * Math.min(W, H) / 6, gx = f.x / 6, gy = f.y / 6;
      const gradient = glowCtx.createRadialGradient(gx, gy, 0, gx, gy, radius);
      gradient.addColorStop(0, `rgba(255,230,200,${0.22 * (1 - f.age / 0.6) * 1.5})`);
      gradient.addColorStop(1, "rgba(255,230,200,0)");
      glowCtx.fillStyle = gradient;
      glowCtx.fillRect(gx - radius, gy - radius, 2 * radius, 2 * radius);
    }
  }

  // --- recording: merge all layers into one canvas every frame ---
  let recCanvas = null, recCtx = null;
  function drawRecordingFrame() {
    const RW = recCanvas.width, RH = recCanvas.height;
    const c = recCtx;
    c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.filter = "none";
    // night sky (same look as the CSS gradient)
    c.fillStyle = "#080718"; c.fillRect(0, 0, RW, RH);
    c.save();
    const rx = 0.7896 * RW, ry = 0.7106 * RH;
    c.translate(0.5 * RW, 0.45 * RH); c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, "#0a0818"); g.addColorStop(0.4, "#080718"); g.addColorStop(1, "#22103a");
    c.fillStyle = g; c.fillRect(-0.5 * RW / rx, -0.45 * RH / ry, RW / rx, RH / ry);
    c.restore();
    c.drawImage(droneCanvas, 0, 0, RW, RH);
    c.drawImage(fireCanvas, 0, 0, RW, RH);
    // glow layer: blurred, "screen" blending, 85% (like the CSS)
    c.save();
    c.globalCompositeOperation = "screen"; c.globalAlpha = 0.85;
    c.filter = `blur(${(5 * RW / innerWidth).toFixed(1)}px)`;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    c.drawImage(glowCanvas, 0, 0, RW, RH);
    c.restore();
    c.drawImage(skylineCanvas, 0, 0, RW, RH);
    // credit line
    c.save();
    c.textAlign = "center"; c.globalAlpha = 0.75; c.fillStyle = "#ffe2a8";
    const fs = Math.max(10, Math.round(RW * 12 / innerWidth));
    c.font = `${fs}px system-ui, sans-serif`;
    if ("letterSpacing" in c) c.letterSpacing = (fs * 0.14) + "px";
    c.shadowColor = "#000"; c.shadowBlur = 6;
    c.fillText("powered by Vedant Rathor", RW / 2, RH - Math.max(8, fs * 0.8));
    c.restore();
  }

  // --- main loop ---
  let time = 0, paused = false, lastFrame = 0, stopped = false;
  function loop(now) {
    if (stopped) return;
    requestAnimationFrame(loop);
    const dt = Math.min((now - lastFrame) / 1000 || 0, 0.05);   // seconds since last frame
    lastFrame = now;
    if (!paused) time += dt;
    drawFrame(time, paused ? 0 : dt);
    if (recCtx) drawRecordingFrame();
  }
  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(loop);

  return {
    restart() { time = 0; fireworks.reset(); droneCtx.clearRect(0, 0, W, H); fireCtx.clearRect(0, 0, W, H); },
    pause(value) { paused = value; },
    get isPaused() { return paused; },
    get time() { return time; },
    // give a canvas to draw the finished picture on (null = stop)
    setRecordCanvas(canvas) {
      recCanvas = canvas; recCtx = canvas ? canvas.getContext("2d", { alpha: false }) : null;
      if (canvas) { canvas.width = W; canvas.height = H; }
    },
    stop() { stopped = true; window.removeEventListener("resize", resize); }
  };
}

