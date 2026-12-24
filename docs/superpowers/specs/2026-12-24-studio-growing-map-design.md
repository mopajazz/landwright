# Studio: the same growing map

**Why.** Pocket's map now grows as you draw and its brush follows the zoom. Studio still asks for a size and a frame before anything is drawn, the question that started all this ("the numbers 512 x 512px mean nothing to the average user"), and its map ends in a hard line. The owner asked for the growing map in Studio too. It also brings the two apps to one kind of map.

## What people see

- **No size, no frame.** The New world window keeps its starts and the name. Detail and frame are gone, and so are the numbers for the map's dimensions.
- **The sea is theirs**, in 2D and 3D. Draw anywhere; the map has no border. The limit is the same as Pocket's, with the same natural coast and the same words.
- **The brush keeps its size on screen.** Zoomed out one drag draws a continent, zoomed in a cove. At the opening view every brush is as big as before.
- The button that fits the map brings all land into view.
- **Printing and downloads show the land** with a little sea around it.
- **Earlier maps** open with everything as it was, hills included. Land that ran into the old edge goes on into a natural coast. Until something is drawn outside the old edge, files, prints and downloads stay exactly as they were.
- A map goes from Pocket to Studio and back without losing anything, whatever its size. The smaller copy for wide maps is no longer needed.

## How it works

- Studio holds the same 769 × 769 points as Pocket. An earlier map sits in the middle. Nothing ever moves, so roads, rivers, water and undo need no moving either.
- **One place in, one place out.** `load` puts a file into the world and `state` cuts it out again. Everything in between works in world positions.
- **Hills keep their height.** Studio drew hills higher the wider a map was. A map now remembers the width its hills were made for (256 for new ones).
- **Patterns stay put.** Grass, rock and the shape of woods are worked out from positions in the earlier map, so an old map looks the same.
- **Work depends on the brush, not on the map.** On a 512 map a stroke took 202 ms a frame on the test machine, against 63 ms on a 256 one, because every step went over the whole map. The same drawing code now runs on a window around what changed, and must give the same picture to the last pixel.
- **Undo** keeps whole states, but blocks that did not change are shared between them.

## Approaches

1. *Let the map's frame grow in steps.* Every road, river, water cell and undo step would have to move each time, and the whole picture be drawn again: about two seconds on the test machine.
2. *Move Studio's missing tools into Pocket.* One app in the end, but far more work before anyone gets anything. This design leads there: same map, same brushes, same files.
3. *Chosen:* one large world from the start, with work limited to what changes.

## Order

1. Drawing in a window, on today's maps, compared pixel by pixel.
2. The world: loading, saving, hills, patterns, the limit.
3. The view: sea everywhere, zoom, fit, the brush by zoom, 3D.
4. Undo with shared blocks.
5. The New world window, print and downloads.
6. Files to and from Pocket.
