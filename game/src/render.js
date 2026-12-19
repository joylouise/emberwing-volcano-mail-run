// EMBERWING renderer: chase view over a volcanic archipelago, drawn entirely
// with canvas paths (no images). Sky and sea, islands and volcanoes, sky-rings
// and hazards projected from the world, the lantern-lit mail plane large in
// frame, lit instruments on the HUD, and the stage / win / crash cards.

import { CONTROLS_LINE, COURSE, STAGES } from './config.js';
import { MODE_CRASHED, MODE_LANDED, MODE_WON, headingDeg, nextRing } from './world.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Camera + projection shared by every world object this frame. */
function makeCamera(world, w, h) {
  const p = world.plane;
  const onGround = world.mode === MODE_LANDED || world.mode === MODE_WON;
  const horizon = (onGround ? h * 0.30 : h * 0.44) + p.pitch * h * 0.045;
  const camX = p.x * 0.55;
  // On final approach the chase camera floats up a little, and once landed it
  // rises properly, so the lantern strip spreads out below the plane instead
  // of flattening to a line at the horizon.
  const camAlt = onGround ? 58 : p.alt < 24 ? p.alt + (24 - p.alt) * 0.62 : p.alt;
  const focal = 540;
  return {
    horizon,
    project(x, alt, z) {
      const dz = z - p.z;
      const s = focal / (Math.max(dz, -40) + focal * 0.58);
      return {
        x: w / 2 + (x - camX) * s * 2.7,
        y: horizon + (camAlt - alt) * s * 2.25,
        s,
        dz,
      };
    },
  };
}

