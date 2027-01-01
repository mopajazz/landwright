# River: draw it either way, see it first. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** River shows the finished river as a ribbon while you draw, works out which way it runs, drifts a little toward low ground, and carves on release.

**Architecture:** A new module without page code, `river-course.mjs`, turns the hand's line and a height array into a *course*: points from source to mouth, the cut at each point and the lake the river would make. It finds the cut by carving a scratch copy of the ground with the same functions the app uses on release, so the ribbon and the river agree by construction. `river-ribbon.mjs` draws a course on any canvas through a `project` function. `app.mjs` holds the line while the pointer is down, and on release carves the same course over about a second.

**Tech stack:** ES modules without a build step, canvas 2D, `node --test`, jsdom.

**Spec:** [docs/superpowers/specs/2027-01-01-river-near-my-line-design.md](../specs/2027-01-01-river-near-my-line-design.md), approved January 1, 2027.

## Global constraints

- Width is the shared Size dial, 4 to 120, W/S. Follow terrain is 0 to 100% in steps of 5, starts at 25%, D/E.
- The water is 60% of Width, from 2 to 32 blocks.
- Drift: 0% none; 25% the width of the water; 100% 64 blocks; evenly in between.
- Automatic depth is Width ÷ 16, from 0.5 to 4. By hand: 0.25 to 4.
- Amber where the cut is more than 3 blocks deeper than the carve depth.
- Ends within 1 block of each other are level. Lines shorter than 4 blocks do nothing.
- Ridges are cut whatever their height. The Seabed floor is the only limit.
- The file format, Shift to dry, the droplet, basins and Drain floodwater don't change. Pocket doesn't change.
- Studio's version goes to 2.23.0 in the footer, `desktop/package.json` and `desktop/package-lock.json`.

## Review focus

1. **A line that crosses a lake or a bay.** The bed must not follow the bottom of the water, or the far shore is dug as deep as the lake. Standing water counts at its surface (Task 1).
2. **A line across a plain hillside.** "The lowest ground nearby" would slide the whole river down to the edge of its range and then dig back up to the end. Only hollows attract it, never plain slopes (Task 1).
3. **A scribble, a loop or a hairpin.** Loops are cut off where the line crosses itself; the ends stay (Task 1).
4. **Anything else happening during the second it carves**: a new stroke, undo, another tool, saving, a hidden tab. The river is finished at once first (Task 3).
5. **Dials turned while drawing.** The ribbon changes with them (Task 3).

---

### Task 1: The course

**Files:** create `app/lw/river-course.mjs`; modify `app/lw/river-wand.mjs`; test `tests/river-course.test.mjs`.

**Interfaces, produced:**

```js
// river-course.mjs
export const LEVEL=1,AMBER=3,SHORTEST=4
export const waterWidth=width=>…            // 60%, 2..32, whole blocks
export const driftReach=(width,follow)=>…   // blocks to either side
export const autoDepth=width=>…
export const lineLength=line=>…
// 'start' or 'end' of the line. `before` is the last answer while drawing.
export function mouthOf(line,heights,n,{width,sea,water,before})
// Source first. water: the field's depth per cell, or null.
export function planCourse(line,heights,n,{width,follow,depth,sea,water,floor,ceiling,before,scratch})
 // → {points:[{x,y,cut}], mouth, width, depth, half, limit, pool:{cells,level}|null, standing} or null if too short
export function courseStep(width)           // distance between dabs
// river-wand.mjs, new optional arguments
wandDab(…, {limit, stroke:{…, standing}})   // standing: surface level per cell, -Infinity where dry
creekRoute(trail,heights,n,{diameter,depth,standing})
```

- [ ] Write the tests. Each makes its own ground at 128 × 128 and checks:
  - either end: on a slope, on a winding valley and with a lake, the points from the reversed line are equal to the points from the line;
  - sea end is the mouth even when the other end is lower than the sea; lower end otherwise; a lake counts at its surface, so a line from a mountain lake to lower ground starts in the lake; level ends: the wet one, then `before`, then `'end'`; a difference of 0.9 doesn't turn `before` around and 1.1 does;
  - drift: 0% within 2 blocks of the line; at 25% every point within `waterWidth` of the line and both ends within 0.01; on a plain hillside within 1.5 blocks of the line at any setting; 12 blocks beside a valley it reaches within 4 of its floor at 25%, and 45 blocks beside it at 100%;
  - a figure of eight and a hairpin give a course that doesn't cross itself;
  - the deepest cut on the winding valley is under 12 at 25%, and more than twice as deep with today's uphill carving;
  - a 60-block ridge is cut so that the bed never rises by more than 0.05 from source to mouth;
  - across a lake 20 deep, no dry cell after the lake is cut by more than depth + 6;
  - a river into a closed hollow has a pool that holds the mouth and stays inside the hollow; one to the sea, one to an existing lake and one on level ground have none;
  - lines under 4 blocks give `null`.
