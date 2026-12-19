// EMBERWING world: flight physics, course building (rings, ash spires, storm
// balloons, islands, volcanoes, landing strip), collisions, stage flow and
// win/lose. Pure logic — no DOM — so Node tests drive the exact code the
// browser plays.

import { COURSE, PLANE, STAGES } from './config.js';
import { makeRng, range } from './random.js';

export const MODE_FLY = 'fly';
export const MODE_LANDED = 'landed';   // stage-clear pause on the strip
export const MODE_WON = 'won';
export const MODE_CRASHED = 'crashed';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Build one leg of the mail run: rings to thread, hazards to dodge, terrain. */
export function buildCourse(stageIndex, seed) {
  const stage = STAGES[stageIndex];
  const rng = makeRng(seed * 7919 + stageIndex * 104729 + 17);
  const rings = [];
  const spacing = (stage.length - 500) / stage.rings;
  let lastX = 0;
  for (let i = 0; i < stage.rings; i++) {
    const x = clamp(lastX + range(rng, -46, 46), -40, 40);
    rings.push({
      z: 420 + i * spacing + range(rng, -40, 40),
      x,
      alt: range(rng, 38, 96),
      radius: COURSE.ringRadius,
      state: 'open', // open | passed | near | missed
    });
    lastX = x;
  }
  const obstacles = [];
  for (let i = 0; i < stage.spires; i++) {
    obstacles.push({
      kind: 'spire',
      z: range(rng, 650, stage.length - 250),
      x: range(rng, -52, 52),
      height: range(rng, 34, 78),
      hit: false,
    });
  }
  for (let i = 0; i < stage.balloons; i++) {
    obstacles.push({
      kind: 'balloon',
      z: range(rng, 700, stage.length - 200),
      x: range(rng, -46, 46),
      alt: range(rng, 42, 104),
      drift: range(rng, -2.4, 2.4),
      hit: false,
    });
  }
  obstacles.sort((a, b) => a.z - b.z);
  const islands = [];
  for (let z = 120; z < stage.length + 900; z += range(rng, 240, 430)) {
    islands.push({
      z,
      x: (rng() < 0.5 ? -1 : 1) * range(rng, 46, 118),
      radius: range(rng, 26, 58),
      height: range(rng, 8, 24),
      palms: Math.floor(range(rng, 2, 7)),
      seed: Math.floor(rng() * 1e9),
    });
  }
  const volcanoes = [
    { z: 980, x: -118, height: 150, radius: 86 },
    { z: stage.length - 420, x: 124, height: 132, radius: 76 },
  ];
  const clouds = [];
  for (let i = 0; i < 42; i++) {
    clouds.push({
      z: range(rng, 0, stage.length + 800),
      x: range(rng, -150, 150),
      alt: range(rng, 92, 150),
      radius: range(rng, 18, 44),
    });
  }
  return {
    stageIndex, rings, obstacles, islands, volcanoes, clouds,
    stripZ: stage.length, stripLength: COURSE.stripLength,
  };
}

export function createWorld(seed = 1) {
  const world = {
    seed,
    mode: MODE_FLY,
    paused: false,
    stageIndex: 0,
    course: buildCourse(0, seed),
    plane: { x: 0, alt: 62, z: 0, speed: PLANE.cruiseSpeed, bank: 0, pitch: 0 },
    score: 0,
    hull: COURSE.startHull,
    fuel: COURSE.startFuel,
    ringsPassed: 0,
    ringsTotal: STAGES[0].rings,
    nearMisses: 0,
    time: 0,
    stageTime: 0,
    banner: '',
    bannerT: 0,
    popups: [],
    events: [],
    shake: 0,
    invulnT: 0,
    ringFlashT: 0,
    crashReason: '',
    landedStats: null,
    goArounds: 0,
    windNow: 0,
    stall: false,
  };
  showBanner(world, 'EMBERWING — thread the sky-rings, then land on the lantern strip!');
  return world;
}

export function showBanner(world, text, seconds = 4.2) {
  world.banner = text;
  world.bannerT = seconds;
}

function popup(world, text, color = '#ffd76b') {
  world.popups.push({ text, color, t: 0, ttl: 1.6 });
  if (world.popups.length > 4) world.popups.shift();
}

export function nextRing(world) {
  return world.course.rings.find((r) => r.state === 'open') || null;
}

export function headingDeg(world) {
  const p = world.plane;
  const hdg = 282 + p.bank * 38 + world.windNow * 0.7;
  return ((Math.round(hdg) % 360) + 360) % 360;
}

