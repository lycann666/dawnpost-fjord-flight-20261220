// Keyboard and mouse controls. Arrows or WASD bank and pitch (pull back to climb, like a
// stick), Shift/Ctrl work the throttle, the mouse steers while held and the wheel trims
// power. One-shot keys (flaps, parcel, camera, pause) are queued as actions for main.

export function makeInput(canvas) {
  const keys = new Set();
  const actions = [];
  const mouse = { down: false, x: 0, y: 0, wheel: 0 };

  const oneShot = {
    KeyF: 'flaps', KeyX: 'drop', KeyC: 'camera', KeyP: 'pause',
    KeyM: 'mute', Enter: 'confirm', KeyR: 'restart', KeyH: 'help',
  };
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat && oneShot[event.code]) actions.push(oneShot[event.code]);
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    mouse.down = true; mouse.x = event.clientX; mouse.y = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (mouse.down) { mouse.x = event.clientX; mouse.y = event.clientY; }
  });
  const release = () => { mouse.down = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    mouse.wheel += event.deltaY < 0 ? 0.14 : -0.14;
  }, { passive: false });

  const held = (...codes) => codes.some((code) => keys.has(code));

  return {
    /** Continuous flight input for this frame, merged from keys and mouse. */
    flight(viewW, viewH) {
      let roll = (held('ArrowRight', 'KeyD') ? 1 : 0) - (held('ArrowLeft', 'KeyA') ? 1 : 0);
      // Pull back (Down / S) climbs, push forward (Up / W) descends — stick logic.
      let pitch = (held('ArrowDown', 'KeyS') ? 1 : 0) - (held('ArrowUp', 'KeyW') ? 1 : 0);
      let throttleDelta = (held('ShiftLeft', 'ShiftRight', 'Equal') ? 1 : 0)
        - (held('ControlLeft', 'ControlRight', 'Minus') ? 1 : 0);
      if (mouse.down) {
        roll += Math.max(-1, Math.min(1, (mouse.x - viewW / 2) / (viewW * 0.32)));
        pitch += Math.max(-1, Math.min(1, (mouse.y - viewH / 2) / (viewH * 0.32)));
      }
      throttleDelta += mouse.wheel * 4;
      mouse.wheel = 0;
      return {
        roll: Math.max(-1, Math.min(1, roll)),
        pitch: Math.max(-1, Math.min(1, pitch)),
        throttleDelta: Math.max(-1.6, Math.min(1.6, throttleDelta)),
        brake: held('KeyB', 'Space'),
      };
    },
    /** Drain queued one-shot actions. */
    takeActions() { return actions.splice(0, actions.length); },
  };
}
