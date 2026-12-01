# Reactive water and carving: research and proposal

**Date:** December 1, 2026 · **Status:** Stage 1 implemented on December 1, 2026 (spill margin, corner connections, finished cuts, faster 8-neighbor poured water) together with post-release carving, which the user chose from decision 3. Stage 2 (one water field with momentum, sources saved instead of water, visible refill on reopen) implemented the same day; see `docs/release-history.md`. Stage 3 (edit-window erosion with an intensity setting, slumping, muddy water) and decision 4 (creeks as flowing sources) implemented the same day. Stage 4's animated relief (eased terrain changes and a wet sheen on risen ground) was implemented the same day; the uplift mode and a GPU port are still proposals.

The user's direction: every change to the world should feel reactive and alive, "almost to an extreme". Water should flow through any gap you make, canyons should carve, and mountains should rise. They would rather turn carving intensity down than have a small gap that water refuses to cross.

This document describes how water and carving work now, why they sometimes feel inert, what the graphics and geomorphology literature offers, and a staged plan.

## 1. How it works today

Landwright has **three separate water systems** and one erosion routine. None of them knows about the others, except through the bed heights.

| System | Module | Model | Notes |
| --- | --- | --- | --- |
| Sea | `reactive-water.mjs` | Binary flood fill from the map edge through cells with `bed < sea`, 4-neighbor. A timed front (`advance`, about 24 cells/s, √depth speed) animates new coverage. | Level is always exactly sea level. No volume, no velocity. |
| Poured water / springs | `water-dropper.mjs` `createPouredWater` | Finite-volume height diffusion: each cell sends `0.12 × head` to lower 4-neighbors, about 33 steps/s (3 steps every 90 ms). | Conserves volume. No momentum, so it creeps instead of rushing. |
| Creeks and old rivers | `routes.mjs`, `river-wand.mjs` `creekRoute` | Static surface along a saved polyline (`level` never rises downstream). | Cannot spread. This is deliberate ("one pass never floods"). |
| Erosion | `river-wand.mjs` `erodeStep` | While a River stroke is held: water with a surface drop > 0.04 cuts up to 0.05 per step × depth × drop. Sediment moves to the lowest neighbor and settles where flow slows. | **Only runs during River strokes.** Raise, Lower, Land and Smooth never erode, and nothing erodes after release. |

### Why a "mild gap" blocks water

1. **The sea needs strict `bed < sea`.** A channel whose floor sits 0.05 blocks above sea level is a wall. The Lower brush eases off near the floor, and the slope limiter pulls cuts back, so a cut often ends just above sea level. The user sees a channel and the water sees a dam.
2. **4-neighbor connectivity.** A channel that only touches diagonally, or a one-cell-wide channel drawn at 45°, has corners that block both the sea flood and the poured water.
3. **No momentum.** Poured water only moves downhill by its current head, so it never surges over a lip, never runs up the far bank of a bend, and slows to a creep as heads equalize. That reads as syrup, not water.
**Checked on December 1, 2026** with `createReactiveWater` on a 64² test world: a sea strip at the left edge, a dry basin at bed 40, and a channel between them.

| Channel | Basin floods? |
| --- | --- |
| Straight, floor 61.9 (0.1 below sea) | yes |
| Straight, floor 62.05 (0.05 above sea) | **no** |
| 45° one cell wide, floor 50 (12 below sea), cells touching only at corners | **no** |

4. **The systems don't hand off.** Poured water that reaches the sea is deleted (`drainToSea` × 0.35 per step). The sea never rises into poured water, and creeks never feed either.

### Why carving feels mild

- Erosion is local to the River brush and stops on release, so a canyon only deepens while you hold the mouse.
- Cuts are capped at 0.05 per step, and water depth is capped at 2 in the formula, so even a torrent barely cuts.
- Nothing slumps. A cut leaves vertical-ish walls exactly where the brush went; there are no collapsing banks, scree or talus fans.
- Raise and Lower ignore water entirely. Raising a ridge across a river doesn't dam it, and lowering a valley doesn't draw water into it until the sea flood or the diffusion catches up.

## 2. What the literature offers

### Shallow water with virtual pipes (the core upgrade)

