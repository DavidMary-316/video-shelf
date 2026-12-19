# Changelog

All notable changes to Video Shelf are listed here, newest first.

**Numbering.** A new feature raises the middle number (0.4.0 to 0.5.0). A fix raises the last number (0.3.0 to 0.3.1). Version 1.0.0 is the public release. Versions are whole numbers, so 0.10 comes after 0.9. Dates are UTC.

## Unreleased

Work toward 1.0.0. The plan is open and will change as ideas come up. Ideas being considered:

- A screenshot in the README and the repository description.

## 0.16.0 (2026-12-19)

- **Three new looks to try.** A "Look" choice in the header switches between Classic (the page as it was, and still the default), Side by side, Library and Shelves. The choice is remembered in this browser. The shelf itself is the same in every look.
  - **Side by side:** player on the left, staying in view on a computer, with the list on the right.
  - **Library:** a grid of large pictures, with channels as a row of buttons. On a computer the list moves beside the player while a video plays.
  - **Shelves:** one shelf per channel, slid sideways. Channels with one or two videos share the last shelf.
- In the new looks the link box is in the header, the title box appears once a link is typed, and Export, Import and light or dark mode are in the "⋯" menu. Picking a video scrolls to the player, and nothing sticks to the top on phones.
- The layouts are in their own file, `looks.css`. This is a trial: one look will be kept.

## 0.15.0 (2026-12-06)

- **Manage window:** a "Manage" button beside "Saved videos" opens a window over the page with plenty of room. Each kind of control has its own heading, with space and a thin line between them:
  - **Remove a channel:** pick a channel (or Favorites, or Unknown channel). The button says how many videos will go, for example "Remove 14 videos". One tap removes them, and the window closes.
  - **Choose videos:** "Select videos" puts a tick box on every row. A bar at the bottom of the screen shows how many are ticked, with "All shown", "None", "Remove" and "Done". Only videos on screen can stay ticked, and the selection switches off by itself after removing.
  - **Automatic:** a switch, "Remove videos after I watch them". A video leaves the shelf when it finishes playing, and favorites are kept. It works for YouTube and Vimeo videos, not playlists or live streams.
  - **Delete everything:** last, on its own, in red. The first tap on the button changes it to "Tap again to delete all N", and a second tap does it. "Export a backup first" sits just above.
- **Undo for every removal:** "Removed N videos. Undo" stays for 15 seconds (8 seconds for a single video) and puts each video back in its old place.
- The star and × stay on the right of each row, as before. They are hidden only while videos are being ticked.
- Buttons that remove things are red.
- **Importing a list is faster and shows its progress.**
  - Channel names are now looked up 8 at a time instead of 4.
  - The dropdown and the saved list are refreshed at most every second and a half while names arrive. Before, both were put off until the very last lookup had finished, so the dropdown stayed on "Unknown" for a long time, and a refresh in the middle lost all the progress.
  - Videos whose channel has not been looked up yet are listed as "Finding channels… (N left)". "Unknown channel" is now only for videos whose channel really could not be found (private or removed).
  - The channel dropdown stays on the page even when the shelf is empty.
