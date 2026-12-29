# Forests and clearings

## Paint a woodland

1. Select **Paint (P/B)** and **Forest** in the material palette. This keeps Paint selected; there is no extra tool.
2. Choose a brush and its size. Soft gives gentle boundaries, Sharp a clear patch, Rough a ragged edge and Scattered loose groves.
3. Set **Density** (default 65%), the dial under Size and Opacity; `[` and `]` adjust it. Start around 40–65% for open woodland. Set Opacity below 100% for a gentler application.
4. Brush across suitable land. Switch to 3D to see the trees standing on the slopes.

Forest paints tree density, leaving ground color and elevation intact. Other materials still paint the ground. Density is a **target**, not a growth rate: on empty land, density 80% at opacity 50% gives 40% density; a second separate stroke approaches 60%. Repeated samples within one held stroke do not multiply opacity. A lower target thins existing woodland.

## Clear or protect trees

Hold Shift while painting Forest to clear density, or choose **Paint → Forest, then Shift-click/drag**. Opacity controls how much is removed. Surface paint erasing changes ground color and leaves trees alone. Forests has its own conditional layer: hide it for comparison or lock it to protect density edits. The row and eraser target appear whenever saved density is nonzero, even if terrain currently prevents visible trees. Clearing the final density removes those controls after the gesture ends.

Undo/Redo restores the full density edit. Escape stops a brush stroke and keeps edits already applied; it only discards uncommitted geometry for Path/River.

## How woodland follows the terrain

Forest grows single trees: leafy trees, firs on high and steep ground, and bushes around the edge. In 3D they stand on the ground. Density goes from an open glade (about 25%) to a closed canopy (100%). The same map always grows the same trees, so a wood does not reshuffle when it is redrawn or reloaded. How many you see also depends on whether trees can stand there. Brushes follow the ground under the trees. While you paint, the trees may trail the brush by a moment.

Trees avoid heights below sea level +2, neighboring height changes over 6 blocks, local river water, and committed Path corridors. Water/River water visibility switches do not make submerged land plantable. Suitable terrain changes update visible trees automatically.

In Studio’s 256 × 256 WebGL Terrain view, a tree can lean over a lake if its trunk stands on dry ground. Flooding hides submerged trees and their shadows. Forest paint stays in place, so trees can return as water recedes. See the bank from above or in Orbit.

Density is retained beneath unsuitable terrain: flood or steepen a woodland and trees disappear; restore suitable land and they return. Erase Forests to remove that saved density. Path blockers follow saved route geometry, so surface-erasing a path does **not** release its corridor; undo the Path commit to remove that record. Finished route editing/management is still future work.

## Saves, exports and compatibility

New project downloads/autosaves use **schema v5**, including a density value per map cell and a Forests visibility/lock state. Versions 1–4 still import. Their old dark-green Forest paint remains unchanged; it is not automatically converted into trees. Paint Forest over it to add woodland deliberately. Older application versions do not load v5 projects.

Trees that are switched on appear in shared and downloaded pictures and in both 2D and 3D. The Heightmap view and heightmap files leave them out and use the actual ground. Trees never change the saved terrain. In 3D they need a browser with WebGL 2; without it they are drawn flat on the ground. Dense woodland costs rendering time; use a lower density if needed.

The woodland is generated procedurally. Existing legacy landmark symbols remain compatible; they are separate content. They are not the unavailable Holler Maps library. No growth simulation, ecosystem, inhabitants, or storytelling tools are included.

The outer two map cells have no trees.
