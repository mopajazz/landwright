# Landwright

A minimalist, dependency-free browser map builder, inspired by WorldPainter's terrain workflow, WorldBox's approachable world creation, and Inkarnate's mapmaking controls. All code and landmark artwork are independently implemented.

**Home:** https://landwright.vercel.app/ · **Editor (Studio):** https://landwright.vercel.app/studio.html

**Complete product and engineering handoff:** [handoff.md](handoff.md)

**Reusable development skill:** [landwright-development](.agents/skills/landwright-development/SKILL.md). Copy the entire skill folder into a supported skills directory (commonly `~/.agents/skills/`) for use in another checkout or agent runtime. The skill includes a portable handoff snapshot; the current root handoff and source remain authoritative.

## Create → sculpt → paint

- **Worlds** in the header (Ctrl/Cmd+O) opens your library: every world you make is kept in this browser with a thumbnail. Open, rename, duplicate, download artwork (map image or heightmap) or a backup file, and delete with 30 days to change your mind. New world and Import live there too, and both add a world instead of replacing the one you have open. The app reopens the last world you worked on.
- A new world is one set canvas, 256 × 256 blocks, and starts as level **Land** or open **Water**. From the front page it can also be half as long again, **Wide** or **Tall**. Worlds made in other sizes and shapes, or from the premade worlds that used to be here, still open, edit, print and export as they were.
- Sculpt elevation with Raise, Lower, Smooth, or Flatten. The ground eases into its new shape over a fraction of a second, so land heaves out of the sea (wet for a moment, then drying) and the sea pours into ground that sinks. Raise and Lower share one Strength (25% to begin with; 5–10% is better for first strokes), Smooth and Flatten another (45%), and all four stay inside each world's Seabed floor–Highest peak range without making needle spikes. 3D shows every map size with the same proportions. The toolbox follows the active tool: footprint and size first, then Strength for sculpt tools; the paint material palette appears only with Paint. Terrain and woodland textures stay sharp during held strokes, with cached local updates. Choose Soft Round, Hard Round, Soft Square, Hard Square, Coastline or Grain. With Raise or Flatten, Line previews a straight Soft Round stroke in 2D and 3D. Release to commit one edit or press Escape to cancel. Grain gives scattered coverage; material textures remain independent. Brush and material selections keep the current tool and survive tool changes. Coastline paints any selected material without changing height; use the explicit Land tool (C or M) to add or remove terrain. Strength controls sculpting. Opacity applies only to Paint, Path, and surface Erase; surface paint opacity is capped within a single stroke and builds across separate strokes.
- Paint from four groups: Earth & Sediment (Loam, Clay, Mud, Sand), Rock & Stone (Bedrock, Metamorphic Rock, Scree, Lava), Land Cover (Grass, Moss, Snow, Forest) and Biomes (Jungle, Volcanic Field, Alpine Tundra, Appalachian Cove). Biome brushes paint ground and trees in one stroke; Appalachian Cove reads shelter, so woodland fills hollows and thins toward ridges. Their textures automatically respond to slope, shelter and nearby water. Forest paints a separate tree-density layer. Forest has its own density control and conditional layer/eraser; it keeps ground colors unchanged. Drawing and Details creation tools have been removed to keep the toolbox focused on terrain. Existing drawings and landmarks still load, render, export, and save.
- Hold Shift while clicking/dragging with Paint to erase. Paint’s Shift erase target defaults to Surface paint for ground materials and Forests for Forest; River water and saved-object targets appear when that content exists. Surface erasing uses brush opacity and reveals the natural terrain color without changing heights. Landmark/drawing erasing removes whole touched objects; undo restores them. Hidden and locked layers are protected.
- Hide and lock Surface and Relief. Legacy Drawings and Landmarks layers appear only when a project contains that content. Relief visibility controls shading/contours, while elevation remains the world foundation. Hidden or locked layers cannot be edited. Water has its own toggle and sea-level control.
- Toggle the main workspace between 2D Map and 3D Terrain. All editing tools work directly on the 3D terrain. Raise, Lower and Flatten show the bed height beside the brush in both views. Hill shading adds soft shadows inside valleys. Left-drag edits with the active tool; right-drag or Alt-drag orbits and tilts; middle-drag, Space + drag or a two-finger touch drag moves the camera. Scroll zooms, Shift+scroll resizes the brush, and Reset view recenters. The Orbit toggle supports touch; selecting a tool returns to editing while staying in 3D. Switch to terrain, heightmap, or biome visualization.
- Download artwork from any world's menu in Worlds, open or not: a small, medium, large or extra large map PNG (1024, 2048, 4096 or 8192 pixels wide), including visible drawings and landmarks, or an 8-bit or 16-bit PNG heightmap at the world's grid size. For game engines, use 16-bit grayscale to preserve fractional elevations. Import accepts non-interlaced 16-bit grayscale PNGs and keeps grids from 16 to 512 cells per side. Map images omit editor overlays such as grid and cursor.
- Undo/redo retains 35 states for the open world, including stamps, layer settings, names, translucent paint and drawings; opening another world starts a fresh history. Editable project files and local autosaves use schema v9 and accept v1–v8 projects. Older Forest paint remains color, without automatically adding trees.

