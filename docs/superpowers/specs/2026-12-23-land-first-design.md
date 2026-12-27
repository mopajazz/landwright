# Land first: a new map in one tap

**Why.** Size, shape, seed and themed starts ask people to decide things before they have drawn anything. Drawing a coastline is the easiest first act, for gamers, artists and everyone else. WorldPainter is the reference for how sculpting behaves; the interface stays simpler than its panels.

**Decided with the owner (December 23, 2026)**
- A new map asks one thing: **Land** or **Water**. No size, shape, seed, relief or theme.
- Every new map is the same 256-cell square, so it can move between Pocket and Studio. Numbers are not shown.
- **Land** has its own place, first on the toolbar: Land, Sculpt, Paint, Water. It draws at once, with no panel: only Add / Remove and Size.
- Starting on Water selects Add. Starting on Land selects Remove.
- C selects Add, Shift+C selects Remove.
- Bank is removed. Channel is called River.
- Existing maps are never deleted or changed by the update.

**Approaches**
1. Change the GitHub Pages editor and leave Pocket alone: keeps two diverging copies.
2. Rewrite both as one app now: right direction, but nothing to test for weeks.
3. *Chosen:* bring the Vercel version (Studio and Pocket, which share their terrain code) into `app/` as readable modules, then change it in small steps a person can try.

**First step (this change): Pocket.** Land tool, start screen, and a Maps menu listing saved maps (open, name, delete). Studio in `app/` is imported unchanged; it comes next.

**Not in this step:** brush labels, the Paint panel, Studio's New world, HD/4K wording, themed starts in Studio, sync between devices.

**Calls made by the builder**
- New land sits 9 above sea level and open sea 18 below, which is what Land draws and cuts to.
- Maps stay in the browser's local storage, which holds only a handful. When it is full the app says so and keeps what is saved.

**Added after the first trial (December 23, 2026)**
- The brush lands under the finger, not above it. Raise and Lower keep building while held.
- Land draws beaches and shallows by default (the owner's choice), in place of Studio's steep coastline brush. Cliffs are made with Sculpt.
- The seabed is terrain: every Sculpt tool works under water, and the water shows its shape. No boats, fish or other decoration.
- New maps start without trees (the owner's choice); Forest plants them. Maps saved earlier keep their woodland.
- Open water is lit from the slope of several wave layers drifting in different directions, never from repeating lines, which looked machined.
- Grass is quiet drifts of lusher and drier ground. Any grain finer than a few pixels is left out, because it reads as a pixelated pattern.

**Added after the third trial (December 24, 2026)**
- Woods grow out of the ground instead of standing on it. Trees are crowns seen from above, rooted in undergrowth, taller deep in a wood and lower at its edge. The ground beneath is dark and fades into open grass over a few cells.
- The edge of a broad wood is ragged, so a brush mark doesn't show. Something still grows wherever Forest was painted. A thin row of trees is left whole, and a painted biome keeps its edge because it brings its own ground.
- A wood always grows back the same way, however it was painted, undone or reopened.
- *(Replaced on December 27, 2026: in Pocket the map is now a model on a table, with nothing past its edge. See the release history.)* The sea goes on past the edge of the map in every view but Heightmap (the owner's choice, over fading the edges). Land that touches the edge gets a natural coast beyond it. That coast is worked out from the map and never saved. It reaches about as far as there is land behind the edge, so a sliver left there makes no island. Flatten no longer keeps a rim along the edge, which had left a wall on the line.
- The shoreline runs exactly where the edge of the Land stroke does, so it no longer steps from cell to cell. Coasts drawn earlier keep their shape until they are redrawn.
- Only the map itself can be edited. A brush may hang over its edge. A touch wholly past it does nothing, and the map's edge lights up for a moment.

**Known, not fixed yet**
- Painted Scree has a blotchy pattern that looks pixelated.
