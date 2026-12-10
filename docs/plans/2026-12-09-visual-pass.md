# Visual pass: lighting, water, strata, detail and carving

**Planned:** December 9, 2026, with the user. **Status:** Phase 0 done (December 10, 2026; results in `docs/release-history.md`, *River stroke baseline*): the ground repaint dominates, so Feature 2 is next. Feature 2 step A (cache `2.19.1`): shadows and AO baked on the CPU in `ground-light.mjs`, shared with the coming shader; step B moves the lighting into WebGL. Written against `c5bffd8` (v2.19). Working copy kept in the user's Claude Doc "Landwright visual pass"; this file is the repository copy. Reference: the user's "Deep Time" geological simulator artifact (single-file WebGL 2 erosion sim) is the model these features borrow from.

## Why Deep Time feels better

Deep Time runs its water and erosion on the GPU about 240 times a second and does all of its lighting per screen pixel. Landwright runs both on the CPU, at about 67 erosion steps a second inside a small edit window, and bakes its lighting into a painted image. That gap explains most of the difference. The diagnosis below comes from reading `main` at `c5bffd8` (v2.19, Dec 9, 2026); the timings are estimates until Phase 0 measures them.

**Why carving feels sluggish**

- **Few erosion steps, and only in a short window.** `app.mjs` ticks water every 30 ms with at most 8 water steps and a fixed `EROSION_STEPS=2`, so about 67 erosion steps a second. Erosion only runs during the stroke and a few seconds after. Deep Time runs its whole grid about 240 times a second and never stops.
- **Small cuts per step.** `erosion.mjs` caps a cell at `MAX_CUT=.08` per step at power 1, and the default level is Gentle (power 0.5). A canyon has to be drawn on purpose rather than watched forming.
- **Every change repaints on the CPU.** Each edit re-runs `renderEarthen` over the changed rectangle at 4 raster pixels per block, then uploads it as a texture. The 512 profile in `docs/terrain-resolution-512.md` already shows 2D Raise at 33–50 ms a frame.
- **Cutting reveals nothing new.** Ground colour comes from painted materials, so a carved channel shows the same material, only shaded deeper. In Deep Time the rock colour depends on depth, so every cut exposes new layers and the eye reads it as a reward.
- **The relief spring adds about 1.5 s of easing.** `relief.mjs` lets land heave toward its target. It's charming, but it delays the response to a stroke.

**Why it looks lower-res**

- **Lighting is a single slope term baked into colour.** `earthen.mjs` lights each cell with `clamp(1 + (r-l+d-u)*.055, .47, 1.4)`, a finite-difference tilt toward the sun. There are no cast shadows in the main view (only 5 taps at close zoom in `terrain-detail.mjs`), no ambient occlusion and no sky light.
- **The math runs in display colour space with no tone curve.** Highlights clip and shadows go muddy instead of rolling off.
- **The 3D view is WebGL 1 and just shows the painted image.** `gpu-terrain.mjs` samples `u_texture` and adds a little noise and haze. Light never meets a surface normal in the shader.
- **Detail is colour noise, not surface.** `terrainDetail()` changes brightness, so it reads as speckle. Deep Time bends the normals, so light catches bumps that aren't in the mesh.

Landwright is a map instrument, not a diorama, and some of Deep Time does not belong in it. The features below carry over the parts that make sculpting feel alive and the map look sharp, without changing what the app is.

## Ground rules for the agent

Work inside the repo's own working agreement (`handoff.md` §1): this plan adds features but does not change how the project runs.