## Shortcuts

| Key | Action |
| --- | --- |
| W / S | Increase / decrease brush size by 1 |
| Shift + W / S | Change brush size by 10 |
| Shift + mouse wheel | Resize brush |
| Mouse wheel | Zoom around the terrain under the pointer, up to 16× in 2D and 12× in 3D |
| [ / ] in Flatten | Decrease or increase Strength. Hold Shift for four steps. |
| Space + left drag / Middle drag / two-finger touch drag | Pan |
| Right drag or Alt + drag in 3D | Orbit and tilt |
| R / L / Q / F | Raise / lower / smooth / flatten |
| B or P / C or M | Paint / land |
| D / E | Smaller/bigger: Strength (Raise/Lower/Smooth; 1% steps up to 10%, then 5%), Carve depth (River, 0.25 blocks), Opacity (Paint/Path, 5%), Flatten target (1 block) |
| Shift + D / E | Four steps at once; Flatten target 10 blocks |
| J / V | Path / river |
| Enter or double-click / Escape | Finish route / cancel preview |
| Shift + Raise/Lower or Land | Reverse elevation direction / remove land |
| Shift + Paint | Erase the chosen target |
| Ctrl or Cmd + Z | Undo |
| Ctrl or Cmd + Shift + Z | Redo |
| Ctrl or Cmd + S | Save the open world now (it also autosaves) |
| Ctrl or Cmd + O | Open or close Worlds |