function startStage(world, stageIndex) {
  world.stageIndex = stageIndex;
  world.course = buildCourse(stageIndex, world.seed);
  world.plane = { x: 0, alt: 62, z: 0, speed: PLANE.cruiseSpeed, bank: 0, pitch: 0 };
  world.fuel = Math.min(COURSE.startFuel, world.fuel + 55);
  world.hull = Math.min(COURSE.startHull, world.hull + 1);
  world.ringsPassed = 0;
  world.ringsTotal = STAGES[stageIndex].rings;
  world.stageTime = 0;
  world.mode = MODE_FLY;
  showBanner(world, `${STAGES[stageIndex].name} — ${world.ringsTotal} rings, then land!`);
  world.events.push({ type: 'stage' });
}

function crash(world, reason) {
  world.mode = MODE_CRASHED;
  world.crashReason = reason;
  world.shake = 1;
  world.events.push({ type: 'crash' });
}

function land(world) {
  const p = world.plane;
  const gentle = p.speed <= 92 && Math.abs(p.x) <= 8;
  const bonus = 800 + world.ringsPassed * 100 + (gentle ? 400 : 0);
  world.score += bonus;
  world.landedStats = {
    stage: world.stageIndex,
    rings: world.ringsPassed,
    ringsTotal: world.ringsTotal,
    bonus,
    gentle,
    score: world.score,
  };
  world.mode = world.stageIndex >= STAGES.length - 1 ? MODE_WON : MODE_LANDED;
  world.bannerT = 0;
  world.events.push({ type: 'land' });
}

