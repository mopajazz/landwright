# Brushes, height per stroke, and Opacity

## Start low before Raise or Lower

**Set Strength around 5–10% before your first Raise/Lower stroke (D/E adjusts it). Make a short stroke, inspect it in 3D, then build up with more strokes.** The dial starts at 25%, a middle setting; the range is 1–100%.

Strength is how fast height changes while you brush. Every pass adds more, and **holding the button keeps adding even when the pointer rests**, so build ridges with several short strokes. On flat ground with a size 24 Soft brush, a one-second stroke lifts the land about 5 blocks at 10%, 12 at 25% and 21 at 45%; holding still for two seconds lifts it about 18, 46 and 82. Size controls area. Raise and Lower share one Strength. Smooth and Flatten share another, which starts at 45%, and also keep working while you hold. Pocket starts at the same strengths, and remembers one for each tool. Undo reverses a completed stroke.

Two more guards keep terrain natural:

- **Height range.** World Settings has *Seabed floor* (default 20) and *Highest peak* (default 190), inside the absolute 0–255 limits. Raise and Lower slow down as they approach these limits and never pass them. Flatten's target stays inside the range too. Each world saves its own range.
- **No needles.** Raise and Lower never make a single cell shoot up from its neighbors (steeper than about 68° as seen in 3D), so even 100% Strength with a tiny brush builds a steep knoll rather than a spike. Ordinary strokes never reach this limit, and existing cliffs are left alone.

Do not lower paint Opacity to tame sculpting: Raise, Lower, Smooth, Flatten, and Land do not use that setting. Opacity applies to Paint, Path, surface erasing, and forest painting/erasing.

## Choose tool, brush, and material separately

- Raise(R), Lower(L), Smooth(Q), Flatten(F), Land(C/M) change elevation. Land slopes toward the shoreline. Hold Shift to cut straight through a mountain and reveal water immediately, even inland. The seabed floor sets the depth of the cut when it lies below sea level. Land cleans up any wall or pit one or two cells thick that a gap between passes would leave.
- Paint(P/B) paints Grass, Loam, Clay, Bedrock, Scree, Mud, Sand, or Snow with terrain-responsive textures. Forest paints tree density instead; see [Forests](forests.md).
- Four brushes decide the shape of the stroke: **Soft** (gentle hills and edges), **Sharp** (clean edges), **Rough** (ragged edges) and **Scattered** (loose patches). Each picture is made by the brush itself. They work with Raise, Lower, Flatten, Path and Paint, and you can switch while keeping your tool, Size and Strength. River and Land have their own plain brush, and so does Smooth.
- **Square** gives any of the four square corners. It stays aligned with the map when you orbit.
- **Straight line** draws from where you press to where you release, with any of the four, and with Smooth. Release to keep one undoable edit or press Escape to cancel.
- Sand with Rough makes a natural beach without changing the ground. Land is the separate tool that raises and cuts coastline.
- W/S resizes by 1; Shift+W/S by 10; Shift+wheel also resizes. Ordinary diameter range is 4–120.

The terrain palette appears with Paint. Painting underwater is concealed by enabled Water. Below Size and Opacity, each ground material shows its own **character dial** (see [Earthen materials](materials.md#character-dials)). Forest shows **Density** in the same place and has its own layer; it leaves ground color intact. Drawing and Details creation tools were removed.

## Opacity and erasing

**D decreases Opacity by 5%; E increases it by 5%.** These keys work with Paint and Path, stay within 0–100%, and do not change tools or Strength. Typing in fields and open dialogs keeps ordinary keyboard behavior.

There is no separate Erase tool. With Paint selected, hold Shift and click or drag. A ground material defaults the Shift target to Surface paint; Forest defaults it to Forests. The **Shift erase target** selector also offers existing river water and legacy drawings/landmarks. Selecting a target does not change the active tool; ordinary unmodified Paint still paints the selected material. Whole-object targets ignore Opacity, including at 0%; surface/forest erasing uses Opacity.

Paint opacity accumulates across separate strokes. Repeated pointer samples inside one held stroke do not multiply coverage indefinitely. Shift+Paint reveals natural terrain color without changing heights. A hidden/locked Surface layer cannot be painted or erased. Forest density has separate Forests protection; Shift+Forest clears trees without changing ground color.

## Flatten edges

**D / E** make the current tool's main setting smaller / bigger: Strength for Raise, Lower and Smooth (1% steps up to 10%, then 5%), Carve depth for River (0.25 blocks) and Opacity for Paint and Path (5%). Shift+D/E takes four steps at once.

**Flatten** pulls the ground toward one chosen elevation. Lowering land to sea level leaves shallow water. Choose a lower target for deeper water or a higher target for dry ground. Smooth blends the heights of neighboring cells.

- **D / E** lower or raise the target by 1 block, or 10 with Shift. The target stays between the world's Seabed floor and Highest peak.
- **[ / ]** decrease or increase Strength. Hold Shift for four steps. Use lower strength to ease a slope into a path and higher strength to level a terrace. The ground changes only when you brush.
- At full brush coverage, one dab toward a target of 120 moves a cell at 80 to 81.4 at 35% Strength, or to 84 at 100%. Repeated dabs close the remaining gap.

Flatten works right up to the edge of the map. If terrain has run up the side, set the target to the height of the ground nearby and drag along the edge. Smooth softens a ridge there but takes many passes to bring it down.

## Why is my terrain too tall or too spiky?

Undo, lower Strength (press D), and build with several short strokes instead of one. To cap a whole world, lower *Highest peak* in World Settings; Raise will not go past it. Terrain made before v2.10 may already exceed the range; Raise leaves it as it is, and Smooth or Lower can bring it down.

Material texture is independent of the brush. See [Earthen materials](materials.md) for blending, terrain response and old-project compatibility.


## Parchment

Choose **Parchment** in the View bar. Raise, Lower, and Land update the elevation ink as you sculpt. Use **Contours** to control elevation lines and shore echoes. Switch to **3D Terrain** to see the same marks follow the paper relief.

**Paint** offers Hatch, Stipple, Woodland, and Fine Line alongside the full material and biome palettes. The ink brushes share the project's existing Grass, Sand, Forest density, and Loam channels, so switching between Terrain and Parchment shows the same edits in each style. To download parchment artwork, select Parchment before opening **Worlds** and choosing a Map PNG.
