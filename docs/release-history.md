# Landwright release history

Engineering notes for each release, moved out of [`handoff.md`](../handoff.md) on November 21, 2026. They are kept for context: why decisions were made, what was measured, and what was rejected. **They are not the current specification.** Later sections supersede earlier ones, and `handoff.md` plus the source and tests describe the app as it is now.

Section numbers match the old handoff so existing references still resolve. Text was kept as written, except that run-together words and numbers were separated and machine-specific `/tmp` and `/workspace` paths were removed.

## 14. UI review — November 17, 2026 (v2.1)

A critical review of the live app compared the UI against this handoff. The interaction model (tool/footprint/material independence, route draft safety) was sound. The layout did not reflect it. Findings and their resolution:

| Finding | Resolution |
| --- | --- |
| Toolbox ordered by component type. With Raise active, the irrelevant paint palette sat above Strength, which was below the fold (toolbox ~1,500px in a 745px viewport). | Sculpt section moved up beside brush controls. Palette shown only for Paint. Filler tip removed. Toolbox is ~1,100px. |
| Opacity and Strength both active on sculpt tools. Opacity silently multiplied strength; Opacity 0 disabled sculpting with no feedback. | Opacity is scoped to Paint, Path, and surface Erase (§3). Regression test added. |
| Size labelled "px" but measured in map cells (~2.4 screen px per cell at 100% zoom on Large). | Labelled "blocks". |
| Footer said "W/S brush size" in Path/River, where W/S changes route width. | Hint is tool-specific. |
| Save/Shortcuts/world name hidden at phone widths, and no Ctrl+S on touch, so no export path. | Download stays visible as an icon at ≤500px. Shortcuts remain hidden on small screens. |
| "Save project" actually downloads; autosave status was buried at the bottom of the toolbox. | Renamed Download. Header badge shows autosave state. |
| Grid/Contours toggles looked identical to the view radio choices. | Distinct toggle style with `aria-pressed`. |
| Selected tool barely distinguishable in dark mode. | Accent ring, bolder label, wider edge marker. |
| Layer lock shown as ◇; layer/water toggles 25×26 and 31×19; undo/redo unlabeled. | SVG eye/lock icons, 32px targets, aria-labels. |
| Route preview ribbon faint and not the result colour. | Material/river-coloured outlined ribbon. |
| New-world cards in a 5+1 grid. | 3×2 grid. |
| "WORLD / Overworld" breadcrumb, OVERWORLD chip, and "Custom terrain · Overworld" implied multiple worlds per project. | Removed in v2.1.1 at the user's request. Chip reads MAP. |

Verified by the full test suite and by screenshots in headless Chromium (Canvas fallback) at 1440×900 in dark and light themes, at 1024px, and at 390px. Real-GPU and touch-device checks are still outstanding (§9 smoke list items 10–12).

## 15. River Taper, Meander and Reflow upgrade

Merged with the contextual-toolbox review and Overworld removal; those UI changes are preserved. No toolbar tool or project schema version was added.

New rivers default to Taper enabled and Meander 25% (slider 0–100%). These controls are hidden for Path. Taper is optional Boolean river metadata in v4; missing metadata means uniform width for older rivers. Meander is baked into sampled coordinates.

Effective radius is `max(0.75, width/2 × (0.25 + 0.75t))` for tapered rivers, where t is normalized cumulative arc length; untapered radius stays width/2. The minimum avoids subcell sources disappearing between terrain samples. Carving, river water, preview, and hit testing share it. Meander uses a deterministic source-coordinate hash and smooth perpendicular sine offset, bounded by width/2 times the slider fraction, clamped to map bounds and exactly zero at both endpoint handles. Work budgets use actual displaced segment lengths and maximum configured width; the 8,000,000/32,000,000 limits are unchanged.

World Settings offers **Reflow rivers** whenever a saved river exists. It is disabled if Relief or River water is hidden/locked. One action cancels pending gestures, samples all profiles against the same current heights snapshot using `level=max(0,min(previousLevel,nearestGroundHeight-0.5))`, recuts beds below the recalculated levels, rebuilds local water/effective geometry, and refreshes. It has one complete undo/redo group and leaves Path data and ocean settings unchanged. Because this formula samples an already carved bed, **repeated Reflow can deepen channels**; this is disclosed beside the button and covered by tests. Undo restores prior bed and levels. No automatic hydrology or finished-point editing is implemented.

Additional coverage includes taper save/load and old v4 compatibility, source/mouth width, thin-source continuity, deterministic bounded endpoint-pinned meander, maximum-width budgets, reflow profiles/recutting, and UI locks/undo/redo. Final merged release verification: **101 tests passed, 0 failed** on November 17, 2026.

## 16. v2.2 Living World and user documentation

Historical v2.2 release scope; §18 supersedes its vegetation scope and preference fields for v2.3.

`living.mjs` renders a separate `living-overlay` Canvas, with a capped 30Hz effect loop rather than continuously re-rendering terrain. Water shimmer samples visible wet cells; route streaks follow source-to-mouth point order; four drifting clouds add stylized projected soft shadows. This is visual atmosphere, not water/lighting/civilization simulation. No vegetation, population, day/night, or storytelling is delivered here.

World Settings offers one Living World toggle (default on) and an expandable choice of Water motion and Clouds & soft shadows. Its browser-local `landwright-living` preferences are `{enabled,clouds,waterMotion}` Booleans; no v4 field, history entry, terrain edit, paint change, reflow, or exported effect is introduced. `syncLiving` pauses/stops animation during pointer edits, pan/orbit, route drafts, hidden documents, reduced-motion preference, diagnostic views, and disabled effects. Resuming after ordinary 2D pointer release is explicitly synchronized and regression-tested with queued animation frames. The overlay has no pointer events and does not alter picking. It is stylized screen compositing, not a depth-buffered physically accurate lighting pass.

`docs/tutorial.md` and `docs/kb/index.md` start the user-facing tutorial/KB, linked in Help. Additional articles cover brushes, routes/reflow, Living World, and projects/troubleshooting. The user explicitly requested the prominent low-Strength lesson: **begin Raise/Lower around 5–10% Strength with short strokes, inspect, then increase gradually**. Keep it in future tutorial revisions. Opacity is reserved for Paint/Path/surface erasing and does not tame sculpting.

Maintain these user docs alongside new features: location, procedure, what changes, save/undo/export behavior, limitations, and common mistakes. Keep planned features clearly separate from shipped behavior.

v2.2 verification: **106 tests passed, 0 failed**. Tutorial/KB local links and syntax/diff checks pass. Living World rendering is deliberately separate from project data, undo and PNG composition; queued-frame tests cover pause/resume after 2D edits.


## 17. Reusable development skill and next session

The repository-scoped skill is [landwright-development](.agents/skills/landwright-development/SKILL.md). It applies to Landwright feature work, regressions, releases, onboarding/tutorial/KB updates, and Holler Maps or storytelling planning. Its `references/handoff.md` is a portable snapshot of this document, not a separate specification. When updating this handoff, refresh that snapshot in the same change; its skill link is rebased to `../SKILL.md`, and its contrast-audit link uses the bundled `references/docs/contrast-audit.md`. Refresh that audit copy if its source changes. In an active checkout, source/tests and this root handoff take precedence over an older installed skill snapshot.

To install elsewhere, copy the entire `landwright-development` directory into that runtime's supported skills directory (commonly `~/.agents/skills/`); retain `SKILL.md` and `references/handoff.md`. A skill file in this repository does not mean it is installed into every ChatGPT session or published to the plugin catalog. The portable `.skill` archive is a ZIP of that directory; extract it into the supported skills directory.

For a fresh session, request: **“Use landwright-development to continue Landwright. Read the current handoff, inspect HEAD and working-tree changes, and implement the requested change while keeping the tutorial and KB current.”** Discover the checkout and remote rather than relying on the cloud path above.

Previous shipped state: v2.2 at `03c1199`, published through successful Pages run `44207290868`. v2.3 adds forests as described in §18. Live-browser smoke checks confirmed the Living World switch/status/options in 2D and Canvas-fallback 3D. These checks do not establish real-GPU performance or a full accessibility audit. The v2.3 runtime changes are described below.

Suggested next product discussion: settlements and named locations as a bridge to storytelling. This remains a candidate, not an implemented or fully specified feature. Holler Maps originals remain unavailable (§11); storytelling remains deferred (§12).


## 18. v2.3 Forests and canopy breeze

Historical published renderer. The user rejected its cartoon stamp appearance; §19 replaces its visuals in v2.4 while preserving density/editing contracts.

**UI and editing.** Forest remains material ID4 inside Paint, but new Forest strokes edit a separate density field instead of surface RGB. The other five materials retain color painting. No toolbar tool or Forest Scatter footprint was added. Forest density is a target from 0–100%, default 65%; Opacity blends toward that target once per gesture against the starting density. A lower target can thin woodland. All four footprints work; Shift Forest clears toward zero. Erase → Forests uses opacity/footprint without changing ground or heights. Forests has independent visibility/locks; Surface controls do not lock woodland. Conditional layer/eraser controls reconcile after pointer release and Escape/pointer cancellation, after clearing gesture state. Escape retains already applied density, matching ordinary brush semantics.

**Schema and history.** New saves/autosaves write v5 with `forest: number[N²]` in 0–1 and `layers.forests`. Imports 1–4 initialize zero density and preserve their original Forest ground color, route data, drawings and marks. Old v4 applications cannot open v5. Import validation precedes mutation/history updates. Undo/Redo snapshots include density and Forests flags. New worlds and image heightmap import clear density; size/load/undo rebuild dependent caches. No individual tree instances enter `marks` or project JSON.

**Deterministic placement.** `buildForest` uses jittered four-block anchors inset three cells from the edge, deterministic noise for density/type/size, and a maximum 4,096 candidates (actual Large inset lattice is slightly smaller). It rejects roots below sea+2, adjacent height differences>6, local river levels more than 0.01 above ground, and saved Path corridors. Eligibility is rebuilt after content/sea changes; masks use all saved rivers independently of Water/River water visibility. Density survives unsuitable terrain and trees reappear when it becomes suitable. Surface-erasing a Path does not erase its saved record or corridor blocker.

**Caching and rendering.** `createForestHabitatCache().get(routes,N)` reuses rasterized path/river masks until route array identity or grid size changes. Committed route arrays must be replaced immutably, including append, erase, reflow, and load. Forest strokes and layer controls must not invalidate these masks. Original pine/broadleaf symbols share `ATLAS_TYPES` with legacy tree/mountain/town symbols in a 320×64 atlas. A 1024² cached forest overlay serves 2D and Map PNGs. GPU 3D batches eligible tree billboards with legacy marks; Canvas fallback draws projected, depth-sorted sprites, with less precise terrain occlusion. Heightmap view/PNG omits trees; Biomes may show static forests.

**Motion.** Living World adds `vegetationMotion` (default true) to browser preferences and a Canopy breeze checkbox. Up to 256 distributed trees receive moving leaf/branch accents, not full mesh animation or growth. Static forests remain with Living World off or reduced motion. Existing 30 Hz cap/pause rules apply. Scene preparation precedes animation-state reconciliation so canopy-only motion starts after the first 3D forest is built. Motion changes never enter history/project data or exports.

**Documentation and verification.** See `docs/kb/forests.md` and the tutorial's forest lesson. Low-Strength Raise/Lower guidance remains. Tests cover target density and per-stroke opacity, deterministic caps, water/cliff/path eligibility and restoration, v5 validation/older imports, populated density below the 12 MB import ceiling, cache reuse,3D editing, conditional controls/cancellation, locks, save/import/undo, and bounded canopy accents. Rendering/pixel checks still require an actual browser; real-GPU performance is not established by jsdom.

No Holler Maps source files were imported. Original symbols are deliberately small in scope. Ecosystem/civilization simulation, full tree swaying, day/night, inhabitants and storytelling remain unimplemented.


v2.3 verification: **118 tests passed, 0 failed**. Syntax and diff checks passed. Local browser smoke checks covered Forest density painting in dark/light themes, stable Paint selection, conditional Forests controls, 2D and Canvas-fallback 3D rendering, independent Canopy breeze, and real 1536² PNG downloads. Comparing visible/hidden Forests exports changed pixels only in the woodland region. Real-GPU rendering/performance is still unverified in this browser.


## 19. v2.4 integrated woodland — Codex continuation

### Start here: release and user intent

- v2.4 replaces the rejected cartoon pine/round-canopy stamps with terrain-integrated woodland. The release uses cache revision `2.4.0` and schema 5; imports 1–5 remain supported. Inspect actual Git/Pages status before quoting a release commit or deployment result.
- The user approved connected textured canopy masses, irregular edges, muted greens, clearings and soft shadows following relief, then explicitly requested release. Preserve the existing painting, opacity, Forests layer/erasing, undo/redo and ten-tool interface.
- Approved concept: [woodland art direction](docs/design/README.md) and [reference image](docs/design/woodland-direction.png). It is generated concept art, **not** a screenshot or an asset pasted over the map. Actual rendering is procedural and is not a pixel-for-pixel reproduction.
- Previous release was `e56269b` (v2.3). No schema migration beyond the existing v5 density contract is needed. Do not restore generated tree stamps or import guessed Holler assets.

### Implementation map

| File | Current changes |
| --- | --- |
| `forests.mjs` | Retains density-stroke compositing and route-identity habitat caching; replaces `buildForest` / `drawForestSymbol` with `buildWoodland`, `renderWoodland`, `woodlandSurface` |
| `app.mjs` | Separates derived geometry updates from RGBA texture rasterization; shares canopy relief with display/picking/brush projections; composites woodland into 2D/3D/Map PNG; removes generated forest billboards |
| `landmarks.mjs` | Atlas returns to legacy tree/mountain/town only; legacy artwork and content preserved |
| `terrain3d.mjs` | Optional cached texture mapping for woodland-covered Canvas fallback triangles; untextured coarse mesh during orbit; full detail on release |
| `living.mjs` | Canopy breeze uses low-opacity moving foliage glints instead of drawn twig strokes; ≤256 accents, existing pause rules |
| `index.html`, local module imports | Footer v2.4 and coordinated `?v=2.4.0`; runtime remains static/buildless |
| `tests/forests.test.mjs` | Continuous deterministic coverage, density monotonicity, habitat clipping, texture alpha, derived-height isolation, existing data/migration/cache contracts |
| `tests/interactions.test.mjs` | Added protection against reordering saved legacy marks during 3D rendering |
| `tests/living-interactions.test.mjs` | Queued-RAF regression: multiple 3D pointer events must not trigger RGBA rebuilds before the scheduled frame |
| `tests/terrain3d.test.mjs` | Canvas woodland texture uses only covered cells and finite affine transforms |

### Rendering/data contracts

1. **Authoritative data is unchanged:** `forest` is N² density in v5; `heights` remains the actual terrain/river bed. No canopy heights, noise fields, RGBA textures or accent instances enter project saves/history.
2. **Eligibility derives from the bed:** reject low coasts below sea+2, adjacent height differences>6, local water above bed, and committed Path corridors. All saved rivers count even when Water/River water is hidden. Density is retained where woodland is unsuitable.
3. **Continuous canopy:** deterministic multiscale patch noise creates coverage and clearings; irregular overlapping crown lobes give texture/lighting. No outlined generated forest symbols remain. The outer two cells have no canopy, with an inward feather, preserving the projected perimeter.
4. **Derived visual height:** `woodlandSurface` adds shallow canopy relief (under 3 blocks, capped at 255) to the effective water/terrain surface only while Forests is visible and the view is not Heightmap. This same surface feeds GPU/Canvas rendering, picking, brush/route projections and legacy anchoring. Hiding Forests removes both color and canopy relief. Reflow and Heightmap PNG use actual bed heights.
5. **Shared composition:** the same woodland RGBA layer is drawn once into 2D, the cached 3D surface texture and visible Map PNG. Heightmap view/PNG omits it. Legacy marks are rendered from a copied array: sorting fallback sprites must not mutate `marks`.
6. **Performance:** `updateSurface()` can refresh derived geometry for picking; `flushTexture()` rasterizes RGBA during scheduled rendering/export. `pointer()` calls only `updateSurface()`, preventing per-pointer-event rasterization. `refresh()` dirties both surface and texture.
7. **Resolution/cache:** woodland raster is N×2 during a stroke and N×4 after release/cancel. Two texture-pattern entries keyed by N/resolution avoid alternating-resolution cache thrash. Raster loops visit the woodland bounding box; camera motion/breeze reuse cached textures. Route habitat masks retain their separate immutable-array cache contract.
8. **Canvas fallback:** texture-map only covered cells using affine clipped triangles. During orbit, retain the lighter existing mesh; return to cached textured woodland on release. This remains an approximate painter-sorted fallback, not a GPU-equivalent depth buffer.
9. **Motion:** foliage glints are subtle, bounded, visual-only and excluded from PNGs. Static woodland stays visible with motion disabled/reduced motion. Existing preferences and pause rules are unchanged.

