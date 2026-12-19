"use strict";
/* ============================================================
   FILE: js/fireworks.js
   FIREWORKS - the Fireworks class (launch, burst, particles, flashes).
   Needs (loaded before): helpers.js, config.js
   ============================================================ */

/* =====================================================================
   5. FIREWORKS
   ===================================================================== */
const FIREWORK_HUES = [[0, 30], [45, 55], [120, 160], [190, 210], [280, 320], [330, 350]];
function hueToRgb(hue, lightness) {              // returns [r, g, b] from 0 to 1
  const a = Math.min(lightness, 1 - lightness);
  const channel = n => { const k = (n + hue / 30) % 12; return lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [channel(0), channel(8), channel(4)];
}

class Fireworks {
  constructor(getScreen) { this.getScreen = getScreen; this.reset(); }
  reset() { this.rockets = []; this.sparks = []; this.flashes = []; this.cooldown = FIREWORK_FIRST_DELAY; }

  launchRocket() {
    const { width, height, avoidBox } = this.getScreen();
    let x, y;
    for (let tries = 0; tries < 30; tries++) {   // pick a spot that is NOT on top of the portrait
      x = width * (0.04 + 0.92 * random());
      y = height * 0.965 * (0.08 + 0.72 * random());
      const insideBox = x > avoidBox[0] && x < avoidBox[2] && y > avoidBox[1] && y < avoidBox[3];
      if (!insideBox) break;
    }
    this.rockets.push({ startX: x + (random() - 0.5) * width * 0.06, startY: height * 0.965,
                        targetX: x, targetY: y, duration: 0.9 + 0.6 * random(), progress: 0 });
  }

  explode(x, y) {
    const { width, height } = this.getScreen();
    const count = 110 + Math.floor(random() * 81), size = Math.min(width, height) * (0.2 + 0.12 * random());
    const isRing = random() < 0.3, isWillow = random() < 0.18, crackles = isWillow || random() < 0.35;
    const hue = FIREWORK_HUES[Math.floor(random() * FIREWORK_HUES.length)];
    for (let i = 0; i < count; i++) {
      const angle = isRing ? 6.2832 * i / count : random() * 6.2832;
      const speed = isRing ? size : size * (0.25 + 0.75 * Math.sqrt(random()));
      this.sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0,
                         life: isWillow ? 2.6 + random() : 1.3 + 0.9 * random(), drag: isWillow ? 1.6 : 1.1,
                         color: isWillow ? [1, 0.78, 0.47] : hueToRgb(hue[0] + (hue[1] - hue[0]) * random(), 0.64), crackles });
    }
    this.flashes.push({ x, y, age: 0 });
  }

  update(time, dt) {
    const { height } = this.getScreen();
    this.cooldown -= dt;
    if (this.cooldown <= 0) {
      const busy = time >= BUSY_FIREWORKS[0] && time <= BUSY_FIREWORKS[1];
      this.launchRocket();
      if (busy && random() < 0.35) this.launchRocket();
      this.cooldown = busy ? 0.3 + 0.5 * random() : 0.9 + 1.3 * random();
    }
    for (const rocket of this.rockets) rocket.progress += dt / rocket.duration;
    this.rockets = this.rockets.filter(r => { if (r.progress >= 1) { this.explode(r.targetX, r.targetY); return false; } return true; });
    for (const s of this.sparks) {
      s.age += dt;
      const slow = Math.exp(-s.drag * dt);
      s.vx *= slow; s.vy = s.vy * slow + height * 0.09 * dt;   // slow down + gravity
      s.x += s.vx * dt; s.y += s.vy * dt;
    }
    this.sparks = this.sparks.filter(s => s.age <= s.life);
    this.flashes.forEach(f => f.age += dt);
    this.flashes = this.flashes.filter(f => f.age <= 0.6);
  }

  draw(ctx, dotSize) {
    ctx.fillStyle = "rgb(204,176,144)";
    for (const r of this.rockets) {                     // rocket = short bright trail
      const end = Math.min(r.progress, 1), begin = Math.max(0, end - 0.06);
      for (let i = 0; i < 6; i++) {
        const q = begin + (end - begin) * i / 5, ease = 1 - (1 - q) * (1 - q);
        ctx.fillRect(r.startX + (r.targetX - r.startX) * ease, r.startY + (r.targetY - r.startY) * ease, dotSize, dotSize);
      }
    }
    for (const s of this.sparks) {                      // spark = dot with a fading tail
      const k = s.age / s.life;
      let alpha = Math.pow(Math.max(0, 1 - k), 1.5);
      if (s.crackles && k > 0.6) alpha *= 0.6 + 0.4 * Math.sin(40 * s.age);
      for (let tail = 3; tail >= 0; tail--) {
        ctx.fillStyle = `rgba(${s.color[0] * 255 | 0},${s.color[1] * 255 | 0},${s.color[2] * 255 | 0},${alpha * (tail ? 0.5 : 1)})`;
        ctx.fillRect(s.x - s.vx * 0.07 * tail / 3, s.y - s.vy * 0.07 * tail / 3, dotSize, dotSize);
      }
    }
  }
}