- **Start from the latest ****main**** and ****handoff.md****.** This plan was written against `c5bffd8`. If they disagree, the repo wins, and this plan gets a note.
- **One branch and PR per feature.** Run `npm test` before each PR. Update `handoff.md` in place and add measurements to `docs/release-history.md`. Bump the cache revision as the repo already does.
- **No build step, no runtime packages.** Static ES modules on GitHub Pages, and the desktop Electron shell must keep working.
- **Keep a fallback.** Today a Canvas renderer covers missing WebGL. New WebGL 2 paths must detect support and fall back to the current look, not to a blank map.
- **Art direction belongs to ChatGPT/Codex.** These features are rendering machinery (Claude's lane), but colours, strata palettes and detail strength are look decisions. Ship them as tunable constants with a neutral default, and flag them for Codex and Jamie in the PR.
- **Respect the preserved decisions in §3:** eight tools, no Walk, no Living World, no ambient animation, the "terrain decides" model, and if it's vague, it goes. Animated water or always-on erosion would reopen settled decisions, so they're questions for Jamie at the end, not defaults.
- **Never save derived data.** Lighting, shadows, strata and detail are computed from heights and paint. Nothing new goes into project files.

## Build order and cost

Build lighting first: it gives the biggest visible gain, and it removes CPU work that the carving feel depends on. The full GPU simulation comes last, as a separate spike, because it touches undo, saving and every tool.

| Order | Feature | Cost | Payoff | Risk |
| --- | --- | --- | --- | --- |
| 0 | Measure a River stroke | Small (1 session) | Tells you where the frame time goes | None |
| 1 | **2 · Per-pixel lighting on the GPU** | Medium (2–3 PRs) | Very high: shadows, AO, crisp at every zoom, less CPU work per edit | Two renderers to keep in sync |
| 2 | **5 · Camera finish** | Small (1 PR, rides on 2) | High: tone curve, no clipped highlights | Low; must not muddy the parchment view |
| 2b | **6 · Water that arrives gracefully** | Medium (2 PRs, rides on 2) | Very high: the payoff Jamie picked, rush then stillness | Must never move without a gesture |
| 3 | **3 · Rock as a formula (strata)** | Small–medium (1–2 PRs) | High for carving: cuts reveal layers | Art-direction call on palettes |
| 4 | **4 · Micro-detail, and detail at export** | Medium (2 PRs) | Medium on screen, high for 4K/8K prints | Can look noisy if overdone |
| 5a | **1a · Carving tune-up on the CPU** | Small (1 PR) | Medium: faster, deeper cuts now | Can over-carve; keep it per level |
| 5b | **1b · Water and erosion on the GPU** | Large (spike, then 3–5 PRs) | Very high: Deep Time's feel, bigger grids | Touches undo, saving, picking, forests |

Features 2 and 5 can ship together. 1a is cheap and can go out any time after Phase 0, before or after the visual work.

## Phase 0: measure a River stroke

Measure before changing anything: the diagnosis above is read from code, not timed. Commit the numbers to `docs/release-history.md` so every later PR is compared against the same baseline.

1. Use the setup the 512 study already used: headless Chromium, 1440 × 900, DPR 1, three fresh-tab runs.
2. Worlds: Breath of the Mild at 4K (256) and 8K (512), seed 42, erosion on Gentle and on Wild.
3. Script one River stroke about 60 blocks long down a slope, then 5 s of release.
4. Time each part of a frame with `performance.now()` marks: water steps, `erodeSession`, `slump`, `relief.step`, `renderEarthen` plus texture upload, and `draw`. Report the median and p95 per part, and frame intervals over 20 ms.
5. Also record how deep the channel is after 5 s (minimum bed along the stroke against the start). That is the carving-speed number 1a and 1b are judged on.

**Done when** the table is in `release-history.md` and says which part dominates. If `renderEarthen` dominates, Feature 2 also fixes much of the sluggishness. If erosion dominates, do 1a early.

**Result (December 10, 2026).** Done: see *River stroke baseline* in `docs/release-history.md` and `studies/river-stroke-profile/`, whose script every later PR reruns. The ground repaint (`renderEarthen` and its colour pass) dominates: about 36% of the main thread during a 4K stroke and about 60% at 8K, against 8–9% for water and 2–4% for erosion. Erosion gets fewer steps than estimated (23 a second during a 4K stroke, 42 after release, about 4 at 8K) because its ticks ride on starved frames. River strokes never use the relief spring, so 1a.5 needs no change. Measured in a cloud container without a GPU; rerun on the M5 for absolute numbers before the 1b gate.

## Feature 2: per-pixel lighting on the GPU

Move lighting out of the painted image and into a shader, so the CPU paints only colour (albedo) and the GPU lights it per screen pixel. Cost: medium, 2–3 PRs. This is the main reason Deep Time stays sharp up close, and it takes the shading math off the CPU on every stroke.

**What changes**

1. **Albedo only from the CPU.** In `earthen.mjs`, stop multiplying by `light` when the GPU path is active, and keep the old multiply for the Canvas fallback. Everything else `renderEarthen` does (materials, wetness, character dials) stays.
2. **Height on the GPU.** Upload bed height as an `R32F` texture on WebGL 2 (`R16F` if float isn't renderable). On WebGL 1, reuse the 16-bit RG packing from `packTerrainDetail`. Upload only the dirty rectangle, as the colour texture already does.
3. **A bake pass at grid resolution** (one texel per block) into an `RGBA8` texture with linear filtering: RG = surface slope, B = sun shadow, A = ambient occlusion. Port Deep Time's `bakeA`:
    - Shadow: march about 24 steps from each cell toward the sun, growing the step each time (`t = t*1.16 + .8`). Keep the softest result, as `min(sh, (h + sunY*t + bias - h(p))*k / t)`.
    - AO: 8 directions at 2 radii (2.5 and 7 blocks). Count how far the ground rises above the cell, then turn that into `1 / (1 + occlusion*.5)`.
    - Re-bake only the dirty rectangle, plus a margin down-sun as long as the longest shadow (about 40 blocks). A shadow cast into untouched ground must still update.
4. **One lighting function** shared by the 2D ground and the 3D drape: `albedo_linear × (sun × max(N·L, 0) × shadow + sky × (.4 + .6 N.y) × AO + small warm bounce)`. Normals come from the baked slope, scaled by the world's vertical scale (`verticalScale` in `terrain3d.mjs`) so 2D and 3D agree.
5. **Draw the 2D ground with WebGL.** Today `draw()` composites Canvas 2D images (`groundMap`, forest, `mapDetail`, ocean). Make the ground layer a WebGL canvas in orthographic top-down view, using the same shader. Keep forest, ocean, shapes and routes as they are for now. The current `mapDetail` overlay becomes part of this layer.
6. **Upgrade ****gpu-terrain.mjs**** to WebGL 2 where available**, keeping the WebGL 1 path and the Canvas fallback.

**Step A, as built (December 10, 2026).** The bake (3) runs in JavaScript (`ground-light.mjs`), not as a GPU pass: it is testable in Node, works on WebGL 1 and the Canvas fallback, and its incremental cost is a few milliseconds. It already lights the CPU-painted ground, so every consumer (2D, 3D, preview, downloads) shows shadows before the shader exists. Step B uploads its shadow and AO texture and does item 4 per pixel. The calibrated model leaves out the tilted sky term for now (see `GROUND_LIGHT`).

**Keep as it is:** Parchment view (it has its own look), the diagnostic Height and Biome views, the sun direction (reuse `SUN` from `earthen.mjs`), and image exports. Exports should use the new lighting once it ships; add that in the same PR series.

**Calibrate to today.** Pick sun and sky strengths so a mid-slope cell in Breath of the Mild matches today's brightness within about 5%. The change should read as "the same map, now with real shadows", not a new palette. Put before-and-after screenshots at fit zoom and at 16 px per block in the PR.

**Done when**

- Shadows fall down-sun from ridges in both 2D and 3D, and a stroke updates them live.
- No visible blocks at 16 px per block.
- The Phase 0 River stroke is no slower, and `renderEarthen` time per frame drops.
- A test bakes a cone and checks that the down-sun flank is darker than the up-sun flank.
- `npm test` passes; WebGL 1 and Canvas fallbacks still draw.

## Feature 5: camera finish

Finish the lit colour the way a camera does: linear light, a filmic tone curve, then display gamma. Cost: small, one PR on top of Feature 2. This keeps bright sand and snow from clipping and lifts shadows without muddying them.

1. **Light in linear space.** Convert albedo from sRGB to linear before lighting (`c*c` is close enough, as Deep Time uses), then convert back.
2. **Tone curve.** Use the ACES fit Deep Time uses: `c = (c*(2.51c + .03)) / (c*(2.43c + .59) + .14)`, then `pow(c, 1/2.2)`. Add one exposure constant and calibrate it with Feature 2's brightness check.
3. **Anti-aliasing.** In 3D, request MSAA (4× on WebGL 2 through a multisample renderbuffer). The 2D top-down view gets enough from linear filtering.
4. **Aerial haze in 3D only:** keep the existing haze, but apply it in linear space before the tone curve.

**Leave out for now:** bloom, vignette and film grain. They suit Deep Time's documentary look, but on a map they read as effects, and grain would show in exports. List them in the PR as options for Codex and Jamie.

**Done when** a bright sand or snow area keeps visible texture instead of going flat white, screenshots before and after are in the PR, and exports match the screen.

## Feature 6: water that arrives gracefully

Water moves only as the answer to a gesture, then comes to rest. Nothing moves on a clock (Jamie, Dec 9, 2026). This is the rule that separates it from Living World, which failed because its motion belonged to a world clock, as in WorldBox, rather than to the hand. Cost: medium, 2 PRs. It goes right after Features 2 and 5, because it uses their lighting shader. The goal is water with the same arc as Raise: a rush, a slosh, then stillness you can see.

**Today** (`writeWater` in `water-field.mjs`) water is a CPU image at one pixel per block, stretched onto the map. Colour deepens linearly to 65 units of depth. Opacity reaches full at only 0.1 blocks deep, so shorelines are effectively hard, and when zoomed in they follow block edges. It already has a mud tint from suspended sediment, speed foam, and a dark wet sheen on ground that just rose out of water. All of it is flat colour with no light.

**What changes** (everything is driven by the water field's state; no time uniform anywhere):

1. **Water in the Feature 2 shader.** Upload `depth`, `speed` and `sediment` as a float texture at grid resolution with linear filtering. Upload only the awake region each tick, as `field.awake` already tracks.
2. **Smooth shorelines.** Per pixel, compare the interpolated water surface (bed + depth) with the interpolated bed. Draw water where the surface is higher, with a soft edge over about a quarter block. Shorelines become curves instead of block steps at any zoom.
3. **Depth by absorption.** Replace the linear tint with Beer–Lambert absorption over the lit ground: `ground × exp(−depth × (.60, .17, .11))`, plus a little deep-water colour (Deep Time's `ab` and `under`). Shallows show the bed through them, and depth deepens smoothly.
4. **A surface that catches light.** Take the water-surface normal from the gradient of bed + depth. Add Fresnel sky reflection and a tight sun highlight. A surge front has a steep surface, so it catches the light on its own. No ripple texture and no scrolling.
5. **A leading edge.** Where water is thin and the surface slopes steeply, draw a bright lip at the front and a darker wet band just behind it. This reads as water running onto dry ground, and it moves only because the simulation moves.
6. **Foam as texture, not blocks.** Threshold world-anchored noise (fixed in place, never scrolling) by `speed`, so fast water shows broken white that follows the flow cells rather than square blotches.
7. **Visible rest.** As `speed` falls toward zero, fade the mud out and strengthen the reflection, so a settled lake goes glassy. Arrival and rest become two different looks.
8. **Keep the existing wet sheen** for ground rising out of the sea, moved into the shader so it gets the same smooth edge.

**Keep as it is:** the simulation (`STRAIGHT`, `DIAGONAL`, `CARRY`), the 3D water surface (`surface` output), and the Canvas fallback, which keeps using `writeWater`. If a surge reads too slowly once it looks right, that's a simulation question for 1a or 1b, not this feature.

**Done when** a River stroke on Breath of the Mild, filmed at 16 px per block, shows a bright front running down the channel, muddy fast water, then a glassy pool within a few seconds. A still lake left alone shows no motion at all. Screenshots and a short screen recording go in the PR.

## Feature 3: rock as a formula

Give the ground underneath a layered rock colour that is a function of elevation, and show it wherever the terrain is steep. Cost: small to medium, 1–2 PRs. A carved channel or a cliff then reveals bands at any zoom, which is the visual reward that makes Deep Time's carving satisfying. It fits Landwright's "paint intent, terrain decides" model: you paint grass, and a steep cut shows rock anyway.

**3a · Strata colour (shader only)**

1. Port `slayer(y)` and `swarp(uv)` from Deep Time's `STRATA` block into a GLSL module beside `terrain-detail.mjs`. The colour depends on `height + warp(uv)`, banded every few height units, with a slow random walk between a handful of rock tones and a darker bed line at each band's base.
2. Blend weight = `smoothstep(lo, hi, slope)` × (1 − forest canopy) × (1 − water). Flat painted ground keeps its material; steep faces show rock.
3. Per-material behaviour: Bedrock and Scree always show strata. Sand and soil materials show them only past a steeper threshold. The tones come from a small palette table, so Codex can tune it per biome later.
4. Light it with Feature 2, so bands pick up shadows and AO.

**3b · Hard and soft bands (optional, CPU, small)**

Let the same band function set how fast rock erodes: `erosion.mjs` multiplies its cut by a per-band hardness, as Deep Time's `erod(layer)` does. Hard bands then stand as ledges and small falls inside a carved channel. It's one function shared by JS and GLSL (keep a JS copy with a test that both give the same band at sample heights). Gate it behind Lively and Wild so Gentle stays predictable.

**Keep out:** no new paint material, no saved data, no change to `talusSlope` defaults in 3a.

**Done when** a River cut 20+ units deep through grassland shows banded walls in 2D and 3D. A flat painted meadow looks as it does today. The palette sits in one exported constant, flagged for Codex.

## Feature 4: micro-detail, and detail at export

Add surface detail finer than the grid by bending the lighting normals per material, then use the same detail to make 4K and 8K downloads genuinely sharp. Cost: medium, 2 PRs. On screen it's the difference between speckled colour and ground that catches light. In exports it replaces the current "enlarged from the map, softer up close" caveat.

**4a · Detail normals on screen**

1. Turn `terrainDetail()` from a brightness offset into a normal perturbation: sample value noise at about 2.7× the block frequency, take its two differences, and add them to the normal before lighting (Deep Time's `uDet` block).
2. Strength depends on material and slope: rock and scree strong and craggy, soil medium, sand a soft ripple aligned across the slope, grass and forest weak. Scale by `(.3 + 2.2 × (1 − N.y))` so steep faces get more, as Deep Time does.
3. Fade detail with zoom: none at fit zoom (it would alias), full by about 8 px per block. Use the existing `u_detailAmount`.
4. Keep a small amount of the current colour grain. Detail should change light, not repaint the material.

**4b · True-resolution exports**

1. Render map downloads offscreen with the Feature 2 shader at the target size, in tiles of 2048 × 2048, so an 8K map never needs one 268 MB buffer.
2. Sample height with a bicubic (Catmull-Rom) filter, so slopes stay smooth when one block covers 16 pixels at 8K.
3. Paint albedo per tile at export resolution. `renderEarthen` already takes a `resolution`: call it per tile at full output size instead of enlarging the 4× screen raster. Its stones and textures are procedural, so they gain real detail. Run it in a worker if a tile takes over about 200 ms.
4. Apply 4a's detail at full strength, since the export is the final close-up.
5. Show progress in Worlds while it renders, and keep the 1024/2048/4096/8192 sizes as they are.
6. Then reword the New world help line under 8K (`SIZE_PIXELS` in `app.mjs`). Jamie chose today's wording, so propose the new line in the PR rather than changing it silently.

**Done when** an 8K Breath of the Mild download, cropped at 100%, shows stone and rock detail rather than enlarged pixels. A 4K download finishes in under about 10 s on the M5, and the screen at fit zoom looks unchanged.

## Feature 1: simulation speed and resolution

The carving feel comes from how many erosion steps run each second, not from how the map is drawn. Do a cheap CPU tune-up now. Treat a GPU port as a separate spike with a go/no-go gate.

**1a · Carving tune-up on the CPU (small, 1 PR)**

1. **Time-box erosion like water.** Replace the fixed `EROSION_STEPS=2` with as many steps as fit in a budget (start at 4 ms, at most 8 a tick). A short stroke on a small box then gets 3–4× the steps, and a whole-map surge still slows instead of stalling. Keep a test that carving depth per second doesn't depend on machine speed beyond the cap.
2. **Retune the levels.** Give Lively and Wild a higher `MAX_CUT` and capacity, so a slow stroke on Wild visibly cuts a gorge within the window. Leave Gentle as the user chose it.
3. **Keep the window open while water is still cutting.** End it when total bed change per tick drops below a threshold, capped at 8 s, instead of a fixed few seconds. Undo still treats the stroke and its aftermath as one step.
4. **Mud is already there.** `writeWater` already tints water by suspended sediment. Its better-looking version is part of Feature 6, so leave it out of 1a.
5. **Relief easing:** measure it in Phase 0. If it's a large part of the delay, shorten it for River strokes only and keep the heave for Raise and Lower, which Jamie liked. *(Phase 0: River strokes write the bed directly and never ease, so there is nothing to shorten.)*

A Web Worker would take erosion off the main thread. GitHub Pages can't send the headers that `SharedArrayBuffer` needs, though, so it would copy buffers every tick. Try it only if Phase 0 shows erosion itself blocking frames.

**1b · Water and erosion on the GPU (large; spike first)**

Port `water-field.mjs` and `erosion.mjs` to WebGL 2 fragment passes with ping-pong float textures, as Deep Time does: flux, then water, then erode, then slump. Landwright's 8-pipe flux needs two `RGBA32F` flux textures.

1. **Spike in ****studies/gpu-erosion/** (the repo already has `studies/`): one page, one 512 world, River stroke only. Compare it against the CPU path on the Phase 0 metric.
2. **Gate:** go ahead only if carving depth after 5 s is at least 4× the CPU path at 512, with frames under 20 ms on the M5, and results look the same to the eye.
3. **Authority stays on the CPU between edits.** During the edit window the GPU owns the bed in the dirty box. When the window closes, read the box back (`readPixels` as float) into `heights`, so undo, saving, forests, start-waters and the tests keep working unchanged.
4. **Picking during a stroke:** read back a small height thumbnail every few frames, as Deep Time's `readPick` does with 64 × 64.
5. **Keep the CPU path** for WebGL 1, the Canvas fallback and the test suite.
6. If it holds, 512 (8K) stops being experimental, and 1024 becomes possible. That's a separate decision.

**Not in scope:** always-on erosion, rain, ice, lava or uplift. They're Deep Time's world, not Landwright's.

## Decisions for Jamie

The agent should ask before building any of these, because each one reopens a choice already made in `handoff.md`.

- [ ] **Erosion after the stroke.** Should Lively and Wild keep cutting until the water calms (1a.3), or keep the fixed short window?
- [ ] **Hard and soft bands (3b).** Should rock hardness shape what the river carves, or should strata stay colour only?
- [ ] **The 8K help line.** Once 4b ships, can the "softer up close" wording in New world change?
- [ ] **Go/no-go on the GPU spike (1b)**, after Phase 0 and 1a have shipped.

## Acceptance for the whole pass

- Each feature ships behind a WebGL 2 check, with the current look as the fallback.
- Every PR includes before-and-after screenshots of Breath of the Mild at fit zoom and 16 px per block, in 2D and 3D, plus the Phase 0 timing table rerun.
- `npm test` passes, with new tests for the bake (cone shadow), strata band parity between JS and GLSL if 3b ships, and time-boxed erosion.
- `handoff.md` §4 describes the new rendering. `docs/release-history.md` holds the measurements, and the tutorial and knowledge base mention any new setting.
- Nothing derived is saved: project files from before and after the pass load identically.