### Verification and visual findings

The earlier v2.4 full suite passed **121 tests** before the latest marks/frame-coalescing/fallback additions. The fresh complete run in a local log (not in the repository) passed **123 tests, 0 failed**, including the marks-order, queued-RAF rasterization and Canvas texture mapping regressions. Syntax checks for every root `.mjs` and `git diff --check` passed during this handoff update.

Real local-browser checks used Evergreen Island at `http://127.0.0.1:8765/`, with saved v5 forest density from v2.3. The first renderer looked too uniformly beaded; crown radii/positions now vary more and lighting is softer. The last actual screenshot shows textured woodland draped across the northwestern slopes in Canvas-fallback 3D, with no generated tree silhouettes. The fallback initially lost texture in flat triangles; affine texture mapping was added and visually checked. Final browser exports verified a 1536² Map PNG containing integrated woodland and a 256² Heightmap whose every pixel matched the saved bed. Project download retained schema 5/density. GPU rendering/performance has not been established. Visible/hidden Forests Map PNGs differ, while Heightmaps are byte-identical; every exported Heightmap pixel matches the saved bed. Live deployment must be checked against the release commit.

Warm local Node measurements for an 80×80 woodland patch on a 256 map: cached 512² texture ~4 ms, cached 1024² ~11 ms; first pattern creation ~75 ms/~261 ms. These are local component timings, not guaranteed app frame rates. Measure held 3D strokes as well as orbit; do not infer GPU performance from Canvas.

Code review identified per-event RGBA rasterization through `pointer()`; the split `updateSurface()` fix and queued-RAF regression address it. A separate regression caught legacy mark sorting mutating saved order; `sceneMarks()` now returns a copy. Recheck the final implementation after these fixes and fallback texturing.

### Continuation and known limits

- Keep the tutorial, forest KB, README, handoff and skill snapshot current with future changes. The low-Strength 5–10% Raise/Lower lesson remains required.
- Canvas fallback is textured but approximate, with reduced detail while orbiting. Final screenshots were checked in 2D/Canvas 3D; this does not establish real-GPU performance or full WCAG conformance.
- Full-tree swaying, growth/ecosystem simulation, individual route-point editing, inhabitants and storytelling remain unimplemented. Saved Path records continue blocking canopy after surface erasure; density remains dormant on unsuitable terrain.
- Verify the actual Pages deployment/live release before claiming publication. A push alone is not evidence. Future terrain changes must keep derived canopy out of bed/river calculations, saves and Heightmap exports.

Useful commands:

```bash
cd landwright
git status --short
git diff --stat
npm test
node --check app.mjs
node --check forests.mjs
node --check terrain3d.mjs
git diff --check
```

The local preview server was restarted as `python3 -m http.server 8765 --bind 0.0.0.0`, with output at a local log (not in the repository). It may need restarting in another environment. Browser local storage is tied to the 8765 origin; a different port will not load the same map. Browser tab IDs are ephemeral.

Do not use a local file (not in the repository) as a v2.4 acceptance image: it shows the rejected v2.3 stamps. Capture fresh screenshots through the supported browser tool. The generated concept is not a substitute for testing the implemented renderer.

## 20. v2.5 settlements — current Codex continuation

### Scope and interaction

The user explicitly authorized implementing and deploying settlements. Preserve ten terrain/surface/navigation tools. The right-sidebar collapsed Settlements panel contains Hamlet/Village/Town, Place, Select, existing-place dropdown, Name, Size, Rotation, Move, Delete and Back to terrain. It is separate from removed Drawing/Details tools. Original deterministic muted roof clusters replace any assumption of access to Holler originals. No inhabitants, growth, roads between places, auto-relocation or narrative authoring shipped.

Place/Move are transient modes with stable seed and exact chosen fields. Pointer preview validates without mutation; click/Enter commits one snapshot. Escape, selecting a tool, view changes, New world or imports clear the draft. Pointer events must not fall through into sculpting. Selecting/renaming/moving works in 2D and 3D. Middle-pan and right/Alt orbit remain available. Form fields retain normal text editing. Move must compare the full record, not only x/y, so same-position rotation/scale/name changes commit.

### Authoritative persistence and validation

`editor.mjs` writes schema 6, imports 1–6, migrates older versions with settlements[]. Required v6 list: max 64, unique IDs, canonical fields `{id,kind,x,y,scale,rotation,seed,name}`. ID is 1–40 ASCII alphanumeric/underscore/hyphen; name is nonblank plain text up to 80 chars without control characters. Kind is hamlet/village/town; finite scale 0.5–1.5, rotation 0–360, unsigned 32-bit integer seed. Entire circular footprint fits the grid. Unknown fields are stripped. Validate imports before replacing active project/history. Never insert names into HTML; use textContent and Canvas text. Autosave/history use the same authoritative records, no roof fields.

### Site and rendering contracts

`settlements.mjs` owns deterministic layout, validation, derived fields and Canvas composition. Base radii 6/9/13; bounded packing targets 6/15/30 irregular buildings with curved internal lanes. Every footprint cell must be at least sea+1 and dry against raw riverWater even when hidden. Ground range<=8 and adjacent differences<=3; circular footprints cannot overlap (one-cell separation). Failure reports a reason. Prepare ground manually with Flatten, or reduce size; placement never sculpts. Terrain changes can leave an existing record unsuitable; do not silently remove it.

`settlementFields` builds bounded mask and shallow gable heights; cache by records-array identity/N. All committed edits replace the array immutably. Combine visible footprints with woodland suppression masks without changing saved forest density. Derived roofs add only to `surfaceHeights`, capped 255, shared by GPU/Canvas/picking. Bed, river reflow, saved heights and Heightmap remain untouched. Hiding Settlements removes roofs and allows eligible woodland to return. Separate cached 1024² settlement texture is reused during orbit and composited into2D/3D/MapPNG. Names remain overlay text, clamped/flipped inside actual N for export and screen projection in 3D. Heightmap view suppresses labels/buildings. Conditional layer and Erase target remove whole objects regardless of Opacity; visibility/locks protect edits.

Living World pauses during Place/Move drafts. UI themes use existing tokens. No claim of full WCAG conformance or real-GPU performance is established by Node tests or Canvas screenshots.

### Verification and maintenance

Fresh full `npm test`: **135 passed, 0 failed**, including 5 settlement module tests and 7 DOM integration tests. Coverage includes deterministic bounded layout, whole-footprint suitability, derived-height isolation, schema migration and rejection, label edges, safe names, cancel/undo/redo, locks/erasing, all types placed in 3D, same-position Move transform, image-import draft cleanup and malformed-import atomicity. Reviewer confirmed the three reproduced bugs fixed, with no concrete remaining blocker. Node DOM tests stub Canvas; actual browser visual/export checks remain separately required for release.

Update tutorial, `docs/kb/settlements.md`, KB index, projects/brush guidance and README with behavior changes. Preserve the mandatory 5–10% initial Raise/Lower Strength lesson. Refresh this skill's reference copy with its relative skill link rebased. Deployment remains GitHub Pages `main:/`; verify actual successful run and live footer 2.5 before claiming release. All root module/style query revisions are 2.5.0. Prior v2.4 release 95c5ea6 remains historical. See Git history for this release commit.

Actual v2.5 local-browser verification: placed Village Willowbank and Hamlet Northwatch in Evergreen Island after explicitly preparing a flat site. Inspected light/dark controls and 2D/Canvas 3D composition. Downloaded schema 6 retained both names/types. MapPNG is 1536² and includes roofs/lanes/labels. The 256² Heightmap matched every rounded saved bed pixel; visible/hidden Settlements heightmaps were byte-identical. No real-GPU frame-rate claim is made.

## 21. v2.5.1 sidebar removal and Space pan — current override

The user rejected the right-sidebar Settlements options. Remove the entire placement/editing panel, controls, CSS and interaction modes; do not silently move them elsewhere. §20 describes historical v2.5 creation behavior only. Preserve schema 6 records, import validation, derived roof/woodland composition, labels, MapPNG exports, conditional visibility/lock layer and whole-object Erase support for saved maps. No new schema or eleventh tool.

Space keydown outside inputs/selects/textareas/contenteditable and open dialogs prevents scrolling/activation and enables temporary camera panning. Left pointerdown chooses pan before editing/route logic.2D uses existing pan offsets;3D uses camera panX/panY without changing yaw/pitch, even off terrain and with Orbit active. A started pan stays a pan until pointerup even if Space is released first. Tool selection and authoritative data/history stay unchanged. Mid-stroke Space ends the stroke before enabling pan. Keyup, window blur and hidden-page transitions clear key state; blur/hidden also cancel held gestures. Brush cursor hides during navigation; grab cursor indicates Space.

Tests replace removed creation-mode integration tests with current sidebar-absence, saved-content retention,2D/3D translation, no-terrain-change, tool persistence, keyup/blur/typing and route-pan tests. Full suite 134 passes. Tutorial/KB/README/help describe current controls. §20 historical 135-test count is superseded.

Real-browser v2.5.1 checks used held Space with native left-mouse drags:2D moved the map80px/40px;3D translated the camera without changing the selected Raise tool. Inspected simplified sidebar in dark/light themes; existing Willowbank/Northwatch records remained visible. Canvas fallback was used; no GPU performance claim.

## 22. v2.5.2 opacity shortcuts and Shift erase — current override

The user removed the standalone Erase toolbar tool and requested D/E opacity adjustment. **Nine tools** now supersede all historical ten-tool requirements. E never selects Erase. D lowers and E raises Paint/Path Opacity by 5 percentage points, bounded 0–100; keys preserve tools, Strength, saved project and undo history. They respect editable fields/dialogs and existing Ctrl/Cmd shortcuts. Hidden non-opacity tools ignore these keys. The opacity slider includes the shortcut hint and Help documents it.

`gestureTool(e)` treats Shift+Paint as erase while keeping the actual tool Paint. Event-aware `activeLayer(e)` and `opacity(e)` route validation before snapshot/mutation. Normal paint always paints its selected material, regardless of chosen Shift target. Choosing a ground material resets Shift target to Surface; Forest chooses Forests (available even when empty). Paint contains the former target selector labelled Shift erase target; existing rivers, settlements and legacy shapes/landmarks remain erasable. Target changes preserve the current tool. Whole-object erase ignores paint Opacity (even 0%); surface and forest clearing uses opacity-once-per-stroke coverage. Layer locks/visibility follow the target, not the selected paint material. Erasing river water keeps the carved bed. Conditional controls reconcile on release/Escape, not mid-stroke. No schema change; save/import remain 6/1–6.

Shift reverses Raise/Lower and removes Land as before; it erases only with Paint. Path’s Opacity keys affect newly committed route paint; Shift is not a path-record deletion tool. Space-panning still takes precedence over Paint and modifiers. Removed Erase icon may remain in the reusable icon module, but has no toolbar, shortcut or tool dispatch.

Verification: full Node suite **139 passed, 0 failed**, including new D/E clamping/no-project-change, typing/dialog protection, nine-tool UI, Path committed-opacity and zero-opacity whole-object Shift-erasing tests. Existing2D/3D surface, forest, river and legacy erasing tests now send genuine Shift-modified Paint events. Preserve tutorial low-Strength 5–10% guidance and refresh the skill snapshot with changes.

Actual local-browser v2.5.2 check: D/D/E produced 100→90→95% with Paint retained; painted a Hard Round Sand patch and Shift-clicked it away, then undid both test strokes. Inspected 2D/Canvas 3D and light/dark controls. No real-GPU performance claim.

## 23. v2.6 New World and independent export resolution — current override

User authorized export-resolution presets and improving New World. Current scope keeps square 128/192/256 editable grids; no unprofiled larger grids, rectangular worlds, device presets or retro renderer. Nine tools and schema 6/import 1–6 remain. Footer v2.6; cache 2.6.0.

New World is a responsive, labelled native modal with name, six thumbnail shape buttons, Terrain detail selector and descriptive live preview, collapsed Generation settings, backup action and sticky footer. Quick sketch/Small 128 has 16,384 samples; Standard/Medium 192 has 36,864; Detailed/Large 256 has 65,536. The selected canvas preview is generated at that exact N with selected seed/relief; thumbnail previews use 80. It uses a lightweight terrain palette/slope shader, not atmosphere or saved forests. Reuse deterministic `generate`; never mutate active arrays or history from previews. Flat grass is 80 everywhere; ocean bed 30 everywhere. Their relief is disabled and explained. Re-enable when selecting another shape. Keep arbitrary names as text, trim on creation, and preserve native required/seed validation. Backup invokes editable project download without closing modal; Cancel/X/Escape don’t create. Only Create submits the form, so Enter in name field creates. Opening resets scroll to top. Generation remains one undo step; test Undo restores all previous arrays, size, records and layers.

Export has a separate Map image resolution selector:1024,2048(default),4096. Validate allowed values with 2048 fallback. The label follows selection and the actual offscreen PNG canvas/draw dimensions use that value; vector names and legacy content scale accordingly. Existing ground/woodland/settlement rasters are scaled, not new geographic detail. Heightmap remains actualN² bed data regardless of selector; project and undo data unchanged.4K square is 4096², not UHD 3840×2160. Choice is session UI, not schema persistence. Previous 1536-only statements are historical.

Full Node suite 142 passes, including preview/detail/cancel isolation, in-dialog backup and each image output size plus unchanged heightmap/project data. Browser verified native Enter creates named 128 Flat grass (all heights 80), Undo returns the entire original downloaded project byte-equivalent as parsed JSON, actual 4096² MapPNG, and 256² Heightmap with every rounded pixel matching saved bed. Inspected dark/light dialogs and 500px narrow-window layout with no horizontal dialog overflow and accessible scrolled controls/footer. No real-device touch or GPU-performance claim.

Update `docs/kb/worlds.md`, tutorial, project KB and README alongside behavior changes. Preserve the mandatory initial 5–10% Raise/Lower Strength lesson. Portable skill references this current override before older contracts.

Final v2.6 review found no concrete release blocker. Fresh full run a local log (not in the repository): 142 passed, 0 failed. Root module syntax and whitespace checks pass. Release deployment was subsequently verified: Pages run 44341029194 succeeded for exact commit d7ae907; production browser confirmed v2.6 and its controls without application errors.

## 24. Earthen material study — visual proposal only

The user requested an eight-material swatch sheet before editor implementation. Standalone page: `studies/earthen/index.html`, `study.css`, `study.mjs`; public route `/studies/earthen/`. The v2.6 editor and cache/schema remain unchanged. The study imports no app modules, reads/writes no project or preference storage, and renders original deterministic Canvas textures. Proposed palette: Grass, Loam, Clay, Bedrock, Scree, Mud, Sand, Snow, grouped into five families. Loam subsumes everyday Dirt; Forest stays the existing separate density layer. Other proposed materials remain deferred.

Each material displays identical flat/ridge/hollow samples in parchment and midnight frames; the global UI theme toggle never changes terrain pixels. A mixed-material landscape demonstrates slope, hollow, shelter and wetness cues. Download builds an 1800×2370 PNG with all eight materials and both frame themes. This is an art-direction prototype, not shipped editor behavior, a schema design, or material transport/erosion physics. Grain has not been removed from the actual app. Do not integrate or rename saved material IDs until the user reviews the visuals and migration/rendering costs are designed.

Source reference: the compendium image supplied earlier in chat informed restrained marks/colour choices. No local Holler compendium file was found and no Windows/ChatGPT Library asset access is claimed. The study uses no copied artwork. Test through the real browser for all eight materials, both themes, PNG download, narrow layout and console errors. App tests need not be rerun for this isolated prototype; no application runtime files changed.

Swatch study browser evidence: eight material cards and sixteen comparison canvases rendered with no application errors. Parchment/midnight theme switch checked. Actual exported PNG verified as 1800×2370; final comparison PNG is a local file (not in the repository). No app-suite rerun is claimed because editor source/tests were untouched.

The study was also inspected at 500px viewport width with no horizontal overflow; desktop window restored after inspection.

## 25. v2.7 — approved earthen material integration

This section supersedes §24's standalone-study status and earlier palette/schema/footprint counts. The approved study remains available, unchanged, in `studies/earthen/`.

### Product contract

Eight surface materials grouped by family: Grass(1), Loam(6), Clay(7), Bedrock(3), Scree(8), Mud(9), Sand(2), Snow(5). Forest(4) remains a separate density action below the palette. Stone/Dirt are now named Bedrock/Loam for new selections. Nine tools remain. Soft Round, Hard Round and Coastline control footprint; Grain is removed from UI but its legacy helper remains internally. Selecting a material/footprint preserves the tool. D/E, Shift erase, Space pan, layer protection and forest density semantics are unchanged.

Texture responds automatically to raw slope, curvature/shelter, light and proximity to sea/all saved river water. It is a visual treatment, not sediment transport, erosion or material redistribution. Terrain diagnostic views bypass pigment texture. Visible submerged cells keep water appearance; hidden river water still supplies wetness context.

