// Keyboard and mouse input. The keyboard drives: arrows or WASD, SPACE (or
// SHIFT) to drift. The mouse starts and restarts races by clicking, and
// holding the button down steers toward the pointer for players who prefer
// it. Nothing here knows the rules; it only reports what the player asks.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift', ShiftLeft: 'drift', ShiftRight: 'drift',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, drift: false };
  const pointer = { active: false, x: 0, clicked: false };
  let startQueued = false;

  window.addEventListener('keydown', (event) => {
    const action = KEYMAP[event.code];
    if (action) {
      held[action] = true;
      event.preventDefault();
    }
    if (event.code === 'Enter') startQueued = true;
  });
  window.addEventListener('keyup', (event) => {
    const action = KEYMAP[event.code];
    if (action) {
      held[action] = false;
      event.preventDefault();
    }
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointer.active = true;
    pointer.clicked = true;
    startQueued = true;
    setPointer(event);
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => { if (pointer.active) setPointer(event); });
  canvas.addEventListener('pointerup', () => { pointer.active = false; });
  canvas.addEventListener('pointercancel', () => { pointer.active = false; });

  function setPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = (event.clientX - rect.left) / rect.width * canvas.width;
  }

  return {
    /** The driving input for this step; `playerX` is the player car's canvas x, for pointer steering. */
    read(playerX) {
      let steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      if (pointer.active) {
        steer = Math.max(-1, Math.min(1, (pointer.x - playerX) / 110));
      }
      return {
        throttle: (held.up ? 1 : 0) - (held.down ? 1 : 0),
        steer,
        drift: held.drift,
      };
    },
    /** True once per click or Enter press; the caller decides what starting means. */
    consumeStart() {
      const was = startQueued;
      startQueued = false;
      return was;
    },
    get pointerActive() { return pointer.active; },
  };
}
