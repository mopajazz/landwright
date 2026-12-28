# Landwright desktop

Studio, the Landwright editor, as a desktop app for **Windows** and **macOS**, built with Electron. It runs the same files as the website (`app/studio.html` and `app/lw/`). Nothing is copied or forked, so every web release is also a desktop release once it's rebuilt.

## What's different from the browser

- **Its own window and icon.** It opens straight into the editor, remembers the window's size and position, and runs only one copy at a time.
- **Worlds are kept by the app.** The library lives in the app's own storage (`app://landwright`), separate from any browser. Clearing browser data doesn't erase it, and the storage is marked persistent. To move worlds from the website, download a backup file from Worlds in the browser, then use **Import** in the app.
- **Native menus.** File → Worlds… / Save / Print Map…, Edit → Undo / Redo, View → zoom and full screen, Help → Tours and Shortcuts. These menu items send the same shortcuts the editor already uses (Ctrl/⌘+O, S, Z, Shift+Z), so they behave exactly like the keys. Print Map… opens the system's print window with the map alone on the page.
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

Each platform has to be built on its own OS. The **Desktop app** GitHub Actions workflow (`.github/workflows/desktop.yml`) does both.

**To make a release** (no git commands needed): on GitHub, open **Actions → Desktop app → Run workflow**, keep the branch on `main` and **Make a draft release** ticked, and press the green button. About 15 minutes later a draft release named `desktop-v<version>` appears under **Releases** with the Mac `.dmg`, the Windows installers and `latest.yml`. Check it, then press **Publish**. Pushing a matching `desktop-v*` tag does the same, if you prefer git.

Keep `version` in `desktop/package.json` in step with the version in Studio's footer (`app/studio.html`). A desktop test fails if they differ, and the workflow refuses a tag that doesn't match.

## Updates

Installed copies check GitHub about 15 seconds after launch and every six hours, and **Check for Updates…** checks on demand (in the Landwright menu on macOS, in Help on Windows). They look at the latest *published* `desktop-v*` release, so a draft release reaches nobody until you publish it.

- **Windows installer:** the update downloads in the background, then asks to restart. Choosing *Later* installs it the next time you quit. The open world is saved first.
- **macOS and the Windows portable .exe:** a dialog offers the new version and opens its release page, and you install it over the old copy. macOS can't swap in an unsigned app by itself; once the build is signed and notarized, the Mac can use the same automatic path as Windows (add a `zip` target to `mac.target` and set `mode` in `updater.mjs`).
- **Worlds are kept across updates.** They live in the app's own storage, not inside the app bundle. That includes the update from the original editor (v2.18.7) to Studio.

To ship one: merge the web change, bump `version`, run the workflow as above, then publish the draft release.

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
