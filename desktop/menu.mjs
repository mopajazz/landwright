// The native menu. Landwright already handles its own shortcuts (Ctrl/Cmd+Z,
// Shift+Z, S, O, P) in the page, so those items forward a real key press to
// the page instead of reimplementing them. That keeps text fields' own undo,
// the "ignore keys while a dialog is open" rules and everything else intact.
import { Menu, shell } from 'electron';

const isMac = process.platform === 'darwin';
const HOME = 'https://mopajazz.github.io/landwright/';
const DOCS = 'https://github.com/mopajazz/landwright/blob/main/docs/';

// Send the shortcut to the page as if it had been typed.
export function pressKey(win, key, { shift = false } = {}) {
  if (!win || win.isDestroyed()) return;
  const modifiers = [isMac ? 'meta' : 'control', ...(shift ? ['shift'] : [])];
  const keyCode = shift ? key.toUpperCase() : key;
  win.webContents.focus();
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
}

// Click an element of the editor by id (the same buttons the page shows).
export function clickControl(win, id) {
  if (!win || win.isDestroyed()) return;
  win.webContents.executeJavaScript(`document.getElementById(${JSON.stringify(id)})?.click()`).catch(() => {});
}

// The page puts the map alone on the sheet when it hears that a print begins.
export function printMap(win) {
  if (!win || win.isDestroyed()) return;
  win.webContents.executeJavaScript('window.print()').catch(() => {});
}

// Accelerators are shown in the menu; on Windows and Linux they are not
// registered so the key still reaches the page directly. On macOS the menu
// takes the key equivalent first and the click handler forwards it.
const forwarded = (label, key, opts = {}) => ({
  label,
  accelerator: `CmdOrCtrl+${opts.shift ? 'Shift+' : ''}${key.toUpperCase()}`,
  registerAccelerator: false,
  click: (_item, win) => pressKey(win, key, opts),
});

export function buildMenu({ appName, checkForUpdates = () => {} }) {
  const updates = { label: 'Check for Updates…', click: () => checkForUpdates() };
  const template = [
    ...(isMac ? [{
      label: appName,
      submenu: [
        { role: 'about' },
        updates,
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    }] : []),
    {
      label: 'File',
      submenu: [
        forwarded('Worlds…', 'o'),
        forwarded('Save', 's'),
        { type: 'separator' },
        { label: 'Print Map…', click: (_i, win) => printMap(win) },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        forwarded('Undo', 'z'),
        forwarded('Redo', 'z', { shift: true }),
        { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [
        { label: 'Tours and Shortcuts', click: (_i, win) => clickControl(win, 'help') },
        { type: 'separator' },
        { label: 'Tutorial', click: () => shell.openExternal(DOCS + 'tutorial.md') },
        { label: 'Knowledge Base', click: () => shell.openExternal(DOCS + 'kb/index.md') },
        { label: 'Landwright on the Web', click: () => shell.openExternal(HOME) },
        ...(isMac ? [] : [{ type: 'separator' }, updates]),
      ],
    },
  ];
  return Menu.buildFromTemplate(template);
}
