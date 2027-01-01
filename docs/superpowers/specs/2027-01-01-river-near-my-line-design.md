# River: draw it either way, see it first

**Status:** approved by the owner on January 1, 2027. [Plan](../plans/2027-01-01-river-near-my-line.md).

**Why.** The owner: "sometimes i cant tell if im drawing uphill or downhill and the river bed reflects that." From above, small height differences are hard to read, and River treats the place where you first press as the source. Drawn from the sea up, it digs a trench into the hillside and the water runs inland. Reading the ground should be Landwright's job.

![Today, the ribbon, and the new river](2027-01-01-river-near-my-line.jpg)

*A sketch on a made-up valley, carved with Landwright's own carving code. The water is drawn on top.*

## What people see

**While drawing.** The ground stays still. A ribbon as wide as the water will be follows the line.

| Ribbon | Meaning |
|---|---|
| Soft blue | The water runs here by itself |
| Amber | The river has to dig; the deeper the cut, the stronger the amber |
| Ripples moving along it | Which way the water will run |
| Pale pool, spreading | Where the river ends in a hollow and a lake will form |

The ribbon shows the river that will be made, not the raw line. There are no numbers, graphs or panels. It works in 2D and 3D. With reduced motion the ripples are still arrowheads and the pool doesn't spread.

**On release.** The river carves itself from source to mouth in about a second, then the water keeps working for a few seconds as it does today. With reduced motion it is there at once.

**Escape or undo while drawing** drops the ribbon and leaves the map untouched. A tap, or a line shorter than 4 blocks, does nothing.

**Settings.** Two dials:

- **Width** (W/S) is today's Size under a clearer name.
- **Follow terrain** (D/E, 5% steps, 0 to 100%, starts at 25%) takes the place of Carve depth.
- **Advanced**, closed at first, holds **Carve depth: Automatic**, or the old 0.25 to 4 blocks by hand.

## The rules

**Which end is the mouth**

1. If one end is in the open sea, that end.
2. Otherwise the lower end. Standing water counts at the height of its surface, so a river can leave a mountain lake as well as enter one.
3. If the ends are within 1 block of each other: the end in water, or else the end where the hand stopped.

End heights are averaged over the river's width, so one bump doesn't decide. While drawing, the direction only turns around once the other end is more than 1 block lower, so the ripples don't flicker.

**How far the river may drift from the line**

- 0%: not at all. The hand's line, lightly smoothed.
- 25%, the default: at most the width of the water to either side (60% of Width, so 14 blocks at Width 24).
- 100%: up to 64 blocks to either side, enough to find the valley floor.
- Between those, evenly.

Within that distance the river takes the lowest ground it can without sharp turns. Both ends stay exactly where they were put, and the river never crosses itself.

**Ridges.** The river cuts through, whatever the height, and the amber warns first. This is what River does today: the guides say it stops at 16 blocks, but in a test it cut through every ridge up to 60. It also fits the owner's earlier choice of too much carving over a gap the water won't cross. The only limit is the Seabed floor. The guides get corrected.

**Amber** starts where the cut is more than 3 blocks deeper than the carve depth.

**Automatic depth** is Width ÷ 16, between 0.5 and 4 blocks. At the default Width of 24 that is 1.5, the same as today.

## What stays

- Shift dries at once, without a ribbon. The droplet, basins and Drain floodwater don't change.
- One river is one undo step, including the carving after release.
- Rivers flow for good from their source. Saved maps and the file format don't change.
- Hidden or locked Relief or River water still blocks River.
- Drawing along an existing river still deepens it.

## Not now

- **Pocket.** Its River cuts to a fixed depth below the sea, so direction doesn't matter there.
- Widening or moving a river that exists, tributaries that join by themselves, and Path.
- Removing the old unused point-by-point river code.

**This would be a failure if** the ribbon and the finished river disagreed, if the river ignored a bend someone drew on purpose at the default setting, or if River felt slower to use than today.

## Approaches

1. **Ribbon first, carve on release.** Direction, drift and digging are worked out from the whole line, and what you see is what you get. The ground no longer changes under the hand; the sweep on release is there to keep the pleasure of watching it carve. **Recommended**, and the one that fits the owner's request for a preview.
2. **Carve live, repair on release.** Keeps today's feel, but a line drawn uphill first digs the wrong trench, then visibly fills and recuts.
3. **Guess the direction from the first few blocks.** The smallest change. It is wrong whenever a line starts on level ground or crosses a ridge, and it warns about nothing.

For the drift, the owner chose **Stay near my line** over **Seek the valley floor** as the default (January 1, 2027). The dial still reaches the valley floor.

## What was measured

The same careless line on five made-up winding valleys, drawn from the sea up, at Width 24. Averages, in blocks:

| | Deepest cut | Average cut | Ground moved |
|---|---|---|---|
| Today, as drawn | 53.9 | 27.9 | 64,098 |
| Direction fixed, no drift | 16.7 | 6.5 | 18,618 |
| Drift up to 12 | 9.4 | 3.1 | 14,062 |
| Drift up to 24 | 9.6 | 2.7 | 14,116 |
| Drift up to 60 | 9.7 | 2.7 | 14,183 |

- Fixing the direction does most of the work. A small drift does most of the rest, and a larger one adds almost nothing when the line is roughly in the valley.
- Water ran the whole length on the three valleys checked for dry stretches, with no drift and with a drift of 14.4.
- Finding the route took about 1.5 ms for a line of about 200 blocks, so it can follow the hand frame by frame.
- Not tested: real maps, erosion, real graphics cards, or how it feels in the hand.

## For the builder

- Finding the route, the direction, the digging and the pool belongs in one new module without any page code, working on a height array, so it can be tested alone. `river-wand.mjs` keeps the carving: release feeds the finished route, source first, to `wandDab`, and the trail to `creekRoute`.
- Ribbon and carving must use the same route object. Work it out at most once per frame, from the whole line and the untouched ground.
- The straight-line brush already has the needed shape: a held stroke that is not saved until release, can be cancelled, and is drawn in 2D and 3D (`aimedLine`, `drawAimedLine`).
- The sweep must finish at once before another stroke, undo, save, export or opening another map (`settleCarving`).
- The erosion window opens when the sweep starts, not when the hand goes down.
- At wide drifts, sideways offsets from a bent line can fold over each other. Any method is fine if the route never crosses itself.
- Tests that pin the old settings: `studio-dials`, `interactions`. The River stroke profile times carving during the drag, so its script has to follow the sweep, and old numbers can't be compared with new ones.
- Update the tours ("drag downhill" goes), tutorial, `docs/kb/routes.md`, README, the handoff and its copy.

## Done when

- The same line drawn from either end makes the same river, within rounding, unless its ends are level.
- A line from the sea to a mountain flows to the sea; one from a mountain lake to lower ground leaves the lake.
- At 25% no point of the river is farther from the line than the width of the water, and both ends are where they were put.
- At 0% the river stays on the smoothed line.
- Where the ribbon is blue, the finished cut before erosion is no deeper than blue allows.
- Water reaches the mouth on every test map, including one with a 60-block ridge.
- Escape leaves every height, water and history entry as it was. One undo removes a river completely.
- Checked by eye in 2D and 3D, in both themes, with reduced motion and by touch.