### Implementation and persistence

- `earthen.mjs`: deterministic procedural renderer and material definitions. A128² periodic atlas caches five Float32 noise fields (~320KiB), with world-anchored sampling and bilinear coverage. Base RGB compositing remains the authority for old paint; texture contributes weighted color offsets without multiplying hill shading twice.
- `material-paint.mjs`: eight absolute coverage bytes/cell, ordered `[1,2,3,5,6,7,8,9]`. Forest is excluded. Snapshot-based painting blends old weights by 1−amount then adds selected material; erasing attenuates all channels. Quantized sums must not exceed round(alpha×255), allowing1byte import tolerance.
- Schema 7 adds `surfaceMaterials`: canonical Base64 of N×N×8 bytes, or empty string for all-zero coverage. A256² map costs 524288 raw bytes /699052 Base64 characters when nonempty. Never serialize derived texture images. Validate canonical encoding, size and coverage sums before history/world mutation.
- `editor.mjs` imports versions 1–7. Versions 1–6 migrate to zero material coverage; RGB/alpha remains exact. Frozen original six colors preserve v1/v2 migration. Old versions still reject new material IDs. Older app releases cannot read schema 7.
- `app.mjs` includes coverage in save/load/autosave/history/stroke snapshots, clears it on generation/image import, and supplies it to new path commits. Saved paths are not replayed on load. Legacy fully painted colors remain unchanged until repainted; natural unpainted ground uses procedural materials.
- `groundMap` is the shared derived raster for2D, combined3D and MapPNG. The original N² `off` raster remains legacy/base compositing. Active strokes use N²; release/cancel promotes to(4N)² in Terrain, capped 1024². Diagnostic views useN². Heightmap exports remain authoritative bed-only.
- Texture/raster rebuilding stays on queued frames, not pointer events. Orbit reuses cached raster; Canvas fallback maps ground texture in addition to woodland. Raw river habitat cache remains independent of layer visibility.

### Verification and limitations

Full Node suite: 155 passed, 0 failed. Added coverage for canonical compact storage, distinct deterministic textures, terrain/water response, legacy-color preservation, bilinear/resolution consistency, material blend/erase caps, undo/redo, malformed import atomicity, new path coverage, grouped UI and all eight materials in 3D DOM interaction. DOM tests stub canvas and do not establish GPU performance or pixel quality.

Pure renderer warm measurements at 256² terrain→1024² raster were approximately 350–360 ms, excluding canvas/upload. A release rebuild can pause briefly; no guaranteed FPS. Keep render budgets bounded and profile actual hover/edit/orbit before raising editable-grid limits. No new topology, asset integration, settlements UI, simulation or storytelling is included. Tutorial and KB retain the 5–10% beginner Strength guidance.

Browser acceptance (local): light 2D and dark Canvas 3D showed distinct Clay/Scree paint; Shift erase, D→95% opacity, Undo and 3D painting/orbit exercised. Actual schema 7 project download 449795 bytes at 128², 131072 decoded coverage bytes. Actual MapPNG 4096² exported;128²Heightmap matched every saved bed pixel. No application console errors observed; extension metadata errors were unrelated. WebGL unavailable in this browser, so GPU visual/performance acceptance remains unverified.

Detailed 256² local map: paint release produced the full-resolution ground texture and stayed interactive; this was a functional observation, not an FPS benchmark.

Release evidence: application commit `f0ab812c57e7e1e3a3526c19dcd7c500151cc8a1`; GitHub Pages run 44390191940 completed successfully. Production browser showed v2.7, eight grouped ground materials, separate Forest density and preserved legacy landmarks; no application console errors. Screenshots were session artifacts and are not in the repository. Subsequent documentation-only commits do not change the runtime release.

## 26. v2.7.1 — Flatten target height and gentler Raise/Lower

User correction: D/E must adjust Flatten target height, not sculpt Strength. D decreases / E increases target by 1 block; Shift+D/E by 10, clamped 1–255. Paint/Path retain 5% opacity increments. Other tools ignore D/E. Input/select/contenteditable focus, dialogs and Ctrl/Meta/Alt combinations remain protected. Changing the setting alone neither edits terrain nor creates history. Inline Target height guidance, canvas hint and Shortcuts explain the mapping.

Raise/Lower now share an 8% starting Strength; Smooth/Flatten share their existing 35%. The two groups retain independently chosen strengths during this session; full 1–100% remains. No rate model, terrain limits, schema or existing map geometry changed. Holding a brush still continues sculpting; inspect in 3D and start with short strokes at 5–10%.

Future direction: develop consistent, distinctive tool icons and an MX Creative Console profile after interaction bindings settle. No hardware profile is shipped or configured by this change.

Verification for §26:157/157 full-suite tests pass, including target bounds/steps, focus/dialog/modifier guards, unchanged project state and separate strength-group memory. Local browser showed Raise 8%, Flatten 35%, target 120→119→129 in 2D and 129→128 in 3D; Lower returned to 8%. Syntax and diff checks pass.

## 27. v2.8 — terrain-shaped settlement brushes

Current request explicitly supersedes the old ban on settlement creation. Preserve nine toolbar tools and the removed right placement sidebar. Paint has Ground / Settlements modes. Settlements offers Hamlet, Village, Town, Abbey and Castle, brush Size/W/S, optional name, live status and Place/Cancel. Ground-material/Forest behavior remains separate. D/E is inactive for settlement placement; Flatten Target height and Ground Paint/Path Opacity shortcuts remain. Raise/Lower still start 8%.

### Planner and exact layout

`settlement-planner.mjs` exports `planSettlement({kind,mask,n,heights,sea,riverWater,settlements,occupancy?,seed,id,name})`. It preprocesses bounded safety/clearance/water-distance fields, chooses a connected dry buildable region and traces bank/contour-cost lanes, then places individually checked footprints. Water/cliffs/outside-mask/occupied cells stay clear. Partly suitable masks fit smaller layouts. Hamlet has a short approach; Town a square/branches; Abbey requires its hall; Castle requires a high defensible keep with safe ridge wall/court where possible. Courts/walls may be omitted if they cannot fit. No source arrays are mutated, no terrain flattened. This is procedural geometry, not imported Holler assets or civilization simulation.

Saved absolute geometry is authoritative: `layout:{version:1,buildings:[{corners:XY[4],ridge:XY[2],tone,rise}],lanes:XY[][],walls:XY[][],courts:XY[][]}` alongside existing id/kind/x/y/scale/rotation/seed/name. `settlementLayout` returns stored layout exactly, otherwise preserves the previous seeded 3-kind output. Sculpting updates the rendered ground beneath it but never replans horizontal geometry. New clearings follow features rather than a circular plot; forest density remains untouched. Names are sanitized to bounded plain text, including pasted controls.

### Persistence and budgets

Schema 8 imports 1–7 and preserves legacy records. Prior schema versions cannot introduce layout records or the new Abbey/Castle kinds. `canonicalSettlement` deep-copies permitted fields; invalid shapes, controls, IDs, non-finite coordinates and oversized geometry reject before history/world mutation. Max 64 records. Each layout caps 120 buildings,12 lanes/8walls/8courts,128points per line/32 per court; building extent≤20 per axis and bboxarea≤256, rise≤12. `settlementWork` caps each explicit record at 250000 and the project at 8000000. Commit enforces the same shared cap as import. Use cached `settlementCache.mask` as planner occupancy keyed by immutable settlement records/N.

### Preview lifecycle

Paint samples union brush discs into one transient N² search mask; frame scheduling coalesces replanning. Mask boundary plus actual proposal is drawn separately in 2D/3D. No preview pixels/records enter exports, autosave or history. End stroke keeps it; Place/Enter commits the reviewed non-dirty record with one snapshot. Cancel/Escape, tool/mode changes, valid imports and world creation discard it. Pan/orbit and 2D/3D switches preserve it. Sea/scene changes invalidate and rebuild before commitment. Names handle Enter/Escape locally, preserving ordinary text input. Locks/hiding/diagnostics prevent commit; dirty/unreviewed proposals cannot commit. Cancelling queues redraw so no ghost remains.

### Render and erase

Committed roofs/lanes/courts/walls share the existing 2D/3D/MapPNG composition. Heightmap stays actual bed-only. `settlementTouches` tests actual feature intersections for new records; legacy records retain circle hit behavior. Shift+Paint in settlement mode erases saved places, protected by the Settlements layer. Ground mode retains its target selector. No standalone Erase/Details/Drawing/settlement toolbar tool is added.

### Evidence and limits

Pure planner fixtures compare riverside and hillside Village lanes, all five forms, high Castle placement, partial dry masks, no-authority mutation, principal halls, canonical copying and adversarial work limits. DOM tests cover transient previews, exact commit/oneUndo/Redo, later sculpt preservation,3D placement, cancel/lock, sea invalidation, name-key handling and malformed imports. Browser fixture `docs/examples/river-and-hillside.world.json` has Bendhaven 10 buildings beside the river and Ridgewell 8 on the slope, both from 42-block brushes; actual project is schema 8 and terrain matches post-import Float32 bed exactly. Actual 4096² MapPNG export verified. Pure 256² planning medians 5–11 ms in this environment, with cold max ~41 ms; not a guaranteed FPS. Natural artwork scale is intentionally small; this release is not hand-painted sprite import, inhabitants, water-speed simulation, new clouds or erosion.

Final v2.8 verification:175/175 Node tests passed, including the final name-control reload test and cached-occupancy path. Read-only whole-change review found no remaining release blocker after corrections. Actual 128² Heightmap matched every saved Float32 bed pixel; actual 4096² MapPNG and schema 8 project with 10/8-building Village layouts were inspected. Browser 2D/Canvas 3D and both themes were checked; realGPU performance is not established.

Release v2.8: runtime commit `c4d3428c69f024b9accf57d80c74a021d9e1cd23`, Pages run 44451516984 succeeded. Production browser confirmed v2.8, all five settlement choices inside left Paint mode and preserved old terrain/landmarks; no application console errors. Later documentation-only commits do not change the runtime release. Session screenshot a local file (not in the repository) shows the two-Village acceptance fixture, not generated concept art.

## 28. v2.8.1 — settlement selector art correction

User rejected v2.8 selector buttons: tiny procedural roof previews did not resemble the supplied illustrated swatches, and the final Castle card stretched to a different size. Root cause was `renderPlaceCards()` repurposing tiny map geometry with fixed transforms and CSS giving Castle a full-width canvas.

Replace that thumbnail generator with five original painted atlas illustrations in `assets/settlements/*.webp`. Their HTML images have explicit square dimensions, lazy loading, async decoding and decorative empty alt text; the button itself retains the accessible kind label and aria-pressed selection semantics. All five cards share the same dimensions; Castle centers in the final row at one-column width. Labels are Georgia, and the active card has a gold outline/check while keyboard focus remains distinct.

These images illustrate place archetypes in the selector, not exact on-map sprite stamps. Terrain-aware geometry, layouts, project schema 8, placement/Undo and nine tools keep their v2.8 contract. Removed five startup planner/thumbnail-render calls. Art provenance is in `assets/settlements/README.md`. WebP encoding preserves original square composition; about 3.4MiB total, loaded lazily.

Full suite 175/175 passes. Browser checks confirmed all five images loaded, correct selected-kind handling, both themes, and identical 63×93pixel buttons at 180px sidebar width (image area square, name below). Wider sidebars scale cards consistently. Visual acceptance must inspect actual screenshots; passing geometry tests alone did not catch this art-direction failure.

## 29. v2.9 — remove settlements; behavior before decoration

**Current user decision supersedes all settlement instructions in §§20–22 and §§27–28. Do not restore settlement creation, a stamp editor or AI-art selection cards.** The user rejected both the settlement appearance and the direction/crowding it introduced.

Actionable next goal: **Make water spread into newly connected low ground when the user cuts a channel, with an immediate visual response that keeps sculpting smooth.** This is a product direction; the removal release does not add a fluid or erosion simulation.

Removal covers settlement modules/planner, generated artwork, Paint mode switch/type buttons/name/Place/Cancel/preview, geometry and canopy-clearance composition, labels, roofs, dedicated layer and erasing target, save/autosave/history fields, practice map and active tutorial/KB links. The legacy town landmark drawing/atlas entry is also removed. Nine toolbar tools, earthen materials, Forest density, paths/rivers, Living World, D/E Flatten target height and 8% Raise/Lower defaults remain.

Schema 9 writes no `settlements` or `layers.settlements` field. Imports 1–8 retain supported terrain/paint/colors/alpha/material coverage/forest/routes/legacy drawings/tree/mountain marks/layer controls, while ignoring retired settlement records/layers and omitting legacy town markers. Downloaded source project files are not rewritten; new saves contain the cleaned project. Settlement-specific tests retired with their modules; regression tests verify removal, clean imports and preservation of the remaining map data.

Archived release history is retained below/above for engineering context, not as active feature specifications. Current source, §0 and this section are authoritative.

Verification for v2.9: full Node suite **151 passed, 0 failed**. Local browser loaded the former two-village schema 8 map with terrain and river intact, no settlement controls/layer, a ground-only Paint palette with Forest density and all nine tools. 2D and 3D remain available. Responsive water is a future goal, not a delivered simulation.

Production v2.9: runtime commit `ed7776dd7374f8062468a75b0db244eaf4ba3864`, Pages run 44583324840 succeeded. Browser confirmed footer v2.9, simplified Paint controls, no settlement menus or layer, and the existing terrain project intact. No application-origin console errors; browser-extension metadata warnings excluded. Local light/dark and 2D/Canvas 3D inspected; no claim of real-GPU performance or new hydrology. Screenshots were session artifacts and are not in the repository.

## 30. v2.9.1 — restore Grain

The user missed Grain. Restore its existing deterministic `brushWeight` behavior as the fourth footprint; no new tool, slider, texture system or schema change. Four buttons use two columns, including narrow toolboxes. Grain modulates coverage with stable cell noise and soft edges; it works with selected materials, Forest density and sculpting without changing tool/material. Material texture is independent. Section 25 statements retiring Grain are superseded. Keep water behavior as the next major goal and settlements removed.

Verification: full suite 151/151 passes, including all four footprints painting Sand in 3D without changing relief/landmarks, no tool switching, and Grain status text. Local light/dark and 2D/Canvas 3D menus inspected. No schema change; writes 9.

## 31. v2.9.2 — sharp textures throughout editing

Root cause of the whole-map blur: texture() chose N² while pointer-down and(4N)² after release; woodland switched2N/4N. That shortcut is superseded. Both derived rasters now keep 4N in Terrain throughout strokes; diagnostics retainN and project schema stays 9.

`raster-cache.mjs` retains the previous RGBA buffer and cell-input copies. The renderers compute current terrain context/woodland fields, compare actual dependencies, and rerender the rectangle containing changed cells plus two cells of interpolation/shadow padding. Earthen dependencies include bed, base RGBA, visible river field, material coverage and derived wetness/slope/shelter/light; view/water/sea and size/resolution invalidate appropriately. Woodland clears the dirty area before repainting the current forest extent so removal cannot leave ghosts. Empty forest clears RGBA. Camera motion reuses textures; normal scheduled-frame coalescing remains. Cache state is derived only and excluded from save/history/export data. Full exports use the same sharp pixels.

Verification: full Node suite 155/155 passes. Tests compare cached material/woodland pixels against fresh renders after local edits, water/diagnostic changes and forest clearing, verify bounded/empty cache damage and resize invalidation, and hold a Paint gesture while asserting both displayed raster canvases remain 4N before/after release. One 256² flat scene benchmark: local 48 ms vs full 313 ms with byte-identical pixels. This is a single CPU measurement, not an FPS guarantee; large edits/global settings can still rebuild large areas.

Local browser acceptance: sculpted the existing 128² river/hillside map, restored it with Undo and switched to Canvas 3D. No application-origin errors were observed; extension metadata errors are unrelated. The automated held-gesture test verifies raster sizes; browser visual checks do not establish a GPU frame rate.

Release attempt: runtime commit `ae40db854d3e37e704e37770e3864a493e0940f6`; Pages run 44587451759 built successfully but GitHub returned HTTP 500 creating the deployment. A failed-job retry remained queued with no jobs. This is hosting evidence, not a test failure; verify a subsequent successful deployment and live v2.9.2 before claiming release.


## 32. Draft experiment — sea-connected water

PR #4 adds the visual response described in §29. The ocean reaches below-sea-level cells through four-neighbor routes from the map perimeter. Enclosed basins start dry, and a new cut can flood while the user is sculpting. The compact ocean raster and derived surface are shared by 2D and WebGL/Canvas 3D. Ground and woodland retain their existing terrain resolution. Authored river levels, bed heights, project schema 9 and the nine-tool editor are preserved.

