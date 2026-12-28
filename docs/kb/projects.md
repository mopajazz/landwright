# Projects, exports, and troubleshooting

## Keep an editable backup

Every world is kept in **Worlds** (header button, or Ctrl/Cmd+O) and saves itself as you edit; Ctrl/Cmd+S saves immediately. That library lives in this browser for this site only: it has finite storage, is erased if you clear the site's data, and is not a cloud backup. For a file you can keep, open Worlds, select **⋯** on a world, then **Download backup file**. The `.world.json` file contains terrain, paint, forest density, route geometry/levels and layers; **Import** in Worlds adds it back as a world. The save badge distinguishes saving from a completed save, and reads *Not saved · open Worlds* if the browser refuses to store more.

New world and Import add a world; they never replace the one you have open. Undo history belongs to the open world and starts fresh when you open another. **Delete** moves a world to *Recently deleted* at the bottom of Worlds for 30 days (with an immediate Undo); *Delete forever* asks for a second click. New worlds have a long side of 128, 192, 256 or 512 cells. Imported grids may have other sizes. Versions 1–8 import into v9; new saves include compact material coverage, forest density and routes. Retired settlement records and old town symbols are omitted; terrain and other supported content remain. Older app versions cannot read v9. Download a backup before editing an important older project. Old painted RGB colors and opacity are preserved; new material texture is applied as you repaint. Legacy dark-green Forest paint remains color until you paint new forest density deliberately.

## Export types

**Share** and **Download** in the header work on the open map. Share makes a picture of what is on screen, in 2D or 3D, for posting. Download saves the flat map as a picture (PNG), a page to print (PDF) or a heightmap (JSON, which Import opens again as a new world).

More sizes and the backup file are in each world's **⋯** menu in Worlds, for open and closed worlds alike:

- Map image: 1024², 2048², 4096² or 8192² top-down PNG of the selected visualization and visible content, including static forests and visible legacy artwork.
- **Heightmap** exports one elevation per terrain cell, including the river bed. Water surfaces, trees and lighting are excluded. The 8-bit option rounds to whole blocks. The 16-bit grayscale PNG maps 0–255 blocks to 0–65,535. In an engine, use linear height data and divide the unsigned sample by 257 to recover blocks.
- Project JSON: editable authoritative data, not an image.

A map image is always the flat map; use Share for your 3D view. No picture includes the editor around the map. Downloaded projects also do not store camera/tool/slider choices.

## Import a heightmap

Choose **Worlds → Import**. A non-interlaced 16-bit grayscale PNG preserves both bytes of each sample. Other supported images use browser-decoded luminance. The image limit is 12 MB. Each side of a 16-bit grayscale source must be 16–8192 pixels. Grids up to 512 × 512 keep their dimensions. Larger sources scale to 512 on the long side, with a minimum of 16 cells on the short side. Keep the original for its full resolution.

## Common questions

**Sand does not appear.** Select Paint explicitly, choose Sand and a brush, and check Surface visibility/lock. Enabled water conceals underwater paint. Land changes height, not paint.

**Thin walls, spikes or pits in 3D.** Use **World Settings → Smooth spikes**. It lowers walls and spikes and fills pits that are one or two cells thick across the whole map, keeps cliffs, ridges and valleys that are wider, and is one undo step. Maps edited with Shift + Land before v2.12.1 are the usual source.

**I can't add more creek water.** A map holds up to 512 creeks (64 before v2.12.1). Past that, River still carves the channel; use the droplet for water, or Shift + River to dry old creeks you no longer need.

**Raise/Lower is too strong.** Undo and set Strength to 5–10% (D lowers it). Use short strokes and build gradually. Lower *Highest peak* in World Settings to cap the whole world. Paint Opacity does not affect sculpting.

**I cannot finish a route.** Place at least two distinct points inside the map; make sure required layers are visible/unlocked. Use Enter, double-click, or Finish route. Very complex routes may exceed safety limits. Focus the canvas after editing a form field if keyboard shortcuts seem inactive.

**My river is dry or buried after sculpting.** Check Water and River water visibility. Reflow can recalculate and recut the river, but repeated reflow deepens the bed. Undo is available.

**The map edge appears bent in 3D.** This is projected elevation, not an automatic resize. Every sculpting tool reaches the edge, so ground raised or lowered there changes the outline. To straighten it, drag Flatten along the side.

**My forest is missing.** Check Forests visibility, density and suitable terrain. Water, cliffs and saved path corridors suppress trees while retaining density. [Forest guidance](forests.md) explains clearing, old paint, and dormant density.

**3D is slow.** Try a smaller map, turn off the 3D preview in the right panel, and compare GPU versus Canvas in the renderer indicator. Canvas fallback has lower detail while orbiting. There is no guaranteed frame rate.

**Where are the asset library and story tools?** Holler Maps source assets have not been imported. The cloud editor cannot read the user's Windows folder or general ChatGPT Library automatically. Storytelling is deferred until terrain tools are ready.

## Main shortcuts

R Raise · L Lower · Q Smooth · F Flatten · C/M Land · P/B Paint · J Path · V River. D/E decreases/increases Opacity by 5% in Paint or Path. Shift-click/drag in Paint erases the chosen target. W/S changes brush or route width; Shift changes it by 10. Right/Alt-drag orbits in 3D; Space + left-drag, middle-drag or a two-finger touch drag pans. Ctrl/Cmd+Z undoes; Ctrl/Cmd+Shift+Z redoes. Escape cancels a route draft.

[New worlds and resolution](worlds.md) explains the difference between editable terrain grids and export pixels. Map images are 1024 to 8192 pixels wide, with the height following the world's shape. Heightmap always remains at the editable grid size.