- [ ] Run `node --test tests/river-course.test.mjs`; expect a missing module.
- [ ] Implement. Direction first, from the ends alone; then everything from source to mouth. The drift is one pass of dynamic programming over sideways offsets: cost is digging (against a bed that never rises, and its banks), less a reward for being inside a hollow in the cross-section (`min(highest to the left, highest to the right) − ground`), plus a pull back to the line and a price on turning. Steps that go backward along the line aren't allowed. The pool is a flood from the mouth on the carved copy, compared with the ground before.
- [ ] Run the new tests and `tests/river-wand.test.mjs`; expect all to pass. Measure one plan on a 200-block line at Width 24 and 120; aim for under 8 ms. Commit.

### Task 2: The ribbon

**Files:** create `app/lw/river-ribbon.mjs`; test `tests/river-ribbon.test.mjs`.

**Interfaces:** consumes a course. Produces

```js
// project({x,y,z?}) → {x,y} on the canvas. time in ms, or null for no motion.
export function drawRibbon(context,project,course,{time,shownAt,n})
export function ribbonRuns(course)  // [{from,to,tone}] tone 0 blue, 1..3 amber, deeper is stronger
```

- [ ] Tests: runs cover the course without gaps, blue up to `limit`, tones rise with the cut; with `time:null` two draws give the same calls; the ripple marks move toward the mouth between two times; the pool is drawn before the ribbon and grows with time.
- [ ] Implement, run, commit.

### Task 3: Drawing and releasing in Studio

**Files:** modify `app/lw/app.mjs`, `app/studio.html`; tests `tests/river-drawing.test.mjs` (new), `tests/aftercarve-interactions.test.mjs`, `tests/studio-dials.test.mjs`, `tests/interactions.test.mjs`.

**Interfaces:** consumes `planCourse`, `mouthOf`, `courseStep`, `drawRibbon`. Produces in `app.mjs` `riverDraft`, `riverSweep`, `settleRiver()`, and the test export `riverCourse()` (the course of the ribbon, or `null`).

- [ ] Tests, in the Studio harness with a map that has a valley, a sea and a lake:
  - while drawing, `state()` is unchanged and `riverCourse()` runs from high to low for both hands; Escape, undo and a tap leave state and history as they were;
  - on release there is one more route, its first point is the source, and one undo brings everything back;
  - reduced motion: the river is there at once. Motion: it grows from the source, is done within 1.2 s, and the water keeps carving after that;
  - with erosion Off, the ground after release is the ground the course was planned with, within 0.01;
  - a new stroke, another tool, undo and saving during the sweep each find the river finished;
  - turning Width or Follow terrain while drawing changes the course;
  - Shift still dries without a ribbon; a hidden or locked Relief still blocks;
  - dials for River are Width and Follow terrain, D/E steps it by 5, Carve depth waits under Advanced as Automatic and follows Width; other tools still say Size.
- [ ] Update the three existing tests to the new dials and the sweep.
- [ ] Implement, run the whole suite, commit.

### Task 4: Guides, profile and version

**Files:** `app/lw/tours.mjs`, `docs/tutorial.md`, `docs/kb/routes.md`, `README.md`, `handoff.md`, `.agents/skills/landwright-development/references/handoff.md`, `docs/release-history.md`, `studies/river-stroke-profile/*`, `app/studio.html`, `desktop/package*.json`.

- [ ] Replace "drag downhill", "goes where your hand draws it", the 16-block limit and the Carve depth dial. Say in the handoff that this replaces the v2.12 decision, by the owner's choice.
- [ ] The profile draws the same stroke, waits for the sweep and measures along the river that was made. Run it once at 256, gentle.
- [ ] Set 2.23.0, run the whole suite, commit.

### Task 5: Look at it

- [ ] In Chromium, draw rivers on a real Studio map both ways, in 2D and 3D, in both themes, with reduced motion and by touch. Look at the pictures, fix what is wrong, and time a frame while drawing.
- [ ] Review the whole branch once more against the spec. Push.
