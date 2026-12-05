// Keyboard + mouse + wheel input for Stellar Drift.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, clicked: null, wheel: 0 };
  let onKey = null;

  const keydown = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) keys.add(e.code);
    if (onKey) onKey(e.code, e);
  };
  const keyup = (e) => keys.delete(e.code);
  const blur = () => keys.clear();
  const mousemove = (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  };
  const mousedown = (e) => {
    mousemove(e);
    mouse.clicked = { x: mouse.x, y: mouse.y, button: e.button };
  };
  const wheel = (e) => {
    e.preventDefault();
    mouse.wheel += e.deltaY;
  };

  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', blur);
  canvas.addEventListener('mousemove', mousemove);
  canvas.addEventListener('mousedown', mousedown);
  canvas.addEventListener('wheel', wheel, { passive: false });

  return {
    keys, mouse,
    isDown: (code) => keys.has(code),
    takeClick() { const c = mouse.clicked; mouse.clicked = null; return c; },
    takeWheel() { const w = mouse.wheel; mouse.wheel = 0; return w; },
    setKeyHandler(fn) { onKey = fn; },
  };
}
