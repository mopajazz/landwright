# Landwright: your first living landscape

This tutorial takes you from a flat field to a sculpted map with a path, river, forests and visual atmosphere. [Open Landwright](https://landwright.vercel.app/) or browse the [knowledge base](kb/index.md).

> **Prefer to be shown around?** Five short tours (a one-minute welcome, sculpting, water, paint and biomes, views and sharing) are at the top of Help (**?**). Each one points at the real controls, so you can try them as you go.

## Before your first stroke: start with low Strength

**Before using Raise or Lower, set Strength to around 5–10%. Make a short stroke, inspect the result in 3D, and build up with more strokes.** The dial starts at 25%, a middle setting: a one-second stroke lifts the land about 12 blocks, and holding the button keeps adding. Press D to turn it down and E to turn it up. The world's *Highest peak* and *Seabed floor* (World Settings) are never passed. Raise and Lower share one Strength; Smooth and Flatten share another, which starts at 45%.

Strength is sculpting power. **Opacity is separate:** it affects Paint, Path, surface erasing, and forest painting/erasing; lowering paint Opacity does not make Raise or Lower gentler. Use Ctrl/Cmd+Z if your first stroke is too strong.

## 1. Choose a starting canvas

1. Select **Worlds** in the header, then the **New world** tile.
2. Give it a name.
3. Select **Land**. The new world opens as level grass at height 80. (**Water** opens as open sea instead, for building islands with the Land tool.)

Creating a world adds it beside your other worlds and opens it. The world you had open is saved and stays in Worlds unchanged.

## 2. Raise a ridge and lower a valley

1. Select **Raise (R)** and check that Strength is 5–10% before touching the map.
2. Use W/S to change brush size. Shift+W/S changes it by 10; Shift+wheel also resizes.
3. Drag a short, broad stroke. Release, look at the shape, and gradually build a ridge with additional short strokes.
4. Select **Lower (L)**. Keep Strength low and make a shallow valley beside the ridge.
5. Use **Smooth (Q)** lightly if transitions become too abrupt.

Switch to **3D Terrain** to inspect your slopes. Point at a slope and scroll to zoom in, up to 12× in 3D or 16× on the 2D map. When zoomed in, right-drag or Alt-drag on the terrain to orbit around that spot. Hold Space and left-drag or middle-drag to pan. All terrain tools work in 3D as well as 2D. Watch the height beside the brush as the ground moves. Flatten also shows how far you are from the target. Toggle **Hill shading** to see how the shadows help define a valley.

If you need a level area, **Flatten (F)** approaches its target height. Press D/E to lower/raise that target by 1 block, or Shift+D/E by 10. Press **[** for a gentler pass or **]** for faster leveling. Hold Shift with either bracket to change Strength in larger steps. Flatten works right up to the edge of the map, so a stroke along the side takes down ground that has run up it.

## 3. Paint a shoreline or rocky ridge

1. Select **Paint (P or B)**.
2. Choose **Sand** and the **Rough** brush, which gives a ragged edge.
3. Use D/E to decrease/increase Opacity in 5% steps. Start with modest Opacity and paint along a dry bank. Repeat separate strokes to build color.
4. Try Bedrock on your ridge and Grass in the lowlands.

Tool, material and brush are separate choices. Choosing Sand does not select Paint for you. Use **Land (C or M)** to add land. Hold Shift with Land to cut through any elevation and reveal water immediately, even inland. The stroke slopes toward the shore. Set the seabed floor just below sea level for shallower cuts. You can also use **Flatten (F)** to lower land to sea level for shallow water. Forest is different from the ground materials: it paints tree density without recoloring the ground.

## 4. Lay a path

1. Choose **Path (J)** and pick its surface: Loam, Bedrock or Sand.
2. Set the brush Size with W/S and the Opacity with D/E.
3. Drag across the map. The track paints the surface and keeps trees off it; it never changes heights.

There are no points to place and nothing to finish: each drag is one stroke and one undo step.

## 5. Carve a river

1. Choose **River (V)**. It has two settings: *Width* (W/S) and *Follow terrain* (D/E), which is how far the river may leave your line to find lower ground.
2. Draw a line between high ground and the sea, in either direction: Landwright works out which way it runs. Nothing is carved yet. A ribbon shows the river you will get:
   - **Blue** runs by itself. **Amber** has to dig through higher ground; the stronger the colour, the deeper the cut.
   - The **ripples** move the way the water will flow.
   - A **pale pool** is where a lake will form, when the river ends in a hollow.

   Keep dragging to change the line, or press Esc to drop it. The river stays near your line, so bend it for bends. With Follow terrain at 0% it runs exactly where you draw.
3. Let go. The river carves itself from its source to its mouth in about a second, and leaves a **creek** that keeps flowing. For a few seconds the water keeps carving: the channel deepens, muddy water drops sediment where it slows, and steep banks slump. It is all one undo. If the creek ends in a hollow, it slowly fills it into a lake.
   Too much or too little? **World Settings → Erosion** goes from Off to Wild.
4. Want more water? Use the **droplet** and hold it at the head of the creek. Go over a river again to cut deeper. Hold **Shift** while dragging to dry a stretch and try again.

If you draw over a ridge, the river cuts through it, however high it is, down to the Seabed floor; the amber warns you. How deep a river is otherwise follows its width. Under **Advanced** you can set *Carve depth* yourself. Erosion only happens while the river carves and for a few seconds after.

In the sea-connected water draft, a low basin stays dry until you open a channel from the ocean. Start with short Lower strokes at 5–10% Strength. When the channel connects, the sea rushes in and fills the basin. Hold the droplet to keep pouring; when you reopen the world, the water you poured refills its lakes.

Use Water off/on to inspect the bed. The River water layer hides river water without undoing the channel.

On a 256 × 256 map in Terrain view with WebGL 2, zoom in on a lake and switch between Map and Orbit. Look for damp ground along the bank and branches overhanging the water.

**Older maps** may contain rivers drawn with the previous point-by-point tool. They still load and draw. **Reflow rivers** in World Settings applies to them: It recalculates from the current bed and recuts channels beneath the updated levels. **Repeated use can deepen the bed.** Use undo if the result is stronger than intended. Relief and River water must be visible and unlocked.

To pour water without carving, use **River → droplet**. To add still water, choose **River → Fill / drain basin**. Set **Fill depth**, click an enclosed low spot, and Shift-click inside the fill to drain it. Each action can be undone.

## 6. Plant a forest and make a clearing

1. Choose **Paint → Forest**, keeping the same Paint tool and brushes.
2. Start with **Forest density 40–65%** and modest Opacity. Brush a woodland onto gentle, dry land. Single trees grow there, thicker in the middle and with bushes around the edge. In 3D they stand on the ground.
3. Hold Shift to clear trees, or use **Paint → Forest, then Shift-click/drag**. Ground color stays intact.
4. The conditional Forests layer lets you hide or lock the woodland. Undo restores a clearing.

Trees avoid water, steep slopes, and paths (new paths clear the trees they cross; older maps' saved path corridors still block them). Density remains saved where unsuitable terrain hides trees; erase it if you want permanent removal. See [Forests and clearings](kb/forests.md) for target density, old-map compatibility, and path-corridor limits.

## 7. Save something you can return to

Your world saves itself as you work, and Ctrl/Cmd+S saves immediately. Every world is kept in **Worlds**, but only in this browser: clearing the site's data erases them. For anything you care about, open Worlds, select **⋯** on the world, then **Download backup file**. Keep the `.world.json` file: it contains editable terrain, paint, forest density, river records and layer settings, and **Import** in Worlds brings it back in any browser.

For a picture of what is on screen, select **Share** in the header: the flat map, or your 3D view as you have turned it. Pick a site and the picture is copied, ready to paste into your post. **Download** saves the open map as a picture (PNG), a page to print (PDF) or a heightmap (JSON).

Visible place names appear in 2D pictures, PDFs and print. Choose **Text → Hide** before exporting for an unlabeled map. Zoom determines which names qualify on the open map. Other saved worlds use 100% zoom. Heightmaps omit lettering. Save your original world in this browser to keep editing its names.

For other sizes, or a world that is not open, open Worlds, select **⋯** on the world, then **Download artwork** and a Map image width (1024, 2048, 4096 or 8192 pixels) for a top-down PNG in the world's shape. Terrain exports use the same textures, water and tree shading as the live WebGL map. The picture always includes the entire map, even when you are zoomed in. Choose **Heightmap · 16-bit** to preserve fractional bed heights for a game engine or **Heightmap · 8-bit** for whole blocks. None of these include the cursor or the editor around the map.

To print, choose **Download → Page to print** and print the PDF, or press Ctrl/Cmd+P for the map alone on A4.

## Next steps

- [Starting worlds and export resolution](kb/worlds.md)
- [Brush strength and painting](kb/brushes.md)
- [Rivers, paths, and reflow](kb/routes.md)
- [Forests and clearings](kb/forests.md)
- [Saving, exporting, and troubleshooting](kb/projects.md)
- [Engineering handoff](../handoff.md)

If you get lost, open Help & shortcuts in the application. Practice on a disposable map and use short strokes; a few controlled passes are easier to shape than one powerful held brush.

## Materials belong to the landscape

Paint groups its brushes by what you are painting: Earth & Sediment, Rock & Stone, Land Cover and Biomes. Hover over a swatch, or Tab to it, for its name. Try Clay beside a river, Scree below a ridge (the rubble streaks downhill), and Snow across a sheltered hollow. For a whole hillside at once, pick **Appalachian Cove** in Biomes and drag one broad stroke from a valley floor up to the ridge: woodland fills the hollow and its side folds, then gives way to rock and open ground near the top. Their procedural textures respond automatically to the underlying slope, shelter and nearby water. This is a visual response; materials do not move cells or simulate erosion.

Four brushes work with Raise, Lower, Flatten, Path and Paint: **Soft** for gentle shapes, **Sharp** for clean edges, **Rough** for ragged ones and **Scattered** for loose patches. **Square** and **Straight line** work with all four; Smooth has Straight line too. Escape cancels a line while you draw it. Try Scattered with Loam or Scree at low Opacity for broken patches. The material still supplies its own terrain-responsive texture. D/E changes Opacity; successive strokes blend materials. Shift+Paint erases surface coverage and reveals the natural ground. Forest, in Land Cover, is a separate density layer. See [Earthen materials](kb/materials.md).