[Mei, Decaudin and Hu, *Fast Hydraulic Erosion Simulation and Visualization on GPU* (PG 2007)](https://core.ac.uk/download/52631892.pdf) is the standard interactive method. Each cell stores water depth `d` and an **outflow flux** to each of its 4 neighbors, through "virtual pipes" (from O'Brien and Hornus, 1995). Each step:

1. Add water from sources (rain, springs, droplet, sea boundary).
2. Update each pipe's flux: `f ← max(0, f·damping + dt·A·g·Δh / l)`, where `Δh` is the difference in *water surface* (bed + depth). Scale all four down if they would drain more than the cell holds.
3. Update depth from net flux in and out.
4. Derive a velocity field from the fluxes.
5. Erode and deposit by **sediment capacity**: `C = Kc · sin(slope) · |velocity|`. If the carried sediment is below `C`, the water picks up `Ks·(C − s)`; above it, it drops `Kd·(s − C)`.
6. Move sediment along the velocity (semi-Lagrangian advection). Optionally evaporate.

The **flux persists between steps**, which is what we lack. That persistence is momentum: water surges, overshoots, sloshes back, runs over lips and fills a basin with a visible wave instead of seeping. It is still only a handful of float operations per cell per step and runs fine on a CPU at our grid sizes (see §4).

[Štava et al., *Interactive Terrain Modeling Using Hydraulic Erosion* (SCA 2008)](https://www.cs.purdue.edu/cgvlab/www/resources/papers/Stava-2008-Interactive_Terrain_Modeling_Using_Hydraulic_Erosion.pdf) builds directly on this for **interactive editing**, which is exactly our case. Two ideas are worth taking:

- **Two erosion modes.** Slow water erodes by *dissolution* (wide, soft, lake-bed smoothing), and fast water by *force* (sharp, deep canyon cutting). Mixing them gives both meandering lowland rivers and steep gorges from the same brush.
- **Editing tools on a live simulation**: forming rivers, drying flooded areas and adding obstacles while the water runs. Their GPU version runs at 20+ fps on 2048×1024 grids with four material layers.

### Thermal erosion: banks that collapse

[Musgrave, Kolb and Mace, *The Synthesis and Rendering of Eroded Fractal Terrains* (SIGGRAPH 1989)](https://history.siggraph.org/?p=119354) introduced **thermal erosion**. Wherever the slope between neighbors exceeds a *talus angle*, material slides from the high cell to the low one. It is cheap and local, and it is what turns a knife-cut trench into a canyon with slumped walls and scree at their feet. Run it only where the user just carved, or where water just cut, so it reads as a reaction rather than global smoothing. The talus angle could differ by material: Bedrock holds steep walls, Sand slumps quickly.

### Depression handling: never leave a "digital dam"

[Barnes, Lehman and Mulla, *Priority-Flood* (Computers & Geosciences, 2014)](https://ar5iv.labs.arxiv.org/html/1511.04463) floods a heightmap inward from its edges with a priority queue. In one pass it gives every cell its **spill level**: the lowest water surface at which it would drain to the edge. The same paper's carving variant cuts the lowest outlet through dams instead of filling behind them. Two uses here:

- Replace the strict `bed < sea` flood with a spill-level test plus a small **spill margin** (say 0.25 blocks). A cut that ends 0.05 above sea level then still lets the sea in. That margin is the "I would rather dial back carving than have a gap" setting, made explicit.
- A cheap, exact preview of where a lake *will* fill and where it will overflow, so water can be told to rise toward that level quickly instead of diffusing there slowly.

### Large-scale uplift and erosion (for "mountains rising")

[Cordonnier et al., *Large Scale Terrain Generation from Tectonic Uplift and Fluvial Erosion* (Eurographics 2016)](https://hal.archives-ouvertes.fr/hal-01262376) uses the geologists' **stream power law**: erosion ∝ `drainage area^m × slope^n`, balanced against a painted uplift map. It runs in seconds, not frames, so it isn't a per-dab model. It suggests a different Raise: paint *uplift* and let rivers cut the rising land into ridges and valleys, so mountains grow with drainage already carved into them. That would be a new tool or mode and a product decision, not a tuning change.

### Browser precedent

Evan Wallace's [WebGL Water](https://madebyevan.com/webgl-water) ([source](https://www.github.com/evanw/webgl-water/blob/master/water.js)) and [SKUNAMI.js](https://github.com/gijs/skunami.js) (which has a GPU pipe-model water type) show heightfield water running in the browser with ping-pong float textures. Landwright's renderer is **WebGL 1** (`gpu-terrain.mjs`) with no float render targets, so a GPU simulation would need WebGL 2 with `EXT_color_buffer_float`. That is a real step, so the plan below starts on the CPU.

## 3. Proposal, in stages

### Stage 1: water goes through every gap you make (small, low risk)

- **Spill margin for the sea.** Treat a cell as open to the sea when `bed < sea + margin`, and flood with 8-neighbor connectivity, so diagonal channels count. The margin defaults to around 0.25 blocks. The rendered surface stays at sea level; only connectivity changes.
- **Make Lower and Land honour it.** When a stroke ends within the margin of sea level next to the sea, finish the cut to just under sea level, using the same feathered trim `creekRoute` already uses. The user drew a channel, so give them one.
- **Faster poured water.** Raise the substeps from 3 per 90 ms to the per-frame budget we can afford, and add 8-neighbor flow. This is a tuning change and can be measured.
- **Tests:** channel floors at sea + 0.05, 45° one-cell channels, diagonal-only contacts, and a 512² timing budget.

### Stage 2: one water field with momentum (the main upgrade)

- Replace the sea flood and poured water with **one virtual-pipe field**. The sea becomes a boundary condition: edge cells are held at sea level, and the sea enters through the same pipes as everything else, so a breached basin floods with a visible surge.
- Creeks stay as saved route records, but they *feed* the field as sources at their head instead of sitting as static water. This needs care with "one pass never floods", probably through a capped source rate.
- Raise now **dams** water (the surface backs up and overflows the new ridge's lowest point). Lower now **draws** water in. Neither needs special code: the field reacts to the bed.
- **Rendering:** water depth and velocity go into their own texture (as `oceanMap` already does), updated every frame without rebuilding the ground texture. Velocity drives foam on fast water and streaks along the flow. Depth drives colour.
- **Saving:** this is the hard decision. Today poured water is saved as authored depth, the sea is derived, and the handoff forbids saving derived water. Options:
  - (a) Save nothing. Reopening a map recomputes water from sources, so it starts empty and refills on load, visibly.
  - (b) Save the settled depth field, like poured water today.
  - Option (a) fits the existing rule and "alive" better; (b) reopens exactly as left.

### Stage 3: water carves, banks collapse (the "extreme" part)

- **Sediment-capacity erosion** (Mei) on the shared field, with Štava's dissolution versus force split. Fast water digs canyons and slow water levels lake beds. Carried sediment tints the water brown and drops as fans and deltas where it slows. The current `erodeStep` is a simplified version of this and would be replaced.
- **Thermal slumping** after every carve, and wherever water cut, with a talus angle per material.
- **An "Erosion" intensity dial** in World Settings (Off · Gentle · Lively · Wild), and a per-brush strength for River. This is the dial the user asked for: carving can be turned down, but water keeps flowing through every gap.
- **Undo semantics.** Erosion edits authoritative bed heights. While a stroke is held, its erosion belongs to that stroke's undo step, as it does now. The question is what happens *after* release:
  - (i) Water keeps eroding for a few seconds, and that is folded into the same undo step until the water settles.
  - (ii) Erosion stops on release, and only water keeps moving.
  - Option (i) is more alive; (ii) is more predictable.

### Stage 4: "mountains rising" and scale

- **Animated relief.** Raise eases each dab toward its target over roughly 150–250 ms instead of jumping, and slumps when it gets steep, so land visibly heaves up. This is cheap and independent of water.
- **Uplift mode** (optional, after Stage 3). Paint uplift and let stream-power erosion cut drainage into the rising land.
- **GPU port** (WebGL 2 + float targets), only if 512² misses its frame budget on the CPU.

## 4. Feasibility and cost

- **CPU cost.** A pipe-model step is about 30–40 float operations per cell. At 256² (65,536 cells) that is roughly 1–2 ms in JavaScript with typed arrays; at 512², roughly 5–8 ms. Two to four substeps per frame fit at 256². 512² would need a Web Worker or fewer substeps, and 512² is already marked experimental. These are estimates to measure, not measurements.
- **Rendering** is the bigger risk. Today a water change can trigger `refresh()`, which rebuilds the full ground texture. Stage 2 has to move water into its own per-frame layer first, in 2D, in the WebGL 3D view and in the Canvas 3D fallback.
- **Headless tests** keep working: the field is plain typed arrays, just like `reactive-water.mjs` and `water-dropper.mjs` today.

## 5. Decisions needed from the user

1. Stage 1 first (spill margin, finish near-sea cuts, faster poured water), then decide on Stage 2? Or go straight to the unified field?
2. When a map reopens, should its water be recomputed and refill visibly (a), or reopen exactly as saved (b)?
3. After you release a stroke, should water keep carving for a few seconds within the same undo step (i), or should carving stop on release (ii)?
4. Should creeks become real flowing sources, even if one River pass can then flood a flat meadow (capped, and controlled by the intensity dial)?
5. Should "mountains rising" mean animating Raise (Stage 4, cheap), a new uplift mode, or both?