- **Export tells you what it did.** The file is named with the date and the number of videos, for example `video-shelf-2026-12-06-506-videos.json`, and the page says "Exported all 506 videos as ...". Exporting with nothing on the shelf says so instead of making an empty file. Export always writes the whole shelf, even while a channel filter is on. [`4ece2ec`](https://github.com/DavidMary-316/video-shelf/commit/4ece2ec), [`53f1ded`](https://github.com/DavidMary-316/video-shelf/commit/53f1ded), [`1fec675`](https://github.com/DavidMary-316/video-shelf/commit/1fec675)

## 0.14.0 (2026-11-28)

- Favorites: every row in the list has a star beside the remove button. Tap it to mark the video as a favorite (the star fills in) and tap again to remove it. The change happens in place, so the list does not jump.
- The channel dropdown gets a "★ Favorites" choice, listed right after "All channels" once at least one video is starred. It shows only your favorites, and it works with the text filter.
- Previous, Next, Shuffle and Auto-play stay inside what the list is showing, so choosing Favorites lets you play or shuffle just your favorites.
- Favorites are saved with each video, so they are included when you export your list and come back when you import it.
- Styles for the star were added to `style.css`. [`8ec0277`](https://github.com/DavidMary-316/video-shelf/commit/8ec0277), [`048de71`](https://github.com/DavidMary-316/video-shelf/commit/048de71)

## 0.13.0 (2026-11-28)

- "Play last video" now carries on from where you left off. While a YouTube or Vimeo video plays, the page keeps note of the playing time (saved in this browser every few seconds, and when you leave the page), and the button starts the video at that point. The button shows the time, for example "Play last video from 12:34: Title".
- A video that finished, or is almost finished, starts from the beginning next time. Only the last video's place is kept, and playlists and live streams are not tracked. [`2222643`](https://github.com/DavidMary-316/video-shelf/commit/2222643)

## 0.12.1 (2026-11-28)

- Fixed the shuffle icon on the auto-play button: the lower arrowhead was not lined up with the end of its line. Both arrowheads now sit exactly on their lines. Nothing else changed. [`2a264bf`](https://github.com/DavidMary-316/video-shelf/commit/2a264bf)

## 0.12.0 (2026-11-28)

- One auto-play button replaces the two checkboxes. It sits next to the "Auto-play" label under the player, and each press moves to the next of three modes, then back to the first: a circle with a bar (off, the video just ends), a loop (in order, the next video in the list starts) and crossing arrows (shuffle, a random video starts).
- The mode is remembered in this browser. A choice saved by the earlier two checkboxes is converted automatically.
- Styles for the button were added to `style.css`. [`c3bac76`](https://github.com/DavidMary-316/video-shelf/commit/c3bac76), [`a2e26f0`](https://github.com/DavidMary-316/video-shelf/commit/a2e26f0)

## 0.11.1 (2026-11-27)

- Fixed Auto-play next not moving on when a video finished. The page now keeps asking the YouTube or Vimeo player to report the end of the video for a few seconds after it loads, because the player is not always ready the moment it appears.
- Turning Shuffle on now also turns Auto-play next on, so a shuffle keeps going by itself. Auto-play next can still be turned off on its own. [`e1b4741`](https://github.com/DavidMary-316/video-shelf/commit/e1b4741)

## 0.11.0 (2026-11-27)

- **Auto-play next:** a checkbox under the player. When a YouTube or Vimeo video ends, the next one starts. YouTube playlists are skipped. Some phones refuse to start a video without a tap, in which case the next video waits for one.
- **Shuffle:** a checkbox under the player. Next picks a random video, and Previous goes back through the ones already played.
- Previous, Next, Shuffle and Auto-play now stay inside what the list is showing, so picking a channel keeps you inside that channel.
- **Play last video:** when nothing is playing, a button offers the video that was playing last time.
- Both checkboxes are remembered in this browser. [`c37594d`](https://github.com/DavidMary-316/video-shelf/commit/c37594d)

## 0.10.0 (2026-11-27)

- Undo for delete: after you remove a video, a short "Removed ... Undo" message appears for 8 seconds. Undo puts the video back in its old place (and plays it again if it was the one playing). Only the most recent removal can be undone.
- Backup reminder: a gentle note at the top of the side column appears when your list has no backup yet (5 or more videos) or 10 or more videos have been added since your last export. "Export now" downloads the backup, and "Later" hides the note for 3 days.
- Styles for both were added to `style.css`. [`1ca81be`](https://github.com/DavidMary-316/video-shelf/commit/1ca81be), [`eac7309`](https://github.com/DavidMary-316/video-shelf/commit/eac7309)

## 0.9.1 (2026-11-27)

- Behind-the-scenes tidy-up with no change in how the page works: the code that reads video links and text-list imports moved into its own file, `links.js`, so `app.js` is smaller and easier to change safely. [`9db1bc3`](https://github.com/DavidMary-316/video-shelf/commit/9db1bc3), [`d7adaee`](https://github.com/DavidMary-316/video-shelf/commit/d7adaee), [`99353df`](https://github.com/DavidMary-316/video-shelf/commit/99353df)

## 0.9.0 (2026-11-27)

- Added a channel dropdown above the filter box. It lists the channels on your shelf, most videos first, and shows only that channel's videos when you pick one. It works together with the text filter.
- Each video now shows its channel name under its title.
- Channel names are looked up in the background for videos already on the shelf. Videos whose channel cannot be found (private or removed) are grouped under "Unknown channel".
- The filter box also searches channel names.
- The version number at the bottom of the page now comes from `app.js`. [`773fffb`](https://github.com/DavidMary-316/video-shelf/commit/773fffb)

## 0.8.0 (2026-11-27)

- Split the page into three files: `index.html` (layout and logo), `style.css` (the look) and `app.js` (how it works). The page looks and behaves the same.
- The version number now shows at the bottom of the page.
- Added a short page description, used when the link is shared.
- Updated the README to match. [`e8fefa5`](https://github.com/DavidMary-316/video-shelf/commit/e8fefa5), [`e20f2ab`](https://github.com/DavidMary-316/video-shelf/commit/e20f2ab), [`635e5f1`](https://github.com/DavidMary-316/video-shelf/commit/635e5f1), [`eb7b53b`](https://github.com/DavidMary-316/video-shelf/commit/eb7b53b)

## 0.7.1 (2026-11-27)

- Cloudflare Pages is told to always re-check for a fresh copy of the page. [`9cc34b8`](https://github.com/DavidMary-316/video-shelf/commit/9cc34b8)

## 0.7.0 (2026-11-27)

- Added the GNU Affero General Public License v3.0 (AGPL-3.0). [`c3fcf57`](https://github.com/DavidMary-316/video-shelf/commit/c3fcf57)

## 0.6.0 (2026-11-27)

- Added the logo, drawn inline so its colours follow light and dark mode.
- Added a light/dark switch button that remembers your choice. [`a84a104`](https://github.com/DavidMary-316/video-shelf/commit/a84a104)

## 0.5.0 (2026-11-27)

- Added the README, with a link to the live site and notes on YouTube error 153 and running the page locally. [`6aad970`](https://github.com/DavidMary-316/video-shelf/commit/6aad970), [`98df110`](https://github.com/DavidMary-316/video-shelf/commit/98df110), [`3f40256`](https://github.com/DavidMary-316/video-shelf/commit/3f40256)

## 0.4.0 (2026-11-27)

- Added a floating "back to player" button on phones. It appears while a video is playing and the player has scrolled out of view. [`20ad1c2`](https://github.com/DavidMary-316/video-shelf/commit/20ad1c2)

## 0.3.1 (2026-11-27)

- Fixed the saved list on phones so it scrolls with the page instead of in its own small box. [`59ea372`](https://github.com/DavidMary-316/video-shelf/commit/59ea372)

## 0.3.0 (2026-11-27)

- Fixed the list jumping back to the top when a video was tapped or titles finished loading.
- Titles are now also looked up for YouTube playlists. [`7cf4114`](https://github.com/DavidMary-316/video-shelf/commit/7cf4114)

## 0.2.1 (2026-11-26)

- The import file picker now shows all files. [`f514473`](https://github.com/DavidMary-316/video-shelf/commit/f514473), [`6b0b001`](https://github.com/DavidMary-316/video-shelf/commit/6b0b001)

## 0.2.0 (2026-11-26)

- Import now accepts `.txt` and `.csv` lists as well as exported `.json`. [`ea7f534`](https://github.com/DavidMary-316/video-shelf/commit/ea7f534)

## 0.1.0 (2026-11-26)

- First working version: save YouTube and Vimeo links and play them in one page. [`a2c1dd6`](https://github.com/DavidMary-316/video-shelf/commit/a2c1dd6)