Brush sizing follows [Inkarnate's documented controls](https://help.inkarnate.com/articles/4018103-brush-tool). Smooth moved from S to Q to avoid a conflict.

## Pocket and the shared app (`app/`)

`app/` holds the Vercel version: `pocket.html` (phone) and `studio.html` (desktop), both using the modules in `app/lw/`. Studio is the desktop editor, and the desktop app opens it. The front page is Pocket with its tools out of sight, and links to both. You draw a first island there, and **Keep shaping** asks for a name, a shape (Square, Wide or Tall) and whether you are making a world, a continent, a region or somewhere local. **Start with Water** keeps the island; **Start with Land** gives you level ground. In the apps themselves a new map is one set canvas, 256 × 256 points, and starts as **Land** or **Water**. There are no sizes or premade worlds to choose. In Pocket the **Land** tool (C to add, Shift+C to remove) comes first, a border shows where the map ends, and the toolbar can be moved to the left, bottom or right. Both share the same brushes (Soft, Sharp, Rough and Scattered, each also square or as a straight line) in `app/lw/brush-shapes.mjs` and `app/lw/strokes.mjs`; Raise, Lower, Smooth and Flatten keep working while held. Both also grow the same trees: single crowns seen from above on the flat map, standing on the ground in 3D (`app/lw/pocket-forest.mjs`, `app/lw/studio-woods.mjs`). Studio's header has **Share** (a picture of the flat map or your 3D view for Facebook, Instagram, Reddit, X or other apps) and **Download** (picture, PDF page or JSON heightmap) instead of Print. Pocket has the same **Share**, and shows the height at the top of the screen while you sculpt. Tests are in `tests/pocket-*.test.mjs`, `tests/studio-*.test.mjs`, `tests/brush-*.test.mjs` and `tests/strokes.test.mjs`; the design is in [docs/superpowers/specs/2026-12-23-land-first-design.md](docs/superpowers/specs/2026-12-23-land-first-design.md).

## Desktop app

Landwright also runs as a desktop app for Windows and macOS, wrapping the same files in Electron with its own window, native menus and offline storage. See [desktop/README.md](desktop/README.md) to run it, build installers, or publish a release (the **Desktop app** workflow builds both platforms).

## Development and hosting

Serve this directory with any static HTTP server. Vercel serves production using vercel.json. Older addresses forward there. There is no build step. Install test-only dependencies with `npm ci`, then run `npm test`. The application itself needs no dependencies. DOM interaction tests stub canvas drawing; they do not verify browser rendering or PNG encoding.

The app is a map builder, without WorldBox's civilization simulation. It does not load WorldPainter `.world` files or export Minecraft region files. The biome view is a surface visualization, rather than Minecraft biome IDs. Drawings are limited to 500 objects, 1,000 points per freehand path, and 100,000 total points. Landmarks are decorative 2D symbols; the GPU 3D workspace shows the terrain with drawings draped on its surface and landmarks rendered as billboards. Worlds stay in the current browser (IndexedDB) unless you download backup files; the library is specific to each hosting origin and is erased if you clear the site's data. Optional Google Fonts fall back to system fonts when blocked.

## 3D rendering

WebGL renders a resident indexed terrain mesh at the selected world size (130,050 triangles at 256×256), a cached map texture, and a batched landmark atlas. Orbiting changes camera uniforms rather than rebuilding CPU triangle paths. Content changes update the cached surface and height data. Animation-frame scheduling combines input updates into one render per display frame. The HUD reports the rendering path and a smoothed rate during interaction; actual frame rate depends on hardware and scene complexity. Devices without WebGL use a Canvas fallback with a lighter mesh while orbiting, full detail on release, and cached landmark sprites. Picking traverses terrain cells and intersects the exact mesh triangles, including water surfaces and isolated peaks.

### Workspace and appearance

Collapse the toolbox to an icon rail, drag its edge to resize it, or use arrow keys on the divider. Light and dark themes persist locally. Flatten levels the ground right up to the edge of the map.

UI palette contrast checks and their scope are documented in [the contrast audit](docs/contrast-audit.md).

Project files and undo history retain the world's width and height. Older projects without a size open at 256 × 256.

The toolbox keeps everything in one compact group: eight tools in a 4×2 grid (Raise, Lower, Smooth, Flatten / River, Land, Path, Paint), each with its shortcut key as a visible badge; right below, Size (W/S) and the active tool's main D/E dial (Strength, Target height, Carve depth or Opacity); then the brush icons, and the tool's own extras such as Paint's colour swatches. At 1440×900 no tool needs scrolling. Icons share a 24-unit grid and 1.9-unit stroke. Labels, key badges, accessible names, and a selected-edge marker supplement the silhouettes.

## Paths and rivers

**River (V)** is a brush: drag and watch it carve. Its one setting is *Carve depth* (default 1.5 blocks, D/E); the brush size sets the width, and the river goes where your hand draws it. Each stroke lowers the ground, keeps the channel running downhill along the stroke and sends a little water down it, which deepens the bed and carries sediment to where the flow slows. On release it leaves a **creek** that keeps flowing from where you started, down the channel you drew; it cuts through rises up to 16 blocks (more with a deeper Carve depth), and a taller ridge dams it into a lake. The droplet adds more water; Shift + drag dries a stretch. Water carves, carries sediment, drops deltas and slumps steep banks while you edit and for a few seconds after (one undo); **World Settings → Erosion** sets how hard: Off, Gentle (default), Lively or Wild. Flowing creeks never reshape the map on their own.

**Path (J)** is a brush too: drag to lay a track in Loam, Bedrock or Sand. It paints the surface, honors Opacity and clears trees under it, without changing heights. Neither tool places points or needs finishing; each drag is one undo step.

Older maps made with the previous point-by-point route tool still load, draw their river water and keep **Reflow rivers**.

### v2.1 — river taper, meander, and reflow

New River settings include **Taper** (on by default) and deterministic **Meander** (0–100%, default 25%). Taper follows cumulative route distance from 25% to 100% of configured width, with a 0.75-cell minimum radius for tiny sources. Meander is bounded to half the width at 100% and pins endpoints exactly. Paths are unchanged.

**World Settings → Reflow rivers** recalculates saved levels against the current terrain snapshot and recuts the channels beneath them, in one undoable action. It respects Relief/River water visibility and locks. **Repeated reflow can deepen the current bed**; undo restores the previous terrain and river levels. This follows the current-bed sampling formula and is not an automatic hydrology simulation.

The river upgrade retained v4 compatibility (v2.3 now writes v5 for forests): optional river `taper` metadata is saved; absent metadata means uniform width for old rivers. Meander is baked into sampled coordinates. No tools or schema version were added. Existing raster-work budgets still use maximum width and actual meandering centerline length.

## User documentation

New here? Help (**?**) has five short guided tours: a welcome, sculpting, water, paint and biomes, and printing and export. Then try the [tutorial](docs/tutorial.md) or [knowledge base](docs/kb/index.md), also linked from in-app Help. **Before Raise or Lower, start around 5–10% Strength, use short strokes, inspect, and increase gradually.** Paint Opacity does not reduce sculpting power.

## v2.3 — forests and clearings

Paint → Forest now paints a saved density field, with a 65% default target and normal footprint/opacity controls. Shift clears trees; Paint → Shift erase target → Forests and the conditional Forests layer keep woodland separate from ground paint. The original v2.3 stamps were superseded by the v2.4 integrated canopy described below. Trees avoid low coasts, cliffs, local river water and saved path corridors. Unsuitable terrain hides trees while keeping density for later restoration; path records still block after surface erasure.

Project v5 adds density and Forests layer settings; imports v1–v4 preserve all existing content and initialize empty density. Forests are included in saves and visible Map PNGs. No tools were added. See [Forests and clearings](docs/kb/forests.md). Holler originals remain unavailable and unintegrated.

## v2.4 — terrain-integrated woodland

Forest painting now produces connected, textured canopy with irregular edges, natural gaps, muted greens and soft contact shading. Generated pine/oak stamps have been removed. Existing density painting, erasing, layers, v5 saves and undo remain compatible; legacy landmark symbols are preserved.

The same cached woodland texture appears in 2D, 3D and visible Map PNGs. A shallow derived canopy surface gives 3D woodland volume and consistent picking without changing the saved ground or Heightmap PNG. Canvas fallback texture-maps wooded cells and restores detail after orbit. Pattern caches, bounding-box rasterization and frame-coalesced texture updates keep repeated brush events from rebuilding the full texture synchronously.

Verified with 123 passing tests and actual browser Map/Heightmap exports. Real-GPU performance remains hardware-dependent and has not been established in the cloud Canvas browser. See [woodland guidance](docs/kb/forests.md) and the [art-direction reference](docs/design/README.md); the reference is concept art, not a screenshot.

## v2.5.1 — simpler sidebar and Space-drag pan


Hold **Space + left mouse drag** to pan in 2D or 3D from any active tool. Releasing Space preserves the selected tool; the current pan gesture continues until mouse release. Text fields and open dialogs keep ordinary Space behavior. Losing window focus or hiding the page clears the held-key state. Middle-drag, two-finger touch drag and 3D orbit controls remain available.

## v2.5.2 — opacity keys and Shift erasing

D/E decreases/increases Paint or Path Opacity in5% steps. The dedicated Erase tool and E tool shortcut are removed; there are now nine toolbar tools. Hold Shift and click/drag with Paint to erase, using the natural material target or choosing another saved layer in Shift erase target. Normal Paint remains unchanged. Layer visibility/locks, whole-object erasing, undo and2D/3D support remain. Schema6 is unchanged. Space-drag pan and Shift reverse sculpting remain available.

## v2.6 — a clearer beginning and larger exports

New World now offers a live preview of the selected terrain and detail, descriptive shape choices, clearer Quick sketch/Standard/Detailed labels, a responsive layout, and a current-project backup action. At that release, terrain grids were 128, 192, and 256 squares, and generation was undoable. Map image exports offer 1024, 2048 (default), and 4096 square PNGs independently of terrain detail. Heightmap and project formats are unchanged. See [New worlds and resolution](docs/kb/worlds.md).

## Earthen material study — awaiting art-direction feedback

[Open the standalone swatch sheet](https://landwright.vercel.app/studies/earthen/). Eight proposed procedural materials — Grass, Loam, Clay, Bedrock, Scree, Mud, Sand and Snow — appear on identical flat/relief terrain against parchment and midnight frames. Includes a mixed landscape, interface theme switch and downloadable comparison PNG. This is a visual prototype, not the editor palette or a physical erosion simulation. No app data, tools, forests or schema changes.

## v2.14 — the Worlds library

Worlds replaces the single browser save. It is a full-screen library of every world, with New world, Import, rename, duplicate, artwork and backup downloads, and Recently deleted (30 days). The header's Download and Export map buttons are gone; their jobs live in each world's menu. Your existing saved world moves into the library automatically on the first visit. Project files are unchanged (schema 9).

## v2.9 — terrain first

Settlement tools, menus, artwork and saved-place rendering have been removed. Older maps still import their terrain, surface paint, forest density and routes; retired settlement records and old town symbols are omitted. The nine-tool terrain workflow remains.

### Sea-connected water experiment

A low basin stays dry until a channel below sea level connects it to ocean water at the edge of the map. In Terrain view, use the Lower or Land tool to open a channel and the sea surges in through it. All water except creeks is one live field with momentum: it rushes through breaches, spills over lips and settles. A reopened world places the sea at once and refills lakes and running water from where you poured them.

Water off and Heightmap view reveal the bed. Undo and redo restore the water with the terrain; Map PNG export shows the water as it is. The Heightmap PNG contains bed elevations.

Under River, **Fill / drain basin** adds or removes still water in an enclosed basin as an undoable edit. See the [tutorial](docs/tutorial.md).
