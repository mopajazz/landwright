# Pocket: a map that grows as you draw

**Why.** Zoomed right out, only 11% of a phone's screen was map. The rest was sea that looked like part of the world and couldn't be touched, and land that met the edge ended in walls and made-up islands. A square also makes a poor world map. The owner chose a map that grows as you draw, with no size or shape to pick, and a brush that keeps its size on screen.

## What people see

- The sea is theirs. Touch it anywhere and draw. Nothing asks for a size, and nothing says the map got bigger.
- **Zoom is the scale.** The brush stays the same size under the finger. Zoomed out, one drag draws a continent. Zoomed in, the same drag draws a cove. At the opening view every brush is exactly as big as it was before. From afar brushes are also somewhat stronger, or mountains would take too long.
- Zoomed out it reads as a world: single trees blend into forest and beaches become thin lines. Zoomed in it reads as a region.
- There is a limit, three times as far each way as the old map. Land that comes near it ends in a natural coast with bays and rounded corners, which leaves about six times the old room for land. Ground that was already there is never cut. A touch beyond it, or a stroke that has nowhere to go, says "That's as far as this map goes".
- The compass button brings all of the land into view.
- Old maps open looking the way they did. The coast that used to be made up around them is now real land that can be edited.

## How it works

- The map is always 769 × 769 points. An old map sits in the middle, from 256 to 511. Nothing ever moves, so there are no jumps when it "grows".
- Open sea costs nothing: it isn't drawn as ground, worked on or saved.
- Work after a stroke depends on the size of the brush, not of the map.
- **Undo** keeps only the part of the map a stroke changed.
- **Saving** moves from the browser's small text store (about 5 million characters) to its database. A map is kept in blocks of 64 × 64, open sea left out, and a stroke writes only the blocks it touched. Where the database is blocked, the old store is used in the same blocks.
- Old maps stay where they are, untouched, until they are changed. Then a new copy is written and the old one is still kept until the map is deleted.
- **Studio.** A saved copy is cut to the part of the map with land on it. Studio draws hills higher on wider maps, so heights are adjusted to look the same there. The lowest 4 above the sea stay as they are, because Studio draws those as sand on a map of any width. Studio opens at most 512 × 512: of a wider map it gets a smaller copy, while Pocket's own ground goes along in the same file, so Pocket opens it again without loss.

## Left for later

- Opening part of a world as its own, more detailed map ("New map from here").
- The same growing map in Studio.
