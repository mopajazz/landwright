# Starting worlds and export resolution

Open **Worlds** and select the **New world** tile. Give the world a name, choose one of ten starting terrains and inspect the large preview. Shape, page, detail, seed and relief update the preview without touching the current map. Breath of the Mild, Sky Brim, Olden Ring, Medium Earth, Wester-O's, Nearly Narnia, North-ish Kingdoms and Semi-Final Fantasy generate land. The names are store-brand knock-offs on purpose, and each map borrows the layout of a famous game or book world: its description tells the story, and the chips under it name the landmarks (Mildly Concerning Mountain, The Great Plateau-ish, Gullet of the World, Liurnia of the Puddles, Mount Mildly Doomed, The Wall (it's a wall), Beavers-damn, the Dune Sea of Random Encounters and many more). Chip colours tell you what each place is: red for volcanoes, grey for ranges, white for peaks, ochre for plateaus, sand for deserts, green for lowlands and marshes, blue for lakes and violet for castles and sites.

Every land start is planned rather than random: ranges, peaks, plateaus, basins and valleys are placed where the map says, then shaped by the seed and worn down by rain, so valleys branch and fall toward the sea. Rivers form wherever enough land drains through one place and run all the way to the coast or off the page; they are saved as ordinary creeks, so they flow, render and edit like ones you draw (Shift + River dries one). Hollows fill into lakes at their natural spill level. Biomes follow climate: snow on high and cold ground, forest where it is wet, desert in rain shadows and the plan's own deserts, swamp in wet lowlands, lava and ash around volcanoes. All of it is ordinary paint, forest and water, so you can change any of it. Wester-O's suits a portrait page; the others suit landscape. Open ocean begins underwater and Flat grass is entirely level at height 80. An enclosed Atoll basin starts dry in the reactive-water draft. A channel below sea level lets ocean water reach the basin. Generation settings contains a repeatable seed and relief; relief is disabled for level starts.

## Page

**Page** sets the world's shape: **A4** or **Square**, and for paper sizes **Landscape** or **Portrait**. The world is that shape everywhere: in 2D, in 3D, in the overview, in exports and in print. A4 pages have √2 : 1 proportions. The page is saved with the world, so Print knows what to use.

## Detail

Detail sets how many cells run along the page's **long side**; the short side follows from the page.

| Choice | Long side | A4 landscape | Square |
| --- | --- | --- | --- |
| Light · fastest editing |128|128 × 91|128 × 128|
| Standard |192|192 × 136|192 × 192|
| Fine (default) |256|256 × 181|256 × 256|
| Extra fine · slower editing |512|512 × 362|512 × 512|

Every choice supports 2D and 3D editing and the same export and print options. At Extra fine, material paint can exceed browser autosave storage. Download a backup file from the world's menu in Worlds if the save badge reports a storage limit. See the [512 terrain experiment](../terrain-resolution-512.md) for profiling results.

## Printing

**Print** in the header (or Ctrl/Cmd+P) prints the top-down map alone, filling the page inside the margin. It prints on A4, turned to match the world (a square world prints on A4 too). Choose a margin: **None**, **Narrow** (10 mm) or **Wide** (20 mm). Some printers trim a borderless page's edge. The page is landscape or portrait to match the world. To make a PDF, choose *Save as PDF* in the browser's print window. The map is rendered at about 300 dpi for the printable area, up to 4096 pixels across.

## Your other worlds are kept

Create world adds a new world beside the others in Worlds and opens it; the world you had open is saved and left as it was. Cancel, the close button or Escape creates nothing. Enter from the name field creates the world after normal form validation. The new world starts with its own empty undo history.

## Map image resolution

In Worlds, select **⋯** on a world, then **Download artwork** and a Map image width: 1K (1024 pixels), 2K (2048, default) or 4K (4096). The height follows the world's shape, so a square world gives 2048×2048 and an A4 landscape world 2048×1448. It works for worlds that are not open; a short *Preparing…* overlay shows while the image is made. The choice changes PNG dimensions only: it does not resample the editable world, alter terrain, change undo history or add geographic detail. Existing raster textures are scaled and vector labels/artwork render at output size. 4K is not UHD landscape 3840×2160. Larger images need more memory and may take longer to encode.

Heightmap, in the same menu, is a grayscale export of saved bed heights at the world's width × height. Project JSON is schema 9 or 10 for square worlds and 11 for other pages (it adds `width`, `height` and `paper`); generation-preview settings and export resolution are not saved as project data. See [Projects](projects.md).