Project open, Undo/Redo, reduced motion and Map PNG export use settled water. Heightmap view and its PNG show bed elevation. Hidden tabs pause the advance. Living World or Water motion off settles the coastline. This draft approximates ocean coverage visually and keeps all transient data out of project saves. See [experiment notes](docs/reactive-water-experiment.md). Verify frame pacing on representative hardware before marking the PR ready.

## 33. Walk mode, 512 terrain and basin fill (d1d9526)

Walk is a transient WebGL camera state. Movement uses the existing heightfield, and Esc restores the previous workspace. It has no project field, editing, or export effect. Under River, basin fill stores a bounded, validated `waterDrops` record and drain removes the fills covering the clicked cell. Both use the existing undo path and schema 9.

## 34. v2.9.3 — cumulus clouds and handoff rewrite (9b43bdb)

Clouds were rebuilt as cached cumulus sprites with ground-mapped shadows (see handoff §4.8). The previous renderer drew three overlapping 16%-opacity ellipses per cloud, which left visible seams; its polygon shadows were clamped at the border, and clouds popped when they wrapped. Art direction went through five rounds: too smooth (one blob), cotton balls (crisp puff edges with individual highlights), towers with a dip ("cat ears"), then merged heads with stronger shadows, then lower and larger in 3D. The handoff was rewritten as a current-state document and this file was split out. The repository was renamed to `landwright`; the old Pages path returns 404.

## 35. v2.9.4 — organic water shimmer

The old shimmer drew a 2-cell horizontal line at every cell of a regular n/32 lattice where both neighbors were wet, pulsing with one shared frequency. It read as graph paper. A 384-stroke cap also took the first rows, so marks bunched at the top of large maps.

Replacement (see handoff §4.8): jittered lattice thinned by patch noise; tapered curved crests with per-crest angle, length, period and drift; sparse brief glints; caps applied after a per-mark rank so coverage is even. First pass bowed crests upward and read as seagulls; the bend was reduced and turned to bow forward with the swell. Glints were made flatter and briefer after reading as dots in 3D. Measured JS draw cost about 0.1 ms per frame at 256² and 512² (Node, stub context); scene build 2–6 ms. Two tests cover grid-free placement, even quadrant coverage, varied orientation and length, no marks on dry land, full fade at cycle ends, and the per-frame projection budget.

## 36. v2.10 — height baseline

The user found Raise/Lower too hard to dial in and too easy to make extreme: terrain that looked good in 2D looked like "an EKG of a hummingbird" in 3D and worse in Walk. Measurements on the default seed-42 island before the change: the tallest peak stood 65% of the map's width at 128, 33% at 256 and 17% at 512, and 90% / 64% / 13% of land cells were steeper than 45° in 3D. Causes: 3D drew 0.65 blocks per height unit at every map size while generated heights do not scale with size; and Raise/Lower added `strength × 3` per dab with no per-stroke cap or slope limit, so holding still stacked height and small brushes built needles.

Changes, approved by the user after a side-by-side of today's 3D against half the vertical scale: size-independent 3D proportions (`verticalScale`); a per-world height range (default 20–190, inside 0–255) saved with the project; Raise/Lower as a height budget per stroke (default 3, 0.5–20 blocks) with easing near the limits; a natural slope limit (~50° in 3D) applied only to cells a stroke changed; new worlds fitted into the range. The beginner lesson moved from "5–10% Strength" to "1–3 blocks per stroke". Cloud altitude was raised to 235 so clouds stay above the ceiling. 193 tests pass, including a new `height-baseline.test.mjs`. While checking Walk, an existing problem was found: Walk starts on the central summit facing a steep face (recorded in handoff §11).

## 37. v2.10.1 — Walk start and flying

