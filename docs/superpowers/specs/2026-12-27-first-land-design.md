# First land: a landing page you make something on

**Why.** Today's front pages show everything in a film before anyone clicks, and then the app opens on two flat colour swatches. The best moment comes before the app does. The new page promises almost nothing and lets the visitor's own hand deliver: under-promise, over-deliver. It is for anyone who opens the link on any day, so it has to pay off within seconds.

## What people see

1. **Water.** Open sea to every edge of the window, a small Landwright wordmark in the corner, and one line: *It's just water.* A soft ring presses the water and glides along an open hook, then rests and repeats. It hints at a drag and never makes land.
2. **Land.** At the first touch the line and the hint go. Land comes up under the hand, with its beaches and shallows. Nothing else is on screen.
3. **The block.** About a second after a real piece of land, or about five after a single tap, the view pulls back and turns. The sea was a block of world in the dark. The wordmark leaves its corner, grows and settles under the block. On a computer there are two ways on: **Continue in Studio** (*The precise one*), which leads, and **Continue in Pocket** (*The quick one*). On a phone or tablet there is only Pocket.
4. **The app.** Studio opens on the island, as a world called *First land*. Pocket's tools appear around it without it leaving the screen. It is saved now, and not before.

On a computer, Pocket also gets a quiet **Open in Studio** button beside Share.

## Decided with the owner (December 27, 2026)

- The words *It's just water*, the wordmark in the corner, and the hint of a drag in a suggested shape.
- Studio on a computer is the main app, and Pocket the quick one. The page offers both, in place of a single *Forge ahead* that always led to Pocket (changed December 28, 2026).
- Studio's picture should match Pocket's. That is its own piece of work.
- The owner's own judgment comes first for now, ahead of the testers'. Maps kept from earlier versions need no protecting.
- No campaign, sharing or sound in this work.
- The first drag felt smooth on the owner's phone in the playable study (`studies/first-land/`).

## Approaches

1. ***Chosen:* the page is Pocket with its controls out of sight.** Nothing loads when someone carries on in Pocket, and the page can't drift from the app. Changes to Pocket can affect it.
2. A separate page that borrows Pocket's terrain: freer to style, but Pocket's drawing code is one piece, so it would be split first or copied.
3. A film that plays when you drag: smooth anywhere, but it isn't the visitor's island, so there is nothing to keep.

Leading straight to Studio on a computer was tried first. Studio has a flat sea, a stepped coast and no cut sides, even in 3D, so the island gets plainer there until its picture matches.

## Rules

- Only one finger or the left mouse button draws. Pinching, scrolling and turning do nothing until the visitor carries on.
- A new touch before the view pulls back cancels the wait. A resize or a turned phone keeps the right picture for the moment.
- Nothing is stored before that choice, and maps already saved are never changed.
- With animations turned off, the hook is a still dotted line and the view changes at once.
- By keyboard, the first Tab reaches *Go straight to the editor*, which opens Studio.
- Where the browser can't keep a world for Studio, the island carries on in Pocket, which says why.
- Without WebGL 2, the page shows the wordmark and *Continue in Studio*.

## The builder's calls

- **One page for both addresses.** The GitHub homepage sends people to it. It builds on #72, which gives the Vercel address its pages from `app/`, so #72 goes in first.
- **The original editor loses its front door.** The homepage is the only page that leads to `editor.html`. It keeps working at its address and in the desktop app, and its worlds open in Studio, which shares its library.
- **My terrain images moves to its own page.** Only the homepage uses it, and people's pictures are stored in their browser. A small *My images* link shows on the new page only for someone who has some.
- **Coming back.** *Your maps* shows for someone with maps in Pocket, *Your worlds* for someone with worlds in Studio, both if both.
- **Open in Studio** puts a new copy in Worlds each time and leaves Pocket's map alone, so it never overwrites work done in Studio.
- A shared link shows the name, *It's just water*, and a picture of the empty sea.

## Not in this work

Changes to Studio's look, retiring the original editor, new tools, accounts, or anything that explains features on the page.

It has failed if someone needs instructions, if the first drag stutters, or if anyone's saved maps, worlds or pictures can't be reached.

## Left to the builder

- How the opening attaches to Pocket. It should be its own module with a small way in, not more code inside `pocket.mjs`, and Pocket's page must not be kept by hand in two files.
- Exact timings, sizes and easing. Start from the study.
- Pocket on a large screen with a mouse needs checking: brush size, scroll to zoom, right-drag to turn, and the toolbar's place.

## Before it goes live

- Tests for every rule above, and the whole suite passing.
- The owner tries the finished page on a phone, a computer and a school Chromebook. The Chromebook has not been tried yet.
- The study folder is removed.
