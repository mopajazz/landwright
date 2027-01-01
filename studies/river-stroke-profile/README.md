# River stroke profile (visual pass, Phase 0)

The baseline every visual-pass PR is compared against ([plan](../../docs/plans/2026-12-09-visual-pass.md), results in [release history](../../docs/release-history.md#river-stroke-baseline--december-10-2026-visual-pass-phase-0)).

```bash
npm ci
node studies/river-stroke-profile/profile.mjs                 # 2 sizes × 3 erosion levels × 3 runs, about 12 minutes
node studies/river-stroke-profile/profile.mjs --runs 1 --sizes 256 --levels gentle   # a quick check
node studies/river-stroke-profile/profile.mjs --summarize     # rebuild summary.json from results/
```

It needs Playwright with Chromium (`require('playwright')` must resolve). It serves the repository root on a local port and changes nothing on disk except `results/` (ignored by git) and `summary.json`.

**It measures Studio** (`app/studio.html`) since December 28, 2026. The committed `summary.json` and the baseline in the release history are from December 10, before Studio, on another map, so they can't be compared with a new run. Until v2.22.8 the river was carved during the stroke, so stroke and release can't be compared across v2.23.0 either. To judge a change, run it before and after on the same machine.

**What one run does.** A fresh browser context (so a fresh library) at 1440 × 900, DPR 1, with the erosion level preset in `localStorage`. The study opens its own map, one island with hills, at 256 or 512 blocks. River is chosen with its defaults (Width 24, Follow terrain 25%, automatic Carve depth, which is 1.5) and the water settles for 4 s. The stroke starts on the land cell (from a lattice in page fractions) with the steepest 60-block descent and follows the steepest neighbour downhill for 60 blocks. The hand takes 2 s: each pointer move goes to where the hand should be by now, so a busy page receives fewer, longer moves, as a browser coalesces real pointer events. While it draws, Studio only plans the river and shows its ribbon (`planCourse`). On release it carves it in about a second (`dabCourse`), and the water works until 5 s after release.

**How it times.** `app.mjs`, `map-picture.mjs` and `preview3d.mjs` from `app/lw/` are rewritten in memory as they are served: imported and local functions are renamed and wrapped in `performance.now()` timers, plus the water step loop, `relief.step` and the drawing of the ground. A separate `requestAnimationFrame` loop cuts the work into frame intervals. If a rewrite no longer matches the source, the server answers 404 and the run fails; `tests/river-stroke-profile.test.mjs` checks the rewrites still match, so a refactor that moves a timed call must move its rewrite too. Wrapped parts nest (`ground` includes `renderEarthen`, once per tile or box that changed; `updateSurface` includes `buildWoodland`; `erodeSession` includes `erodeField` and `slump`; `renderFrame` includes almost everything except pointer events and the right-panel preview, which runs on a timer).

**Carving depth** is measured along the river that was made (straight chords between its points, sampled every half block), against a copy of the bed taken just before the stroke. `cutAtRelease` is taken when the river has carved itself. `erosionAfterRelease` is the mean extra depth along the river between then and 5 s after release, which compares levels fairly because each run's geometry cancels out.

**Limits.** Timings are JS wall time and `requestAnimationFrame` intervals, not GPU or presentation time. Absolute numbers depend on the machine; compare shares and ratios across machines, and rerun on the same machine to compare builds.