/** Advance the world one fixed step. input: {left,right,up,down,boost,steerX,steerY}. */
export function stepWorld(world, input, dt) {
  world.events.length = 0;
  if (world.paused || world.mode === MODE_WON || world.mode === MODE_CRASHED) return world;
  if (world.mode === MODE_LANDED) {
    // Rolling out on the strip while the stage-clear card shows.
    world.plane.z += world.plane.speed * PLANE.forwardScale * dt;
    world.plane.speed = Math.max(0, world.plane.speed - 26 * dt);
    world.time += dt;
    return world;
  }
  const p = world.plane;
  const stage = STAGES[world.stageIndex];
  world.time += dt;
  world.stageTime += dt;
  world.bannerT = Math.max(0, world.bannerT - dt);
  world.shake = Math.max(0, world.shake - dt * 1.8);
  world.invulnT = Math.max(0, world.invulnT - dt);
  world.ringFlashT = Math.max(0, world.ringFlashT - dt);
  for (const pop of world.popups) pop.t += dt;
  world.popups = world.popups.filter((pop) => pop.t < pop.ttl);

  // --- flight physics: bank to turn, pitch trades speed for height ---------
  const bankTarget = clamp(
    (input.right ? 1 : 0) - (input.left ? 1 : 0) + (input.steerX || 0), -1, 1);
  const pitchTarget = clamp(
    (input.up ? 1 : 0) - (input.down ? 1 : 0) + (input.steerY || 0), -1, 1);
  const bankRate = bankTarget === 0 ? PLANE.bankReturn : PLANE.bankRate;
  p.bank += clamp(bankTarget - p.bank, -bankRate * dt, bankRate * dt);
  p.pitch += clamp(pitchTarget - p.pitch, -PLANE.pitchRate * dt, PLANE.pitchRate * dt);

  const gust = stage.wind ? Math.sin(world.time * 0.7 + world.stageIndex * 2) * stage.wind : 0;
  world.windNow = gust;

  const engineOn = world.fuel > 0;
  let accel = (PLANE.cruiseSpeed - p.speed) * 0.35;      // drag toward cruise
  if (input.boost && engineOn) accel += 34;
  accel -= p.pitch * 17;                                   // climbing bleeds speed
  if (!engineOn) accel -= 9;                               // dead engine, glide down
  p.speed = clamp(p.speed + accel * dt, PLANE.minSpeed, PLANE.maxSpeed);

  world.stall = p.speed < PLANE.stallSpeed;
  const sink = world.stall ? (PLANE.stallSpeed - p.speed) * 0.55 : 0;
  const prevZ = p.z;
  p.z += p.speed * PLANE.forwardScale * dt;
  p.x = clamp(p.x + (p.bank * PLANE.lateralRate + gust) * dt, -PLANE.maxX, PLANE.maxX);
  p.alt = clamp(p.alt + (p.pitch * PLANE.climbRate - sink) * dt, PLANE.minAlt, PLANE.maxAlt);

  world.fuel = Math.max(0, world.fuel -
    (COURSE.fuelDrain + (input.boost && engineOn ? COURSE.boostDrain : 0)) * dt);

  // --- rings: thread the hoop, graze it for a near-miss, or miss it --------
  for (const ring of world.course.rings) {
    if (ring.state !== 'open' || prevZ >= ring.z || p.z < ring.z) continue;
    const dist = Math.hypot(p.x - ring.x, p.alt - ring.alt);
    if (dist <= ring.radius) {
      ring.state = 'passed';
      world.ringsPassed += 1;
      world.score += COURSE.ringScore;
      world.fuel = Math.min(COURSE.startFuel, world.fuel + COURSE.ringFuel);
      world.ringFlashT = 0.55;
      popup(world, `+${COURSE.ringScore}  RING ${world.ringsPassed}/${world.ringsTotal}`);
      world.events.push({ type: 'ring' });
    } else if (dist <= ring.radius + COURSE.nearMissBand) {
      ring.state = 'near';
      world.nearMisses += 1;
      world.score += COURSE.nearMissScore;
      popup(world, `+${COURSE.nearMissScore}  NEAR MISS!`, '#9be7ff');
      world.events.push({ type: 'near' });
    } else {
      ring.state = 'missed';
      popup(world, 'RING MISSED', '#ff9a8a');
      world.events.push({ type: 'miss' });
    }
  }

  // --- hazards: ash spires rising from the sea, drifting storm balloons ---
  for (const ob of world.course.obstacles) {
    if (ob.kind === 'balloon') ob.x = clamp(ob.x + ob.drift * dt, -56, 56);
    if (ob.hit || prevZ >= ob.z || p.z < ob.z || world.invulnT > 0) continue;
    const struck = ob.kind === 'spire'
      ? Math.abs(p.x - ob.x) < COURSE.spireHalfWidth && p.alt < ob.height
      : Math.hypot(p.x - ob.x, p.alt - ob.alt) < COURSE.balloonRadius;
    if (!struck) continue;
    ob.hit = true;
    world.hull -= 1;
    world.shake = 1;
    world.invulnT = 1.6;
    p.speed = Math.max(PLANE.minSpeed, p.speed - 26);
    popup(world, ob.kind === 'spire' ? 'ASH SPIRE! HULL -1' : 'BALLOON STRIKE! HULL -1', '#ff8a7a');
    world.events.push({ type: 'hit' });
    if (world.hull <= 0) {
      crash(world, ob.kind === 'spire'
        ? 'The Emberwing broke up on an ash spire.'
        : 'A storm balloon took the wing clean off.');
      return world;
    }
  }

  // --- landing strip at the end of the leg --------------------------------
  const stripZ = world.course.stripZ;
  const overStrip = p.z >= stripZ && p.z <= stripZ + world.course.stripLength;
  if (overStrip && p.alt <= 7) {
    if (Math.abs(p.x) <= COURSE.stripHalfWidth && p.speed <= COURSE.maxLandingSpeed) {
      land(world);
    } else if (Math.abs(p.x) > COURSE.stripHalfWidth) {
      crash(world, 'Off the strip and into the lagoon shallows.');
    } else {
      crash(world, 'Too fast — she bounced, slewed and nosed over.');
    }
    return world;
  }
  if (p.z > stripZ + world.course.stripLength + 60) {
    // Overshot: circle back for another approach, at a fuel cost.
    world.goArounds += 1;
    p.z = stripZ - 780;
    p.alt = Math.max(p.alt, 55);
    world.fuel = Math.max(0, world.fuel - 9);
    showBanner(world, 'Overshot the strip — going around for another approach!', 3.4);
    world.events.push({ type: 'goaround' });
    return world;
  }

  // --- the sea is unforgiving ---------------------------------------------
  if (p.alt <= 2.5 && !overStrip) {
    crash(world, world.fuel <= 0
      ? 'Out of fuel, she glided down into the sea.'
      : 'She ditched in the sea between the islands.');
    return world;
  }
  return world;
}

/** Enter/click after a landing card, win or crash: next leg or fresh run. */
export function advanceWorld(world) {
  if (world.mode === MODE_LANDED) {
    startStage(world, world.stageIndex + 1);
    return world;
  }
  if (world.mode === MODE_WON || world.mode === MODE_CRASHED) {
    const fresh = createWorld(world.seed);
    Object.assign(world, fresh);
  }
  return world;
}
