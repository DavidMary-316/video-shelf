# Handover prompt

Paste everything below the line into a new session opened in this repo's folder.

---

You are continuing work on Video Shelf, a small web app for saving and playing YouTube and Vimeo links. It is plain HTML, CSS and JavaScript with no build step, no dependencies and no server. The audit and plan are finished. Three looks are on `main` as a trial in 0.16.0 ("Look" choice in the header, Classic is the default). The owner likes them but has not picked one. Nothing else in the plan has been built. Your job is to carry out the plan, starting with **step 1 only**.

**Before anything else**

1. Run `git status`, then `git pull --ff-only`. Confirm that `app.js` says `VERSION = '0.16.0'` or later. The audit was made against `f7fc0d3` (0.15.0), so check which findings still apply.
2. Read `docs/REVAMP-PLAN.md` in full, then `app.js`, `links.js`, `index.html`, `style.css`, `looks.css` and the top of `CHANGELOG.md`.
3. Ignore the `manage-menu` branch. It is an earlier, unmerged version of the Manage menu. `remove-options` and `look-trial` are already merged. Do not delete either without asking.

**This session: step 1, data fixes, version 0.16.1**

- A failed save must show a lasting warning, and must not say "Added."
- Two open tabs must stop overwriting each other. Many variables hold the item objects themselves, so update those objects in place, matched by `kind + ':' + ref`. The plan lists them. Never interrupt the playing video.
- Keep the hash in unlisted Vimeo links, including through JSON import.

Reproduce each problem before fixing it, then show the same check passing. The plan lists what "done" means. Then stop, report, and let the owner try it before you start step 2.

**Rules**

- Do not change the local storage keys (`video-shelf-*`) or break existing shelves and exported files. New fields must be optional.
- No framework, build step, runtime dependency, or new outside service. Fonts are self-hosted.
- Keep the choices under "Decisions" in the plan, especially item 6.
- Build video frames once and do not move them in the page, because moving one reloads the video.
- Put saved or fetched text on the page with `textContent`, never `innerHTML`.
- Follow the existing style: plain-language comments, small commits, `VERSION` in `app.js`, and a `CHANGELOG.md` entry per release. Update the README when behaviour or the file list changes.
- The owner wants Cloudflare Web Analytics gone, because the README promises that only YouTube and Vimeo are contacted. The dashboard showed it as disabled on 2026-12-19, but a build made after that still had the script. Check the live page source for `cloudflareinsights`. If it is still there, the owner needs to delete the site under Web Analytics in Cloudflare, then redeploy.
- Work on a branch. Cloudflare preview links need a sign-in, so test locally too. Pushes to `main` appear to go live, so ask the owner before pushing, opening a pull request or merging. The repo is public.

**Testing**

- Serve the folder with `python3 -m http.server 8000` and open `http://localhost:8000`. Opening the file directly breaks YouTube playback (error 153).
- For browser checks, Playwright is installed in `~/dev/go-live/node_modules`, with browsers in `~/.cache/ms-playwright`. Chromium lacks some system libraries here. Without admin rights, this worked: `apt-get download libnspr4 libnss3 libasound2t64` in a temporary folder, unpack each with `dpkg-deb -x`, and put the unpacked `usr/lib/x86_64-linux-gnu` on `LD_LIBRARY_PATH`.
- `tests/looks.cjs` checks every look at phone and computer sizes. Run it with `PLAYWRIGHT=~/dev/go-live/node_modules/playwright node tests/looks.cjs`; it ends with `FAILS []` when all is well.
- Not confirmed in 0.16.0: real Vimeo playback in the new looks (the test browser reported no playing time), and the looks on a real phone. Real YouTube worked.
- Stub YouTube and Vimeo in automated checks. Stubs cannot prove auto-play, resume or removal after watching, so anything touching the player also needs a try with real videos. Say plainly if that was not done.
- Check phone (390x844) and desktop (1280x800), light and dark, with an empty shelf, about 24 videos and about 450.

**Later sessions**

Step 2 is tests and splitting `app.js`, step 3 the new layout, step 4 visual polish. Do one per session, in order. Before step 3, check that the plan records which of the three looks the owner chose, and ask if it does not. The player must not stick to the top on phones; that is decided. For the other items under "Owner's choices", use the defaults if there is no preference.

When you finish, report what changed, what you tested and how, what you did not test, and what the owner should try.
