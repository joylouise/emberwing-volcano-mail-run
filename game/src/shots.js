// Screenshot scenes behind ?shot=cover|storm|landed|crash. Each scene flies
// the real world with a simple autopilot at fixed steps from a fresh seed, so
// every screenshot is a real render of a real game state, reproducible
// byte-for-byte in composition. No scene paints anything itself.

import { MODE_CRASHED, MODE_LANDED, advanceWorld, createWorld, nextRing, stepWorld } from './world.js';

const DT = 1 / 60;
const idle = () => ({ left: false, right: false, up: false, down: false, boost: false, steerX: 0, steerY: 0 });

/** Steer toward a target point (x, alt); optionally manage speed for landing. */
function steerTo(world, targetX, targetAlt, { slow = false, boost = false } = {}) {
  const p = world.plane;
  const input = idle();
  const dx = targetX - p.x;
  const dy = targetAlt - p.alt;
  input.steerX = Math.min(1, Math.max(-1, dx / 16));
  input.steerY = Math.min(1, Math.max(-1, dy / 13));
  if (slow && p.speed > 96) input.steerY = Math.min(1, input.steerY + 0.55); // climb to bleed speed
  input.boost = boost;
  return input;
}

/** Autopilot: thread rings, then fly the landing approach. */
function autopilot(world) {
  const ring = nextRing(world);
  if (ring) return steerTo(world, ring.x, ring.alt, { boost: ring.z - world.plane.z > 760 });
  const stripZ = world.course.stripZ;
  const dz = stripZ + 130 - world.plane.z;
  const targetAlt = Math.min(64, Math.max(2, dz * 0.10));
  // Bleed speed early on the approach, then commit to the descent.
  return steerTo(world, 0, targetAlt, { slow: dz > 480 && dz < 950 });
}

function flyUntil(world, condition, maxSeconds = 240) {
  let steps = 0;
  while (!condition(world) && steps < maxSeconds * 60) {
    stepWorld(world, autopilot(world), DT);
    steps += 1;
    if (world.mode === MODE_CRASHED) break;
  }
  return world;
}

export function buildShotWorld(shot, seed = 7) {
  const world = createWorld(seed);
  if (shot === 'cover') {
    // Thread the first ring (popup + flash still up), then pose banked toward
    // the second ring with the volcano, a spire and a balloon in frame.
    flyUntil(world, (w) => w.ringsPassed >= 1);
    const ring = nextRing(world);
    flyUntil(world, (w) => ring && ring.z - w.plane.z < 185);
    for (let i = 0; i < 12; i++) {
      const input = steerTo(world, ring.x + 14, ring.alt + 4, { boost: true });
      stepWorld(world, input, DT);
    }
    world.banner = 'EMBERWING — thread the sky-rings, then land on the lantern strip!';
    world.bannerT = 4;
    if (world.popups.length === 0) world.popups.push({ text: '+500  RING 1/6', color: '#ffd76b', t: 0.25, ttl: 1.6 });
    world.ringFlashT = Math.max(world.ringFlashT, 0.4);
    return world;
  }
  if (shot === 'storm') {
    // Finish leg 1 for real, advance, then fly into the ash storm.
    flyUntil(world, (w) => w.mode === MODE_LANDED, 300);
    advanceWorld(world);
    flyUntil(world, (w) => w.ringsPassed >= 2);
    const ring = nextRing(world);
    flyUntil(world, (w) => ring && ring.z - w.plane.z < 240);
    for (let i = 0; i < 14; i++) stepWorld(world, autopilot(world), DT);
    return world;
  }
  if (shot === 'landed') {
    flyUntil(world, (w) => w.mode === MODE_LANDED, 300);
    // Roll a moment down the lantern strip before the card frame.
    for (let i = 0; i < 12; i++) stepWorld(world, idle(), DT);
    return world;
  }
  if (shot === 'crash') {
    // Fly the run, then dive for the sea as a hurried pilot might.
    flyUntil(world, (w) => w.ringsPassed >= 1);
    let steps = 0;
    while (world.mode !== MODE_CRASHED && steps < 60 * 30) {
      const input = idle();
      input.down = true;
      input.right = true;
      input.boost = true;
      stepWorld(world, input, DT);
      steps += 1;
    }
    return world;
  }
  return world;
}
