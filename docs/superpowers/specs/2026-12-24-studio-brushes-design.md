# The same four brushes in Studio

**Why.** The owner approved Pocket's new brushes and then asked for them in Studio. Studio still has the seven unnamed icons and the old strokes. On a default map a two-second drag with Raise adds 5 height steps out of 170, a press with Soft does nothing, and Hard, Coast and Grain leave a cake, a star and a rash.

**What it becomes** (the brushes are those of [the Pocket design](2026-12-24-brushes-design.md))
- **Soft, Sharp, Rough, Scattered**, each with its name and a picture made by the brush itself, with the tool and paint in hand. They take the place of the seven icons and the explanation under them.
- The switches **Square** and **Straight line** work with all four.
- **Raise and Lower keep building for as long as the button is down.** Smooth and Flatten keep working while the pointer rests. Strength is the same as in Pocket, so never less than Studio had.
- Pocket and Studio run the same stroke code. A fix to one reaches the other.
- A slow computer or a large map builds as much in the same time. Before, a frame counted for 50 ms at most, so Raise lost strength below 20 frames a second.

**What differs from Pocket, because Studio is Studio**
- One brush for all tools, as before, just like Size.
- Every map size and shape. Nothing gets steeper than about 68 degrees, whatever the size of the map.
- Shift still turns Raise into Lower and Paint into erasing, now also while holding still. Reversing halfway starts from the ground as it is then.
- The ground still heaves gently after the brush.
- Path shows the brushes too. It always painted with the brush in hand, but its buttons were greyed out. River and Land keep their own plain brush, whatever is in hand, and show no brush row. Smooth only has Straight line, because a brush made no difference there.
- Straight line now works in Paint and Path as well. Esc cancels a line, and a finished one is a single step to undo.
- The outline at the pointer shows the real edge of Rough and the patches of Scattered, in 2D and 3D.
- The line at the bottom of the map says what holding, Shift and Esc do.

**Approaches**
1. Copy Pocket's stroke code into Studio: quick, but the two would drift apart again.
2. Only swap the icons and names and keep Studio's strokes: the same names would do different things.
3. *Chosen:* move the strokes into modules that both apps use.

**Not in this step:** Land first in the toolbox, starting with Land or Water, a slimmer Paint panel, clearer icons. The older editor at the root of the repository keeps its brushes.
