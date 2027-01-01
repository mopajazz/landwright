# Rivers and paths

## River: draw a line, see the river, let go

Choose **River (V)** and draw a line, **in either direction**. Landwright finds the source and the mouth:

- An end in the open sea is always the mouth. Otherwise the lower end is. A lake counts at its surface, so a river can run into a lake or out of one.
- If both ends are about level (within 1 block), the end in water is the mouth, or else the end where your hand stopped.

While you draw, the map stays as it is and a ribbon shows the river you will get:

| You see | It means |
| --- | --- |
| Blue | The water runs by itself; the channel is only as deep as the river needs. |
| Amber | The river has to dig, more than 3 blocks deeper than usual. The stronger the colour, the deeper the cut. |
| Moving ripples | Which way the water will flow. With reduced motion they are still arrowheads. |
| A pale pool | The river ends in a hollow, and a lake will form there. |

**Let go** and the river carves itself from source to mouth in about a second. **Esc**, or a second finger on a touch screen, drops the line and leaves the map untouched. A tap, or a line shorter than 4 blocks, does nothing.

### Settings

- **Width** (W/S) is the width of the brush. The water takes the middle 60% of it; the rest shapes the banks.
- **Follow terrain** (D/E, 0–100%, default 25%) is how far the river may leave your line to find lower ground. At 0% it runs exactly where you draw. At 25% it stays within its own width of your line, and at 100% it may go up to 64 blocks away. Both ends always stay where you put them, and a plain slope doesn't pull it aside; only hollows and valleys do.
- **Advanced → Carve depth** follows the width by itself: 1.5 blocks at Width 24, from 0.5 to 4. Move the slider (0.25–4) to set it by hand, and tick *Automatic* to go back.

You can change the dials while you draw; the ribbon follows.

### What it leaves

The river leaves a **creek**: a source that keeps flowing for good, down the channel. The channel is kept below its banks and running downhill from source to mouth, so the water stays in it. It cuts through ridges whatever their height; only the world's Seabed floor stops it. For a few seconds after the carving the water keeps working (one undo, together with the river); how hard is set in **World Settings → Erosion** (Off, Gentle by default, Lively, Wild). The ribbon doesn't include this: on a slope the water can deepen a new river by several more blocks, and a small hollow at its end can fill with soil instead of water. With Erosion off you get exactly what the ribbon showed. Once that window closes, running water no longer changes the ground. A large lake takes a few minutes to fill; the droplet fills it sooner. Draw along a river again to deepen it.

**More water is deliberate:** use the **droplet** (below) to pour as much as you want; the creek's channel guides it. **Shift + drag** with River dries a stretch: it removes the creek water, springs and standing water under the brush and keeps the channel, so you can inspect it and try again. *Drain floodwater* clears all flowing and poured water at once (undoable).

A hidden or locked Relief or River water layer blocks River. Each river is one undo step.

## Other water modes

- **Droplet:** add water without carving. Click, or hold to keep pouring; *Pour amount* sets each dose. Shift-click removes water at that spot. This is how you flood a meadow or fill a lake on purpose.
- **Fill / drain basin:** fill an enclosed hollow to a chosen depth; Shift-click inside it to drain.

## Path: lay a track

Choose **Path (J)**, pick Loam, Bedrock or Sand, and drag. Paths paint the surface with the brush in hand and Opacity (D/E), clear trees under the track, and never change heights. Shift-erase it with Paint like any surface paint.

## Older maps

Maps made before v2.11 may contain rivers and paths drawn with the previous point-by-point tool. They still load and draw. Their river water has fixed levels; **World Settings → Reflow rivers** recalculates those levels from the current terrain and recuts the channel (repeating it can deepen the bed). Their saved path corridors still keep trees away. Paint → Shift erase target → River water removes an old river's water and keeps its channel.
