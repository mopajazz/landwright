# Living surface: sharp GPU maps and land that pushes back

**Date:** 2026-12-07 · **Status:** awaiting owner approval · **Scope:** projects 1 and 2 of 3 (see *Sequence*)

## Intent and the why

Landwright's terrain is built with real physical thinking: erosion, drainage, rain shadow, lakes that fill to their spill point. The surface layer (ground materials, biomes, forest) has had much less of that thinking. It is mostly a colour and a texture painted per cell, and where two biomes meet they just blend. On top of that, every 2D picture is drawn at a fixed 4 pixels per cell, so the map loses sharpness exactly where the owner most wants it to look its best: the 2D map, Parchment and print.

The owner wants two things, in their words:

- **Sharper maps first**, for the 2D map, print and Parchment (in that order of importance; 3D matters less).
- **The same attention and detail in the brushes and in natural separations between biomes as the heightmap gets.** "The land should push back, like erosion does": what you paint is shaped by the terrain under it, and keeps being shaped as the terrain changes, with an **override stroke** for when the author insists.

The desktop app (Electron, so Chromium, so WebGL2 is always available) is the reason to lean on the GPU now.

## What exists today (grounding)

- `earthen.mjs` renders the Terrain-view ground on the CPU into a raster at 4 px per cell (1024 px for a 256-cell world). It already derives per-cell **wet, slope, shelter, light** fields and interpolates them per pixel, but they only change how a material *looks*. They don't decide whether it *belongs* there.
- `parchment.mjs` renders Parchment on the CPU at 4 px per cell. Its shoreline is a bilinear blend of a binary "wet" flag, which is why coastlines and lake shores are stair-stepped. Contours use interpolated heights, but still at 4 px per cell.
- Water, forest canopy and legacy overlays are separate CPU rasters, composited in `app.mjs` (`composeSurface`, `composeMap`).
- **Exports and print are upscaled.** `composeMap(resolution)` stretches the 4 px/cell rasters with `drawImage`, so a 4096 export of a 256 world is a 4× blow-up of a 1024 image.
- `gpu-terrain.mjs` (WebGL1) draws the 3D mesh, textured with those CPU rasters. `terrain-detail.mjs` adds close-zoom shader detail.
- Paint data: per-cell material **coverage** (`material-paint.mjs`, one byte per material channel), a per-cell **character** byte (`surfaceCharacter`, the material dials), and a separate **forest density** layer. Biome brushes (`biome-paint.mjs`) already read slope, shelter and nearby water when painting (Appalachian Cove fills hollows and thins toward ridges).
- Project rule to preserve: *never save derived water, canopy or texture geometry into bed heights or project files.*

## Goals

1. **Resolution-independent 2D drawing.** The 2D Terrain view, Parchment, map PNG exports and print are drawn by GPU shaders straight from the raw fields, at the actual output size. A 4096 export of a 256 world shows real 4096-pixel detail, not a stretched picture.
2. **Smooth lines from smooth data.** Shorelines, lake shores, river edges and contours come from smoothly interpolated fields (where height crosses sea level or a water surface), never from per-cell flags. No stair-steps at any zoom or export size.
3. **The land pushes back, continuously.** Painted material and forest coverage are stored as the author's **intent**. Every time the map is drawn, the land decides how that intent shows up, using the terrain and its environment. Sculpt a peak under painted grass and its top turns to rock and snow; lower it and the grass returns. Nothing painted is ever lost.
4. **An override stroke.** The author can mark painted cells as "insist": there the land's push-back is turned off (or strongly reduced), and the intent shows as painted, still with natural, non-blocky edges.
5. **Natural separations.** Boundaries between materials and biomes wander, interfinger and thin out the way they do in real landscapes (ecotones), resolved per pixel, not per cell.
6. **One drawing path for screen, export and print**, in both the browser and desktop builds.

## Non-goals (this project)

