// Keeping the desktop app current. Releases are GitHub releases tagged
// desktop-v<version> (see .github/workflows/desktop.yml).
//
// - Windows installer (NSIS): electron-updater downloads the new version in the
//   background and asks to restart; if you choose Later it installs on quit.
// - macOS and the Windows portable .exe: the app checks the latest release and
//   offers to open its download page. macOS can't swap in an unsigned app by
//   itself (Squirrel.Mac requires code signing), and a portable .exe has no
//   installer to update. Once the Mac build is signed, it can use the same path
//   as Windows.
import { app, dialog, net, shell } from 'electron';
import { isNewer, updateMode as modeFor, versionFromTag } from './update-version.mjs';

export const REPO = 'mopajazz/landwright';
const RELEASES = `https://github.com/${REPO}/releases`;
const LATEST_API = `https://api.github.com/repos/${REPO}/releases/latest`;
const FIRST_CHECK_MS = 15_000;
const EVERY_MS = 6 * 60 * 60 * 1000;

export function createUpdater({ getWindow, saveFirst = async () => {} }) {
  const mode = modeFor({ platform: process.platform, env: process.env, packaged: app.isPackaged });
  let offered = null; // a version already offered this session, so it isn't asked twice
  let autoUpdater = null;

  const message = (options) => {
    const win = getWindow();
    return win && !win.isDestroyed() ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options);
  };

  async function latestRelease() {
    const response = await net.fetch(LATEST_API, { headers: { Accept: 'application/vnd.github+json' } });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    const release = await response.json();
    return { version: versionFromTag(release.tag_name), url: release.html_url || RELEASES };
  }

  async function checkByNotice(manual) {
    const { version, url } = await latestRelease();
    if (version && isNewer(version, app.getVersion())) {
      if (!manual && offered === version) return;
      offered = version;
      const { response } = await message({
        type: 'info', buttons: ['Download', 'Later'], defaultId: 0, cancelId: 1,
        message: `Landwright ${version} is available`,
        detail: `You have ${app.getVersion()}. Download the new version and install it over this one; your worlds stay where they are.`,
      });
      if (response === 0) shell.openExternal(url);
    } else if (manual) {
      await message({ type: 'info', message: 'Landwright is up to date', detail: `You have the latest version, ${app.getVersion()}.` });
    }
  }

  async function installer() {
    if (autoUpdater) return autoUpdater;
    ({ autoUpdater } = (await import('electron-updater')).default);
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-downloaded', async ({ version }) => {
      if (offered === version) return;
      offered = version;
      const { response } = await message({
        type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0, cancelId: 1,
        message: `Landwright ${version} is ready`,
        detail: 'Restart to finish updating. If you choose Later, it installs the next time you quit. Your worlds are saved first.',
      });
      if (response === 0) { await saveFirst(); autoUpdater.quitAndInstall(); }
    });
    return autoUpdater;
  }

  async function check({ manual = false } = {}) {
    try {
      if (mode === 'none') {
        if (manual) await message({ type: 'info', message: 'Updates are off in development', detail: 'Run from source, the app follows your checkout; packaged builds check GitHub releases.' });
        return;
      }
      if (mode === 'notify') return await checkByNotice(manual);
      const updater = await installer();
      const result = await updater.checkForUpdates();
      if (manual && !(result?.updateInfo && isNewer(result.updateInfo.version, app.getVersion()))) {
        await message({ type: 'info', message: 'Landwright is up to date', detail: `You have the latest version, ${app.getVersion()}.` });
      } else if (manual) {
        await message({ type: 'info', message: `Downloading Landwright ${result.updateInfo.version}`, detail: 'It downloads in the background; you will be asked to restart when it is ready.' });
      }
    } catch (error) {
      // Offline or GitHub unreachable: stay quiet unless asked. A 404 means no
      // desktop release has been published yet.
      if (!manual) return;
      if (/\b404\b/.test(String(error?.message || error))) await message({ type: 'info', message: 'Landwright is up to date', detail: `No newer desktop release has been published. You have ${app.getVersion()}.` });
      else await message({ type: 'warning', message: 'Could not check for updates', detail: String(error?.message || error) });
    }
  }

  function start() {
    if (mode === 'none') return;
    setTimeout(() => check(), FIRST_CHECK_MS);
    setInterval(() => check(), EVERY_MS).unref?.();
  }

  return { mode, check, start };
}
