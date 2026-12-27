# Starting worlds and export resolution

Open **Worlds** and select the **New world** tile. Give the world a name, then choose **Land** or **Water**.

- **Land** is level grass at height 80. Raise, Lower and River shape it.
- **Water** is open sea. The Land tool (C) builds islands and coasts in it.

Every new world is the same canvas: a square of 256 × 256 blocks.

## Worlds from before

New world used to offer four sizes (1K to 8K), Wide and Tall pages and ten premade worlds. Worlds made that way still open, edit, print and export at the size and shape they have, with their rivers, lakes, forests and paint. Backup files and heightmaps in other sizes can be imported too, from 16 to 512 blocks a side. At 512 blocks editing may be slower, and material paint can exceed browser storage: download a backup file from the world's menu if the save badge reports a storage limit. See the [512 terrain experiment](../terrain-resolution-512.md) for profiling results.

## Printing

**Print** in the header (or Ctrl/Cmd+P) prints the top-down map alone, filling the page inside the margin. It prints on A4, turned to match the world (a square world prints on A4 too). Choose a margin: **None**, **Narrow** (10 mm) or **Wide** (20 mm). Some printers trim a borderless page's edge. The page is landscape or portrait to match the world. To make a PDF, choose *Save as PDF* in the browser's print window. The map is rendered at about 300 dpi for the printable area, up to 4096 pixels across.

## Your other worlds are kept

Land or Water adds a new world beside the others in Worlds and opens it; the world you had open is saved and left as it was. The close button or Escape creates nothing. Enter from the name field creates a Land world. The new world starts with its own empty undo history.

## Map image resolution

In Worlds, select **⋯** on a world, then **Download artwork** and a map image: **Small** (1024 pixels wide), **Medium** (2048), **Large** (4096) or **Extra large** (8192). The height follows the world's shape, so a new world gives a square image. It works for worlds that are not open; a short *Preparing…* overlay shows while the image is made. The choice changes PNG dimensions only: it does not resample the editable world, alter terrain, change undo history or add geographic detail. Existing raster textures are scaled and vector labels/artwork render at output size. Larger images need more memory and may take longer to encode; Extra large is enlarged from the map's own textures, so it looks softer up close, and can take several seconds and a few hundred megabytes of memory.

The same menu offers **Heightmap · 8-bit** for whole blocks and **Heightmap · 16-bit** for fractional bed heights. Both files follow the editable grid. Project JSON uses schema 9 or 10 for preset squares and 11 for other grids (it adds `width`, `height` and `paper`); export resolution is not saved as project data. See [Projects](projects.md).
