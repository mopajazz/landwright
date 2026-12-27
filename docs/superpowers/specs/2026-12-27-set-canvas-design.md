# A set canvas again

**Why.** For a few days the map grew as you drew and the brush followed the zoom, in Pocket and then in Studio. The owner found everything much slower and the message at the limit confusing, and asked to go back to WorldPainter's way: a canvas of a set size to start on. The premade worlds, the 1K to 8K sizes and the explanations in New world go too.

## What people see

- **New world** in Studio asks for a name and **Land** or **Water**, like Pocket. Nothing else: no size, shape, theme, seed or relief, and nothing to read. No tour starts by itself; the tours are in Help.
- Every new map is the same square, 256 × 256 points, so it opens in both apps. The numbers aren't shown.
- A brush is a size on the map, whatever the zoom.
- Nothing is said at the edge. In Pocket the edge lights up when a touch lands beyond it (replaced the same day by a border that always shows).
- Downloads are named small, medium, large and extra large.

## Why it was slow

The growing map was always 769 × 769 points, nine times as many, however little was drawn. Main-thread work for the same actions in Studio, in Chromium in a cloud container without a graphics card, in milliseconds:

| | growing map | set canvas |
|---|---|---|
| New map | 879 | 145 |
| Raise, close by | 2072 | 1368 |
| Raise, zoomed out | 5314 | 3345 |
| Work left over after that | 1938 | 0 |
| Undo | 359 to 455 | 165 to 174 |
| Longest freeze while raising in 3D | 323 | 130 |

## Kept from those days

- Studio redraws only what a stroke changed.
- The open sea stays calm, and land that rises pushes it aside. Without this, land drawn on a Water start stayed under water for 15 seconds and more.
- Files painted with only the first materials open again.

## Maps from those days

- Studio opens them at their full size, up to 769 points a side. They are slower than new ones.
- Pocket turns them into ordinary maps the next time it starts. The canvas is laid over the old square, or over the middle of the land if that reaches farther. Land beyond the canvas is left out, but the original stays in the browser's database.
- Pocket's **Open a file** takes 256 × 256 maps only, as before; Studio opens the others.
