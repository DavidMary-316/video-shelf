# Video Shelf: design revamp and architecture plan

Written 2026-12-19 against GitHub `main` at `f7fc0d3` (version 0.15.0). Update, same day: all three looks are on `main` as a trial in 0.16.0 (the "Look" choice in the header, `looks.css`, and the "Trial looks" part of `app.js`). Classic is still the default. The data fixes in step 1 are not done, and step versions below move up accordingly.

## Summary

- **Design:** the colours, logo and quiet tone are good. The layout is the problem: the saved list, which is the point of the app, sits below everything else. The revamp moves the list up, keeps the player in view on computers, and shrinks the header.
- **Architecture:** keep it. Plain files, no build step, no framework, no account and no server still suit this app. It needs two data-loss fixes, a split of `app.js`, and a small set of tests.
- **Order:** data fixes first, then tests and the split, then the new layout, then visual polish. Each step ships on its own.

## What was found

Measured in headless Chromium with a made-up shelf of 24 videos (450 for the speed check). YouTube and Vimeo were replaced by stand-ins, so real playback was not tested.

### Data safety (fix first)

| # | Finding | Evidence |
|---|---|---|
| A1 | **A failed save is silent.** `save()` swallows every error. If browser storage is full or blocked, the page says "Added." and the video is gone on the next visit. | Forced a storage error while adding: the message was still "Added." |
| A2 | **Two open tabs overwrite each other.** Each tab keeps its own copy of the list and writes all of it. | Removed a video in tab B, then starred one in tab A: the removed video came back (24, not 23). By the same mechanism, a video added in one tab can be lost. |

### Layout

| # | Finding | Evidence |
|---|---|---|
| B1 | **The list starts too low.** | First row is 725px down on a 1280x800 desktop, and about 1,230px down on a 390x844 phone (almost a screen and a half). |
| B2 | **On a phone, tapping a video starts it off-screen.** Nothing scrolls, so the only sign is a highlighted row and the "Player" button. | Player was entirely above the screen after tapping the second row. |
| B3 | **On desktop, scrolling to the list pushes the player away**, and the list then scrolls inside its own 60vh box. | Screenshot at 1280x800. |
| B4 | **Titles are cut to about two or three words.** Thumbnail, star and x leave little room in a 340px column, and the "YouTube ·" prefix often pushes the channel name onto a second line. | Screenshots, both sizes. |
| B5 | The header takes 125px on desktop and 178px on a phone, mostly logo and rarely used buttons. | Measured. |
| B6 | The empty player is a large black box. On phones it says "Paste a link on the right", but the form is below. | Screenshot at 390px. |
| B7 | The embedding hint is always visible, and Auto-play sits on its own row away from Previous and Next. | Screenshots. |

### Visual and accessibility

| # | Finding | Evidence |
|---|---|---|
| C1 | **The intended fonts never load.** The CSS names Inter and Space Grotesk, but nothing supplies them, so most visitors see a system font. | No `@font-face` or font link in the repo. |
| C2 | **The Manage window does not hold keyboard focus.** Focus stays on the page behind it, and the arrow keys change the video behind it. | Focus was on "Manage" after opening; Right arrow moved to the next video. |
| C3 | Focus is lost after removing a video, or un-starring one in the Favorites view. | Focus fell back to the page body. |
| C4 | Star and x are 32x32px, side by side. That is small for thumbs, and one of them removes the video. | Measured. |
| C5 | Field borders are nearly invisible in light mode (1.15:1 against the field). Text contrast is fine (4.88:1 or better for the muted pairs checked). | Calculated from the colour tokens. |
| C6 | No favicon, no `theme-color`, and no preview image for shared links. | `index.html` head. |

### Code