function drawSky(ctx, world, w, h, cam) {
  const pal = STAGES[world.stageIndex].palette;
  const sky = ctx.createLinearGradient(0, 0, 0, cam.horizon + 4);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.55, pal.skyMid);
  sky.addColorStop(1, pal.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, cam.horizon + 4);
  // Sun (or moon on the night leg) with a halo, low over the volcanoes.
  const sunX = w * 0.72;
  const sunY = h * pal.sunY + world.plane.pitch * 18;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  halo.addColorStop(0, pal.night ? 'rgba(220,228,255,0.5)' : 'rgba(255,214,130,0.75)');
  halo.addColorStop(1, 'rgba(255,214,130,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = pal.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, pal.night ? 30 : 42, 0, Math.PI * 2);
  ctx.fill();
  if (pal.night) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 90; i++) {
      const sx = (i * 173.3) % w;
      const sy = (i * 97.7) % (cam.horizon * 0.85);
      ctx.globalAlpha = 0.35 + ((i * 37) % 60) / 100;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // Sea.
  const sea = ctx.createLinearGradient(0, cam.horizon, 0, h);
  sea.addColorStop(0, pal.seaTop);
  sea.addColorStop(1, pal.seaLow);
  ctx.fillStyle = sea;
  ctx.fillRect(0, cam.horizon, w, h - cam.horizon);
  // Sun glitter path on the water.
  ctx.fillStyle = pal.night ? 'rgba(190,205,255,0.13)' : 'rgba(255,190,90,0.17)';
  ctx.beginPath();
  ctx.moveTo(sunX - 18, cam.horizon);
  ctx.lineTo(sunX + 18, cam.horizon);
  ctx.lineTo(sunX + 105, h);
  ctx.lineTo(sunX - 105, h);
  ctx.closePath();
  ctx.fill();
  // Moving wave bands sell the forward speed.
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const dz = ((i * 90 - (world.plane.z % 90)) + 1440) % 1440;
    const a = cam.project(-150, 0, world.plane.z + dz);
    const b = cam.project(150, 0, world.plane.z + dz);
    if (a.y < cam.horizon + 2 || a.y > h) continue;
    ctx.globalAlpha = clamp(1 - dz / 1300, 0, 0.8);
    ctx.beginPath();
    ctx.moveTo(0, a.y);
    ctx.lineTo(w, b.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawClouds(ctx, world, cam) {
  const pal = STAGES[world.stageIndex].palette;
  ctx.fillStyle = pal.cloud;
  const sorted = [...world.course.clouds].sort((a, b) => b.z - a.z);
  for (const cloud of sorted) {
    const pt = cam.project(cloud.x, cloud.alt, cloud.z);
    if (pt.dz < -60 || pt.dz > 2200) continue;
    const r = cloud.radius * pt.s * 2.4;
    if (r < 3) continue;
    ctx.globalAlpha = clamp(1.15 - pt.dz / 1600, 0.12, 0.9);
    for (const [ox, oy, orr] of [[0, 0, 1], [-0.7, 0.18, 0.65], [0.7, 0.15, 0.7], [0.1, -0.3, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(pt.x + ox * r, pt.y + oy * r * 0.5, r * orr, r * orr * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawVolcano(ctx, world, cam, volcano, time) {
  const pal = STAGES[world.stageIndex].palette;
  const base = cam.project(volcano.x, 0, volcano.z);
  if (base.dz < -200 || base.dz > 2600) return;
  const peak = cam.project(volcano.x, volcano.height, volcano.z);
  const halfW = volcano.radius * base.s * 2.7;
  const grad = ctx.createLinearGradient(peak.x, peak.y, base.x, base.y);
  grad.addColorStop(0, pal.night ? '#2c2440' : '#5b3a4a');
  grad.addColorStop(0.5, pal.night ? '#1d2b33' : '#3d5a44');
  grad.addColorStop(1, pal.islandDark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(base.x - halfW, base.y);
  ctx.lineTo(peak.x - halfW * 0.14, peak.y);
  ctx.lineTo(peak.x + halfW * 0.14, peak.y);
  ctx.lineTo(base.x + halfW, base.y);
  ctx.closePath();
  ctx.fill();
  // Lava cap and glowing runnels.
  ctx.fillStyle = '#ff5a26';
  ctx.beginPath();
  ctx.ellipse(peak.x, peak.y, halfW * 0.15, Math.max(3, halfW * 0.045), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,110,40,0.85)';
  ctx.lineWidth = Math.max(2, halfW * 0.03);
  for (const side of [-0.05, 0.02, 0.08]) {
    ctx.beginPath();
    ctx.moveTo(peak.x + side * halfW, peak.y + 2);
    ctx.quadraticCurveTo(
      peak.x + side * halfW * 3, lerp(peak.y, base.y, 0.45),
      peak.x + side * halfW * 5, lerp(peak.y, base.y, 0.8));
    ctx.stroke();
  }
  // Smoke plume drifting off the crater.
  ctx.fillStyle = pal.night ? 'rgba(90,100,140,0.5)' : 'rgba(80,70,80,0.45)';
  for (let i = 0; i < 6; i++) {
    const t = (time * 0.14 + i / 6) % 1;
    const r = halfW * (0.10 + t * 0.30);
    ctx.globalAlpha = 0.55 * (1 - t);
    ctx.beginPath();
    ctx.ellipse(peak.x + t * halfW * 0.9, peak.y - t * halfW * 0.75, r, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawIsland(ctx, world, cam, island) {
  const pal = STAGES[world.stageIndex].palette;
  const base = cam.project(island.x, 0, island.z);
  if (base.dz < -160 || base.dz > 2400) return;
  const peak = cam.project(island.x, island.height, island.z);
  const halfW = island.radius * base.s * 2.7;
  if (halfW < 4) return;
  ctx.fillStyle = 'rgba(240,220,160,0.9)';
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, halfW * 1.12, halfW * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  const grad = ctx.createLinearGradient(peak.x, peak.y, base.x, base.y);
  grad.addColorStop(0, pal.island);
  grad.addColorStop(1, pal.islandDark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(base.x - halfW, base.y);
  ctx.quadraticCurveTo(base.x - halfW * 0.4, peak.y, base.x, peak.y);
  ctx.quadraticCurveTo(base.x + halfW * 0.4, peak.y, base.x + halfW, base.y);
  ctx.closePath();
  ctx.fill();
  // Terraced contour shading so islands read as land, not flat mounds.
  ctx.strokeStyle = 'rgba(10,40,24,0.35)';
  ctx.lineWidth = Math.max(1.2, halfW * 0.025);
  for (const t of [0.35, 0.62]) {
    ctx.beginPath();
    ctx.ellipse(base.x, lerp(base.y, peak.y, t), halfW * (1 - t * 0.55), halfW * 0.10, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  }
  // Palm silhouettes and a lantern hut: recognisable, inhabited islands.
  ctx.strokeStyle = pal.islandDark;
  ctx.lineWidth = Math.max(1.5, halfW * 0.03);
  for (let i = 0; i < island.palms; i++) {
    const px = base.x + Math.sin(island.seed + i * 2.4) * halfW * 0.55;
    const py = lerp(base.y, peak.y, 0.35 + ((island.seed >> i) % 40) / 100);
    const ph = halfW * 0.22;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + ph * 0.2, py - ph * 0.7, px + ph * 0.35, py - ph);
    ctx.stroke();
    for (let f = -2; f <= 2; f++) {
      ctx.beginPath();
      ctx.moveTo(px + ph * 0.35, py - ph);
      ctx.quadraticCurveTo(px + ph * 0.35 + f * ph * 0.3, py - ph * 1.25,
        px + ph * 0.35 + f * ph * 0.45, py - ph * 0.95);
      ctx.stroke();
    }
  }
  if (halfW > 26) {
    ctx.fillStyle = '#6b4632';
    ctx.fillRect(base.x - halfW * 0.09, peak.y + halfW * 0.10, halfW * 0.18, halfW * 0.13);
    ctx.fillStyle = '#ffd76b';
    ctx.fillRect(base.x - halfW * 0.03, peak.y + halfW * 0.14, halfW * 0.06, halfW * 0.06);
  }
}

function drawStrip(ctx, world, cam, time) {
  const stripZ = world.course.stripZ;
  const near = cam.project(0, 0, Math.max(stripZ, world.plane.z - 130));
  if (stripZ - world.plane.z > 2400) return;
  const far = cam.project(0, 0, stripZ + world.course.stripLength);
  // Once over the strip, draw it from just behind the plane so it fills the
  // lower frame under her wheels.
  const nearZ = Math.max(stripZ, Math.min(world.plane.z - 130, stripZ + world.course.stripLength - 60));
  const nL = cam.project(-COURSE.stripHalfWidth, 0, nearZ);
  const nR = cam.project(COURSE.stripHalfWidth, 0, nearZ);
  const fL = cam.project(-COURSE.stripHalfWidth, 0, stripZ + world.course.stripLength);
  const fR = cam.project(COURSE.stripHalfWidth, 0, stripZ + world.course.stripLength);
  // The strip sits on its own long island.
  ctx.fillStyle = STAGES[world.stageIndex].palette.islandDark;
  ctx.beginPath();
  ctx.moveTo(nL.x - 90 * near.s, nL.y + 14 * near.s);
  ctx.lineTo(fL.x - 60 * far.s, fL.y);
  ctx.lineTo(fR.x + 60 * far.s, fR.y);
  ctx.lineTo(nR.x + 90 * near.s, nR.y + 14 * near.s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a3f4a';
  ctx.beginPath();
  ctx.moveTo(nL.x, nL.y);
  ctx.lineTo(fL.x, fL.y);
  ctx.lineTo(fR.x, fR.y);
  ctx.lineTo(nR.x, nR.y);
  ctx.closePath();
  ctx.fill();
  // Centreline dashes and threshold marks.
  ctx.fillStyle = '#f5f2e4';
  for (let i = 0; i < 9; i++) {
    const z = stripZ + 30 + i * 46;
    const a = cam.project(-1.1, 0, z);
    const b = cam.project(1.1, 0, z + 22);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(cam.project(1.1, 0, z).x, cam.project(1.1, 0, z).y);
    ctx.lineTo(cam.project(-1.1, 0, z + 22).x, cam.project(-1.1, 0, z + 22).y);
    ctx.closePath();
    ctx.fill();
  }
  // Lanterns down both edges, twinkling — the strip reads at a glance.
  for (let i = 0; i <= 10; i++) {
    const z = stripZ + i * (world.course.stripLength / 10);
    for (const side of [-1, 1]) {
      const pt = cam.project(side * (COURSE.stripHalfWidth + 3), 3.2, z);
      const r = clamp(7 * pt.s, 1.6, 9);
      const tw = 0.75 + 0.25 * Math.sin(time * 5 + i * 1.7 + side);
      ctx.fillStyle = `rgba(255,196,80,${0.35 * tw})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r * 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRing(ctx, world, cam, ring, isNext, time) {
  const pt = cam.project(ring.x, ring.alt, ring.z);
  if (pt.dz < -30 || pt.dz > 2300) return;
  const r = ring.radius * pt.s * 4.05; // hoop drawn generous; collision stays forgiving
  if (r < 2) return;
  const colors = {
    open: isNext ? '#ffd76b' : 'rgba(120,230,255,0.85)',
    passed: 'rgba(110,255,170,0.55)',
    near: 'rgba(155,231,255,0.5)',
    missed: 'rgba(255,110,90,0.45)',
  };
  // Support lanterns floating under the hoop.
  ctx.strokeStyle = 'rgba(255,220,160,0.5)';
  ctx.lineWidth = Math.max(1, r * 0.02);
  ctx.beginPath();
  ctx.moveTo(pt.x - r * 0.7, pt.y + r * 0.7);
  ctx.lineTo(pt.x - r * 0.7, pt.y + r * 1.05);
  ctx.moveTo(pt.x + r * 0.7, pt.y + r * 0.7);
  ctx.lineTo(pt.x + r * 0.7, pt.y + r * 1.05);
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  for (const side of [-0.7, 0.7]) {
    ctx.beginPath();
    ctx.arc(pt.x + side * r, pt.y + r * 1.12, Math.max(1.6, r * 0.055), 0, Math.PI * 2);
    ctx.fill();
  }
  // The hoop itself: thick glowing torus with rim lights.
  ctx.save();
  ctx.shadowColor = colors[ring.state];
  ctx.shadowBlur = isNext ? 26 : 12;
  ctx.strokeStyle = colors[ring.state];
  ctx.lineWidth = clamp(r * 0.13, 2, 17);
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y, r, r * 0.92, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#fff6d8';
  const lights = 10;
  for (let i = 0; i < lights; i++) {
    const a = (i / lights) * Math.PI * 2 + (isNext ? time * 1.6 : 0);
    ctx.beginPath();
    ctx.arc(pt.x + Math.cos(a) * r, pt.y + Math.sin(a) * r * 0.92,
      clamp(r * 0.05, 1.2, 6), 0, Math.PI * 2);
    ctx.fill();
  }
  if (isNext && pt.dz > 60) {
    ctx.fillStyle = '#ffd76b';
    ctx.font = `700 ${clamp(r * 0.34, 13, 30)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.max(0, Math.round(pt.dz))} m`, pt.x, pt.y - r - 14);
  }
}

function drawObstacle(ctx, world, cam, ob, time) {
  if (ob.kind === 'spire') {
    const base = cam.project(ob.x, 0, ob.z);
    if (base.dz < -60 || base.dz > 2200) return;
    const peak = cam.project(ob.x, ob.height, ob.z);
    const halfW = 9 * base.s * 2.7;
    const grad = ctx.createLinearGradient(peak.x, peak.y, base.x, base.y);
    grad.addColorStop(0, '#4a3b47');
    grad.addColorStop(1, '#241c26');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(base.x - halfW, base.y);
    ctx.lineTo(peak.x - halfW * 0.18, peak.y + (base.y - peak.y) * 0.25);
    ctx.lineTo(peak.x, peak.y);
    ctx.lineTo(peak.x + halfW * 0.3, peak.y + (base.y - peak.y) * 0.4);
    ctx.lineTo(base.x + halfW, base.y);
    ctx.closePath();
    ctx.fill();
    // Ember cracks + warning lantern on the tip.
    ctx.strokeStyle = 'rgba(255,110,40,0.8)';
    ctx.lineWidth = Math.max(1.4, halfW * 0.05);
    ctx.beginPath();
    ctx.moveTo(peak.x, peak.y + 4);
    ctx.lineTo(peak.x - halfW * 0.25, lerp(peak.y, base.y, 0.55));
    ctx.stroke();
    const blink = Math.sin(time * 6 + ob.z) > 0;
    ctx.fillStyle = blink ? '#ff5340' : '#7a241c';
    ctx.beginPath();
    ctx.arc(peak.x, peak.y - 3, clamp(5 * base.s, 2, 7), 0, Math.PI * 2);
    ctx.fill();
    // Foam ring where the spire meets the sea.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, halfW * 1.25, halfW * 0.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const pt = cam.project(ob.x, ob.alt, ob.z);
    if (pt.dz < -60 || pt.dz > 2200) return;
    const r = 12 * pt.s * 2.7;
    if (r < 3) return;
    // Striped storm balloon with a basket — clearly a hazard, not scenery.
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#c93b4a' : '#f2e3c9';
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, r * (1 - Math.abs(i - 2.5) * 0.06), r * 1.08, 0,
        (i / 6) * Math.PI * 2 - Math.PI / 2, ((i + 1) / 6) * Math.PI * 2 - Math.PI / 2);
      ctx.lineTo(pt.x, pt.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40,26,20,0.8)';
    ctx.lineWidth = Math.max(1, r * 0.03);
    ctx.beginPath();
    ctx.moveTo(pt.x - r * 0.4, pt.y + r * 0.85);
    ctx.lineTo(pt.x - r * 0.22, pt.y + r * 1.45);
    ctx.moveTo(pt.x + r * 0.4, pt.y + r * 0.85);
    ctx.lineTo(pt.x + r * 0.22, pt.y + r * 1.45);
    ctx.stroke();
    ctx.fillStyle = '#6b4632';
    ctx.fillRect(pt.x - r * 0.26, pt.y + r * 1.45, r * 0.52, r * 0.4);
    ctx.fillStyle = '#ffd76b';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y + r * 1.3, Math.max(1.6, r * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The Emberwing herself: brass-and-canvas mail plane, large in frame. */
function drawPlane(ctx, world, w, h, time) {
  const p = world.plane;
  const crashed = world.mode === MODE_CRASHED;
  const cx = w / 2 + p.x * 2.55;
  const onGround = world.mode === MODE_LANDED || world.mode === MODE_WON;
  const cy = crashed ? h * 0.80 : onGround ? h * 0.715 : h * 0.685 - p.pitch * 26;
  const scale = 1.06;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(crashed ? 0.38 : p.bank * 0.52);
  ctx.scale(scale, scale);
  // Soft shadow far below sells the altitude.
  ctx.restore();
  if (!crashed) {
    const shadowY = h * 0.94;
    const shadowScale = clamp(1.25 - p.alt / 150, 0.35, 1.1);
    ctx.fillStyle = 'rgba(4,20,36,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx + 26, shadowY, 150 * shadowScale, 20 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(crashed ? 0.38 : p.bank * 0.52);
  ctx.scale(scale, scale);

  const wingY = 6 + Math.sin(time * 9) * 1.6; // gentle flex
  // Main wing (behind fuselage), cream canvas with ember stripes.
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(0, wingY, side * 190, wingY);
    grad.addColorStop(0, '#e8b04b');
    grad.addColorStop(0.55, '#f4e3bb');
    grad.addColorStop(1, '#c95f36');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 16, wingY - 15);
    ctx.lineTo(side * 196, wingY + 16);
    ctx.quadraticCurveTo(side * 206, wingY + 30, side * 188, wingY + 38);
    ctx.lineTo(side * 18, wingY + 30);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,20,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Rib stitching.
    ctx.strokeStyle = 'rgba(120,80,40,0.35)';
    ctx.lineWidth = 1.4;
    for (let i = 1; i <= 5; i++) {
      const wx = side * (30 + i * 30);
      ctx.beginPath();
      ctx.moveTo(wx, wingY - 8 + i * 4.6);
      ctx.lineTo(wx, wingY + 30 + i * 1.4);
      ctx.stroke();
    }
    // Wingtip lantern, lit.
    const lx = side * 196;
    const ly = wingY + 26;
    ctx.fillStyle = 'rgba(255,196,80,0.35)';
    ctx.beginPath();
    ctx.arc(lx, ly, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = side < 0 ? '#ff6b5a' : '#7dff9a';
    ctx.beginPath();
    ctx.arc(lx, ly, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tailplane.
  ctx.fillStyle = '#c95f36';
  ctx.beginPath();
  ctx.moveTo(-58, 62);
  ctx.lineTo(58, 62);
  ctx.lineTo(44, 82);
  ctx.lineTo(-44, 82);
  ctx.closePath();
  ctx.fill();
  // Fuselage: tapered brass body toward the viewer (chase view).
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#8a5a24');
  body.addColorStop(0.35, '#e8b04b');
  body.addColorStop(0.55, '#ffe2a0');
  body.addColorStop(1, '#9a6226');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.quadraticCurveTo(30, -34, 27, 18);
  ctx.quadraticCurveTo(24, 62, 9, 84);
  ctx.lineTo(-9, 84);
  ctx.quadraticCurveTo(-24, 62, -27, 18);
  ctx.quadraticCurveTo(-30, -34, 0, -58);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,48,16,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Vertical fin with the ember roundel.
  ctx.fillStyle = '#a83e2c';
  ctx.beginPath();
  ctx.moveTo(-4, 40);
  ctx.lineTo(0, 6);
  ctx.lineTo(5, 40);
  ctx.lineTo(10, 80);
  ctx.lineTo(-10, 80);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd76b';
  ctx.beginPath();
  ctx.arc(0, 52, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c95f36';
  ctx.beginPath();
  ctx.arc(0, 52, 4, 0, Math.PI * 2);
  ctx.fill();
  // Cockpit, pilot and fluttering scarf.
  ctx.fillStyle = '#20344d';
  ctx.beginPath();
  ctx.ellipse(0, -6, 17, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath();
  ctx.arc(0, -14, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4632';
  ctx.beginPath();
  ctx.arc(0, -18, 10, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-10, -19, 20, 4);
  ctx.strokeStyle = '#d63b4a';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(6, -8);
  ctx.quadraticCurveTo(26 + Math.sin(time * 11) * 6, 4, 40 + Math.sin(time * 13) * 9, 20);
  ctx.stroke();
  // Mail sacks strapped either side.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#e9dcc0';
    roundRect(ctx, side * 30 - 11, 22, 22, 30, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(100,80,50,0.7)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#a83e2c';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✉', side * 30, 42);
  }
  // Propeller blur disc ahead of the nose.
  if (!crashed) {
    ctx.fillStyle = 'rgba(240,230,210,0.16)';
    ctx.beginPath();
    ctx.ellipse(0, -56, 52, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,45,25,0.75)';
    ctx.lineWidth = 5;
    const a = time * 46;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -50, -56 + Math.sin(a) * 13);
    ctx.lineTo(Math.cos(a) * 50, -56 - Math.sin(a) * 13);
    ctx.stroke();
  }
  ctx.fillStyle = '#5a3d1c';
  ctx.beginPath();
  ctx.arc(0, -56, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (crashed) {
    // Smoke curling off the wreck.
    ctx.fillStyle = 'rgba(40,40,48,0.5)';
    for (let i = 0; i < 7; i++) {
      const t = (time * 0.25 + i / 7) % 1;
      ctx.globalAlpha = 0.5 * (1 - t);
      ctx.beginPath();
      ctx.arc(cx + 20 + t * 70, cy - 30 - t * 120, 12 + t * 34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,18,36,0.72)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,110,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawHud(ctx, world, w, h, time) {
  const p = world.plane;
  const stage = STAGES[world.stageIndex];
  ctx.textBaseline = 'alphabetic';
  // Instruments, lit: ALT / SPD / HDG.
  panel(ctx, 18, 16, 366, 86);
  const instruments = [
    ['ALT', `${Math.round(Math.max(0, p.alt - 6) * 38)} ft`],
    ['SPD', `${Math.round(p.speed)} kt`],
    ['HDG', `${String(headingDeg(world)).padStart(3, '0')}°`],
  ];
  instruments.forEach(([label, value], i) => {
    const x = 38 + i * 122;
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, 42);
    ctx.fillStyle = '#fff3c4';
    ctx.font = '800 31px system-ui, sans-serif';
    ctx.fillText(value, x, 82);
  });
  // Stage + objective, top centre.
  panel(ctx, w / 2 - 215, 16, 430, 86);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76b';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText(stage.short, w / 2, 48);
  const ring = nextRing(world);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '700 19px system-ui, sans-serif';
  const objective = ring
    ? `RINGS ${world.ringsPassed}/${world.ringsTotal}  ·  next ring ${Math.max(0, Math.round(ring.z - p.z))} m`
    : `RINGS ${world.ringsPassed}/${world.ringsTotal}  ·  LAND ON THE LANTERN STRIP`;
  ctx.fillText(objective, w / 2, 82);
  // Score / hull / fuel, top right.
  panel(ctx, w - 348, 16, 330, 86);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('SCORE', w - 328, 42);
  ctx.fillStyle = '#fff3c4';
  ctx.font = '800 31px system-ui, sans-serif';
  ctx.fillText(String(world.score), w - 328, 82);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('HULL', w - 190, 42);
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText('♥'.repeat(Math.max(0, world.hull)) + '♡'.repeat(Math.max(0, COURSE.startHull - world.hull)), w - 190, 80);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('FUEL', w - 108, 42);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, w - 108, 54, 72, 16, 8);
  ctx.fill();
  ctx.fillStyle = world.fuel < 22 ? '#ff5340' : '#ffb84d';
  if (world.fuel > 0) {
    roundRect(ctx, w - 108, 54, 72 * clamp(world.fuel / 100, 0, 1), 16, 8);
    ctx.fill();
  }
  // Compass ribbon under the stage panel.
  const hdg = headingDeg(world);
  ctx.fillStyle = 'rgba(8,18,36,0.55)';
  roundRect(ctx, w / 2 - 150, 110, 300, 26, 8);
  ctx.fill();
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((hdg + d) % 360 + 360) % 360;
    const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg);
    ctx.fillStyle = d === 0 ? '#ffd76b' : 'rgba(234,246,255,0.75)';
    ctx.fillText(label, w / 2 + d * 2.3, 129);
  }
  ctx.fillStyle = '#ffd76b';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 6, 110);
  ctx.lineTo(w / 2 + 6, 110);
  ctx.lineTo(w / 2, 118);
  ctx.closePath();
  ctx.fill();
  // Progress strip: rings, strip and the plane along this leg.
  const stripY = h - 58;
  const x0 = w * 0.16;
  const x1 = w * 0.84;
  ctx.fillStyle = 'rgba(8,18,36,0.55)';
  roundRect(ctx, x0 - 16, stripY - 17, x1 - x0 + 32, 34, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(234,246,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, stripY);
  ctx.lineTo(x1, stripY);
  ctx.stroke();
  const total = world.course.stripZ + world.course.stripLength;
  for (const r of world.course.rings) {
    const x = x0 + (r.z / total) * (x1 - x0);
    ctx.fillStyle = r.state === 'passed' ? '#6effaa' : r.state === 'open' ? '#ffd76b' : '#ff8a7a';
    ctx.beginPath();
    ctx.arc(x, stripY, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('⚑', x0 + (world.course.stripZ / total) * (x1 - x0), stripY + 6);
  const planeX = x0 + clamp(p.z / total, 0, 1) * (x1 - x0);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(planeX + 9, stripY);
  ctx.lineTo(planeX - 7, stripY - 6);
  ctx.lineTo(planeX - 7, stripY + 6);
  ctx.closePath();
  ctx.fill();
  // Controls line, always visible.
  ctx.fillStyle = 'rgba(8,18,36,0.62)';
  roundRect(ctx, w / 2 - 430, h - 36, 860, 28, 9);
  ctx.fill();
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 16.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(CONTROLS_LINE, w / 2, h - 16);
  // Warnings.
  const warnings = [];
  if (world.stall && world.mode === 'fly') warnings.push(['STALL — dive to regain speed!', '#ff5340']);
  if (world.fuel < 22 && world.mode === 'fly') warnings.push([world.fuel <= 0 ? 'ENGINE OUT — glide to the strip!' : 'LOW FUEL — thread rings to refuel', '#ffb84d']);
  if (Math.abs(world.windNow) > 6 && world.mode === 'fly') {
    warnings.push([world.windNow > 0 ? 'ASH GUST pushing you right →' : '← ASH GUST pushing you left', '#9be7ff']);
  }
  warnings.forEach(([text, color], i) => {
    if (Math.sin(time * 7) < -0.55) return;
    ctx.font = '800 23px system-ui, sans-serif';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(40,8,8,0.72)';
    roundRect(ctx, w / 2 - tw / 2 - 16, 148 + i * 40, tw + 32, 34, 9);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(text, w / 2, 173 + i * 40);
  });
  // Banner + score popups.
  if (world.bannerT > 0) {
    ctx.globalAlpha = clamp(world.bannerT, 0, 1);
    ctx.font = '800 30px system-ui, sans-serif';
    const tw = ctx.measureText(world.banner).width;
    ctx.fillStyle = 'rgba(8,18,36,0.66)';
    roundRect(ctx, w / 2 - tw / 2 - 22, h * 0.185, tw + 44, 48, 12);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.fillText(world.banner, w / 2, h * 0.185 + 34);
    ctx.globalAlpha = 1;
  }
  world.popups.forEach((pop, i) => {
    const rise = pop.t * 46;
    ctx.globalAlpha = clamp(1.4 - pop.t / pop.ttl, 0, 1);
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(20,10,0,0.75)';
    ctx.lineWidth = 6;
    const y = h * 0.315 - rise - i * 8;
    ctx.strokeText(pop.text, w / 2, y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, w / 2, y);
    ctx.globalAlpha = 1;
  });
  // Ring-pass flash ring around the plane.
  if (world.ringFlashT > 0) {
    const t = 1 - world.ringFlashT / 0.55;
    ctx.strokeStyle = `rgba(255,215,107,${0.55 * (1 - t)})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(w / 2 + p.x * 2.55, h * 0.66 - p.pitch * 26, 80 + t * 170, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Guide arrow toward the next ring when it is off-centre.
  if (ring && world.mode === 'fly') {
    const dx = ring.x - p.x;
    const dy = ring.alt - p.alt;
    if (Math.hypot(dx, dy) > 14) {
      const ang = Math.atan2(-dy, dx);
      const ax = w / 2 + Math.cos(ang) * 215;
      const ay = h * 0.62 + Math.sin(ang) * 150;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(255,215,107,0.92)';
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-12, -11);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-12, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawCard(ctx, w, h, title, lines, prompt, accent = '#ffd76b') {
  ctx.fillStyle = 'rgba(5,10,24,0.45)';
  ctx.fillRect(0, 0, w, h);
  const cw = 680;
  const ch = 120 + lines.length * 36 + 70;
  const x = w / 2 - cw / 2;
  const y = h / 2 - ch / 2 - 86;
  panel(ctx, x, y, cw, ch);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = `900 ${title.length > 26 ? 38 : 46}px system-ui, sans-serif`;
  ctx.fillText(title, w / 2, y + 66);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 23px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, w / 2, y + 118 + i * 36));
  ctx.fillStyle = '#ffd76b';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText(prompt, w / 2, y + ch - 30);
}

function drawAshStreaks(ctx, world, w, h, time) {
  if (world.stageIndex !== 1 || world.mode !== 'fly') return;
  ctx.strokeStyle = 'rgba(255,170,120,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 46; i++) {
    const speed = 620 + (i % 7) * 90;
    const x = ((i * 211.7 - time * speed * 0.24) % (w + 160) + w + 160) % (w + 160) - 80;
    const y = ((i * 137.3 + time * speed) % (h + 80)) - 40;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 14 - world.windNow * 2, y + 30);
    ctx.stroke();
  }
}

/** Draw one full frame of the world. */
export function drawWorld(ctx, world, w, h, time) {
  ctx.save();
  if (world.shake > 0) {
    ctx.translate((Math.random() - 0.5) * 14 * world.shake, (Math.random() - 0.5) * 11 * world.shake);
  }
  // Roll the whole world a touch with the bank: the horizon tilts as she turns.
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-world.plane.bank * 0.045);
  ctx.translate(-w / 2, -h / 2);
  const cam = makeCamera(world, w, h);
  drawSky(ctx, world, w, h, cam);
  drawClouds(ctx, world, cam);
  // Far-to-near: volcanoes, islands, strip, hazards, rings.
  for (const volcano of [...world.course.volcanoes].sort((a, b) => b.z - a.z)) {
    drawVolcano(ctx, world, cam, volcano, time);
  }
  for (const island of [...world.course.islands].sort((a, b) => b.z - a.z)) {
    drawIsland(ctx, world, cam, island);
  }
  drawStrip(ctx, world, cam, time);
  const things = [
    ...world.course.obstacles.map((ob) => ({ z: ob.z, draw: () => drawObstacle(ctx, world, cam, ob, time) })),
    ...world.course.rings.map((ring) => ({
      z: ring.z,
      draw: () => drawRing(ctx, world, cam, ring, ring === nextRing(world), time),
    })),
  ].sort((a, b) => b.z - a.z);
  for (const thing of things) thing.draw();
  drawAshStreaks(ctx, world, w, h, time);
  drawPlane(ctx, world, w, h, time);
  ctx.restore();

  drawHud(ctx, world, w, h, time);

  if (world.mode === MODE_LANDED && world.landedStats) {
    const s = world.landedStats;
    drawCard(ctx, w, h, '✉  LANDED — MAIL DELIVERED!', [
      `${STAGES[s.stage].name} complete`,
      `Rings threaded ${s.rings}/${s.ringsTotal}${s.gentle ? '  ·  gentle touchdown +400' : ''}`,
      `Landing bonus +${s.bonus}   ·   Score ${s.score}`,
    ], `Press ENTER for ${STAGES[s.stage + 1].name}`);
  } else if (world.mode === MODE_WON && world.landedStats) {
    drawCard(ctx, w, h, '🏆  ALL MAIL DELIVERED!', [
      'Three legs over the volcano archipelago — done.',
      `Final score ${world.score}  ·  near misses ${world.nearMisses}  ·  go-arounds ${world.goArounds}`,
      `Hull ${world.hull}/3  ·  fuel ${Math.round(world.fuel)}%  ·  time ${Math.round(world.time)} s`,
    ], 'Press ENTER to fly the run again');
  } else if (world.mode === MODE_CRASHED) {
    drawCard(ctx, w, h, '💥  THE EMBERWING IS DOWN', [
      world.crashReason,
      `${STAGES[world.stageIndex].name}  ·  rings ${world.ringsPassed}/${world.ringsTotal}`,
      `Score ${world.score}`,
    ], 'Press ENTER to fly again', '#ff9a8a');
  } else if (world.paused) {
    drawCard(ctx, w, h, '⏸  PAUSED — EMBERWING', [
      'Thread every sky-ring, dodge ash spires and storm balloons,',
      'watch fuel and hull, then land slow and centred on the lantern strip.',
      'Arrows / WASD bank and climb · SPACE boost · drag to steer',
      'P resume · M mute · ENTER restart after a landing or crash',
    ], 'Press P to keep flying');
  }
}
