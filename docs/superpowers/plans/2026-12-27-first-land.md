# First Land Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The front page is open water that people make land on, and Keep shaping → brings Pocket's tools in around it.

**Architecture:** There is one page, `app/pocket.html`. At a front-page address it starts with the class `intro`, which hides Pocket's controls and shows the opening. The opening lives in `app/lw/first-land.mjs`; `pocket.mjs` hands it a small set of functions and asks it before acting on a touch, the wheel or a key.

**Tech Stack:** Plain HTML, CSS and ES modules, no build step. `node --test` with jsdom. Playwright by hand.

**Spec:** `docs/superpowers/specs/2026-12-27-first-land-design.md`

## Global Constraints

- Words on the page, exactly: *It’s just water.*, *Keep shaping →*, *Go straight to the editor*, *Your maps*, *Your worlds*, *My images*. In Pocket: *Open in Studio*.
- Nothing is stored before Keep shaping →. Saved maps, worlds and pictures are never changed.
- At `pocket.html` Pocket behaves exactly as before, apart from Open in Studio.
- `editor.html`, `app.mjs` and `desktop/` are not touched.
- No new dependencies. Start timings and sizes from `studies/first-land/`.
- Nothing goes to `main` or `landwright.vercel.app` until the owner has tried it.

## Review Focus

- Storage is blocked or full at Keep shaping →: the island stays on screen with Pocket's usual message (Task 2).
- Someone with saved maps draws on the front page: their maps are byte for byte the same, and the island is one more map (Task 2).
- The browser takes the touch away mid-drag: the sea is empty again and the hint comes back (Task 1).
- The window changes size while the view is pulling back: it ends on the whole block with the button showing (Task 2).
- A map with place names is opened in Studio: the names come too (Task 4).

---

### Task 1: Water, the hint and the first land

**Files:** Create `app/lw/first-land.mjs`, `tests/first-land.test.mjs`. Modify `app/pocket.html`, `app/lw/pocket.mjs`, `tests/support/pocket.mjs`.

**Interfaces, produced:**
- `openPocket({wide, high, url, storage, still=true, webgl=true, tag})` in the test support. `tag` loads a fresh copy of `pocket.mjs`.
- `firstLand(pocket) → {down(e): boolean, lifted(): void}`. `pocket` is `{cam, size, sea, heights(), touching(), look(view), water(brushSize), home(), keep()}`.
- `body.intro` is set by a line of script in `pocket.html` when the path ends in `/` or `/index.html`, or the address has `?first`.

- [x] Write failing tests: at `/`, the page has `intro` and no start screen; at `/pocket.html`, neither the class nor the opening. A primary touch makes land and sets `touched`. A second finger, a right button, a shift-drag, the wheel and the keys Tab, C and Z leave the camera, the land and `body` alone. `localStorage` is empty after a stroke. A cancelled touch leaves no land and removes `touched`. Seven seconds of the moving hint make no land. With animations off, the hook has a dotted line. The first link in the page is *Go straight to the editor*, to `pocket.html`.
- [x] Run `node --test tests/first-land.test.mjs`; expect failures.
- [x] Implement. In `pocket.mjs`: `let first=document.body.classList.contains('intro')`; `save()` returns true while `first`; the saved map isn't loaded; `first=firstLand({...})` replaces the start screen; `down`, `wheel` and `keydown` ask it first; `end()` calls `lifted()`.
- [x] Run the new tests and `tests/pocket-*.test.mjs`; expect all to pass. Commit.

### Task 2: The pull-back and Keep shaping →

**Files:** Modify the Task 1 files. Create `tests/first-land-forge.test.mjs`.

**Interfaces, produced:** `pocket.keep(): Promise<void>` ends the opening, brings back maps kept in the old way, and saves the island. `withoutGraphics()` in `first-land.mjs`.

- [x] Write failing tests: a long stroke is revealed 1100 ms after the lift, a tap after 4500 ms, and a new touch before then starts the wait again. A resize while flying ends on the block with the button. Keep shaping → stores one map, shows the tools, makes the address `pocket.html` and the title *Landwright Pocket*, and gives the visitor's own Land brush size back. Undo then works. With two saved maps, both are unchanged and there are three. With storage that throws, the island stays and the message shows. Without WebGL 2, `plain` is set and both the button and the first link open `studio.html`.
- [x] Run, expect failures; implement; run with the Pocket tests; commit.

### Task 3: Coming back, and My images

**Files:** Create `app/images.html`, `app/lw/images.mjs`, `tests/first-land-return.test.mjs`. Move `image-library.mjs` to `app/lw/image-library.mjs`. Delete `landing.css` and `landing-library.mjs`.

**Interfaces, produced:** `kept(name, store, idb): Promise<number>` in `app/lw/kept.mjs` counts a database's records and never creates the database.

- [x] Write failing tests: `kept` gives 0 and leaves no database behind when there is none, and counts one that exists. Each of the three links shows only for someone with that kind of thing; deleted worlds don't count. The images page lists what is in `landwright-images` and can add to it.
- [x] Run, expect failures; implement, keeping the database name, version and records as they are; run; commit.

### Task 4: Open in Studio

**Files:** Modify `app/pocket.html`, `app/lw/pocket.mjs`, `app/lw/place-names.mjs`. Create `app/lw/to-studio.mjs`, `tests/pocket-to-studio.test.mjs`.

**Interfaces, produced:** `sendToStudio(world, labels, {idb, storage}): Promise<string|null>` gives the new world's id, or null where the browser can't keep it. `namesKey(id)` and `nameAt({x, y, name})` in `place-names.mjs`.

- [x] Write failing tests: the button stands beside Share and is only for a mouse and a window at least 900 px wide. Sending twice makes two worlds with different names, and Pocket's own map is unchanged. `landwright-current` is the new world. Its heights match, and Studio shows its place names. Null when storage is refused, and Pocket says how to carry on.
- [x] Run, expect failures; implement; run; commit.

### Task 5: The two front doors

**Files:** Modify `index.html`, `vercel.json`, `app/pocket.html`, `tests/vercel.test.mjs`, `tests/library-reopen.test.mjs`. Create `app/first-land.jpg` (1200 × 630, the empty sea). Delete `app/index.html`.

- [x] Change the tests first: `/` and `/index.html` serve `app/pocket.html`; `/images` works; the GitHub homepage goes to `app/pocket.html?first` and has a plain link for anyone it doesn't move. Both pages' tags say *Landwright* and *It’s just water.* with a picture that exists.
- [x] Run, expect failures; implement; run; commit.

### Task 6: On a big screen, and the record

**Files:** Modify `handoff.md` and its snapshot, `docs/release-history.md`, `README.md` if it names the homepage. Delete `studies/first-land/`.

- [x] In Chromium at 390 × 844, 844 × 390, 1366 × 768 and 1920 × 1080: open, draw, pull back, Keep shaping →, scroll to zoom, right-drag to turn, reload, Open in Studio. No page errors, and nothing overlaps. Fix what is wrong.
- [x] Run the whole suite; expect no failures. Commit, push, and make a new preview for the owner.
