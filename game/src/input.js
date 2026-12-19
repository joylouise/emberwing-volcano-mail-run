// EMBERWING input: keyboard (arrows/WASD + space) and pointer drag steering.
// Exposes a plain input object the world step reads each tick.

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'boost',
};

export function createInput(canvas, hooks) {
  const input = {
    left: false, right: false, up: false, down: false, boost: false,
    steerX: 0, steerY: 0,
  };
  let dragging = false;
  let dragStart = null;

  window.addEventListener('keydown', (event) => {
    if (KEYMAP[event.code]) {
      input[KEYMAP[event.code]] = true;
      event.preventDefault();
      hooks.onGesture();
    } else if (event.code === 'KeyP' || event.code === 'KeyH' || event.code === 'Escape') {
      hooks.onPause();
    } else if (event.code === 'KeyM') {
      hooks.onMute();
    } else if (event.code === 'Enter') {
      hooks.onAdvance();
      hooks.onGesture();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (KEYMAP[event.code]) input[KEYMAP[event.code]] = false;
  });
  window.addEventListener('blur', () => {
    input.left = input.right = input.up = input.down = input.boost = false;
    input.steerX = input.steerY = 0;
    dragging = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    dragging = true;
    dragStart = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    hooks.onGesture();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging || !dragStart) return;
    const clamp = (v) => Math.min(1, Math.max(-1, v));
    input.steerX = clamp((event.clientX - dragStart.x) / 130);
    input.steerY = clamp(-(event.clientY - dragStart.y) / 130);
  });
  const endDrag = () => {
    dragging = false;
    dragStart = null;
    input.steerX = 0;
    input.steerY = 0;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('dblclick', () => hooks.onAdvance());

  return input;
}
