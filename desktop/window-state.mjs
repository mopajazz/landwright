// Remembers the window's size, position and maximized state between launches.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const DEFAULTS = { width: 1440, height: 900, maximized: false };

export function loadWindowState(dir, screen) {
  let state = { ...DEFAULTS };
  try { state = { ...state, ...JSON.parse(readFileSync(path.join(dir, 'window-state.json'), 'utf8')) }; } catch {}
  // Drop a saved position that is no longer on any display (an unplugged monitor).
  if (state.x !== undefined && screen) {
    const visible = screen.getAllDisplays().some(({ workArea: a }) =>
      state.x < a.x + a.width - 80 && state.x + state.width > a.x + 80 &&
      state.y >= a.y - 20 && state.y < a.y + a.height - 80);
    if (!visible) { delete state.x; delete state.y; }
  }
  return state;
}

export function trackWindowState(win, dir) {
  let timer;
  const write = () => {
    clearTimeout(timer);
    if (win.isDestroyed()) return;
    const bounds = win.isMaximized() || win.isFullScreen() ? win.getNormalBounds() : win.getBounds();
    try { writeFileSync(path.join(dir, 'window-state.json'), JSON.stringify({ ...bounds, maximized: win.isMaximized() })); } catch {}
  };
  const save = () => { clearTimeout(timer); timer = setTimeout(write, 300); };
  for (const event of ['resize', 'move', 'maximize', 'unmaximize']) win.on(event, save);
  win.on('close', write);
}
