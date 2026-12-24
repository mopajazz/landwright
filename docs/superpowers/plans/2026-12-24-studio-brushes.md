# Studio Brushes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Studio gets Pocket's four brushes, two switches and keep-building strokes, running the same code.

**Architecture:** Pocket's brush module is renamed and made to fit any map. The part of Pocket that turns pointer movement into dabs moves into a module that both apps use. `app.mjs` calls these in place of the old kernels, which are then removed from `app/`.

**Tech Stack:** Plain ES modules, no build step. `node --test`, jsdom for Studio's interface, Playwright by hand.

**Spec:** `docs/superpowers/specs/2026-12-24-studio-brushes-design.md`

## Global Constraints

- Brushes in this order and with these names: Soft, Sharp, Rough, Scattered. Switches: Square, Straight line.
- Pocket behaves exactly as before.
- Nothing outside `app/`, `tests/`, `docs/` and `README.md` changes. The root editor is separate.
- Raise and Lower are at least as strong as Studio's old ones at every size.
- No new dependencies.

## Review Focus

- The window loses focus, or a second finger lands, while a brush is held: building stops at once.
- A wide or tall map: strokes land under the pointer up to all four edges.
- Shift goes down or up while the pointer rests.
- A line is cancelled while an earlier stroke is still being saved: the saved map has no trace of it.
- Reduced motion, where the ground does not ease: holding still shows.

---

### Task 1: Brushes for every map, strokes for both apps

**Files:**
- Rename: `app/lw/pocket-brushes.mjs` → `app/lw/brush-shapes.mjs`, `app/lw/pocket-brush-pictures.mjs` → `app/lw/brush-pictures.mjs`, and their tests likewise
- Create: `app/lw/strokes.mjs`, `tests/strokes.test.mjs`
- Modify: `app/lw/pocket.mjs`

**Interfaces:**
- Produces, from `brush-shapes.mjs`: everything it exported, with `n` a number or `{w,h}`; `raiseGround` takes `steepest` (default `spikeSlope(n)`).
- Produces, from `strokes.mjs`:
  - `raises(stroke)`, `feathered(stroke)` → boolean
  - `sculpt(a, n, stroke, p, amount=1, from=p)`: one dab, or a sweep from another point; `from` null adds to what is there
  - `sculptAlong(stroke, a, b, dab)`: what the pointer passed, as calls `dab(p, amount, from)`
  - `keepSculpting(stroke, now, dt, dab)`: once per frame while the brush is down
  - `linePass(stroke)`: how many dabs' worth a straight line lays at once
  - a stroke is `{tool:'raise'|'lower'|'smooth'|'flatten', brush, r, strength, pre, floor, ceiling, target, edges, line, start, moved, dragged, q}`

- [x] Tests first: a stroke on a 256×181 and a 181×256 map changes the same cells as on a square one, and is safe at all four edges; a cliff on a 128, 256 and 512 map is never steeper than `spikeSlope` of that map; a held Raise builds the same as Pocket's did; Smooth and Flatten go on at rest; nothing is added while `q` is null.
- [x] Run them, see them fail, implement, see them pass.
- [x] Pocket uses `strokes.mjs`. Compare its strokes with those of `1e036fe`, cell by cell.
- [x] Commit.

### Task 2: Raise, Lower, Smooth and Flatten in Studio

**Files:** Modify `app/lw/app.mjs`; Create `tests/studio-brushes.test.mjs` (jsdom, with a clock the test turns)

- [x] Tests first: holding builds and letting go stops it; a drag raises at least as much as before; Shift reverses, also at rest and halfway; Smooth and Flatten go on at rest; a line builds only at rest, Esc leaves nothing, and it is one step to undo; blur stops building; wide and tall maps; reduced motion.
- [x] Run, fail, implement, pass, commit.

### Task 3: Paint, Path, forest and biomes

**Files:** Modify `app/lw/app.mjs`, `app/lw/forests.mjs`; Test `tests/studio-brushes.test.mjs`

- [x] Tests first: each brush covers what its shape says, never past Opacity in one stroke; a re-aimed line leaves no trace of where it was, in paint, trees and biomes; Esc and undo; River and Land do not depend on the brush in hand; Shift erases along a line.
- [x] Run, fail, implement, pass, commit.

### Task 4: The panel

**Files:** Modify `app/studio.html`, `app/lw/app.mjs`, `app/lw/tours.mjs`

- [x] Tests first: four named buttons and two switches; which of them each tool shows; the pressed ones are marked for screen readers; the hints name holding, Shift and Esc.
- [x] Implement. Look at it at 180, 256 and 360 px, collapsed, on a phone, dark and light.
- [x] Commit.

### Task 5: The outline at the pointer

**Files:** Modify `app/lw/brush-shapes.mjs`, `app/lw/app.mjs`, `app/studio.html`; Test `tests/brush-shapes.test.mjs`

**Interfaces:** Produces `brushOutline(brush, r, relief, x, y)` → points `{x,y}` from the middle, `brushPatches(brush, r, relief, x, y)` → `{side, at:[{x,y}]}` on the map.

- [x] Tests first: the brush acts just inside its outline and not outside it; every patch lies where the brush acts; patches stay in place as the brush moves.
- [x] Implement for 2D and 3D, look at both, commit.

### Task 6: Clear up and check

- [x] Remove the old kernels from `app/lw`; what the tests compare with moves to `tests/support/`.
- [x] README, design notes, help and tours match.
- [x] Browser: every tool × brush × switch in 2D and 3D, undo, Esc, lines, holding, map shapes, Pocket again; the whole suite; speed.
- [x] Review the full diff, push, update PR 56, make a private trial.