- Bigger worlds (comfortable 512, or 1024+) and GPU erosion and water simulation. That's **project 3**, brainstormed after this one works.
- Finer-than-cell paint storage. Precision strokes (exact road edges) are explicitly not the aim. The aim is natural surfaces.
- New ground materials or biome brushes.
- Vector/SVG/PDF export. It stays possible later (the earlier "vector ink layer" idea) but isn't part of this.
- Changing the 3D mesh, camera or picking. 3D benefits only by sampling the new surface texture (see *Builder's latitude*).
- Changing the Heightmap and Biomes diagnostic views.

## Anti-goals (failure even if it "works")

- **The land overrides the author so hard that painting feels pointless.** Push-back should read as nature having a say, not as the tool ignoring you. A deliberate stroke in a plausible place should look like what was painted.
- **Visible flicker or "boiling."** Boundaries must not shimmer while panning or zooming, or jump while the environment fields catch up after an edit (fade, don't snap).
- **A slower editor.** Sculpting and painting at 256 must stay as responsive as today on the same machine.
- **Screen and export disagree.** What you see in 2D is what prints, minus editor overlays.
- **The browser becomes second-class.** The same GPU path runs in browsers with WebGL2.
- **Old worlds become unrecognisable.** Existing worlds open with *Let the land decide* off (section 6).

## Constraints

- Static site, no build step, no runtime dependencies (`package.json` dependencies are test-only). Desktop is the same files in Electron.
- WebGL2 is required for the new path. Machines without it keep **today's CPU renderers unchanged** as the fallback (they show intent as painted, without push-back).
- The saved project stays compatible: no schema bump if it can be avoided. New per-cell data is an optional base64 field, omitted when empty, ignored by older versions (the same pattern as `surfaceCharacter`). Derived fields are never saved.
- Undo covers the override layer like any other paint.
- 512 worlds must still work (they're experimental already). Texture sizes stay within common WebGL2 limits (4096² exports at minimum; 8192 is a builder stretch goal, desktop only if needed).
- Cache revision bump everywhere per the handoff's release rules. Tests run with `npm test` (Node, stubbed canvas). GPU output can't be checked in those tests, so rule logic must be testable on the CPU (see *Approach* and *Testing*).

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | **Everything in the shader, per pixel.** Raw heights, water, intent and overrides go to the GPU, and every rule is evaluated per pixel per frame. | Purest and fully live, but the wide-view rules (drainage, shelter over a radius, distance to water or to a cliff foot) are far too costly per pixel per frame, so they'd become crude or be dropped. Those are the rules that make separations natural. | Rejected |
| **B** | **Environment fields plus a per-pixel shader.** After edits, a background pass updates a few per-cell environment maps for just the dirty region (like edit-window erosion). The shader computes local terms per pixel (slope and aspect from smoothly interpolated height, noise-shaped boundaries) and combines them with the environment maps, intent and overrides to decide each pixel's material. | Rich rules *and* sharp, organic, per-pixel boundaries at any print size. Environment maps lag an edit by a moment, which suits the app's heave and erosion feel. More moving parts. The passes can move to the GPU in project 3. | **Chosen by the owner** |
| C | **Resolve materials per cell on the CPU, render sharply.** | Simplest, but boundaries are decided per cell, so they come back blocky at print size. Defeats the purpose. | Rejected |

Also decided earlier in the conversation: **render at the true output size from smooth fields (rather than a separate vector ink layer), on the GPU, the same in browser and desktop, with the CPU renderers kept as the fallback.**

## Design

### 1. Data: intent, override and environment

| Field | Per cell | Saved? | Notes |
|---|---|---|---|
| Heights, water, sea level | existing | yes / derived as today | unchanged |
| Material coverage (intent) | existing bytes per material | yes, unchanged format | **meaning changes** from "what is there" to "what the author asked for" |
| Character dial | existing byte | yes, unchanged | still shapes the look of whatever material shows |
| Forest density (intent) | existing | yes, unchanged | treeline and the other rules apply to it too |
| **Override ("insist")** | **new, 1 byte (0–255 strength)** | **yes, optional base64 field, omitted when all zero** | no schema bump; older versions ignore it |
| **Environment maps** | **new, a few bytes** | **never** | derived; recomputed on load and after edits |

Environment maps (per cell, recomputed for dirty rectangles with a margin, after the relief heave and erosion settle; fading in rather than snapping):

- **Wetness:** from flow accumulation (drainage area), distance to open or flowing water, and height above the local water table. It extends today's `wet` field.
- **Shelter / exposure:** concavity over a radius of a few cells, so hollows read as sheltered and ridges and knolls as exposed. It extends today's `shelter`.
- **Sun exposure:** from aspect and slope against a fixed sun direction (the map's south is the sunny side in the northern-hemisphere default; a per-world setting is left to the builder).
- **Cliff-foot proximity:** distance downslope from cells steeper than a cliff threshold, so scree and talus collect below cliffs, not on them.
- **Coast gradient:** shore steepness near sea level, so beaches form on gentle shores and rock on steep ones.
- **Altitude band** (cheap, can be computed in the shader from height and the world's height range).

### 2. Rules: how the land decides

For each pixel, each material with intent gets a **suitability** in 0–1 from its rule, given the local terms (slope and aspect from interpolated height, computed per pixel) and the environment maps (interpolated). What shows is roughly:

> shown weight = intent × lerp(suitability, 1, override)

Where intent is pushed out, the ground falls back to its **natural cover**: whatever the land itself suggests there (bare rock on cliffs, scree below them, the existing unpainted ground look elsewhere). The renormalised weights then pick and blend the visible materials. Boundaries are thresholds on those weights, perturbed by world-space multi-octave noise whose scale depends on the pair (forest edges break into scattered trees, snow edges follow aspect in tongues, sand edges are crisp lines), so separations wander and interfinger instead of fading.

Starting rule set (the builder tunes thresholds; the *direction* of each rule is the design):

| Material / layer | Pushed away by | Drawn toward / natural cover role |
|---|---|---|
| Grass | steep slopes, high altitude, waterlogging | gentle, moist-but-drained ground; floodplain meadows read lighter |
| Moss | sun exposure, dryness | sheltered, shaded, damp ground; north-facing hollows |
| Loam, Clay | steep slopes | flats and gentle valley floors; clay favours wet lowlands |
| Mud | slope, dryness | wettest flats, river margins, deltas |
| Sand | steep shores, distance from water, altitude | gentle coasts (coast gradient), river bars and dry basins |
| Snow | low altitude, sun exposure, steep faces (it sheds) | high ground; lingers lower on shaded faces and in sheltered hollows |
| Bedrock, Metamorphic | very gentle, wet ground (soil covers it) | steep faces, ridges, exposed summits; natural cover on cliffs |
| Scree | flat ground far from cliffs, cliff faces themselves | **cliff-foot proximity**; mid-steep slopes below rock |
| Lava | (largely insistent by nature) | flows follow downhill and spread; edges cool to crust |
| **Forest (density)** | altitude (**treeline**, higher on sun-facing slopes), cliffs, waterlogging, strong exposure | sheltered slopes and valleys; thins into scattered trees at its edges and near the treeline instead of stopping dead |
| Biome brushes | as their component materials and forest | already shelter- and water-aware; their rules carry over |

The rules live in **one shared module as plain functions** (pure JS, unit-tested). The shader version is generated from or mirrors that module, and tests compare the two on sample inputs (see *Testing*).

### 3. The override stroke

- In Paint, an **Insist** toggle (in the tool's extras row, next to the character dial) makes strokes write the override layer as well as the intent. Shift-erase with Insist on removes insistence and keeps the paint.
- Override is per cell, with strength. The brush's opacity and softness apply, so an insisted area has a soft edge too.
- Insisted paint still gets natural per-pixel edges (noise-shaped boundaries). It just isn't pushed away by the rules.
- A subtle way to *see* where insistence is (for example a faint hatch while Insist is on, never in exports) is the builder's call to design, but it must exist.

### 3a. Strokes that always insist (my calls; flagged for the owner to check)

- **Path** writes insistence along its track automatically. A road is built, not grown, so the land doesn't push it back, and the trees it clears stay cleared.
- **Parchment ink brushes** (Hatch, Stipple, Woodland, Fine Line) are drawn marks stored in the Grass, Sand, Forest and Loam channels. Their strokes write insistence automatically, so hand-drawn ink never moves. This uses the override byte and needs no new field.

### 3b. Forest rules reach the canopy, not just the picture (my call)

The rules module runs on the CPU as well as in the shader. Forest push-back (treeline, cliffs, waterlogging, exposure) is applied to the **derived** canopy in `forests.mjs` too, so canopy relief, 3D picking and the right-panel preview agree with the 2D map. The new rules **stack on top of** the existing eligibility rules (above sea + 2, adjacent drop ≤ 6, off paths); they don't replace them. Stored forest density stays intent.

### 4. GPU drawing path

- **WebGL2**, one surface shader for Terrain view and one for Parchment, both reading the same field textures: height (16-bit, as `terrain-detail.mjs` already packs it), water surface and flags, material intent, character, forest intent, override, and the environment maps.
- **Smooth sampling:** heights are sampled with a smooth (bicubic or similar) filter so slopes, aspect, shorelines (height crosses sea level or water surface) and contours are continuous. Edges are anti-aliased with screen-space derivatives so lines stay one consistent thickness at every scale.
- **World-space detail:** every texture pattern (earthen grain, scree rubble, tree crowns, Parchment hatching and stipple) is placed in world coordinates and scaled with the output, so a 4096 export gains real detail instead of magnified pixels. Detail that would alias at a given scale fades out (the close-zoom detail logic in `terrain-detail.mjs` is the model).
- **Exports and print** render offscreen at the requested size (tiled if a size exceeds the texture limit), with editor overlays off. Legacy drawings and landmarks are composited on top, as today.
- **3D** samples the same surface by rendering it into a texture at a suitable size (builder's latitude on size and refresh).
- The **CPU renderers stay** as they are, used when WebGL2 is unavailable or the context is lost.

### 5. Unpainted ground is dressed too (owner's decision)

Natural cover applies everywhere, painted or not. Where a world has no paint, the land still shows what it would grow or expose: bare rock on cliffs, scree gathered at their feet, snow on high and shaded ground, beaches on gentle shores, meadow on floodplains, forest only where painted (unpainted ground doesn't sprout trees). This replaces today's plain unpainted look whenever the world's switch (below) is on.

### 6. "Let the land decide": a per-world switch (owner's decision)

- One switch per world, in **World Settings**, labelled **Let the land decide** (wording is the builder's to polish with the UX copy rules).
- **On:** push-back on painted intent, plus natural cover on unpainted ground (sections 2 and 5). Insist strokes work.
- **Off:** the world looks as it does today: paint shows as painted, unpainted ground keeps its current look. It still gets the sharp GPU drawing (smooth shorelines and contours, real export detail). The Insist toggle is hidden or disabled.
- **New worlds** (every start, Open ocean and Flat grass) are created with it **on**. **Existing worlds** open with it **off**, so nobody's map changes without their say-so.
- Turning it on or off is a single undoable step, saved as an optional project field (for example `livingSurface: true`). A missing field means off, so there's no schema bump, and older versions ignore it.
- Starter maps: with the switch on, `startClimate()` biome paint is intent like any other paint, so starts get treelines, scree under cliffs and beaches only on gentle shores.

## Testing and verification

- Rule functions: pure-JS unit tests per material (snow recedes on a sunny low slope, scree gathers below a synthetic cliff, forest thins at the treeline, override keeps intent).
- CPU/GPU parity: a test harness renders small synthetic worlds in headless Chromium (Playwright is available) through the shader and compares sampled pixels' chosen material to the JS rules.
- Shoreline smoothness: render a diagonal coast at 4096 and check there are no axis-aligned steps longer than a small tolerance.
- Performance gates, on a real GPU (headless numbers don't count, per the handoff): 2D pan and zoom at 256 hold display rate; painting and sculpting responsiveness is no worse than today; a 4096 export of a 256 world finishes in a few seconds.
- Manual: each starter map in Terrain and Parchment at 2048 and 4096; print preview; desktop app on Mac and Windows.

## Sequence

1. **This project, parts 1 and 2 together:** GPU drawing (sharpness) and living surface (push-back, override, natural separations). The builder may ship them as staged PRs, sharp rendering of the existing look first, but this design covers both.
2. **Project 3, later:** bigger and more alive worlds (GPU erosion and water, comfortable 512, maybe more). Brainstormed separately once this works. The environment passes here are written so they could move to the GPU then.

## Builder's latitude

Shader structure and file layout; the exact smooth filter; noise functions; thresholds and tuning of every rule; how environment passes are scheduled (worker or idle slices) and faded; tiling strategy for large exports; 3D texture size and refresh; the insist-visibility cue's look; whether Parchment and Terrain share one shader with modes or are two.

## Decisions log

- Owner: sharp 2D, print and Parchment first; GPU; same path in browser and desktop; approach B; continuous push-back with an Insist override; natural cover on unpainted ground; per-world switch, on for new worlds and off for existing ones.
- Mine (owner to check): Path and Parchment ink strokes always insist (3a); forest rules also drive the derived canopy and stack on the existing eligibility rules (3b); CPU renderers stay as the fallback without push-back; the override is a 1-byte optional field; the Insist toggle sits in Paint's extras row; the northern-hemisphere sun default.
