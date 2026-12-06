# Landwright desktop

The Landwright editor as a desktop app for **Windows** and **macOS**, built with Electron. It runs the same files as the website (the repository root). Nothing is copied or forked, so every web release is also a desktop release once it's rebuilt.

## What's different from the browser

- **Its own window and icon.** It opens straight into the editor, remembers the window's size and position, and runs only one copy at a time.
- **Worlds are kept by the app.** The library lives in the app's own storage (`app://landwright`), separate from any browser. Clearing browser data doesn't erase it, and the storage is marked persistent. To move worlds from the website, download a backup file from Worlds in the browser, then use **Import** in the app.
- **Native menus.** File → Worlds… / Save / Print Map…, Edit → Undo / Redo, View → zoom and full screen, Help → Tours and Shortcuts. These menu items send the same shortcuts the editor already uses (Ctrl/⌘+O, S, Z, Shift+Z), so they behave exactly like the keys.
- **Downloads ask where to save.** The save dialog starts in your Downloads folder. Links to the tutorial and knowledge base open in your normal browser.
- **Offline.** Everything is bundled. Only the optional Google Fonts need a connection, and system fonts stand in without one.

## Run it from source

```bash
cd desktop
npm install
npm start
```

`npm start` serves the repository root, so edits to the editor show up after **View → Reload**.

## Build installers

```bash
npm run dist:mac   # Landwright-<version>-mac.dmg, for Intel and Apple silicon (run on a Mac)
npm run dist:win   # Landwright-Setup-<version>-x64/arm64.exe and a portable .exe
```

Each platform has to be built on its own OS. The **Desktop app** GitHub Actions workflow (`.github/workflows/desktop.yml`) does both. Run it from the Actions tab and download the installers from the run, or push a tag to put them on a draft release (publish it from the Releases page when ready):

```bash
git tag desktop-v2.18.6 && git push origin desktop-v2.18.6
```

Keep `version` in `desktop/package.json` in step with the web cache revision.

## Not code-signed yet

The builds are unsigned, so the first launch shows a warning:

- **macOS:** right-click Landwright in Applications, choose **Open**, then **Open** again. (On macOS 15+, use System Settings → Privacy & Security → **Open Anyway**.)
- **Windows:** SmartScreen says "Windows protected your PC". Choose **More info → Run anyway**.

Signing needs an Apple Developer ID (with notarization) and a Windows code-signing certificate. electron-builder picks them up from the `CSC_LINK` / `CSC_KEY_PASSWORD` (plus `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`) secrets. Remove `CSC_IDENTITY_AUTO_DISCOVERY: 'false'` from the workflow once they're set.

## Files

| File | Role |
| --- | --- |
| `main.mjs` | App start-up, the window, link and download handling |
| `app-protocol.mjs` | Serves the web files at `app://landwright/` (a fixed origin keeps IndexedDB worlds between launches; `file://` can't load ES modules) |
| `menu.mjs` | Native menu; forwards shortcuts to the editor |
| `window-state.mjs` | Remembers window size and position |
| `build/icon.png` | App icon, made from the Rivercut logo by `npm run icon` |
| `test/` | `npm test`: the file server's mapping, content types and bundle coverage |