| # | Finding |
|---|---|
| D1 | `app.js` is 715 lines in one function covering storage, lookups, player, list, Manage window, backup and theme. About half the interface is built in script, the rest is in `index.html`. |
| D2 | There are no automated tests. Past releases were rolled back by restoring whole files. |
| D3 | Vimeo unlisted links (`vimeo.com/ID/HASH`) lose the hash, which those videos need in order to play. |
| D4 | Every keystroke in the filter rebuilds every row: 24 to 173ms with 450 videos on a fast computer. Not urgent, but slower phones will feel it. |

## Decisions

1. **No framework and no build step.** The app is small, has no dependencies, and the README promises both. A rewrite would add upkeep without fixing anything above.
2. **Split with plain scripts on the shared `VS` object**, the pattern `links.js` already uses.
3. **Stay on local storage.** A few hundred videos are far below its usual limit of about 5MB. IndexedDB is not needed.
4. **Keep the saved data format and storage keys.** Every existing shelf and every exported file must keep working.
5. **No new outside services.** Fonts are hosted in the repo, never loaded from Google, because the README promises only YouTube and Vimeo are contacted.
6. **Keep what was already settled:** the logo artwork and blue accent, star and x on the right of each row, the structure of the Manage window, undo for every removal, the three-mode auto-play button, and favorites being kept by automatic removal.

## Target layout

**Not final: the owner is choosing between three looks** (side by side, library, shelves) by using the 0.16.0 trial. Once one is chosen, move its rules into `style.css`, delete the other looks and the Look choice, and clear the `video-shelf-look-v1` storage key. The owner tried them on a laptop and likes them, but has not picked one yet. The recommendation is *library*: a grid of large thumbnails for choosing, which becomes player plus list while something plays, with channels as a row of buttons. The sketches below show *side by side*. Do not start step 3 until the choice is recorded here.

**Decided:** the player does not stick to the top on phones. Starting a video scrolls up to the player, the page then scrolls normally, and the "Player" button brings you back.

Desktop, 861px and wider. The player stays put while the list scrolls:

```text
+--------------------------------------------------------------------+
| logo (48px)   [ Paste a YouTube or Vimeo link      ] [Add]     [...]|
+------------------------------------------+-------------------------+
|                                          | Saved videos (24) Manage|
|                                          | [Search.....] [Channel v]|
|              player 16:9                 | thumb Title on two lines|
|                                          |       Channel      * x  |
|                                          | thumb Title on two lines|
+------------------------------------------+       Channel      * x  |
| Title                                    | ...                     |
| [Prev] [Next] [Auto-play]  Open original | (list fills the height) |
+------------------------------------------+-------------------------+
```

Phone, 860px and narrower:

```text
Nothing playing                  Playing
+----------------------+         +----------------------+
| logo           [...] |         | player (scrolls away)|
| [Paste link...] [Add]|         | Title                |
| > Play last video    |         | Prev Next Auto  Open |
|   from 12:34         |         +----------------------+
| Saved videos  Manage |         | Saved videos  Manage |
| [Search] [Channel v] |         | [Search] [Channel v] |
| rows...              |         | rows...              |
+----------------------+         +----------------------+
```

- `[...]` is a menu holding Export list, Import list and Light/Dark mode.
- The optional title moves behind a small "Add a title" control that opens the field under the link box. It is not removed.
- Messages (`#msg`) sit under the link box and take no space when empty.
- Side column grows from 340px to about 400px. Channel names use the body font, and "YouTube" is dropped from rows. Vimeo and playlists stay labelled.
- On a phone with nothing playing, the black box is replaced by a slim "Play last video" card. With no last video, it is hidden.
- On phones, starting a video scrolls to the player. Nothing is fixed to the top. Auto-play moving to the next video must not scroll the page, since the person may be browsing the list.
- The embedding hint moves next to "Open original" as a small "Won't play?" note that opens on tap.

## Steps

### Step 1: data fixes (0.15.1)

- `save()` reports success or failure. On failure, show a lasting error that suggests exporting, and do not say "Added." (A1)
- Listen for the browser's `storage` event and bring in changes from other tabs. (A2)
  **Watch out:** `current`, `visible`, `hist`, `selected`, `pending`, `rowEls`, `resumeItem` and `undoInfo` all hold the item objects themselves. Match by `kind + ':' + ref` and update the existing objects in place, including clearing `fav` when it is gone. Do not swap in freshly parsed objects. A change from another tab must not interrupt the playing video.
