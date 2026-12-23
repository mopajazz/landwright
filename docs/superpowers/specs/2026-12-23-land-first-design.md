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
