# Video Shelf

A quiet place to save and watch your YouTube and Vimeo links. Paste a link, build a shelf, and play everything from one page. No account, no sign-up, and no server of its own.

**Try it:** [video-shelf-ei2.pages.dev](https://video-shelf-ei2.pages.dev/)

## What it does

- **Save videos by link.** Paste a YouTube or Vimeo link and press "Add to shelf". It plays right away in the built-in player.
- **Automatic titles and channels.** Leave the title empty and the video's own title is fetched for you, along with its channel name. Type a title if you prefer your own.
- **Works with many link styles.** Watch links, short `youtu.be` links, Shorts, embeds, live links, YouTube playlists, Vimeo links, or a bare 11-character YouTube ID.
- **Handles long lists.** Import hundreds of links at once, filter the list by name, ID or channel, and move through it with Previous and Next (or the left and right arrow keys on a computer).
- **Filter by channel.** A dropdown lists the channels on your shelf, most videos first. Pick one to see only its videos.
- **Favorites.** Tap the star on a row to mark a video as a favorite. A "★ Favorites" choice in the same dropdown then shows only your favorites.
- **Auto-play.** One button under the player cycles through three modes: off (the video just ends), in order (the next video in the list starts) and shuffle (a random video starts). Previous, Next and auto-play stay inside what the list is showing, so you can shuffle one channel or just your favorites.
- **Pick up where you left off.** When nothing is playing, "Play last video" starts the last video again from the point where you stopped.
- **Manage your shelf.** The "Manage" button opens a window to remove a whole channel in one tap, tick several videos and remove them together, or delete everything. A switch there can also remove each video automatically once you have watched it (favorites are kept).
- **Undo for every removal.** After anything is removed, an "Undo" message appears for a few seconds, for one video or a whole batch.
- **Backup reminder.** A gentle note suggests exporting a copy of your list when you have added a good number of videos since the last export.
- **Made for phones.** The list scrolls with the page, and a "Back to player" button appears while you are far down the list so you can jump back up to the video.
- **Light and dark.** Follows your device's setting, with a button to switch.

## Your data stays with you

Your list is stored in your own browser (local storage). There is no account and no database, and nothing you save is sent to a server run by this project.

- Your list, favorites, auto-play choice and the place you stopped in the last video are all kept in this browser only.
- Each browser and device has its own separate list. A list saved on your phone does not appear on your laptop.
- Clearing your browser data clears the list. Use **Export list** now and then to keep a backup.
- Playing videos, loading thumbnails and looking up titles and channels contact YouTube and Vimeo directly. YouTube videos are played through the privacy-enhanced `youtube-nocookie.com` player.

## Importing and exporting

**Export list** downloads your whole shelf as a `.json` file, including titles, channels and favorites. The file name carries the date and the number of videos, and the page tells you how many it exported. **Import list** accepts either:

- that same `.json` file, or
- a plain text file with one video per line. The link can come first or last, and an optional title can sit beside it, separated by `|` or a tab. Bullets and numbers at the start of a line are ignored, and lines starting with `#` or `//` are skipped.

```text
https://www.youtube.com/watch?v=dQw4w9WgXcQ | My favourite song
https://vimeo.com/76979871
- https://youtu.be/dQw4w9WgXcQ
```

Videos already on your shelf are skipped, and the page tells you how many were imported, skipped as duplicates, or not understood. After an import, channel names are looked up in the background. The channel dropdown shows "Finding channels… (N left)" until that is done.

### Import a whole YouTube channel

If you follow a channel and want all of its videos on your shelf, you can make a list of them with [yt-dlp](https://github.com/yt-dlp/yt-dlp), a free command-line tool that is not part of Video Shelf. This only saves a list of links and titles in a text file. It does not download the videos themselves.

1. Install yt-dlp, then open a terminal. On Windows, use **Command Prompt**. On a Mac or Linux, use **Terminal**.
2. Run this command on Windows, changing the two parts in capital letters:

   ```text
   yt-dlp --flat-playlist --print "%(url)s | %(title)s" "https://www.youtube.com/@CHANNEL_NAME" > "%USERPROFILE%\Downloads\FILE_NAME.txt"
   ```

   - **`@CHANNEL_NAME`** is the channel's name exactly as it appears after the `@` in its address, for example `@SomeChannel`. The link is just `https://www.youtube.com/@` and the name, and nothing after it. Do not add `/videos`, `/shorts`, `/streams`, `/live`, `/featured` or any other ending.
   - **`FILE_NAME`** is the name you want for the text file, for example `some-channel`. Keep the `.txt` at the end. The file is saved in your Downloads folder.
   - On a Mac or Linux, end the command with `> ~/Downloads/FILE_NAME.txt` instead.
   - In Windows PowerShell, `%USERPROFILE%` does not work. Use Command Prompt, or write `$env:USERPROFILE` in its place.
3. Wait for it to finish. A channel with hundreds of videos can take a few minutes. The file will have one line per video, with the link first and the title after a `|`.
4. In Video Shelf, press **Import list** and choose that text file from your Downloads folder. The videos are added to your shelf, and their channel names are filled in automatically.

You can repeat this for as many channels as you like. Videos that are already on your shelf are skipped, so importing the same channel again only adds the new ones.

## Known limits

- If a video says it is unavailable, its owner has switched off embedding. Use the **Open original** link for that one.
- Only YouTube and Vimeo links are supported.
- Videos that are private or removed have no channel name, so they are grouped under "Unknown channel".
- Auto-play, "pick up where you left off" and "remove videos after I watch them" rely on the YouTube and Vimeo players reporting back to the page. They do not apply to playlists, and a live stream has no end or place to return to.
- Some phones refuse to start a video without a tap, in which case the next video waits for you to press play.

## Troubleshooting

**"Video player configuration error 153" when you press play.** This happens when the page is opened straight from a file on your computer (the address bar starts with `file:///`). YouTube only plays embedded videos on a page with a real web address. Fix it by either:

- using the live site, [video-shelf-ei2.pages.dev](https://video-shelf-ei2.pages.dev/), or
- running the page from a local web server (see below) and opening `http://localhost:8000`.

## Run it yourself

The app is five plain files with no build step and no dependencies. Keep them together in the same folder:

- [`index.html`](index.html): the page and its layout
- [`style.css`](style.css): the look
- [`looks.css`](looks.css): the three looks being tried
- [`links.js`](links.js): reads video links and text-list imports
- [`app.js`](app.js): how it works

**On your computer:** download the five files into one folder, then serve that folder with a local web server instead of double-clicking `index.html`. For example, with Python installed, run `python -m http.server 8000` in the folder and open `http://localhost:8000`. Opening the file directly causes the error 153 described above.

**On the web:** upload the same five files to any static host, such as Cloudflare Pages, GitHub Pages or Netlify.

## Versions

See [CHANGELOG.md](CHANGELOG.md) for what changed in each version. The version you are running is shown at the bottom of the page.

## License

Video Shelf is free software, released under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).
