# First land: the landing page as a playable study

**Throwaway.** It exists to be tried on a real phone and a school Chromebook. It isn't linked from any page, it has no tests, and nothing in `app/` is changed by it.

The page is Pocket with its controls out of sight:

1. Open sea, edge to edge, with one line: "It's just water." A ring hints at a drag along an open hook. It never draws.
2. The visitor drags, and land comes up. The line and the hint go at the first touch.
3. After a pause the view pulls back: the sea was a block of world. The small wordmark leaves its corner and becomes the title.
4. **Forge ahead** keeps the island. On a phone Pocket's tools come in around it. On a computer it is saved in Worlds and opens in Studio.

Nothing is stored before Forge ahead. Someone with saved maps also sees a "Your maps" link.

## Try it

```bash
node studies/first-land/build.mjs
```

```bash
python3 -m http.server 8000 -d studies/first-land/dist
```

Add `?speed` to the address to see how long each frame took during the last drag.

`build.mjs` copies `app/` to `dist/` and adds `opening.html` and `opening.mjs` to a copy of Pocket's page and module. It stops if Pocket's page no longer has the lines it looks for.
