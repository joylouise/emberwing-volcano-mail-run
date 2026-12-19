// EMBERWING boot + game loop: fixed-step simulation, canvas sized to the
// window (capped for crispness), status line for screen readers, and the
// deterministic ?shot= scenes used for the hand-in screenshots.

import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { drawWorld } from './render.js';
import { buildShotWorld } from './shots.js';
import { MODE_FLY, advanceWorld, createWorld, stepWorld } from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed')) || 7;

let viewW = 1280;
let viewH = 800;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const audio = createAudio();
const world = shot ? buildShotWorld(shot, seed) : createWorld(seed);

const input = createInput(canvas, {
  onGesture: () => audio.unlock(),
  onPause: () => {
    if (world.mode === MODE_FLY) world.paused = !world.paused;
  },
  onMute: () => {
    const muted = audio.toggleMute();
    status.textContent = muted ? 'Sound muted.' : 'Sound on.';
  },
  onAdvance: () => {
    advanceWorld(world);
    status.textContent = 'Emberwing flying. Thread the rings, then land on the lantern strip.';
  },
});

const STEP = 1 / 60;
let last = performance.now();
let accumulator = 0;
let announcedMode = '';

function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!shot) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      stepWorld(world, input, STEP);
      for (const event of world.events) audio.play(event.type);
      accumulator -= STEP;
    }
    audio.setEngine(world.plane.speed, world.mode === MODE_FLY && !world.paused);
    if (world.mode !== announcedMode) {
      announcedMode = world.mode;
      status.textContent =
        world.mode === 'crashed' ? `Crashed. ${world.crashReason} Press Enter to fly again.`
        : world.mode === 'won' ? `All mail delivered. Final score ${world.score}. Press Enter to fly again.`
        : world.mode === 'landed' ? `Landed. Score ${world.score}. Press Enter for the next leg.`
        : 'Emberwing flying. Thread the rings, then land on the lantern strip.';
    }
  }
  drawWorld(ctx, world, viewW, viewH, shot ? 12.5 : now / 1000);
  if (!shot) requestAnimationFrame(frame);
}

if (shot) {
  // One frozen, deterministic frame for the screenshot.
  drawWorld(ctx, world, viewW, viewH, 12.5);
  document.title = `Emberwing shot: ${shot}`;
} else {
  requestAnimationFrame(frame);
}
