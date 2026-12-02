// Keyboard and mouse input. Arrows or WASD drive, Space is the
// handbrake, Enter confirms menus, R restarts, M mutes. The mouse is
// only used for the start and restart buttons.

const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let click = null;

  window.addEventListener('keydown', (ev) => {
    if (Object.values(KEYS).flat().includes(ev.code) || ev.code === 'Space') {
      ev.preventDefault();
    }
    if (!held.has(ev.code)) pressed.add(ev.code);
    held.add(ev.code);
  });
  window.addEventListener('keyup', (ev) => held.delete(ev.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (ev) => {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: ((ev.clientX - rect.left) / rect.width) * canvas.width,
      y: ((ev.clientY - rect.top) / rect.height) * canvas.height,
    };
  });

  const anyHeld = (codes) => codes.some((c) => held.has(c));

  return {
    control() {
      return {
        steer: (anyHeld(KEYS.left) ? -1 : 0) + (anyHeld(KEYS.right) ? 1 : 0),
        throttle: anyHeld(KEYS.up) ? 1 : 0,
        brake: anyHeld(KEYS.down) ? 1 : 0,
        handbrake: held.has('Space'),
      };
    },
    confirm() {
      const yes = pressed.has('Enter') || pressed.has('Space') || click !== null;
      return yes;
    },
    restart() {
      return pressed.has('KeyR');
    },
    mute() {
      return pressed.has('KeyM');
    },
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
    endFrame() {
      pressed.clear();
    },
  };
}
