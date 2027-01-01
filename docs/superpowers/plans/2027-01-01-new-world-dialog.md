# New world dialog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After the opening, **Keep shaping** opens a New world dialog; its choices become a real map in Pocket.

**Architecture:** `grid.mjs` names three canvases. The camera, edge, coast and shared terrain picture take any of them; Pocket keeps the open map's shape and kind as state. A small module runs the dialog and hands its answer to `first-land.mjs`, which asks Pocket to begin the world and then flies home as before.

**Tech Stack:** Static HTML/CSS/ES modules, WebGL 2, node:test with jsdom. No new packages.

**Spec:** docs/superpowers/specs/2027-01-01-new-world-dialog-design.md

## Global Constraints

- The opening is unchanged until the button is pressed: timing, look, text, one button reading `Keep shaping →`.
- Copy, exactly: `New world`; `Name`, placeholder `Untitled world`; `Shape`: `Square`, `Wide`, `Tall`; `What are you making?`: `World` “A whole planet”, `Continent` “One major landmass”, `Region` “A kingdom or campaign area”, `Local` “A valley or town”; `Start with Land`, `Start with Water`, `Cancel`. No digits in the dialog.
- Chosen beforehand: Square, Region.
- Square 256 × 256, Wide 375 × 256, Tall 256 × 375. Each side is 17k + 1, as the picture's tiles need.
- Square maps save byte for byte as before.
- Brush and Raise limit: World 12 / 120, Continent 18 / 155, Region as today (24 / 190), Local 44 / 250.
- Nothing is stored before a start is chosen.

## Review Focus

- Enter in the name field: must not start a Land world and wipe the island (Task 5).
- An island that ran off the square's edge: goes on past it on Wide and Tall, with no straight cliff (Task 4).
- Paint on a Wide map past cell 65,535: survives saving and reopening (Task 3).
- Undo after Start with Water on Wide: steps back through the opening's strokes at the new size (Task 4).
- Turning the phone, or its keyboard opening, with the dialog up: dialog and block both stay (Task 5).

---

### Task 1: Canvases, camera, edge and coast

**Files:** `app/lw/grid.mjs`, `pocket-camera.mjs`, `terrain3d.mjs`, `pocket-edge.mjs`, `pocket-coast.mjs`, `pocket-maps.mjs`; test `tests/canvas-shapes.test.mjs`

**Produces:** `CANVASES`, `canvasShape(size) -> 'square'|'wide'|'tall'|null`; `verticalScale` is `.325` for all three; `wholeMap(w,h,pitch,tools,size=256)`; `mapOnScreen` reads `camera.size`; `coastStroke(before,size,sea,remove)` with `size` a number or `{w,h,x,y}`, where x, y place its patterns (`origin`); `startHeights(kind,size)` takes either.

- [ ] Tests: heights and cells measure the same on the three canvases and older sizes are unchanged; `wholeMap` shows all four sides of each canvas clear of the bars at 390 × 844 and 1280 × 800; a stroke on `{w:375,h:256,x:-59,y:0}` moved by 59 equals the same stroke on the square, cell for cell.
- [ ] Implement, run `node --test tests/canvas-shapes.test.mjs tests/pocket-*.test.mjs tests/height-baseline.test.mjs tests/rectangle.test.mjs`, commit.

### Task 2: The shared terrain picture, and Studio

**Files:** `app/lw/landscape.mjs`, `studio-landscape.mjs`, `world-bridge.mjs`, `app.mjs` (the size check in `drawLandscape`); tests in `canvas-shapes`, `studio-landscape`, `pocket-to-studio`

**Produces:** `createLandscape(g,size=256)` with `.resize(size)`, which replaces everything sized by the map on the same graphics context; `castShadowRow(bed,y,left,right,out,cols=256)`; `overhead(t,w,h,size=256)`; `fromStudio` and `toStudio({...,size})` for any canvas.

- [ ] Tests: cast shadows on a wide row; `overhead` under the brush on Wide; a Wide and a Tall map go to a project with `width`/`height` and back unchanged; 300 × 200 is still refused.
- [ ] Implement with the map's size as a uniform in the shaders, run the named tests, commit.

### Task 3: Pocket keeps a map's shape and kind

**Files:** `app/lw/pocket.mjs`, `app/lw/world-kinds.mjs` (new); test `tests/pocket-shapes.test.mjs`

**Produces:** `KINDS`, `kindOf(name)`; saved maps carry `shape` and `kind` only when not square or region; brushes of other kinds live in `localStorage['pocketBrushes-'+kind]`.

- [ ] Tests: a saved Wide map opens wide, draws past column 255, keeps paint past cell 65,535 and saves again the same; a square map's saved text has neither key; Local opens with size 44 and Raise limit 250 and leaves `pocketBrushes` alone.
- [ ] Implement, run `tests/pocket-*.test.mjs`, commit.

### Task 4: Beginning a world from the opening

**Files:** `app/lw/pocket.mjs`, `app/lw/first-land.mjs`; test `tests/first-land-world.test.mjs`

**Produces:** in what Pocket hands `firstLand`: `begin({name,shape,kind,start})`, which replaces `keep()`. Water on Square keeps the map and its undo; Water on Wide or Tall draws the opening's strokes again, shifted to the middle; Land lays fresh level ground, which rises unless animations are off. All store the world under its name (`Untitled world`, then `Untitled world 2`).

- [ ] Tests: each start on each shape; the undo and edge cases under Review Focus; the view at the start of the flight keeps the island where it was on screen.
- [ ] Implement, run `tests/first-land*.test.mjs`, commit.

### Task 5: The dialog

**Files:** `app/pocket.html`, `app/lw/new-world-dialog.mjs` (new), `app/lw/first-land.mjs`; test `tests/new-world-dialog.test.mjs`; update the opening tests that press the button

**Produces:** `createNewWorld(dialog, begin) -> open()`; `begin` gets `{name,shape,kind,start}`.

- [ ] Tests: copy and defaults; choosing moves the highlight (radio inputs); each start's answer; Cancel and Escape leave block, island, button and storage alone and keep what was typed; Enter in the name starts nothing; a resize keeps it open.
- [ ] Implement with native `<dialog>`, radios and CSS transitions; commit.

### Task 6: Look at it, then the guides

- [ ] Real browser at 1280 × 800, 390 × 844, 844 × 390 and 360 × 640: each shape and start, reduced motion, Studio from a Wide map, console errors, WCAG AA contrast, frame times for square before and after.
- [ ] handoff.md and its copy in the skill, release history, README, tutorial, KB; version 2.23.0 in Studio's footer and both desktop files; full `npm test`; push; draft PR.
