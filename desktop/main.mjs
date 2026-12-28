// Landwright desktop: Studio, the same editor as the website, in its own window.
// One window only, because two copies of the editor would autosave over each
// other's worlds in the shared library.
import { app, BrowserWindow, Menu, protocol, screen, session, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORIGIN, PRIVILEGES, SCHEME, createHandler } from './app-protocol.mjs';
import { buildMenu, pressKey } from './menu.mjs';
import { createUpdater } from './updater.mjs';
import { loadWindowState, trackWindowState } from './window-state.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
// Packaged builds carry the web files in resources/web; in development they
// are the repository root, one level up.
const webRoot = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.resolve(here, '..');
const START = `${ORIGIN}/app/studio.html`;

protocol.registerSchemesAsPrivileged([PRIVILEGES]);

if (!app.requestSingleInstanceLock()) app.quit();

let mainWindow = null;

function isAppUrl(url) { return url.startsWith(ORIGIN + '/'); }

function openOutside(url) {
  if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
}

function createWindow() {
  const state = loadWindowState(app.getPath('userData'), screen);
  const win = new BrowserWindow({
    x: state.x, y: state.y, width: state.width, height: state.height,
    minWidth: 960, minHeight: 600,
    title: 'Landwright',
    backgroundColor: '#171d19',
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  if (state.maximized) win.maximize();
  trackWindowState(win, app.getPath('userData'));
  win.once('ready-to-show', () => win.show());

  // Links that leave the app (Tutorial, Knowledge base, …) open in the browser.
  win.webContents.setWindowOpenHandler(({ url }) => { if (!isAppUrl(url)) openOutside(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (event, url) => { if (!isAppUrl(url)) { event.preventDefault(); openOutside(url); } });

  win.loadURL(START);
  win.on('closed', () => { if (mainWindow === win) mainWindow = null; });
  return win;
}

app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

app.whenReady().then(() => {
  protocol.handle(SCHEME, createHandler(webRoot));

  // Downloads (map PNGs, heightmaps, backup files) ask where to save,
  // starting in the user's Downloads folder.
  session.defaultSession.on('will-download', (_event, item) => {
    item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), item.getFilename()) });
  });
  // The app needs no camera, microphone, location or notifications.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, done) => done(permission === 'fullscreen' || permission === 'clipboard-sanitized-write'));

  // Updates: save the open world (Ctrl/Cmd+S in the editor) before restarting into a new version.
  const updater = createUpdater({
    getWindow: () => mainWindow,
    saveFirst: async () => { pressKey(mainWindow, 's'); await new Promise(resolve => setTimeout(resolve, 800)); },
  });
  Menu.setApplicationMenu(buildMenu({ appName: app.name, checkForUpdates: () => updater.check({ manual: true }) }));
  mainWindow = createWindow();
  updater.start();

  app.on('activate', () => { if (!mainWindow) mainWindow = createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