- Keep the Vimeo hash: store it as an optional field, use it in the embed URL (`?h=`) and the original link, and carry it through the JSON import, which copies fields one by one. Existing items without it keep working. (D3)

**Done when:** a forced storage error shows a warning; the two-tab case ends at 23; a video added in one tab survives a change in the other; a 0.15.0 export still imports.

### Step 2: tests and split (0.15.2, no visible change)

- Extend `tests/` first (`tests/looks.cjs` already covers the looks and the main actions): Node's built-in test runner for link reading and text import, plus a browser check for add, play, filter, favorite, remove and undo, export and import, Manage, and the two step 1 fixes. Test tooling stays out of the app itself.
- Then split `app.js`:

| File | Holds |
|---|---|
| `links.js` | As now |
| `store.js` | Items, saving and loading, other-tab updates, options, position, backup dates |
| `lookup.js` | Title and channel lookups |
| `player.js` | The video frame, end and time messages, resume |
| `manage.js` | Manage window and selection bar |
| `app.js` | List, filter, add form, import and export, theme, start-up |

- Move fixed markup (Manage window, selection bar, toast, notice, channel dropdown, auto-play button) from script into `index.html`.

**Done when:** the same tests pass before and after the split, and screenshots match.

### Step 3: layout and behaviour (0.16.0)

- Build the target layout. (B1 to B7)
- Use the native `<dialog>` element for the Manage window, so focus stays inside and Escape works. Arrow keys ignore the player while it is open. (C2)
- After a removal, move focus to the next row, or to the filter if none is left. (C3)
- Star and x get 44x44px touch areas on touch screens, with the icons the same size. (C4)

**Done when:**
- First row starts within 260px on 1280x800, and within 420px on 390x844 with nothing playing.
- Tapping any row on a phone scrolls the player fully into view, and scrolling down afterwards moves it off-screen as normal.
- No sideways scrolling at 320, 390, 768, 861, 1280 and 1920px wide.
- Every control can be reached and used by keyboard, with visible focus.

### Step 4: visual polish (0.17.0)

- Space Grotesk, self-hosted as one Latin woff2 file, for headings. Body text uses the system font on purpose, so drop Inter from the stack. Include the font's licence file. (C1)
- Tokens for spacing, corner radius and text size, replacing the many one-off values. Field borders reach 3:1. (C5)
- One set of inline icons in the style of the auto-play button.
- Favicon from the logo, `theme-color` for both modes, and a link preview image. (C6)
- Short transitions (about 150ms) that respect reduced motion.
- Debounced filter and `content-visibility: auto` on rows, then measure the 450-video case again. (D4)
- New README screenshot, which the changelog already lists as wanted.

**Done when:** light and dark both checked at phone and desktop sizes, text at 4.5:1 and control borders at 3:1 or better.

## Not in this plan

Accounts or sync, a framework, offline install, drag-to-reorder, folders or tags, and renaming saved videos. Renaming and reordering are the most natural next features after this.

## Risks

- **Auto-play and resume** rely on messages from the YouTube and Vimeo frames that the stand-ins cannot prove. Test with real videos on a preview link before every merge that touches the player. Moving the frame in the page reloads the video, so change layout with CSS only.
- **Publishing:** pushes to `main` appear to go straight to the live site through Cloudflare Pages. Use a branch and its preview link.
- **Public files:** the repo is public and the site serves its files, so anything committed under `docs/` or `tests/` is public too.

## Owner's choices

Defaults are used unless the owner says otherwise. The look itself (see Target layout) has no default and needs an answer.

1. Smaller logo in the header, 96px to about 48px. *Default: yes.*
2. Player sticks to the top on phones while playing. **Decided: no.**
3. Export, Import and theme move into one menu. *Default: yes.*
