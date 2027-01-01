# Landwright — engineering and product handoff

**Documentation date:** January 1, 2027 (America/New_York)<br>
**Displayed release:** `v2.23.0` (Studio's footer and the desktop app) · **Project schema written:** `9` or `10` (square), `11` (other pages)<br>
**Repository:** https://github.com/mopajazz/landwright · **Live app:** https://landwright.vercel.app/

This document describes **the app as it is now**. It is edited in place whenever behavior changes; it is not appended to. Release-by-release engineering notes (why decisions were made, measurements, rejected directions) live in [docs/release-history.md](https://github.com/mopajazz/landwright/blob/main/docs/release-history.md). Source and tests are authoritative where this document and the code disagree; fix the document when that happens.

## 0. Start here

### In short, for a reader without the code

Landwright is a map builder that runs in the browser. You start on a square of level land or open water and shape it by hand: raise and lower ground, draw coasts, carve rivers, paint ground and woods, then look at it from above or in 3D, print it or save a picture.

**There are two apps, both free of accounts, servers and build steps:**

| App | For | Address | How it differs |
| --- | --- | --- | --- |
| **Studio** | Desktop | https://landwright.vercel.app/studio.html | The desktop editor. The front page links to it and the desktop app opens it. Four named brushes (Soft, Sharp, Rough, Scattered), tools that keep building while held, Share and Download. |
| **Pocket** | Phone | https://landwright.vercel.app/pocket.html | Direct tools on a movable toolbar. Shares Studio's terrain code. |

**The front page** at https://landwright.vercel.app/ is Pocket itself with its tools out of sight: open water that becomes land under the visitor's hand, then **Keep shaping**. It links to both apps. More in §4.9.

**Studio is the one desktop editor** (user, December 27, 2026: "Make Studio the one"). There is no other, and no page or guide should point to one. Older addresses, GitHub Pages included, only forward to landwright.vercel.app (§2).

**Studio and Pocket move together** (user, December 27, 2026: "Assume that if changes apply to studio and pocket that they should always be updated."). A change that suits both is made in both. One exception so far, which the user chose: Studio's height number stays beside the brush, although Pocket's stands at the top.

**What just changed (December 27, 2026).** The user found the app substantially slower and confusing, and asked to return to WorldPainter's way: a canvas of a set size to start on. Every new world is now one 256 × 256 square that starts as Land or Water. The map that grew as you drew, the brush that followed the zoom, the premade worlds, the 1K to 8K sizes and the instructions are gone. New land comes out of the sea dry, and the page rests when nothing moves.

**What any new idea has to respect**

- A small interface over deep behaviour. If a label is vague, it goes. A first-time visitor should not need instructions.
- "Paint intent, terrain decides": the user likes tools where the land works out the detail, such as woods that grow only where they can.
- Freehand drawing. No points to place, no draft to finish.
- It must stay fast on an ordinary computer. Drawing cost grows with the number of points on the map, which is why the canvas is small.
- §3 lists what was tried and removed. Bringing any of it back is the user's call.

**Not settled**

1. **Speed on real computers.** All measurements come from a cloud machine without a graphics card. The user has not yet said whether it feels faster.
2. **Settlements and named places.** Parked, with a rough study in [#55](https://github.com/mopajazz/landwright/pull/55) to react to.
3. **Light and shadow.** The next agreed visual step is written but not merged ([#54](https://github.com/mopajazz/landwright/pull/54)).

### Contracts

| Contract | Current state |
| --- | --- |
| Release | **v2.23.0**: River is drawn first and carved on release, in either direction, with a ribbon that shows what it will do (§4.5). Before it **v2.22.8**: Raise and Lower start at 25% Strength in Pocket too. Explore ([#89](https://github.com/mopajazz/landwright/pull/89)) came in between without a version of its own. |
| Live deployment | **`main` is what is live at https://landwright.vercel.app/.** Vercel is connected to the repository: a merge to `main` publishes by itself, and every other branch gets a private preview. The [release history](https://github.com/mopajazz/landwright/blob/main/docs/release-history.md) has the last file-by-file check. |
| Runtime | Static HTML/CSS/ES modules served by Vercel from `main`. No build step, backend, accounts or runtime packages. Studio and Pocket import `lw/x.mjs` through an import map in the page. |
| Project format | Writes **9 or 10** (11 for other shapes), imports **1–11**. Saved: terrain, paint, material coverage, forest density, routes, basin fills, **water sources** (droplet pours as released amounts, springs, basin levels; water itself is never saved), legacy drawings/landmarks, layer flags. |
| Toolbar | **Nine** Studio tools in order — Land, Text, Raise, Lower, Smooth, Flatten, River, Path, Paint. |
| Erasing | **Shift + Paint** with Paint's *Shift erase target*. There is no Erase tool. |
| D / E keys | Strength for Raise/Lower/Smooth (1% steps up to 10%, then 5%), River Follow terrain (5%), Paint/Path Opacity (5%), Flatten target (1). Shift = four steps (Flatten: 10). Land ignores them. In Flatten, **[ / ]** adjusts Strength. In Paint, **[ / ]** step the material's character dial or Forest Density (5%, Shift 20%). |
| Navigation | Space + left-drag or middle-drag pans (2D/3D); on touch, a two-finger drag pans. Right/Alt-drag orbits in 3D. |
| Terrain sizes | New worlds are always 256². Older worlds and imports of 16–512 blocks a side, square or not, still open. |
| Height | Hard limits 0–255. Each world has a working range, *Seabed floor* (default 20) to *Highest peak* (default 190), that Raise, Lower and Flatten never pass. 3D draws every size with the same proportions. |
| Water | **One live water field with momentum** (`water-field.mjs`, Dec 1, 2026): sea, lakes and running water flow together and refill visibly from their sources on reopen; **creeks flow for good**; **edit-window erosion** with an Off · Gentle · Lively · Wild setting; **River strokes** that show their river first, carve it on release and leave a flowing **creek** (a river route record); the **droplet** for deliberate extra water; basin fill/drain; and rivers from older maps (fixed levels, Reflow). |
| Look | Eleven earthen ground materials with terrain-responsive texture; terrain-integrated woodland; close-zoom surface detail. Static: no ambient animation (Walk and Living World were removed on December 1, 2026). |
| Worlds | Every world is stored in the browser's IndexedDB (§8), kept per address. Studio keeps a library of worlds; Pocket keeps its own maps (§4.9). The app reopens the last world; **Worlds** (header, Ctrl/Cmd+O) is the only way to create, switch, import, copy, delete or download. |
| Exports | From each world's menu in Worlds: Small / Medium / Large / Extra large map image (1024 / 2048 / 4096 / 8192 px wide), 8-bit or 16-bit Heightmap PNG at grid size with bed elevations only, and the editable project JSON ("backup file"). Works for closed worlds too. Studio also has **Share** and **Download** in its header, and Pocket has **Share** (§4.9). |
| Tests | `npm test`: **676 passed, 0 failed** (January 1, 2027). |
| Settlements | **Parked.** Removed in v2.9; the user may want them back in a different form (§12). |

**Preserve:** Studio's header has Share and Download, no Print or Export button (user, December 27, 2026; §4.9). Beginner guidance must prominently say to start Raise/Lower at **5–10% Strength**, use short strokes, inspect, and increase gradually. Keep eight tools. Never save derived water, canopy or texture geometry into bed heights or project files.

## 1. Working agreement

Several agents and people change this repository. These rules exist because earlier work drifted when they were not followed.

- **Roles** (set by the user on December 1, 2026). The user decides product direction. **Claude owns the code**: it implements, reviews and merges changes, and keeps the tests and this handoff current. **ChatGPT/Codex handles art direction** (look and visual style: materials, palettes, textures, illustration, map style). Codex still contributes, including code for art work, but through a branch and PR that Claude reviews and merges; Codex does not merge to `main` itself. Before starting work, check open PRs so two agents do not change the same files at once.
- **Branches and pull requests.** Every change goes through a branch and a PR; do not push to `main` directly. A PR description says what changed, how it was verified, and what was not verified (real GPU, touch, etc.).
- **This document.** The agent that changes behavior updates the relevant section here in the same PR, by editing it. Add release notes, measurements and rationale to `docs/release-history.md` instead of new sections here. Keep the skill snapshot (§10) in sync.
- **No test workflow yet.** The only workflow builds the desktop app (`.github/workflows/desktop.yml`); it also runs on pull requests that touch `desktop/`. Run `npm test` before every PR. Adding a test workflow is an open item (§11).
- **Evidence.** Never cite machine-local paths (`/tmp/...`, `/workspace/...`) as evidence; others cannot open them. Cite commits, Vercel deployment IDs, test counts, or files committed to the repository.

## 2. Identity and hosting

| Item | Value |
| --- | --- |
| Product name | **Landwright** |
| Repository | https://github.com/mopajazz/landwright (formerly `worldpainter-studio`; GitHub redirects the old repository and git URLs) |
| Live application | https://landwright.vercel.app/ (front page), `/studio.html`, `/pocket.html`, `/images.html`; `vercel.json` maps them to the files in `app/` |
| Branch | `main` |
| Front page | `app/pocket.html`, which opens with its tools out of sight at `/` or with `?first` (§4.9) |
| Older addresses | Kept only to forward; don't link to them. On GitHub Pages: `index.html`, `editor.html` and a script at the top of each page in `app/`. On Vercel: the redirects in `vercel.json`. |
| Studio and Pocket | `app/studio.html`, `app/pocket.html` (§4.9) |
| Hosting | Vercel project `landwright`, from `main` (§9, Releasing) |
| Desktop app | `desktop/`: Electron shell for Windows and macOS that serves Studio (`app/studio.html` and `app/lw/`, nothing else) at `app://landwright/` (its own IndexedDB library, separate from the website's). Built by the **Desktop app** workflow. **Releasing:** Actions → Desktop app → **Run workflow** on `main` ("Make a draft release" ticked) builds both platforms and makes a draft release named `desktop-v<version>` from `desktop/package.json`; a matching tag push also works, though Claude sessions can't push tags (proxy 403) and can press the button through the API instead. Publishing the draft creates the tag and rolls the update out. **First release:** `desktop-v2.18.7`, published December 7, 2026 (run 47719454869, from `dd8e34f`); `latest.yml` and the releases API both resolve without authentication. Publishing the draft rolls the update out (`desktop/updater.mjs`): the Windows installer updates itself through electron-updater (`latest.yml` on the release), while macOS and the portable `.exe` check the latest release and offer the download, because unsigned Mac apps can't install updates. The app version in `desktop/package.json` must equal the version in Studio's footer (a desktop test enforces it), and the tag must match it. Unsigned for now. See [desktop/README.md](https://github.com/mopajazz/landwright/blob/main/desktop/README.md). |

Worlds stay in the browser, separately for each address, so forwarding does not bring them along. **Worlds made at the GitHub address are still there.** To move one, open `mopajazz.github.io/landwright/app/studio.html?legacy=1` (for Pocket's maps `app/pocket.html?legacy=1`) in the same browser, download its backup file, and import it on Vercel. `editor.html?legacy=1` does not work: it forwards. Keep this way in until the user says that nothing is left there.

Landwright is independently implemented. WorldPainter, WorldBox and Inkarnate inform concepts and interaction preferences; this is not their web edition, contains none of their code, and does not read or write their file formats.

## 3. Product direction and decisions to preserve

The goal is a **minimalist cartographic terrain builder with complexity behind a small interface**. Terrain behavior comes before decoration. Avoid turning the toolbar into a general illustration application or simulation dashboard.

Decisions in force:

- Nine Studio tools. Brush footprint and material are separate choices and never switch the tool.
- The palette, Opacity and Sculpt controls are contextual: each appears only for tools that use it.
- Opacity is a paint concept. It applies to Paint and Path. Sculpt tools and Land ignore it.
- Sculpting is dialed in by a percentage **Strength**, a per-world **height range** and a loose **needle guard**, with 3D drawn at size-independent proportions, so what looks good in 2D also looks good in 3D. (v2.10 replaced Strength with a "height per stroke" budget and a 50° slope limit; the user found that confusing and overcorrected, so v2.11.1 restored Strength and loosened the guard.)
- Erasing is Shift + Paint; the standalone Erase tool was removed.
- Coastline is a footprint; **Land** is the explicit add/remove-land tool.
- The terrain *decides*: woodland grows only where terrain allows, ground texture responds to slope, wetness and light, and ocean water follows connectivity. This "paint intent, terrain decides" model is what the user likes most, especially the woodland.
- Each project is a single world. Do not add "Overworld" or other world-hierarchy labels.
- Path and River are **freehand brushes** (v2.11). No points, no draft bar, no Finish: "we can be trusted to draw roads on our own". River is drawn as a line and carved on release. Until v2.22.8 it carved under the hand and went exactly where it was drawn, downhill along the stroke, whichever way that was (v2.12). **The owner replaced that on January 1, 2027**: "sometimes i cant tell if im drawing uphill or downhill and the river bed reflects that." Now the line may be drawn **in either direction**, a ribbon shows the river before anything changes, and the river may leave the line a little to find low ground (*Follow terrain*; they chose "Stay near my line" as the default over a freer river). Two settings, **Width** and **Follow terrain**; Carve depth is automatic, under Advanced. No graphs, numbers or panels for the preview. A stroke leaves a creek that **flows for good from its head** (Dec 1, 2026, at the user's request; the old "one pass never floods" rule is gone: a creek that ends in a closed hollow fills it into a lake that eventually spills); the droplet adds more water; Shift + River dries a stretch to try again. Inspired by the WorldBox approach of laying out a shallow channel, inspecting it, then adding water. Erosion happens only in an **edit window** (while drawing and a few seconds after), so flowing creeks never reshape a map by themselves.
- **Removed December 1, 2026 at the user's request:** Walk (eye-level camera) and Living World (water shimmer and streaks, clouds and cloud shadows, canopy breeze, the animated ocean front). Do not restore them without asking; `docs/release-history.md` describes how they worked.
- Maintain the tutorial and knowledge base with every user-visible change.
- **Clarity filter (user, December 9, 2026): if a label is vague, it goes.** Name things so a first-time visitor or a print shop understands them without a tour. This is why New world only asks Land or Water, and why the toolbox labels are large. Readability came from a first-time tester who found the interface busy and the text too small.

Do not restore: the map that grew as you drew, the brush that followed the zoom and the message at the map's edge (all undone at the user's request, December 27, 2026: slow and confusing), Pocket's sea without end and the coast it made up past the edge (the user, the same day: "I made the wrong call by surrounding the canvas with ocean"), New world sizes (1K–8K), page shapes, seed and relief, the premade worlds, the New world instructions or the automatic Welcome tour (all removed at the user's request, December 27, 2026), Drawing, Details, Forest Scatter, generated tree stamps (the outlined pine and oak symbols; the crowns in Studio and Pocket are something else, §4.9), the settlement right-panel editor, settlement selection cards, the old *static* preview thumbnail, or preset-driven tool switching. (The live **3D preview** in the right panel, §4, was requested by the user on November 30, 2026; it replaces that thumbnail and is not a restoration of it.) Legacy modules and historical tests are not a reason to restore them.

## 4. Feature inventory

### 4.1 New world

The **New world** tile in Worlds opens a small window over the library: a name (required, up to 80 characters, default `Untitled world`) and two buttons, **Land** and **Water**. Each is a submit button whose value the close handler in `app.mjs` reads; Enter in the name field picks Land. There is nothing to read and nothing else to choose.

- `new-world.mjs` holds the canvas (`CANVAS`, 256) and `startGround(kind)`: level ground at 80 for Land and 30 for Water, either side of sea level 62.
- Creating a world adds a **separate** world beside the others and opens it with an empty undo history; the previous world is saved first and is not changed. It clears paint, material coverage, forest density, water and legacy content, and restores default layers, sea level 62, the default height range 20–190, Water and Hill shading on, and both cameras.
- The × and Escape create nothing.
- **First visit:** when the browser database works and holds no worlds and there is no old single-slot save to move in, the editor opens Worlds with New world already showing, and nothing is stored until the visitor creates a world. Closing it leaves the empty library, which cannot be closed. Browsers without IndexedDB start on level land so the editor is usable. No tour starts by itself.
- **`studio.html?new`** always opens New world on arrival, even with saved worlds, with the last world open behind it. The `?new` is removed from the address so a reload returns to the open world. No page links there now.
- **Older worlds** made at 128, 192 or 512 blocks, on Wide or Tall pages, or from a premade world still open unchanged. Their rivers, lakes, biome paint and forest were always ordinary saved content. 512 is slow: sculpting misses frame budgets on measured hardware and painted 512 worlds can exceed the browser storage quota. See [docs/terrain-resolution-512.md](https://github.com/mopajazz/landwright/blob/main/docs/terrain-resolution-512.md).

### 4.2 Toolbar and shortcuts

| Group | Tool | ID | Key | Effect |
| --- | --- | --- | --- | --- |
| Terrain | Raise | `raise` | R | Increase elevation locally |
| Terrain | Lower | `lower` | L | Decrease elevation locally |
| Terrain | Smooth | `smooth` | Q | Move toward a local 5×5 mean |
| Terrain | Flatten | `flatten` | F | Converge toward a target height |
| Terrain | River | `river` | V | Draw a line, see the river, let go to carve it; also pour water and fill/drain basins (§4.5) |
| Terrain | Land | `land` | C, M | Add land; Shift removes land |
| Surface | Path | `path` | J | Brush that paints a track in the path surface and clears trees (§4.6) |
| Surface | Paint | `paint` | P, B | Paint ground material or forest density; Shift erases |

| Input | Behavior |
| --- | --- |
| W / S, Shift ×10 | Brush diameter ±1 (±10); route width for Path/River |
| Shift + wheel | Brush or route width ±1 |
| Wheel | Zoom around the terrain under the cursor up to 16× in 2D and 12× in 3D. The 2D scale bar tracks the zoom level. |
| [ / ] | Decrease or increase Flatten Strength. Shift moves four steps. |
| D / E (Shift ×4; Flatten ×10) | Strength ±1% up to 10%, then ±5% (Raise/Lower/Smooth), Follow terrain ±5% (River), Opacity ±5% (Paint/Path), target ±1 (Flatten). Implemented by `nudgeSlider`, which steps the slider, clamps it and fires its input handler |
| Left drag | Apply the brush, or add route points while a route is active |
| Space + left drag, middle drag | Pan (2D/3D), including during a route draft; a started pan stays a pan until release |
| Two-finger touch drag | Pan (2D map or 3D camera). If the first finger already started a stroke, pour or basin edit, it is rolled back and undo/redo history is left exactly as it was. Any new first touch, window blur or hidden page clears stale touch state. One finger edits as usual. No pinch zoom |
| Right drag, Alt + drag (3D) | Orbit/tilt |
| Shift + tool | Raise↔Lower reverse; Land removes; Paint erases the chosen target |
| Alt + click (Flatten, 2D) | Set the Flatten target to the height under the cursor without flattening (`pickFlattenTarget`) |
| Enter / double-click | Finish a route draft |
| Escape | Cancel a route draft or stop the current gesture |
| Ctrl/Cmd + Z, + Shift + Z | Undo/redo; a route draft is cancelled first without consuming history |
| Ctrl/Cmd + S | Save the open world now (it also autosaves) |
| Ctrl/Cmd + O | Open or close Worlds |

Shortcuts are ignored while typing in inputs, selects, textareas or contenteditable elements, and while a dialog is open. Ctrl/Meta/Alt combinations do not trigger D/E.

### 4.3 Brushes and sculpting

| Control | Bounds | Default | Shown for |
| --- | --- | --- | --- |
| Size | 4–120 blocks | 42 | Brush tools |
| Opacity | 0–100% | 100% | Paint, Path |
| Strength | 1–100% | Raise/Lower 25%; Smooth/Flatten 45% (two groups remembered separately) | Sculpt tools |
| Flatten target | Seabed floor – Highest peak | 120 | Flatten |

**Brush footprints.** Soft Round uses `(1 − d²)²` and Hard Round gives full coverage inside the circle. Soft Square and Hard Square share those weights with `d = max(abs(dx), abs(dy)) / radius`. Coastline uses an irregular angular edge with a sharper feather. Grain modulates soft coverage with stable cell noise. Material textures remain independent.

**Line** draws one straight Soft Round stroke with Raise or Flatten. Both views preview terrain as the endpoint moves. The 3D picker uses the initial surface so the preview cannot move the endpoint. Each frame rebuilds the target from the starting bed. Saves retain that bed until release, when the final segment enters history as one edit and water and erosion resume. Escape or pointer cancellation restores the initial bed and keeps redo.

- Elevation is clamped to 0–255. Smooth uses the 5 × 5 neighborhood from a pre-dab copy. Flatten closes `weight × Strength / 1000` of the remaining gap per dab, with Strength expressed as 1–100. The target stays inside the height range.
- **Raise/Lower (`strengthStroke` in `terrain.mjs`).** Each dab adds `strength/100 × 3 × footprint weight` (the pre-v2.10 formula), so repeated passes keep building. Measured with a size-24 brush on the default island: about 1.7 blocks per pass at 8%. With the halved 3D scale this looks about half as tall as the same strokes did before v2.10.
- **Height range.** Within 14 units of the ceiling (Raise) or floor (Lower) the step is eased (minimum 8% speed) and the result is clamped to the limit. Terrain already outside the range is not pulled in by Raise or Lower.
- **Needle guard.** After each dab, cells this stroke changed are pulled back (never past their pre-stroke height) wherever they are steeper than `spikeSlope(n) = 2.5 / verticalScale(n)` units per cell against a 4-neighbor, about 68° in 3D. Ordinary strokes never reach it (tested: identical results with and without it at 8%); it only stops 100% Strength on a tiny brush from making a spike. Pre-existing cliffs are untouched.
- `heightStroke` (per-stroke budget) and the stricter `maxSlope` (~50°) remain in `terrain.mjs` for the river wand's carving, which needs a bounded cut per stroke.
- Flatten works right up to the edge of the map, in Studio as in Pocket. Do not bring back an option that holds the outer row: it left a one-cell wall there (see v2.22.3 in the release history).
- Land converges toward sea +22 (Shift: sea −18), only on the appropriate side of its target, and never applies paint.
- **No knife-edge walls (v2.12.1).** Land jumps straight to its target with a near-hard edge, so a gap between parallel passes used to leave a wall one cell thick (a user map had a 92-block wall one cell thick near its south coast after Shift + Land, plus pits). After every Land dab, `removeSpikes` runs on the brush area + 3 cells. `removeSpikes(a, n, {limit = spikeSlope(n)})` lowers any cell that stands more than `limit` above both neighbors along x or y (and two-cell walls standing above the cells either side of the pair) and fills the mirror-image pits and two-cell slots; ridges, valleys and cuts three or more cells wide and one-sided cliffs never match. Float32 rounding is ignored (EPS 1e-3) so a second run is a no-op.
- Opacity on sculpt tools was once a hidden second strength multiplier; Opacity 0 left over from painting silently disabled sculpting. It is now scoped to Paint and Path (regression-tested).

### 4.4 Paint: ground materials and forest

Paint shows sixteen swatches, plus a contextual dial for the selected one (below), in four headed groups, every one a single click (`paint-palette.mjs`; `PAINT_GROUPS` is the only list, so a new brush is one entry): **Earth & Sediment** (Loam, Clay, Mud, Sand), **Rock & Stone** (Bedrock, Metamorphic Rock, Scree, Lava), **Land Cover** (Grass, Moss, Snow, and the **Forest** swatch, whose Density dial sits under Size and Opacity with the material dials) and **Biomes** (Jungle, Volcanic Field, Alpine Tundra, Appalachian Cove). Names and a one-line note show in one shared tooltip (`#swatch-tip`) on hover and on keyboard focus, linked by `aria-describedby`; Escape hides it. Swatches carry `aria-label` and `aria-pressed`, no native `title`. The selected brush has an accent ring and a corner tick. Parchment's ink brushes sit above the groups unchanged. A biome paints editable Surface and Forests layers together with one undo entry, skips open water, and preserves elevation. Shift clears paint and canopy on editable layers.

| ID | Material | Family | Swatch |
| --- | --- | --- | --- |
| 1 | Grass | Living ground | `#697d48` |
| 6 | Loam | Soils | `#7e5e41` |
| 7 | Clay | Soils | `#a27155` |
| 3 | Bedrock | Stone | `#898c82` |
| 8 | Scree | Stone | `#918979` |
| 9 | Mud | Wet ground | `#645841` |
| 2 | Sand | Dry & cold | `#c2ae7d` |
| 5 | Snow | Dry & cold | `#dde2d9` |
| 10 | Moss | Living ground | `#576c2f` |
| 11 | Lava | Stone | `#342623` |
| 12 | Metamorphic Rock | Stone | `#7d7c84` |
| 4 | Forest | — | density, not a ground color |

- **Ground texture** is procedural (`earthen.mjs`) and responds to slope, curvature/shelter, light and proximity to sea and river water. It is visual, not erosion or sediment transport. Diagnostic views bypass it.
- **Coverage** is stored per cell as eight bytes in schema 9 or eleven in schema 10, one per ground material (`material-paint.mjs`), alongside legacy blended RGB/alpha. Within one held stroke, coverage is capped against the pre-stroke state so repeated samples do not compound opacity; separate strokes build up.
- **Character dial** (`material-character.mjs`, Dec 6, 2026). With a ground material selected, Paint shows one more dial under Size and Opacity whose name and two ends belong to that material: Grass *Growth* (Trimmed → Wild), Loam *Clods* (Fine tilth → Clodded), Clay *Drying* (Wet & smooth → Cracked), Bedrock *Fractures* (Smooth → Shattered), Scree *Busyness* (Sparse → Busy), Mud *Wetness* (Firm → Puddled), Sand *Ripples* (Flat → Rippled), Snow *Depth* (Thin dusting → Deep drift), Moss *Cover* (Patchy → Lush), Lava *Heat* (Cooling crust → Molten), Metamorphic Rock *Foliation* (Massive → Veined). Forest's **Density** dial (Open glade → Closed canopy) now sits in the same place. The dial is painted: one shared byte per cell, 128 = the material's ordinary look (every term in `pigment()` vanishes at 128, so older worlds draw exactly as before). A stroke blends it from the pre-stroke value and reaches the full setting at half brush weight, so soft edges feather; Shift-erasing surface paint and Biome brushes ease it back to 128. Each material remembers its own dial for the session (default 50%). **[ / ]** step the dial (or Forest Density) by 5%, Shift by 20%; they do nothing outside Paint. Saved as optional base64 `surfaceCharacter`, omitted when all neutral, so no schema bump; older app versions ignore it. It is in undo history like the rest of the project. Parchment ink, Path and diagnostic views ignore it.
- **Forest** paints a density field 0–1. Woodland (`forests.mjs`) is a continuous procedural canopy that grows only on eligible terrain: above sea +2, adjacent height difference ≤ 6, not under water, not on committed paths. Density is kept where trees cannot grow and reappears if the terrain changes. Canopy adds under 3 blocks of derived visual relief, never saved. (In Studio and Pocket the same density grows single trees instead, with no relief: §4.9.)
- **Shift erase target** lists only targets that exist: Surface paint, Forests, River water, and legacy landmarks/drawings. Choosing a ground material resets the target to Surface; choosing Forest selects Forests. Surface/Forest erasing honors Opacity; whole-object targets ignore it.
- Path surfaces: Loam (default), Bedrock, Sand.
- **Scree** (ID 8, `screePigment` in `earthen.mjs`, cache `2.18.6`) is drawn from two world-anchored jittered stone grids, fragments (about 1.3 cells apart) and occasional slabs (about 5.4 cells), each stone an irregular six-sided outline with its own reach per side, a random orientation from 64 directions, a tone, facet shading from a north-west sun and a short cast shadow. A deposit field of overlapping cluster ellipses (`screeDeposit`, 7-cell jittered cells) decides how thickly stones lie; where it thins, the natural ground shows through as pockets. On slopes the ellipses stretch downhill (up to 2.5×) so pockets and clusters streak down the fall line; individual stones keep random orientations. On flat ground the clusters have no direction. Grids are built once per world size and looked up by bucket; the deposit field is cached and recomputed only around changed heights. A full-map Scree redraw costs about 305 ms in headless Chromium against about 85 ms for the old atlas texture; ordinary brush strokes redraw only their dirty rectangle. Before/after captures are in the release notes.
- **Appalachian Cove** (`coveSetting` and `coveCell` in `biome-paint.mjs`) reads shelter as well as slope. `coveSetting` compares each cell with rings of samples at 3, 7, 13 and 24 cells (scaled by map size), skipping open-water samples, so a hollow reads as sheltered even with a carved creek in it; it also finds open water within 3 cells. App code passes ground where open water is raised to its surface. Sheltered hollows get loam with irregular moss under dense, uneven canopy with occasional gaps; midslopes thin the canopy, shrink moss and add rock as they steepen; shoulders and ribs get Metamorphic Rock or Scree and open grass with sparse clumps of trees; banks within 1.6 cells of water get mud or moss with little canopy, and the channel itself stays unpainted. Variation comes from world-coordinate lattice noise, so the same place paints the same way. It uses the same stroke, opacity cap, locks, Shift erase and undo as the other biomes.

### 4.5 Water

Four kinds of water coexist. Hiding or disabling Water shows the bed; the Heightmap view and PNG always show bed elevations only.

1. **Water field (`water-field.mjs`, Dec 1, 2026).** One shallow-water simulation for all water except creeks: a virtual-pipe model (O'Brien & Hornus; Mei et al. 2007) with **8 pipes per cell** (`STRAIGHT` 0.11, `DIAGONAL` 0.055) whose flow carries over between steps (`CARRY` 0.985). That carried flow is momentum: water surges through breaches, runs over lips and sloshes before settling. Outflow never exceeds what a cell holds, and volume is conserved to Float32 rounding. **The map edge is the boundary**: edge cells below sea level are held at sea level and feed their neighbors, so the sea pours in through any opening; edge cells above it are dry, so water reaching them leaves the map. Only the moving region is stepped (a box around cells that moved, plus 2), and the field sleeps after 3 calm steps; terrain tools wake the area under the brush. Cost: about 0.04 ms per step for a local pour and about 5 ms (256²) or 20 ms (512²) when the whole map moves. The app ticks every 30 ms and takes up to 8 steps within a 6 ms budget. **Sea placement:** when a world opens, the sea is placed at once in every cell `seaConnected()` reaches (bed below sea + `SPILL_MARGIN` 0.25, through edges or corners). The Sea level slider re-levels it at once (`relevel`). **Calm sea (`calmSea`, Dec 27, 2026):** the field knows which cells are the open sea. Where the sea is more than 4 deep it soaks up waves, so a stroke moves only the water near it, and ground that rises pushes the sea aside instead of lifting it, so new land is dry. Rivers and lakes are not affected. `water-field.mjs` and `app/lw/water-field.mjs` are the same file apart from import paths; a test checks that. **Undo/redo:** if the restored state has the same bed (to the saved 0.001 rounding) and the same pours and basins, the water is kept; otherwise it is re-derived as on reopening, so undoing a cut also undoes its flood. **Reduced motion:** the sea takes newly reachable ground and leaves risen ground at once (`settleSea`), and other water settles in larger batches. **Drawing:** `writeWater` builds an N² RGBA layer (2D overlay and the 3D ocean texture) and the 3D surface. Colour is by depth, alpha rises as √ to full at 0.2 deep from `WET` (0.005), so thin sheets show as a sheen, and there is foam where `speed` exceeds 0.35. Moving water never rebuilds the ground texture; only bed changes do. Creeks and old route rivers are still drawn into the ground.
2. **River** (River, default mode; `river-course.mjs`, `river-ribbon.mjs`, `river-wand.mjs`; design in [docs/superpowers/specs/2027-01-01-river-near-my-line-design.md](https://github.com/mopajazz/landwright/blob/main/docs/superpowers/specs/2027-01-01-river-near-my-line-design.md)). Dials: **Width** (the shared Size dial, W/S) and **Follow terrain** (0–100%, default 25%, D/E); *Advanced* holds **Carve depth**, Automatic (Width ÷ 16, 0.5–4) or 0.25–4 by hand.
   - **While the pointer is down** `riverDraft` holds the line, and the map, its saved state and history stay untouched. `workRiver` runs once per frame: `planCourse` turns the line into a *course* (about 3 ms at Width 24 and 30 ms at Width 120 for a 200-block line; slow plans leave time between them), and `showRiver` draws it on `#ribbon`, a canvas of its own over the map, so ripples don't redraw the map. Esc, undo, a second finger, losing focus or another tool drops it (`dropRiver`).
   - **Direction** (`mouthOf`): an end in the open sea is the mouth; otherwise the lower end, averaged over the river's width, with standing water counted at its surface; within 1 block, the end in water, then the last answer, then the hand's end. The line is turned source-first before anything else, so both directions make the same river.
   - **Drift** (`drift`): one pass of dynamic programming over places beside the line, up to `driftReach` away (0 at 0%, the width of the water at 25%, 64 blocks at 100%). Digging costs, lying in a hollow pays, leaving the line and turning cost a little. It looks for hollows, not for the lowest ground, because on a plain hillside the lowest ground is always the edge of the reach. Ends are fixed; loops are cut off (`uncross`).
   - **The ribbon is the river**: the plan carves a scratch copy with the same calls as the release (`dabCourse`, then `creekRoute`), so the cut it shows is the cut you get, before erosion. Erosion is not in it: on a slope the edit window takes several more blocks (as in v2.22.8), and a small hollow under a promised pool can silt up. Blue up to 3 blocks (`AMBER`) past the carve depth, amber beyond, stronger with depth. `poolAt` follows the water on from the mouth over that copy and reports the first hollow it would have to fill.
   - **On release** `releaseRiver` takes the snapshot and `riverSweep` sets the dabs down from source to mouth in `SWEEP_MS` (900 ms; at once in a hidden tab or with reduced motion). `settleRiver()` finishes it at once before anything else happens: a new stroke, another tool, undo, Explore, and `state()`, so a half-carved river is never saved.
   - **Each dab** (`wandDab`) lowers the bed with the same per-stroke budget as Lower (respecting the floor and slope limit) and adds a fixed `STROKE_WATER` (15) at the center. **Grading** (`gradeChannel`): whenever the dab center moves at least one cell, the bed there is held `GRADE_DROP` (0.08) below the previous center (feathered over 0.55r). Planned rivers cut through rises without a limit except the floor. In standing water the bed counts from the surface (`standing`), or a river leaving a lake would be dug as deep as the lake. Water steps every 30 ms (see §4.5 item 1), and during the sweep every tick feeds a little water along the trail (`feedTrail`).

   **Erosion is `erosion.mjs` (Stage 3, Dec 1, 2026), run only in the edit window** described below. After the sweep the creek is placed and starts flowing; the window stays open while the water works, and when it closes (`finishSession`) suspended sediment settles, the creek is refitted to the final bed, and the edit is saved:
   - **Creek** (`creekRoute`): the trail becomes a river route record (width = 60% of the brush diameter, 2–32; depth = Carve depth). Before levels are computed, `containChannel` keeps the drawn line's center `CREEK_BANK` (0.4) below the lower of its two banks (sampled across the stroke just outside the creek width) and running downhill along it, by at most `TRIM_LIMIT` (16). Without this, flowing water left shallow channels on slopes that fall sideways: before the fix only 15 of 46 creek points carried water and 0.4 vs 4.4 units were on and off the path; after it, 13 on vs 1.7 off. The old bump trim remains. **Creeks flow** (Dec 1, 2026): every river route, including rivers from older maps, is a permanent source at `points[0]`, feeding `CREEK_FLOW` (0.25 per 90 ms for a width of 8, scaled by width) while the River water layer is visible. Nothing is drawn along the route any more; the water you see is the field running down the channel. The route `level` values are kept for older tools and Reflow. Project route limits apply. Creeks are ordinary river records: the River water layer, Reflow and Paint's Shift erase target all apply.
   - **Springs** (PR #14, v2.11.2): River strokes no longer create springs, because creeks flow for good. Springs in older files (`{cell, rate, remaining}`, supply rate/50) still feed until spent and are saved as `[cell, rate]` (`springLog`), so reopening replays their full supply; a third `remaining` value in old files is honored. Max 64.
   - **Shift + drag** dries a stretch (`dryArea`): removes springs and standing water under the brush and any creek records it touches (`routeTouches`); the channel stays.
   - **Drain floodwater** (PR #14) clears all springs, pour records and inland water (`clearInland`, the sea stays) in one undoable action.
   - Water reaching the sea joins it; water reaching a dry map edge leaves. One stroke is one undo step (bed, water, creek and everything carved in its window).
   - Redraw cost: moving water only redraws the water layer. Carving redraws the ground at most every 90 ms (200 ms after release).
   - **Rivers from older maps** (route records drawn with the pre-v2.11 point tool) still load and draw: a sampled non-rising profile `level = max(0, min(previousLevel, ground − 0.5))`, carved channel, local water. **Reflow rivers** in World Settings resamples them against current terrain as one undoable action (repeated reflow can deepen beds).
   - **Finished cuts.** Shift + Land immediately cuts and fills open water even inland. Flattening down to sea level finishes newly lowered cells in the spill margin at 0.15 blocks below sea, bounded by the seabed floor. Other Flatten targets keep their requested elevation. With sea at 62 and Flatten at 63, the finishing pass must leave the beach alone.
   - **Settling shorelines.** In `studio-landscape.mjs`, `displayLevels` fades residual depth between 0.025 and 0.12 blocks near sea level in a separate display buffer. Keep the simulation, bank extension and pick surface independent of this fade. In `landscape.mjs`, the close-up 2D shoreline uses a 4 × 4 cubic B-spline across wet and dry samples. Gating it only by the waterline exposes stair steps on flat banks. Check a diagonal beach at Flatten and sea 59, a one-cell channel, and a receding film. See `tests/studio-coast.test.mjs`.
3. **Fill / drain basin** (River → *Fill / drain basin*). Click a low spot to fill an enclosed basin to *Fill depth* above the clicked bed; Shift-click inside to drain. Up to 32 fills, stored as `{cell, level}`. A fill that would reach the map edge is refused. A basin is a **source**: its cells (cached until the bed changes) rise `BASIN_RISE` (0.15) per tick until they reach the level, and are topped up if water leaves. If later carving opens an outlet, the basin's seed cell keeps feeding (0.3 per tick) while below the level, so it becomes a lake feeding a river. Draining removes the record and the water in its cells.
4. **Pour water** (River → droplet icon): the deliberate way to add water, e.g. to flood a meadow or fill a lake. Click or hold to add water; *Pour amount* sets each dose. The water joins the field and flows with momentum. The amount released at each cell is logged (`pourLog`) and saved as sorted `[cell, amount]` pairs; reopening releases each one over 1.5 s (`REFILL_MS`), so lakes visibly refill where they were poured. Old files' `pouredWater` (saved depth) is read the same way. Shift-click removes the water and the pour record at that spot. **Hold to keep pouring** works again: before Dec 1, 2026, `selectTool(sameTool)` from `renderLayers` ended the held pour after the first dose, so it released one dose (1.6) instead of 72 in 1.5 s. `selectTool` now ends a stroke only when the tool changes.
6. **Relief in motion (`relief.mjs`, Stage 4, Dec 1, 2026).** Raise, Lower, Smooth, Flatten and Land write a **target** map (`terrainBed()` → `relief.begin`), and the real bed moves toward it each frame (`stepRelief`) **like a damped spring** (`DAMPING` ζ 0.7, `OMEGA` 12 rad/s, semi-implicit Euler in substeps of at most 16 ms). The first peak arrives around 0.37 s. Sinking ground dips past its depth and rebounds. River stays instant. Every brush algorithm sees the target, so strokes behave exactly as before; the water, erosion and drawing see the ground move, so the sea sheds off rising land and pours into sinking ground. Erosion's changes during easing are carried into the target (`relief.shift`). `finishCut` works on the target. The ground lands at once (`relief.flush`) in `settleCarving()` (so before any new stroke, snapshot or world capture), `load()` and on hidden tabs (without scheduling a frame) and under reduced motion. Ground redraws while easing are throttled to every 33 ms. **Wet sheen:** cells that rise while under water are marked wet. Once dry, `writeWater` draws them as a dark sheen (`wet × 120` alpha) that fades by `WET_DRY` (0.01) per 30 ms tick, about 3 s. `state()` saves the **target** (`relief.target ?? heights`) without landing the motion: an earlier version flushed in `state()`, so the autosave 600 ms after every edit cut the heave short and hid the overshoot.
5. **Erosion (`erosion.mjs`, Stage 3, Dec 1, 2026).** Runs only in the **edit window**. A window opens when a Raise, Lower, Smooth, Flatten, Land, River (not Shift-drying) or droplet edit starts (`startSession`). It covers the brush area plus 8 cells, or 24 for River and droplet, since their water runs on downhill (`growSession`). It stays open after release for up to 4 s, or until 10 ticks pass with no change above 0.002, and everything belongs to that edit's undo step. Hidden tabs and reduced motion close it at release. `settleCarving()` closes it before any new pointerdown, `snapshot()`, undo/redo (`cancelStroke` → `finishSession`) or `captureCurrent()`. Outside a window running water never carves; a test checks that the bed is unchanged while a creek flows.
   - **Capacity (stream power):** C = `CAPACITY` 400 × power × sin(slope) × discharge × min(1, `DEEP` 1 / depth). Discharge is the field's `flow`; the depth factor makes deep water count by speed, so a slow current in the sea barely carries. Below capacity the bed dissolves at a rate rising with speed from `DISSOLVE_SLOW` 0.03 to `DISSOLVE_FAST` 0.25 (Štava et al.'s dissolution and force split), capped at `MAX_CUT` 0.08 × power per step and never below the floor. Above capacity `DEPOSIT` 0.08 of the excess drops, never through the water surface. Nothing is picked up from ground within `SHORE` (0.25) of sea level: after the user saw "mud rising from the edge of the landform", it turned out the sea's ripples were eroding beaches within the window. Rules found in testing: water in a hollow has no capacity (otherwise a pour or creek head drills a pit tens of blocks deep), and **the sea never picks up its own floor**. Without that rule, a stroke turned the whole coastal shelf in its window brown and left a sand bar along the coast. In the sea, deposits stop `SEA_TOP` (0.2) below sea level (deltas). Sediment rides with the water (`field.sediment`, mass-conserving upwind transport) and tints it brown. **Settling phase:** when carving ends, the window stays open for up to `SETTLE_MS` (1.2 s) with no pick-up and faster deposition (`SETTLE_RATE` 0.12 per step), until less than 0.05 is carried. Before this, all the mud dropped in one frame (the "settles after about 3 seconds" pop the user saw). The rest then settles in place (in the sea, only up to sea − 0.2; the rest washes out). The brown tint is capped at 50%.
   - **Slumping:** banks steeper than their material's talus slide toward lower neighbors, mass-conserving, every other tick. Talus is sand, scree, mud and snow 33°, bedrock, lava and metamorphic rock 58°, everything else 42°, as drawn in 3D (`tan θ / verticalScale(n)`).
   - **World Settings → Erosion** (`landwright-erosion` in localStorage, default **Gentle**: the user tested all four and asked for the most consistent as the default): Off (0), Gentle (power 0.5, no slumping), Lively (1, slump 0.25), Wild (2.5, slump 0.5). On the reference 128² River stroke, beyond the brush's own 368-unit cut: Gentle +9 while held and 2.9 after release, Lively +28 and 8.8, Wild +149 and 45.8 (deepest 1.5 / 1.83 / 3.6). Stage 2 was 3.3 after release.
   - **Cost:** in headless Chromium, a 46-move River stroke plus 4.5 s takes 3.1–4.2 s of long tasks at Lively and Wild, against 0.24–0.6 s with erosion Off and 0.48–0.93 s on Stage 2. Total CPU is similar; more frames exceed 50 ms because erosion changes the ground across the window, so ground repaints are larger. Mitigations: erosion does not trigger ground redraws while the pointer is down (the stroke already does), redraws after release are at most every 600 ms, and the tree mask only changes when cells switch between wet and dry. Idle with creeks flowing: 0 long tasks in 5 s (creeks alone run 2 steps per tick). Not measured on real hardware.

Fills and pours leave the bed intact; River changes the bed only while it carves and for a few seconds after. All are undoable and saved. This is a grid approximation for play, not hydrology: no momentum, sediment capacity is not physical, and flow does not conserve volume against evaporation.

### 4.6 Path, and route records from older maps

**Path (J)** is a brush. It paints the chosen surface (Loam default, Bedrock, Sand) into the paint arrays and material coverage with the brush footprint and Opacity (D/E), capped per stroke like Paint, and multiplies forest density under the track by (1 − weight), so roads clear trees. It never changes heights and creates no route record. One drag is one undo step.

**Route records** (`routes`) are no longer created; they exist in maps made before v2.11, when Path and River placed points and finished a route. They still load, validate, render (river local water, path paint already baked), count toward limits, keep trees off old path corridors (`pathField`), and old rivers keep Reflow. `isRouteTool()` now returns false, so the old drafting code in `app.mjs` (draft state, preview ribbon, Finish/Cancel bar, Enter/double-click finishing, taper and meander controls) is unreachable; it is kept only until a deliberate cleanup (§11).

| Limit (imported routes) | Value |
| --- | ---: |
| Sampled points per route | 2–4,096 |
| Routes per project (`MAX_ROUTES`) | 512 (64 before v2.12.1) |
| Total route points (`MAX_ROUTE_POINTS`) | 65,536 (32,768 before v2.12.1) |
| Raster work per route / project | 8,000,000 / 32,000,000 |

Work estimate: `(1 + Σ max(1, ceil(segmentLength × 2))) × (ceil(width × 1.5) + 3)²`. Keep the work-budget checks in `validRoute` and normalization; point limits alone once allowed billions of raster operations from imported files.

### 4.7 Views and layers

- **3D proportions.** `verticalScale(n) = 0.65 × n / 512` height units per map block, used by the WebGL shader, Canvas 3D, picking and sprite depth. Every map size therefore has the same proportions (a 128 map is a 512 one in miniature). Before v2.10, 0.65 was used at every size, so smaller maps were drawn far steeper (64% of the default 256 island was steeper than 45° in 3D). This changes drawing only; saved heights are untouched.
- **Workspace:** 2D Map and 3D Terrain.
- **Parchment view:** Map and Orbit render an ink chart on sharper paper folds. Raise, Lower and Land redraw the chart live. Contours controls elevation lines and shoreline echoes. Paint offers Hatch, Stipple, Woodland and Fine Line alongside all eleven materials, Forest and the three biome brushes. Materials use their own ink patterns and the biomes combine those patterns with the existing canopy coverage. The inks use existing Grass, Sand, Forest density and Loam channels respectively, so project files retain the edits without another schema change. The selected view controls Map artwork downloads.
- **Views:** Terrain, Heightmap, Biomes (a visualization, not Minecraft biome data). Toggles include Grid, Contours, Water and Hill shading. In Terrain view, Hill shading includes soft valley occlusion from opposite pairs of elevations two and six cells away. The shared ground raster excludes water and diagnostic views from this effect. Sea level 10–150, default 62. World Settings also holds the height range: *Seabed floor* 0–120 (default 20) and *Highest peak* 100–255 (default 190), at least 30 apart; changes are undoable and saved. **Smooth spikes** runs `removeSpikes` over the whole map in one undoable step (refused while Relief is hidden or locked; says so when nothing matches). On the user's Evergreen Island it changed 216 cells (0.33%); on a freshly generated island it changes about 11 (the summit crease).
- **Cast shadows.** In `landscape.mjs`, `castShadowRow` blends adjacent shadow rays with weights 1:2:1. Only cast shadows get this filter. Extend partial updates 47 columns right and 23 rows down so editing a peak also clears its last shadow. For a dotted diagonal across sand, compare Hill shading on and off and check Heightmap for actual elevation changes. See `tests/cast-shadow.test.mjs`.
- **Close zoom:** in Terrain view, world-aligned shader detail for stone, ground and canopy fades in, hill shading adds nearby occlusion, and WebGL 3D adds distance haze (`terrain-detail.mjs`). Screen-space only; exports and saved data are unchanged.
- **Layers** (rows appear only when relevant): Surface, Relief (`elevation`), Forests, River water (`rivers`), legacy Landmarks, legacy Drawings. Hidden or locked layers are protected from editing. River creation also needs Relief visible and unlocked.

### 4.8 Layout and appearance

- Toolbox: default 256px (228px before v2.19; saved widths win), stored 180–360px, effective width `max(128, min(preferred, 360, viewport − reserve))` with reserve 180 (≤800px), 470 (≤1100px), else 510. Collapsed rail: 64px track, 40px buttons, 28px icons. New visitors below 800px start collapsed; saved preferences win.
- Right panel (Nov 30, 2026): header *World overview* with a collapse button (`#collapse-right`) mirroring the toolbox. Collapsed, the right track is a 64px rail with the expand button and a **3D preview** button (`#rail-preview3d`, cube icon, pressed when on). Expanded, a *3D preview* section sits under the world info with a switch (`#preview3d-toggle`); both controls set the same preference. With the panel collapsed and the preview on, the preview floats as a card left of the rail and the compass moves down below it. At ≤800px the panel is the existing Layers overlay and the collapse/rail controls are hidden.
- 3D preview (`preview3d.mjs`): a live Canvas 2D render of `surfaceHeights` colored from the ground, ocean and visible forest rasters, step `max(2, round(N/64))`, at most one render per 140ms and always ending on the latest state. Drag (or ←/→ when focused) rotates its own camera, not the workspace camera, at full detail (about 18 ms per frame at 256²; a half-detail drag mode looked pixelated and was removed); double-click or Enter, or *Open 3D ↗*, switches to 3D Terrain. In 3D Terrain the section is titled *Map overview* and shows a north-up **top-down 2D map** (ground, ocean, visible forest rasters) with a dot outside the centre on the orbit camera's side and a view cone toward the centre (`viewDirection(yaw)`). It redraws after each 3D frame (throttled), so it follows orbiting and edits. Drag-rotate is off there; double-click or *Back to 2D* returns to the 2D map. Off = no rendering work. It writes nothing to the project, history or exports.
- Toolbox order (v2.13; grid reshaped in v2.19): a **two-column, four-row** tool grid, each button a plain mark (20px) and a 15px bold Atkinson Hyperlegible label (13px when the toolbox is under 250px), with the key badge in the button's top-right corner → **dials** (`#brush-controls`: Size with W/S, then the tool's main D/E dial: Strength for Raise/Lower/Smooth, Strength ([ / ]) + Target height (D/E) for Flatten, Follow terrain for River, whose Size is called Width, Opacity for Paint/Path; none for Land) → brush icon row with the selected name → tool extras (Flatten edge option, River/Path settings, Paint swatches, Shift erase target). At 1440×900 with the default width the tool controls fit; with Paint selected the toolbox scrolls about 95px to reach the Shift-erase target and save status (the taller grid costs ~90px). Below ~210px the grid becomes one column. The collapsed rail hides badges.
- One-row chrome (since `2.17.1`): `<nav>` sits inside `<header>` between the world name and the header actions, in a single 52 px row from 1330 px up (breakpoints moved up 50 px in v2.18 to fit Print). Below 1650 px the theme/Print/Shortcuts labels and the nav's muted labels hide; below 1490 px the autosave badge shows only on failure; below 1390 px spacing tightens. At ≤1329 px the header becomes a two-row grid (nav on row 2). `--chrome-h` (52 / 92 / 124 px at ≤600) positions the popover, mobile panel and collapsed 3D preview. The canvas hint bar is 28 px and the footer 26 px; `transform()` fits the map with `(w-70)/N` and `(h-96)/H`.
- Header: world name, autosave badge ("Saving…", "Saved in browser", "Not saved · open Worlds"), theme toggle naming the destination mode, **Print** (printer icon; opens `#printdialog`), Shortcuts, **Worlds** (primary; its label stays visible at every width).
- Nav: undo/redo, 2D/3D, view choices (filled selected state) and Grid/Contours **toggles** (dot indicator, `aria-pressed`), which are deliberately styled unlike the view choices.
- Selected tool: filled background, inset accent ring, semibold label, 4px edge marker.
- **Height by the cursor** (v2.19, `#cursor-height`, `cursorHeight()` in app.mjs): with Raise, Lower or Flatten in 2D and 3D, a small card follows the cursor and updates as the bed settles with the height under it; with Flatten it adds `N above target`, `N below target` or `at target`. Hidden for other tools, while orbiting or panning, and off terrain. The footer *Height:* readout stays. Layer rows use SVG eye and padlock icons in 32×32 targets.
- Canvas chip reads **MAP** plus dimensions; the overview subtitle is "Custom terrain".

### Guided tours (cache `2.18.2`)

- `tours.mjs` holds five short tours, `TOURS`, and `createTours(doc, {storage})`: **Welcome** (7 steps: toolbox, map, 2D/3D, world panel, Worlds, Help), **Sculpt the land** (Raise/Lower, size, strength, brush shape, Smooth, Flatten target, height range, undo), **Water and rivers** (River, Follow terrain, droplet, Drain floodwater, sea level, erosion), **Paint and biomes** (the grouped palette, the Land Cover group and Forest, the Biomes group, opacity, erasing; group steps fall back to `#palette`) and **Views, print and export** (map styles, 3D preview, Print, Worlds downloads, saving).
- Each step spotlights one control (a box-shadow cutout, `.tour-spot`) beside a non-modal card (`.tour-card`, `role="dialog"`, `aria-modal="false"`): the editor stays live, so people can try each control while it is pointed at. Next/Back/Skip buttons; Escape skips and the arrow keys step while the card has focus. A step can `click` a tool first (Flatten, River, Paint), and tours that change tool hand back **Raise** at the end.
- A step's `target` is a selector, a function of the document, or a list (the first one on screen wins, else one a drawer can reveal). Targets inside the tool-settings flyout or the world panel open that drawer (`#rail-settings`, `#panel-toggle`) for the step and close it afterwards; drawers the person had open stay open. `display: contents` targets are measured by their children. Cards sit below/above/right/left of the target, dock inside it when it is too big (the map, the world panel), and dock to the top or bottom edge at ≤600 px. Steps without a target are centred.
- **Help** (`#helpdialog`, "Tours and shortcuts") has three parts: the tour cards (`#tour-list`, each with a Taken/Skipped mark; picking one closes Help and starts it), keyboard shortcuts as four `kbd` cards (Tools, Brush, Map, Edit and save; markup in `app/studio.html`, styles `.help-group`), and a footer with the tutorial and knowledge-base links. Longer explanations live in the tours and the knowledge base, not in Help. The **Help button is visible at every width** (it used to hide below 800 px); at ≤500 px the header icons shrink to 36 px and below 380 px the theme toggle hides so it fits.
- **No tour starts by itself** (since v2.21); all five are in Help. Progress is kept in `landwright-tours`; `app.mjs` exports `guidedTours()` for tests. Covered by `tests/tours.test.mjs`.

### Pages, rectangles and printing (v2.18)

- **Grid shape:** a world is `w × h` cells, cell `(x, y)` at index `y * w + x`. `grid.mjs` `dims(size)` takes a number (square) or `{w, h}`; every engine module (`water-field`, `erosion`, `relief`, `terrain`, brushes, routes, River, forests, `earthen`, `parchment`, rasters, `terrain-detail`, `gpu-terrain`, `terrain3d`, `preview3d`) accepts either. In `app.mjs`, `N` is the width (row stride), `H` the height and `G` the size passed to modules (a number when square, so square worlds behave exactly as before).
- **New worlds are square.** A page shape (`paper`) only comes from an older world or a file, and is kept when that world is saved.
- **Rasters** keep the grid's proportions: `width` is pixels across, the height follows. GPU textures and the mesh are `w × h`; `u_cells` and `u_center` are vec2. Map image exports are the chosen width with a proportional height; Heightmap is `w × h`.
- **Print** has no button or dialog: the browser's own Ctrl/Cmd+P prints the map alone, turned to the world's shape. `beforeprint` has `preparePrint()` put the map into `#print-sheet`; print CSS hides everything else and forces a light colour scheme so margins print white; `afterprint` clears it.

### 4.9 Studio and Pocket (`app/`)

Merged on December 27, 2026. Both pages use the modules in `app/lw/`. A module both use has to work for both.

**Studio** is described by §4.1–4.8. Where they differ from this section, this section holds:

- **Brushes** (`brush-shapes.mjs`, `strokes.mjs`, shared with Pocket): Soft, Sharp, Rough and Scattered, each with a picture made by the brush itself, plus the switches **Square** and **Straight line**. River, Land and Smooth use their own plain brush.
- Raise and Lower keep building, and Smooth and Flatten keep working, while the button is held. Raise and Lower share one Strength, **25% to begin with** (user, December 27, 2026, between the 45% it had and the 10% Claude suggested); Smooth and Flatten share another, 45%. Pocket starts them the same (user, January 1, 2027), but remembers a Strength for each tool, so a browser where a tool was used before keeps its own. `startStrength` in `app/lw/sculpt.mjs` holds the numbers for both. The guides still teach 5–10% for first strokes (§1).
- **Paint** shows Size, Opacity and the paint's own dial, then brushes and paints. *Shift erases* has its own line below them when there is more than one thing to erase. From December 24 to 27, 2026 a closed row called **More** held these settings, and the user took the dials for gone. **Do not put a dial behind a closed row again.** Windows up to 820 px high, such as a school Chromebook's, get closer spacing so that the dials and paints fit (`max-height` rule in `app/studio.html`).
- **Share and Download** are in the header instead of Print (user, December 27, 2026). **Download** (`map-files.mjs`) saves the open map as a picture (PNG), a PDF page or a heightmap (JSON), with no sizes to choose. The PDF page has the map's own shape and fits the margins of Letter and A4. The JSON holds the name, width, height, sea level and one row of heights (0–255) per line, from the north-west; Import opens it again as a new world. **Share** (`share-map.mjs`) makes a picture of what is on screen, kept under 5 MB because X takes no more: the whole flat map in 2D, and in 3D the view as the user has turned and zoomed it (`picture3D` draws the same frame once more, larger, without brush, buttons or compass). Download's Picture is always the flat map. No social site takes a picture through a link, so picking Facebook, Reddit or X copies it and opens the site, ready to paste. For Instagram, or where the browser won't copy, the picture is saved instead. The device's own share menu is offered where the browser can send files, and is the main way on touch screens. Ctrl+P still prints the map alone on A4.
- **Trees** (`studio-woods.mjs`, `gpu-woods.mjs`; user, December 27, 2026: "The trees in studio look terrible"). Studio has Pocket's trees now: the same generator (`pocket-forest.mjs`, which takes any map shape) and the same crown pictures (`pocket-crowns.mjs`). The old canopy was a noise texture laid over the ground, with a raised surface under it; both are gone. On the flat map, in pictures to share and in the small preview, crowns are drawn from above, over a shaded forest floor, and drawn afresh when they are large on screen, so they stay sharp. In 3D each tree stands on the ground and faces the camera, which needs WebGL 2; without it the crowns are drawn on the ground. Brushes and picking now use the ground itself in 3D, never the canopy. Where trees may grow is still `buildWoodland()` in `forests.mjs`. Density follows a curve, so that its low end stays an open glade. The trees are derived and never saved. While a brush is down they may trail it by about 70 ms. Parchment keeps its own ink woods.
- **Terrain view** of a 256 × 256 world uses the same WebGL 2 picture as Pocket (`landscape.mjs`, through `studio-landscape.mjs`), in 2D and 3D, with Studio's own water levels, contours and grid. Other sizes, the other views, exports and the small preview keep their own drawing, and so does any browser without WebGL 2.
- **Raise starts with the Rough brush**, the other tools with Soft, until someone picks a brush; that one then stays in hand.
- It redraws only the part of the map a stroke changed, water included (`windows.mjs`).
- It opens worlds up to 769 points a side.
- Its footer shows the version, which the desktop app must match. Its modules have no cache revision, so for up to ten minutes after a release a browser may hold on to an old one.

**The front page** (`first-land.mjs`; user, December 27, 2026; design in [#74](https://github.com/mopajazz/landwright/pull/74)) promises little and lets the visitor's hand deliver. It is `app/pocket.html` in the class `intro`: open sea, a small wordmark, *It's just water.* and a ring that hints at a drag. The first drag makes land, the view pulls back to the whole block, and **Keep shaping →** brings Pocket's tools around the same island. Only one finger or the left button draws. Nothing is stored before that choice.

- Links to Pocket and Studio stand at the bottom. *Your maps*, *Your worlds* and *My images* show only for someone who has them (`kept.mjs`, which never creates a database by looking). *My images* is `app/images.html`.
- Without WebGL 2 the page is the wordmark and *Continue in Studio*.
- jsdom ignores which style rule outranks which, so check this page in a real browser after touching its styles.

**Open in Studio**, beside Share in Pocket, puts a new copy of the map and its place names in Worlds each time (`to-studio.mjs`). Pocket's own map stays as it is.

**Pocket** (`pocket.mjs` and `pocket-*.mjs`) shares the Studio order of **Land, Text, Raise, Lower, Smooth, Flatten, River, Path, Paint** and adds Lake last. Land starts selected. Tap Adjust to change brush settings. Pocket Path paints a narrow loam trail. Pocket Text places point labels on local maps. Tap a label to edit or delete it. Studio Text supports points, strokes and loops on the 2D map, with visibility and placement controls. Studio stores names separately in browser storage by world ID. Labels are absent from picture and project exports in both apps. Views: 3D, 2D, Heightmap, Parchment, Biome.

- Land draws a coast with a beach and a sloping seabed.
- **The map has a border, and beyond it there is only black** (`pocket-edge.mjs`; user, December 27, 2026: "The affordances must be crystal clear where the map boundaries lie"). The border is a pale line, 2 px wide at any zoom, along all four sides in all five views. It follows the ground up and down, and shows faintly through a hill or tree that stands in front. In 3D the ground is cut clean below it: soil, rock, and the sea in section. All of this is drawn, never saved.
- The black is one named colour, `BACKDROP`, and once more as the page's background in `app/pocket.html`. The user may want people to choose a background **later**; there is no such setting now.
- Pocket opens, and Center view returns, to the whole map with no bar or tool over any side (`wholeMap()`). Changing views from there shows the whole map again; from anywhere else it keeps the place. The middle of the screen is always on the map, so nobody can get lost in the black.
- **The toolbar can be moved** to the left, the bottom or the right (`pocket-tools.mjs`; user, December 27, 2026: "the toolbar should be a movable object"). Drag it by its grip or by any tool: the three places show, the nearest lights up, and the toolbar turns to fit it while it is still held. Or tap the grip, then a place. Until it is moved it stands where the whole map comes out largest: along the bottom on an upright screen, at the left on a wide one (user, the same day). After that it stays where it was put, whichever way the screen is turned (`localStorage.pocketTools`). The place is `data-tools` on the page's body, which the styles follow, and `wholeMap()` leaves room for it. The user's idea for later, **not built**: on an iPad it could become a window that expands.
- Only the map can be edited. A touch on the black or on the cut side does nothing, unless the brush still reaches the map. A brush that slides off the edge carries on at the height of the edge.
- **Height** (`#height`, `readPoint()`): while a finger raises, lowers, smooths, flattens or digs, the height under it shows in one fixed place at the top, where no hand covers it: in the gap in the top bar, or just under the bar on a screen up to 520 px wide, where the bar is full. With Flatten also `N above target`, `N below target` or `at target`. **It doesn't follow the finger**: it did, beside the brush, and the user wanted it out of the way (December 27, 2026). A finger draws right through it. It stays up for about a second after the finger lifts. Land and Paint show none.
- **Share** (in the header, same window and code as Studio: `share-map.mjs`): the picture is the view on screen, in any of the five views, without brush, buttons or border, and cropped to the map so that it isn't mostly black (`mapOnScreen()`). `drawPicture()` draws the frame once more at up to 2048 px (2.6 million dots at most, the most Pocket ever draws), copies it and draws the screen again in the same frame. Phones with a share menu for files get one button, **Choose an app**. Below 520 px the header shows the mark without the name, to make room.
- Woods are single crowns seen from above, and always grow back the same way.
- Maps live in the browser's local storage, which holds only a handful. They are **not** in the Worlds library. To move a map, download it (`.world.json`) and open it in the other app. Pocket opens 256 × 256 worlds only.
- Maps from the days when Pocket's map could grow are turned into ordinary ones at the next start (`pocket-grown.mjs`). Land beyond the canvas is left out; the original stays in the browser's database.

Designs, in order: [land first](https://github.com/mopajazz/landwright/blob/main/docs/superpowers/specs/2026-12-23-land-first-design.md), [Pocket's brushes](https://github.com/mopajazz/landwright/blob/main/docs/superpowers/specs/2026-12-24-brushes-design.md), [the same in Studio](https://github.com/mopajazz/landwright/blob/main/docs/superpowers/specs/2026-12-24-studio-brushes-design.md), [slim Paint panel](https://github.com/mopajazz/landwright/blob/main/docs/superpowers/specs/2026-12-24-slim-paint-design.md), [set canvas](https://github.com/mopajazz/landwright/blob/main/docs/superpowers/specs/2026-12-27-set-canvas-design.md).

**Speed.** Main-thread work in Studio for the same actions, growing map against set canvas (Chromium, no graphics card, one run each, ms): new map 879 → 145, Raise up close 2072 → 1368, Raise zoomed out 5314 → 3345, undo 359–455 → 165–174. Pocket was not measured.

## 5. Iconography and accessibility

Tool icons are original inline SVG from `icons.mjs`: 24×24 viewBox, **one plain mark per tool** (v2.19, at the user's request), stroke 2.4–2.8, rounded caps/joins, drawn in the foreground colour at 20px in the tool grid (28px in the collapsed rail). Marks: Raise caret up, Lower caret down, Smooth wave, Flatten line, River one winding line, Land island outline, Path dashed line, Paint solid dot; Settings stays sliders. Raise and Lower differ only by direction, so the large label beside each mark carries the meaning (the older rule against arrow-only distinctions is met by the labels, accessible names, key badges, tooltips and pressed states). Icons are decorative (`aria-hidden`). Toolbox labels, the New world size/shape/start choices and the cursor height use **Atkinson Hyperlegible** (Google Fonts, falling back to DM Sans), chosen for legibility at small sizes.

Semantic color tokens are in the styles of `app/studio.html`:

| Token | Dark | Light |
| --- | --- | --- |
| Background | `#171d19` | `#f7f6ef` |
| Panel | `#20291f` | `#f0f1e7` |
| Surface | `#2a3427` | `#ffffff` |
| Foreground | `#f0f3e9` | `#1c2b1c` |
| Secondary | `#c3cfba` | `#3f5238` |
| Muted text | `#b4c3a6` | `#52634a` |
| Border | `#839674` | `#718363` |
| Accent | `#bddb91` | `#375b22` |
| Accent foreground | `#182411` | `#ffffff` |
| Focus | `#d5f5a3` | `#315d15` |

`contrast.test.mjs` checks normal text ≥ 4.5:1 and essential control/focus pairs ≥ 3:1 (lowest recorded text pairs: dark 5.03:1, light 4.98:1; see [docs/contrast-audit.md](https://github.com/mopajazz/landwright/blob/main/docs/contrast-audit.md)). This is not a WCAG conformance claim: keyboard-only authoring, screen-reader workflows, touch, and canvas alternatives have not been audited.

## 6. Source architecture and data flow

Modules named without a folder are in `app/lw/`.

| File | Responsibility |
| --- | --- |
| `index.html`, `editor.html` | Forward older addresses to Vercel (§2) |
| `landing.css`, `landing-library.mjs`, `image-library.mjs` | Left from an earlier homepage; no page loads them |
| `app/studio.html`, `app/pocket.html` | The two apps, each with its own styles (Studio's still have some obsolete selectors) and an import map for `lw/` |
| `app.mjs` | Studio: state, events, history/autosave, composition, rendering orchestration, import/export, the Worlds controller (open/switch, artwork for closed worlds, delete/restore) |
| `library.mjs` | World storage: IndexedDB `landwright` with `worlds` (metadata, thumbnail) and `projects` (JSON text) stores; memory fallback; sorting, trash expiry, copy names |
| `library-view.mjs` | Draws library cards, Recently deleted and the per-world menu; no storage |
| `editor.mjs` | Project validation, migration (v1–v10), sizes, default layers, brush-size helpers |
| `terrain.mjs` | Bounded sculpt strokes and the height range |
| `new-world.mjs` | The canvas size and the level ground a new world starts on |
| `brushes.mjs` | Material table, footprints, alpha compositing, Land operation |
| `earthen.mjs` | Earthen material definitions and procedural ground renderer |
| `material-paint.mjs` | Per-cell material coverage, blending and Base64 codec |
| `forests.mjs` | Where woodland grows and how thick, habitat cache |
| `routes.mjs` | Curve sampling, validation and work budget, path/channel rasterization, river field |
| `water-field.mjs` | The live water field (virtual pipes, sea boundary, sleeping region), `seaConnected`, `writeWater` |
| `water-dropper.mjs` | Basin fill flood test (`createBasinFill`) |
| `river-course.mjs` | The river a drawn line will make: direction, drift, cut and pool, without page code |
| `river-ribbon.mjs` | Draws a course before it is carved, in 2D and 3D |
| `river-wand.mjs` | Carving dab and grading, trail feeding, old-file springs, drying, creeks and their banks |
| `relief.mjs` | Terrain changes in motion: target map, damped-spring heave, flush, erosion hand-off |
| `erosion.mjs` | Edit-window erosion: stream-power capacity, deposition, slumping by material, intensity levels, settling |
| `map-picture.mjs`, `windows.mjs` | The picture of the ground, drawn only where it changed; cutting a box out of the map and putting it back |
| `brush-shapes.mjs`, `strokes.mjs`, `sculpt.mjs`, `brush-pictures.mjs` | The four brushes, one stroke from press to release, its timing, and the pictures on the brush buttons |
| `studio-woods.mjs`, `gpu-woods.mjs` | Studio's trees, from above and in 3D |
| `map-files.mjs`, `share-map.mjs` | Download and Share |
| `pocket.mjs`, `pocket-*.mjs` | Pocket (§4.9) |
| `terrain-detail.mjs` | Close-zoom detail data and GLSL |
| `terrain3d.mjs` | Projection, Canvas 3D fallback, sampling, full-grid picking, frame scheduler |
| `gpu-terrain.mjs` | WebGL mesh, buffers, shaders, textures |
| `ui.mjs` | Theme and sidebar preferences, resize/collapse/flyout, right-panel collapse and 3D preview preference |
| `preview3d.mjs` | Right-panel live 3D preview: throttled coarse render, drag-to-rotate, open 3D |
| `tours.mjs` | Guided tours: step data, spotlight and card, drawer opening, progress, Help list |
| `icons.mjs` | Tool and settings icons |
| `landmarks.mjs`, `shapes.mjs`, `eraser.mjs` | Legacy landmark atlas, legacy drawing geometry and hit testing |
| `docs/` | Tutorial, knowledge base, plans, release history |
| `studies/` | The approved material study (`earthen/`), the River stroke profile (§9) and an earlier homepage's film (`terrain-film/`) |
| `tests/support/` | Pages, clocks and helpers for tests |
| `.agents/skills/landwright-development/` | Reusable development skill with a snapshot of this document |

### Runtime data

All cell arrays are row-major `i = y × N + x`. Internally X/Y are horizontal; the UI labels them X/Z.

| Value | Type | Saved | Purpose |
| --- | --- | --- | --- |
| `heights` | Float32Array N² | yes | Authoritative bed |
| `paint`, `paintColors`, `paintAlpha` | Uint8 N², Uint8Clamped 3N², Float32 N² | yes | Legacy material marker, blended RGB, coverage |
| `surfaceMaterials` | 11 bytes × N² | yes (Base64) | Ground material coverage |
| `forest` | Float32Array N² | yes | Forest density 0–1 |
| `routes` | Array | yes | Committed Path/River records |
| `waterDrops`, `pouredWater`, `springs` | Arrays | yes, when non-empty | Water **sources**: basin levels, droplet amounts released per cell, springs. The water itself is derived and never saved |
| `marks`, `drawings` | Arrays | yes | Legacy content (no `town` marks) |
| `riverWater`, ocean coverage, `surfaceHeights` | Derived | no | Local and ocean water, effective display/picking surface |
| woodland, earthen and detail rasters | Derived | no | Textures and caches |
| `routeDraft` | Transient | no | UI state |

Data flow: a gesture checks visibility/locks and snapshots history → edits authoritative arrays → `refresh()` marks surfaces and textures dirty and requests one coalesced frame → `updateSurface()` refreshes effective geometry for picking → `flushTexture()` rerenders only the dirty rectangle (plus two cells of padding) during scheduled frames, never per pointer event → GPU/Canvas rendering, sampling and picking all read the same effective surface. Save and history store authoritative data only.

Keep effective water geometry consistent across rendering, cursor projection and picking: water that is drawn at the surface but picked at the bed is a bug.

### Rendering limits

- Ground and woodland rasters (Studio: ground, with trees drawn separately, §4.9) stay at 4 pixels per block in Terrain view throughout strokes (2048² at 512); diagnostic views use 1 pixel per block.
- WebGL uses one indexed full-resolution mesh, `2 × (N − 1)²` triangles (522,242 at 512). 512 uses 32-bit indices via `OES_element_index_uint`; smaller sizes use 16-bit. Color texture updates upload dirty rectangles.
- The Canvas 3D fallback draws a coarser mesh (step 3, step 6 while orbiting) with texture-mapped covered cells. Picking always intersects the full-resolution field.
- Pixel ratio is capped at 2. Camera defaults: yaw −0.65, pitch 0.65 (0.18–1.15), zoom 1 (0.5–12). Above 1×, an orbit started on terrain pivots around that point. 2D zoom ranges from 0.4× to 16×. WebGL context loss falls back to Canvas.
- Real-GPU frame pacing has only been profiled once (512 study on an Apple M5). Do not infer GPU performance from headless or Canvas runs.

## 7. Project schema and compatibility

Downloads are JSON named `<sanitized-name>.world.json` (not the WorldPainter desktop format).

```ts
type Project = {
  version: 9 | 10 | 11;            // 11 = a non-square page
  size: 128 | 192 | 256 | 512;      // missing size → 256; for v11 it repeats width
  width?: number; height?: number;  // v11: 16..512 each; N below means width × height cells
  paper?: 'a4' | 'a3' | 'letter';   // the page chosen in New world; absent = square
  floor: number; ceiling: number;    // integers; floor 0..120, ceiling 100..255, ≥ 30 apart; missing → 20 / 190
  name: string;                      // ≤ 80 chars
  heights: number[];                 // N², 0..255 (3 decimals)
  paint: number[];                   // N², 0..9 in v9 or 0..12 in v10
  paintColors: number[];             // 3N², 0..255
  paintAlpha: number[];              // N², 0..1 (4 decimals)
  surfaceMaterials: string;          // Base64 of N² × 8 (v9) or N² × 11 (v10) bytes, '' when empty
  forest: number[];                  // N², 0..1 (4 decimals)
  sea: number;                       // 10..150
  water: boolean; shade: boolean;
  routes: (PathRoute | RiverRoute)[];
  waterDrops?: { cell: number; level: number }[];   // ≤ 32
  pouredWater?: [cell: number, amount: number][];   // sorted by cell; amount the droplet released there (old files: settled depth), 1e-5..1e8
  springs?: [cell: number, rate: number][];         // ≤ 64; rate 0 < r ≤ 100; replayed with full supply (old files may carry a third `remaining`)
  marks: LegacyLandmark[];           // tree | mountain
  shapes: LegacyShape[];
  layers: Record<'surface'|'landmarks'|'shapes'|'elevation'|'rivers'|'forests',
                 { visible: boolean; locked: boolean }>;
};
```

- `normalizeProject` accepts versions 1–11 and returns 9, 10 or 11. Older versions get empty material coverage, forest density, fills and pours. v1/v2 paint IDs migrate using the frozen original six colors; v3+ require explicit RGB/alpha.
- **Settlement data is dropped on import.** Version 6–8 `settlements` records and `layers.settlements`, and legacy `town` landmarks, are ignored. The original file on disk is unchanged, but the next save or autosave no longer contains them (§12).
- River points carry fixed `level`s; levels must be non-increasing. Missing `taper` means a uniform-width legacy river.
- Validation happens before replacing the active project or history; invalid files leave the current project and redo stack untouched.
- Import size limits: project JSON 32 MB, images 12 MB. The `.json` suffix is case-insensitive. Image heightmaps create a fresh world. `heightmap.mjs` decodes non-interlaced 16-bit grayscale PNGs (16–8192 pixels per side) with a streaming inflater and two scanlines of filter state. Other images use browser-decoded luminance. Preserve grids with sides of 16–512 cells. Larger grids scale to fit, with a 16-cell minimum.
- Loading never replays route paint/carving: it is already in the saved arrays.

## 8. Persistence, history and exports

Worlds live in IndexedDB database `landwright` (version 1):

| Store | Key | Contents |
| --- | --- | --- |
| `worlds` | `id` | `{ id, name, size, created, edited, bytes, thumb?, deleted? }`. `thumb` is a 192² PNG data URL; `deleted` is a timestamp. |
| `projects` | world id | The project as a JSON string (the same text as a backup file) |

| Browser key | Contents |
| --- | --- |
| `landwright-current` | Id of the world to reopen next visit |
| `worldpainter-project` | Before v2.14, the single saved project. On the first v2.14 visit it becomes the first library world and the key is removed once IndexedDB has it. Still written as the only save when IndexedDB is unavailable. |
| `landwright-ui` | `{ theme, sidebarWidth, collapsed, rightCollapsed, preview3d }` (preview defaults on) |
| `landwright-erosion` | `off` / `gentle` (default) / `lively` / `wild` |
| `landwright-tours` | `{ [tourId]: 'done' \| 'skipped' }`; a finished tour stays `done` if a replay is skipped |

Startup: the editor draws (hidden for up to 1.5 s), the library opens, worlds deleted 30+ days ago are purged, then the remembered world (or the most recently edited) loads. If IndexedDB is empty, an old single save becomes the first world; without one, New world opens and nothing is stored until a world is created (§4.1). If every world is in Recently deleted, Worlds opens and cannot be dismissed until one is restored or created.

Autosave is debounced by 600 ms and writes only the open world; the thumbnail refreshes at most every 4 s and whenever the world is closed or Worlds opens. Switching worlds saves the current one first. Saving also flushes on `pagehide` and when the tab is hidden. Failure shows "Not saved · open Worlds" instead of claiming success. If IndexedDB is missing or refuses to open, a memory library keeps the session working, the old single-slot key keeps the open world, and the library footer says only the open world survives a visit. There is no cloud sync or account recovery, so backup files matter.

Artwork for a closed world: `withWorld` loads its project into the editor behind the full-screen library, composes the image, and loads the open world back with its undo history, camera and pending-save state. Nothing is saved during the swap.

Not saved: undo/redo, current tool/material/footprint, slider settings, workspace mode, camera, zoom, view, grid/contours, route drafts.

Undo keeps up to 35 snapshots for the open world and clears on world switch. History preserves the full float bed in memory. Project JSON retains three decimal places. Undo and redo tooltips show the available steps. A new edit clears redo. Route commits and basin fills are single undo steps, and pouring is undoable; name typing groups per focus session. Undo with an open route draft cancels the draft first. Escape stops a brush stroke but does not roll it back.

| Export | Size | Content |
| --- | --- | --- |
| Project | JSON | Authoritative data (§7) |
| Map image | Small / Medium / Large / Extra large (1024 / 2048 / 4096 / 8192 px wide), chosen in the world's menu | Top-down visible terrain, materials, settled water, woodland, legacy overlays. No grid, cursor, drafts, UI or HUD. |
| Heightmap PNG | Grid width × height | 8-bit whole blocks or 16-bit grayscale (blocks × 257). Only the bed is exported. |

## 9. Development, verification and release

```bash
git clone https://github.com/mopajazz/landwright.git
cd landwright
npm ci
npm test
python3 -m http.server 8000
```

Open `http://localhost:8000/app/pocket.html?first` for the front page, or `/app/studio.html` and `/app/pocket.html` for the apps (serve over HTTP; do not open the file directly). `http://localhost:8000/` itself forwards to the live site. There is no build step. Node 22+ with the built-in test runner is required.

### Tests

642 tests in `tests/`, for Studio, Pocket and the front page (Node unit tests plus jsdom interaction tests with stubbed canvas). They verify data, events, history and rendering logic, not GPU pixels, PNG encoding, touch, or perceived quality. Notes:

- `interactions.test.mjs` compares whole project states. A failing `deepEqual` on large arrays can exhaust memory and kill the process instead of printing a diff; run the file alone with `node --test --test-reporter=spec tests/interactions.test.mjs` to find the test.
- Studio's brushes work for as long as they are held, so a test page needs a clock it can turn: `tests/support/page-clock.mjs`. jsdom only prints errors thrown in a page's own handlers; `pageErrors` there collects them so that a test can fail on them.

Also run `node --check` on changed modules and `git diff --check`.

**Performance baseline.** `node studies/river-stroke-profile/profile.mjs` (Playwright Chromium; about 12 minutes) times one River stroke in Studio, part by part, on its own hilly map at 256 and 512 blocks and three erosion levels, without changing any app file. Visual-pass PRs run it before and after the change on the same machine. *River stroke baseline* in `docs/release-history.md` was measured before Studio, on another map, so new runs can't be compared with it. `tests/river-stroke-profile.test.mjs` fails if a refactor moves a call the profiler times; move the matching rewrite in `profile.mjs` with it.

### Manual checks before a release

1. Worlds: create on Land and on Water, switch, rename, duplicate, import, delete + Undo, Restore, Delete forever; reload reopens the last world; a v2.12 single save migrates.
2. Paint each material and Forest; footprints never switch tools; Shift erase each target.
3. Raise/Lower/Smooth/Flatten and Land near edges; Flatten along a side leaves no rim standing; D/E behavior per tool.
4. Path and River strokes in 2D and 3D: one drag is one undo step, middle-pan during a stroke, Shift + River dries, undo during a held drag. River from both ends of the same line, into the sea, out of a lake and into a hollow: the ribbon, its ripples and pool, then the river; also with reduced motion and by touch.
5. Water: cut a channel into a dry basin, fill/drain a basin, pour and remove water, Water off, River water hidden/locked, Reflow.
6. Both themes, collapsed rail, narrow sidebar, ~500px window, settings flyout.
7. Map PNG at each size and Heightmap PNG in a real browser, for the open world and a closed one.
8. A real GPU browser and the Canvas fallback.

### Releasing

**Merging to `main` publishes to https://landwright.vercel.app/ at once**, so merge only what may go live. Before merging a release PR:

- Set the version in Studio's footer (`app/studio.html`), `desktop/package.json` and `desktop/package-lock.json`. A desktop test checks that they match. Current value: `2.22.8`. Documentation-only changes need no bump.
- Check help text, tutorial and KB against the implemented controls.

After merging, find the production deployment for the exact merge commit, wait until it is ready, then load the live site and check the front page, Pocket, Studio and its footer. A merge is not a check. To roll back, restore the previous production deployment in Vercel, then revert the faulty commits through a PR; note any schema implications for files saved by the newer version.

## 10. Reusable development skill

`.agents/skills/landwright-development/` contains `SKILL.md` and `references/handoff.md`, a snapshot of this document with links rebased for use outside the repository. Refresh the snapshot in the same PR whenever this document changes. In a checkout, this file and the code take precedence over any installed snapshot.

Fresh-session prompt: **"Use landwright-development to continue Landwright. Read the current handoff, inspect HEAD and open PRs, and implement the requested change on a branch while keeping the tutorial and KB current."**

## 11. Known limitations and open items

Limitations (facts, not promises):

1. Finished routes cannot be edited point by point; Path records persist after their paint is erased and count toward limits.
2. Water flows and erodes, but it is not hydrology: no rain, no watersheds, no rivers that work themselves out after sculpting. Erosion happens only during an edit and for a few seconds after. The open sea is held at its level rather than conserved.
3. Erasing river water keeps the carved channel; undo the original commit to restore both.
4. 512 is experimental: CPU-bound sculpting misses frame budgets; storage quota can be exceeded.
5. Studio is not made for touch (two-finger pan is covered by jsdom tests only); Pocket is the phone app. Nothing in v2.21.0 was tried on a real phone. Accessibility beyond colour contrast is unaudited.
6. Worlds stay in one browser: no accounts, sync or collaboration, and no backup unless the user downloads files. Clearing the site's data erases them.
7. No Minecraft/WorldPainter formats, no WorldBox-style simulation.
8. Painted Scree looks blotchy in Pocket.
9. Old CSS selectors remain (legacy tools, `.breadcrumb`, `.smallgreen`); remove deliberately with visual checks.

Open UI items from reviews (not yet assigned):

- Paint's footer hint mentions W/S but not D/E.
- Paint repeats the Shift-erase message three times and shows a one-option target dropdown; hide the dropdown until there is a choice.
- "Made for world builders" filler remains in the right panel.
- Land = C (reads as Coastline) and Smooth = Q are hard to recall.
- The toggle dot, layer icons and selected-tool ring are outside the contrast tests.
- **The River ribbon leaves out erosion** (§4.5), so a fresh river ends up deeper than it showed, and a small pool may fill with soil. Whether River should open a gentler window is the owner's call.
- **Creek width is fixed at stroke time** (60% of the brush diameter). Wider rivers come from a bigger brush or the droplet; there is no way to widen an existing creek's water yet.
- **Dead route-drafting code** in `app.mjs` (see §4.6) can be removed in a cleanup PR, keeping legacy route loading, rendering and Reflow.

Process items:

- Add a GitHub Actions workflow that runs `npm test` on pull requests.
- A separate desktop release of v2.23.0 remains optional. A web deployment does not publish a desktop installer.
- Run the River stroke profile in full on Studio when the visual pass goes on (§9): its committed numbers are from before Studio.

Open pull requests (December 29, 2026):

| PR | What | State |
| --- | --- | --- |
| [#78](https://github.com/mopajazz/landwright/pull/78) | Pocket's terrain picture in Studio, and Raise starting Rough | On `main` since `e0fd304`; can be closed |
| [#74](https://github.com/mopajazz/landwright/pull/74) | The front page is water | On `main` since `e0fd304`; can be closed. Its design and plan are only on its branch |
| [#72](https://github.com/mopajazz/landwright/pull/72) | Studio and Pocket at the Vercel address | Replaced by `e0fd304`; can be closed |
| [#67](https://github.com/mopajazz/landwright/pull/67), [#66](https://github.com/mopajazz/landwright/pull/66) | Handoff notes from before v2.22 | Conflicts; check what still applies, then close |
| [#65](https://github.com/mopajazz/landwright/pull/65), [#64](https://github.com/mopajazz/landwright/pull/64), [#63](https://github.com/mopajazz/landwright/pull/63), [#62](https://github.com/mopajazz/landwright/pull/62), [#59](https://github.com/mopajazz/landwright/pull/59) | Art drafts for Studio: Rough, sea floor, shoreline, ground colours, Low sun | Drafts from before Studio's present trees and terrain picture; most conflict |
| [#61](https://github.com/mopajazz/landwright/pull/61) | Pocket: the map as a model on a table | Conflicts; overlaps the border from [#70](https://github.com/mopajazz/landwright/pull/70), which is on `main` |
| [#60](https://github.com/mopajazz/landwright/pull/60) | The four creative principles | Draft; no conflicts |
| [#55](https://github.com/mopajazz/landwright/pull/55) | Rough study for settlements, stamps and walls, outside the editor | Draft; no conflicts |
| [#54](https://github.com/mopajazz/landwright/pull/54) | Cast shadows and ambient occlusion (visual pass, Feature 2 step A) | Draft; conflicts, written for v2.19 |
| [#51](https://github.com/mopajazz/landwright/pull/51) | Bigger, more readable type on every screen (v2.20) | Conflicts, written for v2.19 |
| [#49](https://github.com/mopajazz/landwright/pull/49) | Land rises out of the sea faster | Its settings are already on `main`; can be closed |
| [#33](https://github.com/mopajazz/landwright/pull/33), [#22](https://github.com/mopajazz/landwright/pull/22), [#18](https://github.com/mopajazz/landwright/pull/18) | Older documentation | Check what still applies, then close |
| [#3](https://github.com/mopajazz/landwright/pull/3) | First settlement brushes | Superseded by v2.9; can be closed |

Regression-tested behaviors to protect: imports accept 512 creeks and reject 513; parallel Shift + Land passes leave no thin wall; removeSpikes fixes walls, pits and two-cell slots but keeps wider ridges, valleys and one-sided cliffs, and is idempotent; one River pass makes a readable creek that stays behind a low lip while a deliberate droplet pour floods the meadow; creeks are continuous and never rise downstream; a line makes the same river from either end, the map stays untouched until release, and the ground after release (erosion off) is the ground the ribbon was planned with; erosion happens only during an edit, deltas stay below sea level, the sea drains water, one stroke undoes in one step, and Relief locks block it; Path never changes heights and clears trees; Raise/Lower Strength strokes keep building, never pass the height range and never create needles past `spikeSlope`; 3D proportions are size-independent; zero paint opacity never disables sculpting; no preset-driven tool switching; per-stroke opacity caps; Flatten leveling right up to the edge of the map; coalesced frames and no per-pointer rasterization; real 3D picking at the water/canopy surface; safe route-draft cancellation; no route→sculpt fallthrough; middle-pan ordering; delayed erase-target reconciliation; clouds invisible before wrapping; water marks jittered, evenly spread and fully faded at cycle ends.

## 12. Parked and deferred topics

**Settlements — parked.** (A rough standalone study is open in [#55](https://github.com/mopajazz/landwright/pull/55): painted villages, a few stamps and walls. It exists to be reacted to and is not an agreed design.) Two implementations were rejected: a right-panel editor with stamp placement (v2.5) and terrain-shaped settlement brushes with illustrated selection cards (v2.8). v2.9 removed all settlement code, layers, rendering and data. The user has said settlements are *parked*, not abandoned, and is uncertain about any stamp-style tool. If they return, discuss the shape first; a direction consistent with §3 would be painting settled land and letting terrain decide where buildings appear, rather than placing objects. Note that current imports drop old settlement records (§7); if old data must survive, that needs a code change before anyone relies on it.

**Holler Maps assets — not integrated.** The user's source library lives on their own computer and in their ChatGPT library, neither of which agents can reach. Reference images seen in chat are not source files. Do not claim the library was found, imported or licensed. Next step: the user provides a ZIP or a reachable repository; inventory files, dimensions, transparency, categories and license before designing any integration, and confirm with the user that these are the exact assets.

**Storytelling — deferred** until the terrain tools are complete. Nothing is implemented or specified. Before building, revisit audience, structure, location linking, authoring, export and persistence with the user. Do not add narrative UI, AI services or accounts as an assumed next step.

**Next work.** The agreed next direction (December 9, 2026) is the visual pass in [docs/plans/2026-12-09-visual-pass.md](https://github.com/mopajazz/landwright/blob/main/docs/plans/2026-12-09-visual-pass.md): GPU lighting, graceful water, strata, detail and a carving tune-up. **Phase 0 is done** (December 10, 2026): the ground repaint dominates a River stroke, so Feature 2 (GPU lighting) comes next; its first step is written in the open draft [#54](https://github.com/mopajazz/landwright/pull/54), which needs bringing up to date with `main`. The plan was written before Studio, where it now belongs. Every visual-pass PR reruns `node studies/river-stroke-profile/profile.mjs` and compares with the *River stroke baseline* in `docs/release-history.md`. Its open questions for the user are listed at the end of that plan. Earlier candidates on record: reduce CPU cost of brush edits so 512 can leave experimental ([docs/terrain-resolution-512.md](https://github.com/mopajazz/landwright/blob/main/docs/terrain-resolution-512.md)); the open UI items in §11; a CI workflow. Ask the user before starting any of them.