Walk used to start at the dry cell nearest the map center, which on generated islands is the summit, facing the center, so the first frame was the face of the peak: a dark wall. It now starts over lowland (lowest quarter of dry, gentle ground, nearest the land's centroid) facing inland. A first attempt at eye height still filled the view with the rising slope, so Walk now arrives hovering 14 blocks up. The user asked for Space to fly and Shift to descend: holding neither hovers, descending to eye height lands and resumes ground-following. Two tests cover the start position and flying, and the original ground-following test now lands first.

## 38. v2.11 — the river wand and freehand paths

The user wanted the *act* of drawing a river: "a micro anti-matter wand… the river carving, delta-swilling, swamp-ass brushing hydration station". The previous River was a pen tool (click points, a draft bar with a point count, Finish). Decisions: carving only while drawing; remove click points and Finish for both River and Path ("we can be trusted to draw roads on our own").

Built on the existing poured-water simulation (flow by surface-height difference every 90 ms). First playable version: a stroke carved 0.75 blocks and released water at the cursor. In the browser this was underwhelming: the groove was invisible through hill shading, and the water ran to the sea and vanished, leaving only a short streak and a few drops. Added: water along the whole held trail, a spring at the stroke's start so rivers keep flowing, Shift to dry, carve default 1.5, and a sea drain (poured water previously piled invisibly on the seabed). A test caught end-of-stroke sediment building islands above sea level; it now caps at 0.2 below sea level.

Performance: a spring keeps the simulation moving, and every tick re-rendered terrain (p95 frame 83 ms, ~2.2 s of long tasks per 2 s). A first threshold on depth change did not help, because the spring cell itself changes every tick. Redraw now happens only when more than 24 cells change visibly, otherwise every 1.5 s: an idle map with a spring holds 60 fps.

Tests: twelve route-drafting interaction tests were removed; added a legacy-route fixture (older maps still load and Reflow), river wand and Path brush interaction tests, and `river-wand.test.mjs` (bounded carving, Water 0%, erosion deepens beyond the brush cut, deltas below sea level, floor, sea drain). 192 pass. Known: settled rivers can look thin and dashed; old drafting code remains unreachable pending cleanup.

Before merging, the user asked for D/E to adjust strength for sculpting and channel depth for River, and found the meander slider ineffective ("try again"). D/E now steps the current tool's main setting (Flatten keeps the target height, an earlier explicit user decision). Meander was rebuilt as a wand setting with a visible swing; the old route meander was capped at half the river width. Checking meander with a map of carved cells showed the bends were right, but with Water on most of the water ignored the drawn channel: the stroke crossed slopes and water spilled over the lower bank. Grading the channel downhill along the stroke fixed that; a test then caught grading digging a pit when the brush was held still, so it now applies only when the stroke moves on. 195 tests pass.

## 39. v2.11.1 — Strength restored

The user found v2.10's "Height per stroke" confusing and the Raise tool overcorrected, and asked for Strength back with D/E. Measured on the live site with a size-24 brush: Height per stroke 3 added exactly 3 blocks per pass in fixed steps; the restored Strength at 8% adds about 1.7 blocks per pass, building smoothly as before. Raise/Lower use the pre-v2.10 formula again (`strength/100 × 3` per dab) through `strengthStroke`, keeping the height range easing; the 50° slope limit became a needle guard at about 68° that ordinary strokes never reach. D/E steps Strength by 1% up to 10% and 5% above (Shift ×4). The beginner lesson returns to "start at 5–10% Strength". The size-independent 3D scale and the height range from v2.10 stay. 196 tests pass.

## 40. v2.11.2 — tame rivers (PR #14)

Merged directly by the user: springs became short-lived with a saved remaining supply, the stroke water default dropped to 15%, trail water was reduced, and **Drain floodwater** clears all flowing and poured water in one undoable step.

## 41. v2.12 — one River setting, creeks, and the droplet

The user's spec: keep one River slider, *Carve depth*; use the brush size for width; let the hand draw the bends (remove Meander); give normal strokes a small, predictable amount of water and move the amount control to the droplet; Shift + River dries a stretch. They borrowed WorldBox's approach: lay out a shallow channel, inspect it, then add water and watch. Acceptance test: on a short mountain creek with a low bank, one pass should make a readable creek, and flooding the meadow should take a deliberate pour.

Measured in the browser after removing the sliders: one pass left about 50 wet cells, mostly pools in pits, and no visible course; the spring's whole supply is 0.28 units. Stronger running water would not help, because water on a slope leaves. So each stroke now also leaves a **creek**, a river route record (the same static local water older maps use, with Living World flow streaks) sitting 0.35 above the carved bed. The first version was broken into segments because the non-rising level rule let one deep scour cap the water downstream; trimming bumps in the channel center under the arriving water made it continuous. A test stroke that crossed a 25-block spur stayed dry over the spur, which is correct (water does not run uphill); a stroke traced down a valley produced a continuous creek with every point wet. New tests: the creek scenario (readable creek, meadow behind a low lip stays dry after the spring is spent, a deliberate pour floods it), creek continuity past a scour and a bump, Shift + River removing a creek. Meander code and its test were removed. 199 tests pass.

## 42. v2.12.1 — more creeks, no knife-edge walls

The user shared their Evergreen Island: 97% land with sea raised to 72, a snow range in the north, a lake, a forested river basin with hand-drawn meanders, a braided delta in the south-west and badlands with mesas in the south-east, and exactly 64 creeks, the project limit. The raster-work budget was about 1% used, and riverField for 512 such creeks takes about 90 ms (on route changes only), so the limit became 512 routes and 65,536 points, centralised as `MAX_ROUTES` / `MAX_ROUTE_POINTS`.

The map also had about 1,050 neighbor pairs jumping more than 15 blocks, many near the south edge, including a 92-block wall one cell thick at y=250. The coast there was a plain at exactly 54 = sea − 18 (Shift + Land's target) with isolated cells and lines still standing. Experiments ruled out Shift + Land alone (it cuts cleanly) and the river wand's sediment (no piles over 0.2). The cause is Land's full-depth, near-hard-edged cut: a gap between parallel passes leaves a wall one or two cells thick. Fix: `removeSpikes` after every Land dab, and a **Smooth spikes** World Settings action to repair existing maps (walls, spikes and the mirror-image pits, one or two cells thick; wider features and one-sided cliffs kept). On the user's map it changed 216 cells (0.33%); about 377 one-sided coastal cliffs remain by design. 204 tests pass.

## 43. v2.13.0 — compact toolbox

The user asked for less vertical space in the toolbox, with Strength, Opacity and the other dials in the same visual group as the tools, Pan removed, and shortcut keys easy to see. They use every tool, brush and material about equally, so the goal was to need no scrolling rather than to rank controls. Design: `docs/superpowers/specs/2026-11-24-compact-toolbox-design.md`; plan: `docs/superpowers/plans/2026-11-24-compact-toolbox.md`.

- **Measured before** (headless Chromium, 1440×900, 228px sidebar, 745px panel): Raise ~960px of content, Flatten ~1,100px, River ~1,200px, Paint ~1,600px. **After:** every tool fits in 745px, in both themes.
- Eight tools in a 4×2 grid with `<kbd>` key badges. The Terrain/Surface/Navigate sub-headings were dropped.
- **Dials** (`#brush-controls`) sit directly under the tools: Size (W/S) and the control D/E adjusts for the active tool. Strength, Target height and Carve depth moved here; all control IDs and behaviour are unchanged.
- Brush presets became 34px icon buttons with the selected name in the section title. Paint materials became swatches (name and family in the tooltip and accessible name) on an auto-fill grid that can grow when new materials arrive.
- **Pan removed.** Touch had no other way to pan, so a two-finger drag now pans the 2D map or the 3D camera. A stroke the first finger had started is rolled back without leaving an undo/redo entry. There is no pinch zoom. This is tested in jsdom only; real touch devices are unverified.
- Rejected: a Photoshop-style options bar (separates the dials from the tools, runs out of width) and tabs or accordions (add clicks for controls used constantly).
- Fixed: the River droplet (Pour water) button had been blank since v2.12 (commit 82f85b0), when its text label became an icon-only SVG with no size; `.tool-icon` sizes only apply inside the tool grid. It is now a 34px button with a 20px icon and a selected state while pouring.
- Styled River's *Fill / drain basin* and *Drain floodwater* as bordered buttons (they inherited the borderless global button reset and read as plain text); basin mode shows the shared selected state.
- *Smooth spikes* (World Settings) had the same plain-text look; it now shares the *Reflow rivers* button style.

## 44. v2.14 — the Worlds library

The user asked for a save/load screen that holds many documents, can duplicate and delete them, downloads artwork, and is the same place where new worlds are made. They also wanted the header's Download and Export map buttons gone; the release history had only recorded renaming *Save project* to *Download* (§14), so that decision was taken here. Choices agreed with the user against a clickable mockup: the app reopens the last world (the library is one click away, not a landing screen); the library is full-screen; artwork downloads work for closed worlds; the backup file stays, below the artwork; delete goes to *Recently deleted* for 30 days plus an Undo toast; Worlds is the primary header button; sort only, no search yet; a quiet storage line; Ctrl/Cmd+S just saves.

Storage moved from one `localStorage` slot (which painted 512 worlds could overflow) to IndexedDB, with metadata and project text in separate stores so the library opens without reading heightfields. A single save from v2.13.0 or earlier becomes the first world on the first visit; the old key is removed only after IndexedDB confirms the write. When IndexedDB is unavailable, a memory library keeps the session working and the old key still holds the open world.

New world and Import used to replace the open world in one undoable step. Now each adds a separate world, so undo history is per world and cleared on switching. Artwork for a closed world loads it behind the full-screen library, composes the image and loads the open world back with its history, camera and pending save; nothing is saved during the swap.

Found while testing: an autosave redraw of the library threw away a rename in progress, so the card being renamed is now kept across redraws and a library rename saves immediately; a metadata-only save erased the stored size. Two old tests had passed by accident on history left over from earlier tests (one relied on a dispatched `pointerdown` that jsdom does not route to `onpointerdown`) and were made self-contained.

Verified: 220 tests, including storage tests against an in-process IndexedDB stand-in and app tests for migration, switching, rename, duplicate, delete/restore/purge, import, artwork and reopening. In headless Chromium: a single-slot save migrated and the old key cleared; a 2048² map PNG (3.2 MB) downloaded from a closed world while another stayed open; a reload reopened the last world with its edit; both themes and a 390px width had no horizontal overflow and no console errors. Real-GPU and touch checks remain outstanding.


## v2.16 — Ridge Country procedural start

New World adds a seventh terrain start: **Ridge Country**. A seed-driven domain warp bends multi-scale ridged noise into long folded ranges with smaller broken ridges, while a broad land mask keeps the coast usable. The preset joins the existing preview and relief controls; it adds no new tools, project fields, assets or runtime dependencies. Existing starts are unchanged. Generation is tested for repeatability, distinct output, and land/sea coverage.

## v2.15 — Parchment cartography

Parchment renders the existing editable terrain as a paper map in 2D and 3D. Raise, Lower, and Land redraw elevation ink as the terrain changes. The paper relief sharpens folds visually. All eleven materials use distinct pen textures, and existing biome brushes mix those textures with canopy coverage. The Ink brushes write existing material and Forest channels. Parchment Map PNGs use the same raster as the workspace.

## Right panel, 3D preview, and removal of Walk and Living World — November 30 – December 1, 2026

**Right panel.** The user asked for the right panel to collapse like the toolbox and for a toggle for a 3D preview there. The panel now collapses to a 64px rail. A live Canvas 2D render of the terrain (`preview3d.mjs`) sits under the world info, and while 3D Terrain is open it becomes a top-down map with a marker for the camera. The handoff's "do not restore the old preview thumbnail" note was reworded: this preview was requested and is live, not the old static thumbnail.

**Removed at the user's request (December 1).** "Remove the walk feature completely. Also the entire living world system."

- Walk: `walk.mjs`, the nav button, the walk controls, keyboard and pointer-lock handling, and the WebGL shader's eye-level camera branch (`u_walk`, `u_walkPitch`).
- Living World: `living.mjs`, the overlay canvas, the World Settings switch and Atmosphere options, the `landwright-living` preference, and woodland `accents` (used only by Canopy breeze). The animated ocean front was a Living World option (*Water motion*), so the ocean now always settles at once when a cut connects a basin. `reactive-water.mjs` still exports `advance()` and its unit tests still cover it, but the app no longer calls it.
- Tests: deleted `walk.test.mjs`, `living.test.mjs` and `living-interactions.test.mjs`. The basin-cut interaction test now checks that the basin fills in the same frame and drains on undo. An interface test checks that no Walk or Living World controls remain. Suite: 234 passed, 0 failed.
- Docs: the tutorial lost its Walk paragraph and the "Let the landscape breathe" section (later sections renumbered). `docs/kb/living-world.md` was deleted and unlinked. References were removed from the README, the forests, projects and routes KB pages, and the handoff. The older plans and specs under `docs/` still mention both features as history.
- Stale browser data: an existing `landwright-living` key in localStorage is now ignored.

## Reactive water, Stage 1 — December 1, 2026

The user asked for world edits to feel "reactive and alive, almost to an extreme", and would rather turn carving down than have a gap water won't cross. Research and the staged plan are in [docs/research/2026-12-01-reactive-water-and-carving.md](research/2026-12-01-reactive-water-and-carving.md). This entry covers what shipped first.

- **Sea front restored** (with no Living World switch now): it spreads in Terrain view and settles at once under reduced motion.
- **Spill margin and corner connections.** The sea reaches cells below sea + 0.25, through edges or corners. Measured on a 64² fixture before the change: a channel 0.05 above sea level, and a 45° one-cell channel 12 below sea level, both held the sea back. Both now flood, and a sill 0.6 above sea level still holds.
- **Finished cuts.** Cells a stroke lowered into that band are finished 0.15 below sea level on release.
- **Poured water** flows to 8 neighbors and steps every 30 ms instead of 3 steps every 90 ms. One step costs about 2.0 ms at 256² and 9 ms at 512² (Node, 20% wet), up from 1.3 and 5.4 with 4 neighbors, so each tick is capped at 7 ms of work.
- **Water keeps carving after release** (the user's choice from decision 3) for up to 4 s, within the same undo step. The creek appears at release and is refitted to the final bed. The first version delayed the creek until carving ended, which read as the water vanishing and a lake popping in, so that was changed.
- **Cost.** In headless Chromium with SwiftShader, a 40-point River stroke followed by 4.5 s of watching produced 3.8–5.1 s of long tasks, against 3.2–3.3 s before this change. Most of the difference is the added 4 s of carving. Redraws are throttled to 90 ms while drawing and 200 ms after release; the ground-texture rebuild is the expensive step. Not measured on a real GPU machine.

## Reactive water, Stage 2: one water field with momentum — December 1, 2026

The user chose decision 2(a): water refills visibly on reopen.

- **`water-field.mjs` replaces `reactive-water.mjs` (the binary sea flood and its timed front) and `createPouredWater`** (diffusion without momentum). It uses virtual pipes with 8 pipes per cell and carried flow, and the sea is a boundary condition at the map edge. The old modules and their tests were deleted. New field tests cover breach timing, deep channels against shallow sills, conservation, dam-break settling, the wave overshoot, rims, corners, re-levelling, the layer writer and hidden inland water.
- **Bug found while building it:** the diagonal pipes were paired with the wrong opposite (`(1,1)` with `(−1,1)`), so 4,000 units of water became 567. Caught by a conservation experiment before any app code used it.
- **Performance:** a whole-map step cost 4.6 ms at 256², so the field now steps only the moving region and sleeps when calm. A local pour costs 0.04 ms per step. In headless Chromium, the River stroke scenario from Stage 1 (stroke plus 4.5 s) produced 1.4 s of long tasks, against 3.8–5.1 s on Stage 1 and 3.2 s before it, because moving water no longer rebuilds the ground texture.
- **Erosion now follows discharge.** Momentum makes stroke water a fast film about 0.001 deep, which depth-based erosion ignored, so post-release carving became microscopic. `erodeStep` now takes the field's `flow` (`FLOW_GAIN` 24), calibrated on the same stroke against Stage 1 (402 vs 372 units carved while held, 3.3 vs 2.1 after release).
- **Saving sources, not water.** Same file fields, new meaning: `pouredWater` holds amounts released per cell (old files: depth, read the same way), `springs` are replayed with their full supply, and basins are maintained levels. On reopen the sea appears at once and pours release over 1.5 s. Closed-world map exports prime and settle the water first (up to 1.2 s).
- **Undo:** water is kept when the bed and sources are unchanged; otherwise it is re-derived, so undoing a cut undoes its flood.
- **Thin water is visible.** `WET` went from 0.02 to 0.005, with a √ alpha curve, after a pour onto a flat meadow spread into an invisible 0.01-deep sheet.
- **Fixed an existing bug: hold to keep pouring.** The droplet released one dose and stopped, because `renderLayers` re-selected the tool and ended the held stroke. This was confirmed on the Stage 1 build (1.6 units in 1.5 s; now 72). `selectTool` now ends strokes only when the tool changes.
- **Not changed:** creeks are still static route water (decision 4 is open).
- **Behavior change:** closing a channel no longer drains the basin behind it; the trapped water stays as a lake. Undo still restores the dry basin.

## Reactive water, Stage 3: erosion, slumping, and flowing creeks — December 1, 2026

The user asked for Stage 3 and for creeks to become flowing sources (decision 4).

- **Edit-window erosion (`erosion.mjs`).** Stream-power capacity (sin slope × discharge, tapering to speed-like in water deeper than 1 block), dissolution vs force pick-up, deposition kept under the water surface, slumping by material talus, and sediment carried by the field and tinting it brown. Erosion runs while any terrain, River or droplet edit is held and up to 4 s after, inside that edit's undo step. Outside that window, water never carves, so permanent creeks cannot reshape a map by themselves.
- **Erosion setting:** Off, Gentle, Lively (default), Wild, stored in `landwright-erosion`. Calibrated on the Stage 1/2 reference stroke: Lively removes 8.8 after release vs 3.3 in Stage 2, and Wild 45.8.
- **Creeks flow.** Every river route (wand creeks and pre-v2.11 rivers) feeds the field from its first point, forever; nothing is drawn along the route. River strokes no longer create springs. The "one pass never floods" rule is retired: a creek that ends in a closed hollow fills it into a lake.
- **Problems found and fixed while building it:**
  - *The stepped region leaked.* Cells just outside the region kept stale flow, so inflow was counted from them without outflow, and water and sediment were created. Fixing that half lost water at the border instead (a dam break lost 0.38 of 4,000). The fix is a one-cell receiving ring around the region.
  - *Speed for thin films.* Speed computed as discharge ÷ max(depth, 0.25) made fast films look still, so capacity is based on discharge.
  - *Pits under point sources.* A minimum-slope floor let water in a hollow keep digging, down to 50 blocks under a pour. Hollows now have zero capacity.
  - *The sea eroded its own shelf.* A River stroke turned the coastal shelf in its window brown and left a sand bar along the coast. Pick-up is now off below sea level.
  - *Water left the drawn line.* On sideways-falling slopes, only 15 of 46 creek points were wet. `containChannel` now keeps the line below its banks, and the River's grading cut limit rose from max(6, 4 × carve) to max(16, 8 × carve). On the test stroke, 13 units of water ended up on the path vs 1.7 off it (before: 0.4 vs 4.4). The remaining stop is a 22-block ridge that dams the water into a lake.
  - *Invisible creeks.* Creek water on steep ground was about 0.01 deep and nearly transparent. `CREEK_FLOW` went from 0.06 to 0.25, and water reaches full opacity at 0.1 deep instead of 0.2.
  - *A flaky test* (creek level vs bed off by 0.007, from bump trims) now uses the same 0.05 tolerance as the `creekRoute` unit test.
- **Cost (headless Chromium, 46-move stroke plus 4.5 s):** 3.1–4.2 s of long tasks at Lively/Wild, 0.24–0.6 s with Off, and 0.48–0.93 s on Stage 2. A CPU profile shows similar total work; the difference is larger ground repaints, which push more frames past 50 ms. Erosion itself is about 0.55 s. Mitigations: no erosion-triggered ground redraws while the pointer is down, redraws after release at most every 600 ms, and a wet/dry-only tree mask. An attempt to defer ground rebuilds inside the frame loop was reverted, because it gave no gain and broke synchronous-frame tests. Idle with creeks flowing: 0 long tasks. Not measured on real hardware.
- **Tests:** 238 pass. New tests cover the erosion module (steep vs gentle, level ordering, mass conservation, floor, no pits, no sea-floor pick-up, talus by material), sediment transport, a creek that keeps flowing without changing the bed outside a window, the Off setting being remembered and disabling post-release carving, and a held droplet pour that carves after release and undoes in one step. The River tests were moved from `erodeStep` (deleted) to the new module.

### After the user's first test of Stages 1–3 (December 1, 2026)

The user tested the branch preview: the right panel, sea breach, River, Erosion levels, refill on reopen and undo.
- **"The image becomes pixelated when clicked and moved"** (3D preview). Dragging rendered at half detail. It now always renders at full detail (about 18 ms per frame at 256²).
- **"Muddy at first, then settles … mud texture rising from the edge of the landform … after about 3 seconds the land calms down."** There were three causes. The sea's ripples lapping on beaches were eroded within the window; ground within 0.25 of sea level is now never picked up. The tint was too strong; it's now capped at 50% and half as sensitive. And all suspended sediment dropped in one frame when the window closed; a settling phase of up to 1.2 s now lets it drop gradually. Verified by re-running the stroke that showed the brown coastline (gone at Gentle and Wild). At Wild, foam at the river mouth still looks speckled for a moment.
- **"Keep the most consistent setting the default":** the default Erosion setting is now Gentle. A stored choice in a browser still wins.
- Tests: 240 pass, with new tests for beaches not being eroded and for gradual settling.

## Stage 4: relief in motion — December 1, 2026

The user wanted terrain to visibly rise out of the ocean. They asked for Stage 4 without choosing a speed, so the suggested defaults were used: a quick heave, all sculpting tools, and a wet sheen on risen ground.
- **`relief.mjs`:** terrain tools write a target, and the bed eases toward it (TAU 90 ms). Measured in the browser after a single Raise click: 60% at about 130 ms and 94% at about 280 ms. Brush algorithms are unchanged because they operate on the target. The ground lands at once before any new stroke, undo, save or world switch, on hidden tabs and under reduced motion.
- **The water reacts:** rising ground pushes the sea off and sinking ground lets it in, with the field woken over the moving region each frame. Erosion during easing is carried into the target.
- **Wet sheen:** ground that rises while under water shows dark and wet once the water drains, and dries over about 3 s.
- **Checked and not a bug:** after a Land stroke the new plateau stays darker than its surroundings. A depth probe showed no stranded water (dry within 1 s, 22 blocks above sea). It's the Land plateau's existing flat look; only the first ~3 s of darkening is the sheen.
- **Tests:** 245 pass. New tests cover the relief module (easing curve, exact arrival, flush, strokes building on the target, erosion hand-off), the wet sheen in the water layer, and an interaction test (still rising just after release, arrived a moment later, a new stroke lands the previous one, one undo per stroke). A read-only `liveBed()` test hook was added next to `waterDepth()`.
- **"Make it slower and more dramatic"** (same day). The exponential ease, whose fastest movement was at the start, was replaced by a damped spring (ζ 0.6, ω 5.6 rad/s): a gentle start, a surge about 9.5% past the target, and settling by about 1.6 s. Sinking ground dips and rebounds. Measured after a Raise click: 86% at 0.28 s and 107% at its peak around 0.5–0.8 s.
- **Bug found while measuring it:** `state()` landed the motion, so the autosave 600 ms after each edit cut the heave short (90%, then a jump to 100%, with no overshoot). `state()` now saves the target and leaves the motion running. Cost rose with the longer motion: a Land stroke takes about 1.5 s of long tasks and a Raise click about 0.9 s (0.7 s and 0.3 s for the quick version). Tests: 246 pass; the relief tests now check the gentle start, the bounded overshoot and the dip on sinking.

### Released as v2.17 (December 1, 2026)

While PR #23 was in review, PR #24 (Ridge Country) shipped as v2.16, so this release took **v2.17** (cache revision `2.17.0`). `main` was merged into the branch first. The conflicts were the module import versions, Ridge Country's preset description in `app.mjs` (restored by hand after conflict resolution), the generator in `terrain.mjs`, the README preset list, and the handoff's release rows.

## More room for the map — December 2, 2026 (cache `2.17.1`, PR #28)

The user asked to reclaim vertical space for the map without making the UI feel cramped, then to try merging the header and toolbar into one row.
- **One row of chrome:** the toolbar (`<nav>`) moved inside the header. From 1280 px up, header and toolbar share a single 52 px row (previously about 120 px across two rows). Labels compress progressively below 1600, 1440 and 1340 px; at ≤1279 px the nav wraps to a second row (92 px total), and to 124 px at ≤600 px. A `--chrome-h` variable keeps the tool popover, mobile panel and collapsed 3D preview aligned to the chrome.
- **Smaller hint bar and footer:** the "2D map · Ready to create" bar is 28 px and the footer 26 px. The map fit (`transform()`) reserves 96 px instead of 135 px.
- **Result:** at 1440×900 the map grew from 611 to 726 px tall (+19%).
- **Bug fixed in passing:** with the right panel collapsed, the 3D preview popover sat at a hard-coded 134 px from the top.
- **Tests:** 247 pass; three interaction tests had hard-coded the old fit geometry.

## Pages: rectangular worlds and printing — December 3, 2026 (v2.18, cache `2.18.0`)

The user asked why everything had to be square: other map tools let you pick a canvas like A4 and print it. They wanted to choose A4 at the start and print the result, and asked for less talk about it.
- **Worlds are any rectangle.** New world now asks for a **Page** (A4, A3, US Letter, Square; landscape or portrait) and a **Detail** level (Light, Standard, Fine, Extra fine: the number of cells on the long side). The sample-count wording (Quick sketch · Small · 128 × 128 …) is gone. A4 landscape at Fine is 256 × 181.
- **The whole engine works in width × height.** Water, erosion, relief, all brushes, River and routes, forests, ground and parchment rendering, the 3D mesh and picking, the overview, exports and the save format. Square worlds keep their exact previous behaviour and file format; other pages save as schema 11 with `width`, `height` and `paper`.
- **Print.** A Print button (and Ctrl/Cmd+P) prints the map alone, filling the page inside a None / Narrow (10 mm) / Wide (20 mm) margin, landscape or portrait to match. *Save as PDF* in the print window makes a PDF.
- **Header:** the Print button needed about 50 px, so the one-row header's compression breakpoints moved up 50 px; it stays one row from 1330 px.
- **Checked in a browser (headless Chromium):** an A4 landscape and a US Letter portrait world in 2D, 3D, Parchment, Heightmap and Biomes; a Raise stroke, a River stroke, reload, a 1024 × 1324 map export and a one-page A4 PDF with white margins. Round-trip 3D picking on a rectangle returns the projected cell exactly.
- **Tests:** 255 pass, including new rectangle tests (generation, brushes, sea from all edges, rivers, rasters, 3D picking, schema 11 round trip and rejection, and the New world → Print flow).
- **Not done:** the generators stretch their shapes to the page, so an Island on a portrait page is a taller island; land can touch the edge slightly more often than on a square (2.6–6% of edge cells vs 1.1% for seed 42).

New world also drops two starts: **Archipelago** and **Ridge Country**. New world now offers five starts: Island, Continent, Atoll, Open ocean and Flat grass. Worlds you already made from either start are unchanged, because a world saves its terrain, not its preset.

Pages are now **A4** (landscape or portrait) or **Square**; A3 and US Letter are gone, and Print always uses A4.

Three new starts sit with Island and Continent: **Mountain Kingdom** (a broad realm with a mountain wall down the east and plains falling west to the sea), **Northern Reach** (the shore of a continent that runs off the page, with fjords and offshore isles) and **Coast and Gulf** (land along the east, open sea to the west and a long gulf reaching inland). They use domain-warped ridged noise, and peaks ease toward the height ceiling instead of clipping flat. The shapes follow the patterns of hand-drawn fantasy maps without copying any one map.

Island, Continent and Atoll are gone from New world. Three new starts take their place, built on the archetypes of big open-world game maps without copying any of them: **Heartland** (a vast kingdom ringed by highlands, with a volcano, a desert, a jungle coast and a cliff-walled plateau), **Frost Province** (a fjord coast and tundra in the north, mountain walls on the other sides and one enormous lone peak) and **Shattered Tiers** (terraced plateaus split by cliffs and chasms around a great lake). Heartland is the default.

Every land start now also paints **biome regions** when the world is created: forest, desert, snowfields, volcanic ground, jungle, tundra, swamp and steppe. They are ordinary material paint and forest, so any of it can be repainted or erased, and the New world previews show them tinted.

## The Westlands — December 3, 2026 (cache `2.18.1`)

New world adds **The Westlands**, a ninth start built on the layout of a famous fantasy map without tracing it or using its names: sea and a northern gulf to the west, a long range down the middle, a cross range to the south, a river valley running south to a bay, a dark forest beyond the river, a lone mountain in the north-east and a ring of mountains around an ashen plain with one fiery peak in the south-east. The river valley is left dry for the River tool. The game-inspired starts' descriptions now wink at their sources.

The game-inspired starts now carry store-brand names that wink at their sources: **Breath of the Mild** (was Heartland), **Sky Brim** (Frost Province), **Olden Ring** (Shattered Tiers), **Medium Earth** (The Westlands) and **North-ish Kingdoms** (Northern Reach). A tenth start, **Wester-O's**, is a long continent for a portrait page: a wall of ice across the north, a swampy neck, an east-coast bay, a western bay with isles and desert beyond the southern range. Northern Reach's old Witcher wink moves into its description. Internal shape ids are unchanged.

## First visit starts at New world — December 4, 2026 (cache `2.18.2`)

At the user's request, a first visit no longer opens a generated island saved as "Untitled world". With a working browser database, no worlds and no old single-slot save, the editor opens Worlds with the New world menu already showing; nothing is stored until a world is created, and Cancel leaves the empty library. Moving an old single-slot save into the library and browsers without IndexedDB behave as before.

The homepage now always enters through New world: both its links go to `editor.html?new`, which opens the New world menu over the last world even when worlds exist, so Cancel returns to it. The editor drops `?new` from the address so a reload doesn't reopen the menu. Opening `editor.html` directly still reopens the last world.

- **Tests:** 259 pass, including new tests in `tests/library-reopen.test.mjs`: the first visit (New world shows, nothing is stored, Cancel keeps the empty library, Create stores and opens the world), the homepage entry with saved worlds (New world shows, the address is tidied, Cancel returns to the last world) and the homepage links.
- **Not checked in a real browser** in this session: starting a local web server was not permitted.
- **Live:** merged as `701b356` (PR #35) on December 4, 2026; Pages run 47412075967 succeeded, and the live homepage links to `editor.html?new` and the live editor loads `app.mjs?v=2.18.2`.

## Starter maps — December 3, 2026 (cache `2.18.3`)

The user asked for "more effort and detail into the starter maps… a highly realistic, well-planned and specific template". All eight land starts were rebuilt.

- **Plans, not formulas.** `starts.mjs` holds one plan per start: a coastline function plus named ranges (polyline paths with a Gaussian profile and a ridged crest), peaks (volcano with crater, horn, dome), mesas (superellipse tops, tilted, with a talus apron), basins (with dunes), valleys, lakes (with islands) and walls. Coordinates are page units, domain-warped by seeded noise so seeds differ but the map stays recognisable.
- **Erosion.** `flow.mjs` adds a priority-flood router (edge cells are queued low so land near the page edge drains off it instead of running along it) and Braun–Willett implicit stream-power erosion. Eroding on a ~128-cell grid, blurring the change twice and upsampling gave valleys several cells wide without D8 star artefacts; a fine pass was tried and dropped (dotted gullies). Rain is reduced in deserts and on mesa tops so they keep their shape.
- **Rivers and lakes.** `start-waters.mjs` picks mouths by drainage area, follows main stems upstream, adds tributaries above 1.4× the threshold, rejects "rivers" that hug the page edge, carves a graded bed that never rises downstream and saves pieces as creek routes. Hollows become `waterDrops` at spill − 0.08 with raised sills. Two bugs found on the way: basin fills compared a Float32 mark against a double level, so any level Float32 could not represent exactly filled nothing (fixed in `basinFor`, which also affected droplet lakes); and designed lakes near a low coast were dug below sea level, where cells count as ocean, leaving dry sand pans (water now stays ≥ SEA + 1.5 + depth, the floor ≥ SEA + 0.6, and the rim is built up to hold it). Enclosed below-sea basins are filled to sea level as inland seas. Volcano cones are kept dry.
- **Climate.** `startClimate()` replaces the zone painter: temperature from latitude, a cold side and height; moisture from distance to the sea, river flow and an upwind rain-shadow sample; plan zones override with noisy edges. `startBiomeCell` uses smooth two-scale noise instead of per-cell hashes (the old one made blocky snow).
- **Names and copy.** Mountain Kingdom became **Nearly Narnia** and Coast and Gulf became **Semi-Final Fantasy**. Every description now tells where the landmarks are; the dialog lists them as chips.
- Generation takes about 0.6 s at 256 × 181 offline and about 3.8 s end-to-end on Create in headless Chromium.
- **Live:** merged as `0d80f7b` (PR #37) on December 5, 2026; Pages run 47584975499 succeeded, and the live editor loads `app.mjs?v=2.18.3`. Before merging, headless Chromium at 1440×900 and 390×844 showed every start's landmark chips (hidden on phones) and no console errors.

## Guided tours — December 6, 2026 (cache `2.18.4`)

Five short tours, written in plain language and run over the live editor, so each control can be tried while it is pointed at. **Welcome** opens on its own on a first visit, right after the first world is created from the New world menu, and can be skipped; **Sculpt the land**, **Water and rivers**, **Paint and biomes** and **Views, print and export** live at the top of Help. Tours that need a hidden control open the tool-settings flyout or the world panel for that step and close it afterwards. Progress is remembered per browser.

The Help button had been hidden below 800 px since v2.1, which left phones with no way to reach Help. It now shows at every width; the header's icon buttons shrink at ≤500 px and the theme toggle hides below 380 px to make room.

Checked in headless Chromium at 1440×900, 900×800 and 390×844: every step except the centred welcome finds its control, every tour records progress and hands back Raise, and there were no console errors.

Help was reorganised at the same time. The old dialog was a wall of paragraphs; it is now **Tours and shortcuts**: the tour cards first, then four shortcut cards (Tools, Brush, Map, Edit and save) with key chips, then the tutorial and knowledge-base links. The prose about Worlds, Import, River and Path was dropped from Help because the tours and the knowledge base cover it.

- **Live:** merged as `9b53a9f` (PR #34) on December 6, 2026; Pages run 47586155580 succeeded, and the live editor loads `app.mjs?v=2.18.4`. Checked against the live site in headless Chromium at 1440×900 and 390×844: Welcome after the first Create, five tours in Help, no console errors.

## Shorter start descriptions — December 6, 2026 (cache `2.18.5`)

The user found the starter-map descriptions far too long and preferred the earlier, funnier ones, and did not like the landmark chips under them. Every land start now has a one- or two-line description: a short line about the land and one joke, about a third of the previous length. Several reuse the pre-2.18.3 jokes; North-ish Kingdoms, Nearly Narnia and Semi-Final Fantasy were rewritten because their old text described the old maps (the old Mountain Kingdom put the mountains in the east; Coast and Gulf had a long gulf rather than an inland sea).

The landmark chips are gone from the New world dialog, with `startLandmarks()` and its chip CSS (including the phone rule that clamped the long description to four lines). The plans in `starts.mjs` keep their landmark names; only the dialog stopped listing them. A new test caps each description at 140 characters and checks that no chip list remains.

- **Live:** merged as `67575dd` (PR #40) on December 6, 2026; Pages run 47589299914 succeeded, and the live editor loads `app.mjs?v=2.18.5`. Checked against the live site in headless Chromium at 1440×900 and 390×844: every start shows its new description, no chips, no console errors.

## Material character dials — December 6, 2026 (cache `2.18.6`)

The user noticed that the brush's density slider only did anything for Forest and asked for a "strength"-style slider under Size and Opacity that means something different for each texture: bedrock from smooth to cracked, scree more or less busy, lava temperature, and so on, with the rest left to imagination.

- **One dial, eleven meanings.** `material-character.mjs` names each ground material's dial and its two ends (Grass Growth, Loam Clods, Clay Drying, Bedrock Fractures, Scree Busyness, Mud Wetness, Sand Ripples, Snow Depth, Moss Cover, Lava Heat, Metamorphic Foliation). Forest's Density slider moved out of the palette into the same slot, so the toolbox has one place for "how this brush looks".
- **Painted, not global.** A single byte per cell holds the dial (128 neutral). A global per-material setting was simpler but would have made every bedrock on the map change at once; painting it lets one ridge be smooth and the next shattered. One shared byte, not one per material, keeps the cost to N×H bytes; where two materials blend they share a character, which reads fine in practice.
- **No visual change to existing worlds.** Every dial term in `pigment()` is multiplied by the signed dial value, so 128 draws byte-identical output; a test asserts this for all eleven materials. Several dials reuse the atlas at 9× sampling for finer detail (hairline fractures, small rubble, fine cracks).
- **Saving.** Optional base64 `surfaceCharacter`, omitted when the whole field is neutral, so the schema stays at 9/10/11 and older builds simply ignore it. Validated on import like material coverage.
- **Art direction.** These are first-pass looks by Claude, checked as a swatch sheet (every material at 0/25/50/75/100%) and in the editor in headless Chromium. Mud's puddles were redone twice (streaks, then oversized blue pools). The exact looks are open to art-direction review.
- Not verified: real GPU, touch, and how the dials read on a large painted world in 3D.
- **Shortcuts:** `[` / `]` step the dial (or Forest Density) by 5%, Shift by 20%, only in Paint.
- **Live:** merged as `78154ba` (PR #42) on December 6, 2026; Pages run 47609276771 succeeded, and the live editor loads `app.mjs?v=2.18.6`. Checked against the live site in headless Chromium at 1440×900: the Heat dial shows for Lava, `]` steps it, no page errors.

## Paint palette, Scree and Appalachian Cove — December 6, 2026 (cache `2.18.7`)

Built in another session on `claude/cool-gates-1giroa` (commit `e294aef`) and committed but never opened as a PR, so it was not live; PR #42 (character dials) shipped first on the same base. The user noticed the grouped palette was missing and asked for both to be merged. The merge keeps both: the dials sit under Size and Opacity and the grouped palette below; Forest stays in Land Cover and its Density dial moved up with the others (the palette's own density block was dropped); Scree's Busyness now shifts the rubble deposit, so Sparse thins clusters into scattered stones with ground between, and Busy packs them; the Cove brush eases the dial back to neutral like the other biomes. Cache `2.18.7`, because `2.18.6` was already live.

Three connected Paint changes, aimed at one experience: looking at a bare slope, find the material you have in mind, paint it in one click, and see it respond to the land.

**Palette.** The sixteen brushes sit in four headed groups: Earth & Sediment (Loam, Clay, Mud, Sand), Rock & Stone (Bedrock, Metamorphic Rock, Scree, Lava), Land Cover (Grass, Moss, Snow, Forest) and Biomes (Jungle, Volcanic Field, Alpine Tundra, Appalachian Cove). There are no tabs or menus, so every brush is still one click. `paint-palette.mjs` holds the only list (`PAINT_GROUPS`) and builds the markup; the app has one click handler for the whole palette. The native `title` tooltips are replaced by one shared tooltip that shows the name and a one-line note on hover **and** keyboard focus (Escape hides it). The selected brush gets an accent ring plus a corner tick, so it reads without relying on colour alone. Swatches shrank from 28 to 26 px with 4 px gaps, and the Forest hint is one line, so the toolbox height at 1440×900 matches the old one; with Forest selected it overflows by 50 px against 44 px before. That overflow comes from the existing Shift-to-erase block. The Paint tour now steps through the palette, the Land Cover group and the Biomes group.

**Scree.** The old texture was a single tiled atlas of rounded stones at even spacing: at normal zoom it read as a uniform cobble with a visible repeat, and it ignored slope. Scree is now drawn per pixel from world-anchored stone grids: irregular six-sided fragments and occasional slabs, each with its own orientation, tone, facet shading and short shadow. A cluster deposit field thins in places to show pockets of the ground underneath, and on slopes it streaks downhill. Measured in headless Chromium, a full-map redraw costs about 305 ms (about 85 ms before); brush strokes still redraw only their dirty rectangle. Lava and Metamorphic Rock keep the atlas texture. Before and after, identical terrain, camera and stroke:

![Scree at normal zoom](design/paint-2.18.6/compare-1-normal.jpg)
![Scree close-up on a slope](design/paint-2.18.6/compare-2-close-slope.jpg)
![Scree close-up on flat ground](design/paint-2.18.6/compare-3-close-flat.jpg)

**Appalachian Cove.** A fourth biome brush that reads shelter as well as slope (see handoff §4.4). Multi-scale ring comparisons find hollows and side folds even with a carved creek in them, because open-water samples are skipped and water is treated as its surface. One stroke from a hollow floor to the ridge gives dense, uneven hardwood over loam and moss in the hollow (mean canopy 0.49, 0.71 in a side fold), and rock and open ground at the ridge (canopy 0.06, 93% rock). The creek stays unpainted (0 of 252 wet cells changed), and elevation is untouched.

![Appalachian Cove, one stroke from hollow to ridge](design/paint-2.18.6/cove-normal-crop.jpg)

- **Tests:** 287 (was 255). New: `tests/scree.test.mjs` covers no repeat at 4–64-cell shifts, world anchoring across world sizes, stones plus grit plus pockets, and downhill anisotropy on slopes but none on flat ground. `tests/cove.test.mjs` covers hollow against shoulder, shelter outweighing slope, canopy gaps, creek banks and world anchoring. `tests/interactions.test.mjs` adds the palette groups, tooltips, selection and Forest density, the tour targets, and a Cove stroke with one undo and Shift erase.
- **Browser checks** (headless Chromium, Canvas fallback): a Cove stroke on a test valley, then undo, redo, the Forests and Surface locks, Shift erase, and save and reopen. Keyboard Tab through all sixteen brushes with tooltips. Parchment inks. The Paint tour spotlights. Dark and light themes. 1440×900, 500×860 and 390×844 (the 33 px horizontal overflow at 390 comes from the existing `.panel-toggle` and is the same before). No console errors.
- **Not checked:** real GPU, touch devices.
- **Pre-existing, unchanged:** vertical streaks in the water at a creek's source after reopening a world show the same in the old build without any paint.
- **Live:** merged as `18d8e4d` (PR #45) on December 6, 2026; Pages run 47703332314 succeeded, and the live editor loads `app.mjs?v=2.18.7`. Checked against the live site in headless Chromium at 1440×900: four palette groups, Scree Busyness dial, Forest Density, Appalachian Cove, no page errors. `claude/cool-gates-1giroa` deleted.

## Desktop app and its first release — December 6–7, 2026 (`desktop-v2.18.7`)

The Electron app (`desktop/`, PR #44, started in another session) was brought up to date with `main` at 2.18.7 and given auto-update before merging as `af65a8b`.

- **Updates** (`desktop/updater.mjs`): checks 15 s after launch, every 6 h, and from **Check for Updates…**. The Windows installer updates itself through electron-updater (background download, restart prompt, otherwise installs on quit, saving the open world first). macOS and the portable `.exe` read the latest release from the GitHub API and offer the download page, because Squirrel.Mac refuses unsigned apps. Moving the Mac to full auto-update needs an Apple Developer ID, notarization and a `zip` target.
- **Version discipline:** `desktop/package.json`'s version must equal the web cache revision (a desktop test enforces it), and the release is named after it.
- **Releasing without tags** (PR #47, `dd8e34f`): the user found pushing a tag by hand confusing, and this session's proxy refuses tag pushes (403). The workflow now makes the draft release from **Run workflow** on `main`, named from the package version, and refuses a name that already exists. Claude can trigger it through the Actions API.
- **First release:** run 47719454869 built both platforms and drafted `desktop-v2.18.7`; the user published it on December 7, 2026. `latest.yml` (version 2.18.7, three NSIS installers) and `releases/latest` both resolve without authentication, which is what installed copies use.
- **Not verified:** installing, launching or self-updating on real Windows or macOS machines; the self-update path first runs when a later version is published.

## A clearer toolbox and New world — December 9, 2026 (v2.19, cache `2.19.0`)

Asked for by the user after a first-time tester (a family member) found the interface busy and the text too small: she needed the Welcome tour three times and about ten minutes before she was drawing, then enjoyed it. The user also found New world's *Page* (A4) and *Detail* (Light … Extra fine) choices vague: "I don't know how to tell a print shop to print at fine detail." His rule for the rest of the interface: if a label is vague, it goes. The direction was mocked up on a design canvas first and approved before coding.

- **Toolbox.** The 4×2 grid of 9px labels became a two-column grid of 15px Atkinson Hyperlegible labels with one plain mark each (caret up/down, wave, line, winding line, island, dashed line, dot). The marks were the user's own idea ("Raise has a caret facing up… flatten is an underscore"). The default toolbox width went from 228 to 256 px so the labels fit beside the marks; stored widths are kept. Cost: the grid is about 90 px taller, so with Paint selected at 1440×900 the toolbox scrolls about 95 px to the Shift-erase target and save status.
- **Height by the cursor.** The user looked up the footer's *Height* most of all, to match heights with Flatten. A small card now follows the cursor with the height for Raise, Lower and Flatten only (his choice), and Flatten adds the distance to its target. Alt + click with Flatten sets the target from the ground, like an eyedropper, so a plain click still flattens.
- **New world.** Modelled on Inkarnate ("dead simple: 1K, 2K, 4K or 8K"); Photoshop's New Document window was considered and rejected as too complex. Size buttons name each detail level by its largest map download. Because Landwright's sizes are sculpting grids, not pixels, the user was asked how to label them and chose 1K–8K with honest notes (8K's download is enlarged and softer up close). Shape is Wide, Tall or Square; landscape/portrait stays because some worlds are tall (Middle Earth, Solstheim). Wide and Tall keep A4 proportions so Print still fills the paper. Starts became compact two-column tiles so they no longer push Size and Shape off the screen; the joke names stay.
- **Downloads** gain an 8192-pixel map image so 8K means what it says.

Verified with the full suite (296 tests, including new ones for the cursor height, Alt + click and the marks) and by screenshots in headless Chromium at 1440×900 (Canvas fallback; Google Fonts were unreachable in the sandbox, so Atkinson Hyperlegible itself was not seen rendering). Not verified: a real GPU, touch, light theme by eye, and the 8K download's memory use in a real browser.

## River stroke baseline — December 10, 2026 (visual pass Phase 0)

Phase 0 of the [visual pass](plans/2026-12-09-visual-pass.md): one River stroke timed part by part, so every later visual-pass PR is compared against the same numbers. No app code changed. The profiler, its method and the raw summary are committed in [`studies/river-stroke-profile/`](../studies/river-stroke-profile/README.md) (`summary.json`); `tests/river-stroke-profile.test.mjs` keeps its source rewrites in step with `app.mjs`.

**Setup.** `main` at `e17d108` (v2.19, cache `2.19.0`). Headless Chromium 158 at 1440 × 900, DPR 1, three fresh-context runs per case. Breath of the Mild, Square, seed 42, at 4K (256) and 8K (512), erosion Off, Gentle and Wild. River with its defaults (brush 42, Carve depth 1.5): a 60-block stroke down the steepest descent from a fixed lattice (the flank of Mildly Concerning Mountain, NE), drawn by a hand that takes 2 s, then 5 s of release. Off is a reference for the wand alone.

**Machine caveat.** This ran in a cloud container: 4 vCPU Xeon at 2.3 GHz, no GPU, so Chromium rasterised Canvas 2D in software. Absolute times are several times what the M5 in [terrain-resolution-512.md](terrain-resolution-512.md) would show, and `draw` at 8K (about 18 ms a frame, compositing the 2048² ground canvas) is probably mostly that software raster. The **shares** are the finding; rerun the script on the M5 for absolute numbers before using the gates in Feature 1b.

### During the stroke (about 2.4 s at 4K, 4 s at 8K)

| Part (ms of main-thread work per second) | 4K Off | 4K Gentle | 4K Wild | 8K Off | 8K Gentle | 8K Wild |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Ground repaint**: colour pass + `renderEarthen` (`texture`) | **357** | **357** | **368** | **631** | **601** | **620** |
| of which `renderEarthen` | 292 | 302 | 317 | 580 | 551 | 573 |
| Woodland raster (`renderWoodland`) | 85 | 79 | 83 | 123 | 134 | 125 |
| `updateSurface` (incl. `buildWoodland`) | 44 | 41 | 38 | 50 | 51 | 47 |
| Right-panel 3D preview | 52 | 54 | 50 | 17 | 24 | 17 |
| Water steps (`field.step`) | 93 | 77 | 78 | 48 | 61 | 58 |
| Erosion (`erodeField`) | 0 | 21 | 18 | 0 | 1 | 2 |
| Bank slump (`slump`) | 0 | 0 | 16 | 0 | 0 | 6 |
| `relief.step` | 0 | 0 | 0 | 0 | 0 | 0 |
| Water layer (`redrawWater`) | 11 | 10 | 10 | 8 | 8 | 7 |
| 2D composite (`draw`) | 4 | 5 | 4 | 47 | 47 | 47 |
| Pointer handler incl. `wandDab` | 3 | 3 | 4 | 2 | 2 | 1 |
| Frame interval median / p95 (ms) | 33 / 150 | 50 / 167 | 50 / 150 | 83 / 1033 | 67 / 1100 | 67 / 1167 |
| Intervals over 20 ms (3 runs) | 82 of 114 | 85 of 99 | 88 of 103 | 30 of 33 | 31 of 34 | 32 of 35 |
| Ground rebuilds per second | 5.7 | 4.9 | 4.8 | 1.1 | 1.1 | 1.1 |
| One ground repaint, p95 (ms) | 97 | 82 | 79 | 801 | 742 | 738 |
| Erosion / water steps per second | 0 / 20 | 23 / 13 | 23 / 14 | 0 / 2 | 4 / 3 | 4 / 2 |

### The 5 s after release

| Part (ms of main-thread work per second) | 4K Off | 4K Gentle | 4K Wild | 8K Off | 8K Gentle | 8K Wild |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Ground repaint** (`texture`) | 0 | **154** | **152** | 0 | **588** | **544** |
| Woodland raster + `updateSurface` | 0 | 45 | 44 | 0 | 141 | 131 |
| Right-panel 3D preview | 71 | 63 | 65 | 81 | 24 | 28 |
| Water steps (`field.step`) | **250** | 117 | 119 | **368** | 65 | 86 |
| Erosion + slump | 0 | 39 | 62 | 0 | 1 | 3 |
| Water layer (`redrawWater`) | 22 | 17 | 16 | 56 | 10 | 12 |
| 2D composite (`draw`) | 4 | 4 | 4 | 353 | 60 | 78 |
| Frame interval median / p95 (ms) | 17 / 33 | 17 / 100 | 17 / 117 | 50 / 83 | 67 / 800 | 67 / 717 |
| Intervals over 20 ms (3 runs) | 207 of 681 | 180 of 543 | 212 of 471 | 312 of 312 | 69 of 69 | 81 of 81 |
| Erosion / water steps per second | 0 / 55 | 43 / 22 | 42 / 21 | 0 / 19 | 4 / 3 | 4 / 4 |

### Carving depth

Mean cut along the path the app received, in height units, averaged over three runs. "Erosion after release" is the extra depth between release and 5 s later in the same run, so stroke geometry cancels out.

| | 4K Off | 4K Gentle | 4K Wild | 8K Off | 8K Gentle | 8K Wild |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mean cut at release | 6.0 | 3.5 | 3.4 | 6.5 | 8.1 | 8.1 |
| Mean cut after 5 s | 6.0 | 7.7 | 9.5 | 6.5 | 7.8 | 5.7 |
| **Erosion after release** (per run) | 0 | **+4.2** (3.8, 4.2, 4.6) | **+6.1** (6.5, 7.2, 4.5) | 0 | **−0.4** (−0.1, −0.4, −0.6) | **−2.4** (−1.4, −2.5, −3.2) |
| Pointer moves the app received in a 2 s stroke | 9–13 | 10 | 9–10 | 2–3 | 2–3 | 2–3 |

The cut at release varies a lot between runs (4K Off: 3.0, 8.7 and 6.2), because a busy page receives only a handful of pointer moves and the wand carves straight chords between them; compare levels with the after-release row. Every edit window had closed by 5 s.

### What it says

- **The ground repaint dominates.** At 4K it is about 36% of the main thread during the stroke (357–368 ms a second, up to about 100 ms per repaint), and with the woodland raster, `updateSurface` and the right-panel preview the rebuild chain is about half. Water is 8–9% and erosion 2–4%. At 8K the repaint alone is about 60% (up to 800 ms per repaint), so a 2 s stroke reaches the app as 2 or 3 pointer moves and is drawn as straight chords. By the plan's rule this means **Feature 2 also fixes much of the sluggishness**, and Feature 1a should follow it rather than jump ahead.
- **Erosion is starved, not slow.** Erosion ticks ride on frames, so it gets 23 steps a second during a 4K stroke and 42–43 after release (the plan estimated 67), and about 4 a second at 8K. Each step costs only 1.5–2.5 ms at 4K. After release at 4K, a Gentle or Wild window also repaints the ground every 600 ms, which halves the water steps compared with Off (22 against 55 a second).
- **At 8K, erosion after release fills the channel instead of cutting it** (−0.4 Gentle, −2.4 Wild): at 3–4 steps a second deposition and slump win. At 4K, Wild cuts about 1.5× as much as Gentle in the window.
- **The relief spring costs a River stroke nothing.** River writes the bed directly (only Raise, Lower, Smooth, Flatten and Land ease), so `relief.step` never ran. That answers 1a.5: no River-only shortening is needed.
- **One water step at 8K takes 16–20 ms**, longer than the whole `FLOW_BUDGET` (6 ms), so the budget cannot hold at 8K; with no erosion, water and `draw` make every 8K frame over 20 ms after release.
- **Not measured:** a real GPU, the M5 (absolute timings), the 3D view, touch, and Canvas fallback differences. GC and browser input dispatch are inside the frame intervals but outside the named parts.

## v2.19.1 terrain and sculpting improvements, December 16, 2026

### Terrain audit, December 14

- Applied the spring settings from [PR #49](https://github.com/mopajazz/landwright/pull/49). A ten-block rise reached 90% in 224 ms, previously 416 ms, at fixed 16 ms simulation steps.
- Added soft valley shading and a 3D sculpt readout that tracks settling heights. In-memory history preserved every sampled bed value in the erosion-off redo check.
- Added 16-bit grayscale heightmaps and grid-aware import. In headless Chrome, all 24,576 samples of a 192 × 128 ramp survived export from both the open and closed world. The public importer produced 97 elevations on a 256 × 256 grid.

### Sculpting footprints, December 15

- Hard Square and Soft Square use the corresponding round brush weights along each map axis. Flatten now lets the footprint determine coverage at the corners.
- Line previews a straight Soft Round stroke with Raise or Flatten. Re-aiming recomputes the stroke from the starting terrain. Release commits one edit. Escape cancels it.
- Headless Chrome exercised all three controls with both tools in the 2D map and the rotated, zoomed 3D workspace.

## v2.19.2 close zoom and Flatten strength, December 17, 2026

- The wheel keeps the terrain under the pointer in place up to 16× in 2D (previously 4×) and 12× in 3D (previously 3×). The 2D scale bar now reflects the visible distance. When zoomed in, 3D orbit pivots around the point where the drag began.
- Flatten uses **[ / ]** for Strength and **D / E** for target height. On a flat bed at 80 with target 120, a single full-weight dab reached 81.4 at 35% strength and 84 at 100%. After ten dabs those heights were 91.99 and 106.05.
- In Chrome, a size-4 Hard Square dab at 40% strength moved 16 cells from 80 to 81.6 at maximum zoom in both views. The checks covered light and dark themes, zoom alignment, 3D orbit, undo, redo and view reset.

### Terrain smoothness comparison

Compared v2.19 (`23056f7`) and v2.19.1 (`c08099c`) on the same 256 × 256 Heartland map with seed 42. Each Smooth run started from a fresh copy with diameter 42 and strength 35%. Dabs followed row 110 from x = 40 through 214 in steps of 3. The roughness measure is the root mean square of height differences between horizontal and vertical neighbors, in blocks. Smaller values mean gentler changes between cells.

| Map | Cells differing between versions | Roughness in v2.19 | Roughness in v2.19.1 |
| --- | ---: | ---: | ---: |
| Generated terrain | 0 of 65,536 | 2.01082 | 2.01082 |
| After Hard Round Smooth | 0 of 65,536 | 2.00157 | 2.00157 |
| After Soft Round Smooth | 0 of 65,536 | 2.00654 | 2.00654 |

This comparison covers stored elevations for that map and those strokes. The December 14 timing measurement covers how quickly the surface animates. Valley shading changes how the relief looks.

## v2.21.0 one set canvas, December 27, 2026

The user asked for a set canvas to start on, as in WorldPainter, without the premade worlds, the 1K–8K sizes or the instructions. The app under `app/` changed first ([design](superpowers/specs/2026-12-27-set-canvas-design.md)); this release does the same for the editor at the root.

- New world is a name and two buttons, Land and Water. Gone: four sizes, three page shapes, ten starts with previews, seed and relief, the explanations, the "Your new world is ready" notice and the Welcome tour that opened by itself. Tours remain in Help.
- Map images are called Small, Medium, Large and Extra large. Grid sizes no longer show on the map, the overview, the footer or the library cards.
- Removed `starts.mjs`, `start-waters.mjs`, `flow.mjs`, the generator in `terrain.mjs` and `startBiomeCell`. Worlds made from them open as before, because their terrain, rivers, lakes, paint and forest were always saved as ordinary content. In Chromium, a 512 × 362 Nearly Narnia saved by v2.19.2 opened with the same size, height range and 37 rivers.
- **Water start:** new land comes out of the sea dry. `water-field.mjs` is now the same as Studio's (`calmSea`: deep sea soaks up waves, and rising ground pushes the sea aside). One Land stroke in Chromium, land cells still under water after 1 s, 3 s and 14 s: 5,158, 4,199 and 514 of about 5,100 before; 0 each time now. The drawing itself took about the same time (one run each).
- **The page comes to rest.** Ground that rose but stayed under water was marked wet for good, so both desktop editors kept redrawing after a stroke along a shore: 726 ms of work per second here with the old water, 448 with the new water alone, 0 with both changes (`dryWet`). Creeks and springs still keep the water moving.

### Studio: Share and Download instead of Print

The user asked to remove the Print button and to have a share button for social sites and a download as PNG, PDF or JSON heightmap.

- X, Bluesky and Threads document links that fill in text and an address, never a picture, and maps have no public address. So Share copies the picture and opens the site. Saving the picture is always there as the way that works everywhere.
- X takes pictures up to 5 MB. Plain grass makes 4.37 MB at the usual size, and a made-up map covered in woods and hills went over, so a shared picture is made only as much smaller as it needs (that map: 4.59 MB).
- In 3D, Share sends the 3D view (the user's choice). The frame on screen is drawn once more at up to 2048 px, so it also works without a graphics card, and any later change to the 3D look shows in shared pictures too.
- The PDF is written by hand (`map-files.mjs`): one page, one JPEG, about 0.25 MB for a small island. `pdfinfo`, `pdftoppm` and pypdf in strict mode read it.
- The two words need about 90 px more than the Print icon did. The header tightens earlier: labels of the theme and help buttons go below 1750 px, the autosave badge below 1600, closer spacing below 1490, and two rows from 1359 px down (1329 before). At 1366 px it is still one row. Measured at 32 widths from 340 to 1920 px.
- Messages about downloads from Worlds no longer count pixels.
- Checked in headless Chromium: the three files, the picture on the clipboard, and the addresses that open. **Not tried:** pasting into a real post on any site, and the share menu of a real Mac, Windows computer, iPad or phone.

### Pocket: Share, and the height beside your finger

The user asked to add Share to Pocket and a height indicator while sculpting.

- Pocket had an indicator: one small line at the top of the screen with X, Z and Height, far from the finger and mostly about position. It is replaced, not joined, by a number beside the brush. X and Z are gone; nothing used them.
- The number stands to the side, not above: the first thing a hill does is grow up into the space above the finger. In a check against the ground itself, 77 readings during one press and drag were all right.
- Share uses Studio's window. Making a picture small enough for X moved into `share-map.mjs`, so both apps do it the same way. The window now opens before the picture is drawn.
- The header needed about 50 px more. The name gives way to the mark below 520 px (400 before). Measured at 26 widths from 320 to 1600 px.
- `tests/support/pocket.mjs` opens all of Pocket in a test for the first time, with a graphics card that draws nothing.
- Checked in headless Chromium as a phone, a phone on its side, a tablet and a laptop. **Not tried:** a real phone, and its real share menu.

### Pocket: a border around the map, and black beyond it

The user: "there must be a border around the drawable area. I made the wrong call by surrounding the canvas with ocean. The affordances must be crystal clear where the map boundaries lie."

- Built on the draft [#61](https://github.com/mopajazz/landwright/pull/61), a model on a table: the ocean and the made-up coast (`pocket-surround.mjs`) are gone, and the map is a block cut clean on four sides. The table, its light and its shadow are left out, and so is the haze over the far side: all three softened the edge. #61 is replaced by this.
- The border is drawn as four strips just outside the map, always 2 px wide on screen. In 3D it is drawn twice: faintly over everything, then at full strength where nothing stands in front. Without the first, woods on the far side broke the line.
- The whole map is now in view at the start, with no bar or tool over any side.
- The view could wander 24 cells past the map. That was harmless over the sea; close up on black it left an empty screen. The middle of the screen now stays on the map.
- From the opening view, a flat view kept the zoom of 3D, and its taller square slid under the bars on a wide screen. It now shows the whole map.
- Shared pictures are cropped to the map, without the border. On an upright phone the picture was mostly black otherwise.
- Checked in headless Chromium with touch: phone, phone on its side, tablet and laptop, all five views. **Not tried:** a real phone.

### Pocket: a toolbar you can move

The user: "the toolbar should be a movable object, to the left bottom or right. it could concievably become an expandable window on ipad."

- Three places, and no free floating: the map, the size bar, the settings and the height number can then all make room, and nothing ever covers the map's border. The window on an iPad is left for later.
- The first version kept its shape while dragged. Held by the grip and pulled to the bottom, most of it hung off the screen. It now turns as soon as another place is nearest, keeps the same tool under the finger, and stays on screen.
- A tap on the grip offers the other two places, for anyone who can't or won't drag.
- The starting places are swapped (the user's choice): it was left when upright and bottom when wide. Width of the whole map in view, in px, tools at a side and at the bottom: phone 390 × 844, 294 and 366; the same phone on its side, 288 and 206; tablet 1180 × 820, 809 and 726. So it now starts at the bottom when upright and at the left when wide.
- The Land size bar no longer sticks out of a screen 320 px wide.
- Checked in headless Chromium on nine screens from 320 × 568 to 1280 × 800, all three places, all four groups: nothing off screen, nothing on top of anything else. With touch: dragging, tapping, scrolling the settings, hiding the tools, opening Pocket again. **Not tried:** a real phone or iPad.

### Pocket: the height number out of the way

The user: "i need the elevation indicator out of the way. with all the negative space on the screen, it should go somewhere more strategic."

- The number followed the finger, beside the brush, so it always covered ground close to the work. It now has one place at the top, on the black: in the gap in the top bar, or just under the bar on an upright phone. The top is the one side that a hand never covers.
- It is one line, a little smaller, and doesn't make the bar taller. The code that kept it beside the finger is gone.
- Up to 599 px wide the mark now stands for the name (it was 520), which leaves the number room on a small phone on its side. Short messages stand a little lower on an upright phone, so that they don't meet the number.
- Checked in headless Chromium on thirteen screens from 320 × 568 to 1280 × 800, with the tools in all three places: off the map while the whole map is in view, and on top of nothing. Zoomed in on an upright phone there is no black there, and it lies over the map, against the bar. **Not tried:** a real phone.

### Studio: the dials back in view

The user reported the opacity dials as "completely gone", and the texture dials with them. Nothing had stopped working: on December 24 both went behind a closed row, More, to make room for the paints.

- Opacity is back under Size, in the place Strength has for Raise. The paint's own dial (Growth, Drying, Ripples and so on, or Density for Forest) is under it, as in the Pages editor. The More row, its summary and its saved preference are gone.
- *Shift erases* has its own line under the paints, only when there is a choice.
- The paint tour has a step for each of the two dials.
- Windows up to 820 px high get closer spacing: tool buttons 36 px high instead of 44, less padding, and no BRUSH heading. Words keep their size.
- Paint with Grass in headless Chromium, before and now. The paints end 45 and 43 px below the fold at 1366 × 625, and 30 and 28 at 1280 × 680. At 1366 × 768 and 1280 × 800 everything fits, as before. Not tried on a real Chromebook.

### Studio: trees instead of a texture

The user: "The trees in studio look terrible...please fix". Studio drew woodland as one noise texture: crowns under two cells wide at four dots a cell, all at one height and in nearly one green, faded out at the edges. It read as embossed turf, and in 3D it was stretched down the slopes. Draft [#62](https://github.com/mopajazz/landwright/pull/62) gave the same texture stronger colours, which made it look like beads; the shapes were the trouble, not the colours. Pocket already had single trees that match the approved picture in `docs/design/`, so Studio now uses those.

- **Tuning.** The first try was too loud (yellow and teal), had gaps between crowns and shed specks around every wood. Colours were brought closer together, crowns deep in a wood grow up to 24% wider so that they close up, and density below 4% grows nothing.
- **Pocket is unchanged.** The shared forest module, before and after, gives identical trees and shade on a 256 × 256 map.
- **Speed** in headless Chromium with software graphics, one run each, main-thread ms before → after on a map with three woods: paint Forest at size 24 2650 → 3043, at size 80 5442 → 5722, Raise under trees 6446 → 7475, undo 495 → 699, pan up close 3752 → 4343, orbit in 3D 3268 → 4227, paint Forest in 3D 4854 → 6497. Slowest frames were within about 70 ms of the old ones. Not measured on a real graphics card or a Chromebook.
- **Fallbacks**, looked at in headless Chromium: without WebGL 2, and without WebGL at all, the crowns are drawn on the ground. A 512 × 384 world works in 2D and 3D. **Not tried:** a real graphics card, a real Chromebook, touch, high-density screens.

### Deployment checks before v2.21.0

Moved here from the handoff on December 27, 2026, as written.

Desktop app `desktop-v2.18.7` is published (December 7, 2026): https://github.com/mopajazz/landwright/releases/tag/desktop-v2.18.7, with the Mac `.dmg`, Windows installers (x64, arm64, combined) and portable `.exe`, unsigned. Installed copies check for later releases (§ Desktop app). Not yet installed or launched on a real Mac or Windows machine by Claude. Cache `2.18.7` (PR #45: grouped Paint palette, rubble Scree and Appalachian Cove, merged with the character dials) is live: merged as `18d8e4d` on December 6, 2026; Pages run 47703332314 succeeded, the live editor loads `app.mjs?v=2.18.7`, and headless Chromium against the live site (1440×900, no page errors) showed the four palette groups, Scree's Busyness dial stepping with `]`, Forest's Density dial and the Appalachian Cove brush. The source branch `claude/cool-gates-1giroa` was deleted after the merge. Cache `2.18.6` (PR #42: material character dials and `[`/`]`) is live: merged as `78154ba` on December 6, 2026; Pages run 47609276771 succeeded, the live editor loads `app.mjs?v=2.18.6`, and headless Chromium against the live site (1440×900, no page errors) showed Lava's Heat dial in Paint and `]` stepping it from 50% to 55%. Cache `2.18.5` (PR #40: shorter start descriptions) is live: merged as `67575dd` on December 6, 2026; Pages run 47589299914 succeeded, the live editor loads `app.mjs?v=2.18.5`, and headless Chromium against the live site (1440×900 and 390×844, no console errors) showed every start's new description and no chips. Cache `2.18.4` (PR #34: guided tours) went live merged as `9b53a9f` on December 6, 2026; Pages run 47586155580 succeeded, the live editor loads `app.mjs?v=2.18.4`, and headless Chromium against the live site (1440×900 and 390×844, no console errors) showed a fresh visit opening New world with landmark chips, the Welcome tour after the first Create, and five tours in Help. Cache `2.18.3` (PR #37: starter maps) went live merged as `0d80f7b` on December 5, 2026; Pages run 47584975499 succeeded for that commit, and the live editor loads `app.mjs?v=2.18.3`. Checked in headless Chromium before merging (all eight starts show their landmark chips; Breath of the Mild generates as planned; no console errors). Cache `2.18.2` (PR #35: New world on a first visit and from the homepage) went live as `701b356` on December 4, 2026 (Pages run 47412075967). v2.18 itself (cache `2.18.0`, PR #29) went live as `1723489` on December 3, 2026 (Pages run 47009474753).

The entry before v2.22.0, moved on December 27, 2026: **v2.21.0 is live**, with Share and Download in Studio, and Share and the height beside your finger in Pocket ([#69](https://github.com/mopajazz/landwright/pull/69), merge `f174a33`, December 27, 2026). All 93 HTML, CSS and module files served by the site matched the merge, and Pocket and Studio worked there in headless Chromium with no page errors.

## v2.22.0 one desktop editor, December 27, 2026

The user had taken the original editor and Studio for one editor that was being updated, and on hearing there were two: "Make Studio the one".

- The homepage's two links and the desktop app open Studio. `editor.html` forwards there and keeps what follows the address. The old page is kept in `tests/support/` for the tests of the original's modules.
- **Lost with the original:** the Print window with its choice of margins. Studio has Download → Page to print, and Ctrl+P. **Different:** Strength starts at 45% instead of 8%. Raise on flat ground, Soft, size 24, original and Studio: a one-second stroke at 8% 3.0 and 3.7 blocks, at 45% 17.1 and 22.4; held still for two seconds at 8% 0.2 and 14.5, at 45% 1.3 and 82.2.
- **Desktop app:** the build holds 54 files, Studio and `app/lw/`, instead of the original's. Print Map… asks the system to print, because the button it pressed is gone. Share no longer says that the site stayed closed: the app hands it to the browser and gets no page back.
- **Checked** in headless Chromium: two worlds made in the original (256 × 256 with paint and a river, and 192 × 136) and opened through its old address have every stored field identical in Studio, also after saving again. In Electron on Linux with software graphics: a world made in the old desktop app opens in the new one, from source and from the packaged build. **Not tried:** Windows, macOS, and printing on a real printer.
- The tutorial and the guides describe Studio's brushes, trees, Share and Download.

### Deployment check, December 27, 2026

Merge `8b09bf7`, after the desktop app's Mac and Windows builds passed. On GitHub Pages all 98 HTML, CSS, SVG and module files checked matched the merge. On landwright.vercel.app all 110 addresses checked did, counting both `/lw/` and `/app/lw/`; its front page is the one in [#72](https://github.com/mopajazz/landwright/pull/72). In headless Chromium the homepage, the original editor's address and Vercel's Studio link all open Studio v2.22.0 with its trees in 2D and 3D, and Pocket opens at both.

## v2.22.1 a gentler first stroke, December 27, 2026

Studio started Raise and Lower at 45%, and since v2.22.0 the homepage leads there. Claude suggested 10%; the user: "split the difference at 25%".

- Raise and Lower start at 25%. Smooth and Flatten keep 45%: each pair already remembered its own Strength, though the guides said that all four shared one. Pocket is unchanged.
- Raise on flat ground, Soft, size 24, in headless Chromium, at 10%, 25% and 45%: a one-second stroke lifts the land 5.3, 11.7 and 21.2 blocks; holding still for two seconds 18.1, 46.1 and 82.2.

## v2.22.2 the original editor's files are gone, December 28, 2026

Thirty-four modules, two style sheets, three unused pictures, the old page kept for tests and four tests that only described it were removed from the repository ([#77](https://github.com/mopajazz/landwright/pull/77)). `editor.html` still forwards to Studio. The original's other tests now run against Studio and `app/lw/`, adapted where Studio works differently: four brushes instead of seven, brushes that work while held, one drawing of the ground per box instead of a raster cache, no print dialog.

- **A fault this found in Studio:** with *reduce motion* switched on in the operating system, cutting a channel from the sea into a basin filled the basin at once, but the map did not show the water until something else redrew it. Studio redraws only where water moved, and the sea can reach far beyond that. `settleSea` in `app/lw/water-field.mjs` now says which cells it reached, and they are drawn.
- **The River stroke profile** (`studies/river-stroke-profile/`) measures Studio. Its committed numbers are still the original's.
- Not carried over, because Studio has nothing of the kind: the raster cache, the old noise-texture woodland, strokes limited to a height per pass, and the Hard, Coastline and Grain brushes by name. Tests of Studio's own replacements were there already.
- **Checked:** in headless Chromium the homepage, Studio, Pocket, `editor.html` and the earthen study open without errors or missing files. The water fault shows on v2.22.1 and not on v2.22.2. In Electron on Linux the desktop app opens and takes a stroke, from source and as an unpacked build (54 files, as before). **Not tried:** Windows, macOS and a real graphics card.

## Vercel is the home, and the front page is water, December 27, 2026

Commit `e0fd304` on `main`, without a new version number. The user: "the site will eventually live permanently on vercel, so any pointings at the github url will be directed to vercel."

- **Vercel is connected to the repository.** `main` publishes to landwright.vercel.app by itself. GitHub Pages only forwards: the homepage, the original editor's address and each page in `app/`.
- **The front page** is open water that the visitor turns into land, in Pocket itself, and **Keep shaping** goes on from there. *My terrain images* moved from the old homepage to `app/images.html`. The work and its design are in [#74](https://github.com/mopajazz/landwright/pull/74), which was not merged itself.
- **Studio's Terrain view** of a 256 × 256 world uses Pocket's WebGL 2 picture ([#78](https://github.com/mopajazz/landwright/pull/78), the same way), and Raise starts with the Rough brush.

### Addresses and handoff checked, December 29, 2026

- landwright.vercel.app serves `e0fd304`: 66 addresses checked, the front page, Studio, Pocket, the images page and every module, all identical to `main`. In headless Chromium thirteen addresses, new and old, end on the right page, and no link on them leads to an older address.
- Worlds kept at the GitHub address are still there, and open with `?legacy=1` on `app/studio.html`. The handoff said that any old editor address would do; `editor.html?legacy=1` forwards to Vercel, where those worlds are not.
- The handoff still described a homepage with two links to Studio and no link to Pocket, and the skill's copy of it was one release behind and named GitHub Pages as the live site. Both are corrected. A test now compares the copy with the original and looks for older addresses in the pages and guides.

## v2.22.3 Flatten reaches the edge of the map, December 28, 2026

The user, about terrain that runs up the sides of a map: "once i get terrain running up the side of them its hard to even it out."

- **Preserve map edges is gone from Studio.** It was on by default and showed only with Flatten. It held the outer row and column still and feathered over four cells, so that flattening did not move the outline in 3D. Raise, Lower and Smooth never had it, so terrain could climb the side and Flatten, the tool that would take it down, could not.
- **Measured** on a ridge along one side of a flat map at 80, Soft, size 42, Strength 45%, 15 passes to a target of 80. Heights 0, 1, 2, 3 and 4 cells in from the edge: before, 129, 130, 132, 133, 133; with the option, 129, 88, 81, 80, 80; without it, 80 throughout. 15 passes of Smooth left the edge at 110.
- Pocket lost the same option on December 24, 2026, for the same wall.
- Saved maps are unchanged. A rim that is already there goes with Flatten along the side.
- **Checked:** in headless Chromium, mouse strokes raised a ridge along the left side of a new world to 133 at the edge, and Flatten took it to 80, level with the ground beside it, in 2D and 3D. The toolbox was looked at in both themes. **Not tried:** a real graphics card, or the desktop app.

## v2.22.7 Settling shorelines and cast shadows, January 1, 2027

- [#85](https://github.com/mopajazz/landwright/pull/85) fades thin films in the display buffer and reconstructs both sides of shallow banks. A test at sea 59 with 0.15-block shallows reproduced the staircase. A one-cell diagonal channel helped tune the coverage. Two controlled comparisons across depths 0.0049/0.0051 and 0.119/0.121 produced identical pixels within each pair.
- A single peak cast a dotted diagonal across flat sand because its shadow advanced two columns per row. Blending adjacent cast shadows closes the gaps while retaining full contrast behind broad ridges. The synthetic Node benchmark measured median full-grid shadow time of 2.10 ms before and 2.06 ms after. A 77 × 53 region took 0.11 and 0.13 ms respectively. These are CPU timings for the shadow calculation alone.
- 639 automated tests passed. Software-rendered comparisons covered the shoreline and peak cases. No changes to water physics, saved data or brush behavior in this release.

## v2.22.8 Pocket's Raise and Lower start at 25%, January 1, 2027

The user: "Match Pocket at 25%". Studio's had started there since v2.22.1; Pocket's still started at 45%.

- Raise and Lower start at 25% Strength in both apps, Smooth and Flatten at 45%. `startStrength` in `app/lw/sculpt.mjs` holds the numbers for both, and a test compares the two apps.
- **Measured** on flat ground, size 24, with Pocket's Rough brush: a one-second stroke lifts the land 9 blocks where it lifted 16, and holding still for two seconds 42 where it was 71.
- Pocket remembers a Strength for each tool. Where Raise or Lower was used before, it keeps the number it had, 45% included.
- Saved maps are unchanged.

## v2.23.0 River is drawn first and carved on release, January 1, 2027

The user: "sometimes i cant tell if im drawing uphill or downhill and the river bed reflects that." River carved under the hand and always ran from where the stroke began, so a line drawn uphill dug a trench. Design: [docs/superpowers/specs/2027-01-01-river-near-my-line-design.md](superpowers/specs/2027-01-01-river-near-my-line-design.md).

- **Draw in either direction.** An end in the open sea is the mouth, otherwise the lower end. The same line makes the same river from both ends.
- **A ribbon shows the river first.** Blue runs by itself, amber has to dig, ripples move the way it will flow, and a pale pool shows where a lake will form. The map changes on release, when the river carves itself from source to mouth in 0.9 seconds. Esc drops the line.
- **Follow terrain** (D/E, default 25%) is how far the river may leave the line to find a hollow or valley; the user chose "Stay near my line". Width keeps W/S. Carve depth follows the width, and can be set by hand under Advanced.
- Ridges are cut through whatever their height, down to the Seabed floor, which the finishing steps now respect too. Before, a ridge over 16 blocks held the water back.
- **Measured** on five synthetic valleys with a careless line at Width 24: with Follow terrain at 0% the deepest cut averages 16.8 blocks and 57% of the river is amber; at 25%, 9.0 blocks and 15%; at 60% and 100% about the same as 25%. Planning takes about 3 ms at Width 24 and 30 ms at Width 120 for a line of about 250 blocks; very long scribbles at a large Width take up to half a second, and the ribbon then follows with a delay.
- **The ribbon doesn't include what the water does afterwards**, which is as before. On four synthetic slopes at Gentle, twelve seconds after release the bed lay 4.8 to 8.0 blocks down on average (4.7 to 9.7 in v2.22.8), of which the river itself cut about 2. A hollow 10 blocks across, 8 deep, filled with that soil in both versions; one 52 across would fill with water in about four minutes.
- Saved maps are unchanged, and rivers are saved the way they were. Pocket keeps its own River.
- **Checked:** in headless Chromium with software graphics, the ribbon and the carved river in 2D and 3D, both themes, by mouse and by touch, and with reduced motion. In the test page, rivers drawn from the sea up through three valleys, across a 60-block ridge and up to a lake carried water along their whole length after eleven seconds, and one undo put everything back. **Not tried:** a real graphics card, a real touch screen, or the desktop app.
