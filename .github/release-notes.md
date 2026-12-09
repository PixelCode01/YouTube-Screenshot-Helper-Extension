Fixes since 1.2.0:

- Save screenshots as PNG, JPEG or WebP (Settings > Image Format). The quality slider now works for JPEG and WebP; before, it wasn't saved and PNG ignored it.
- The editor has a Copy button that puts the image on the clipboard.
- The editor's Highlight tool draws one box instead of smearing a stack of boxes while you drag.
- In fullscreen, the "Screenshot saved" message and the editor now show up. They were drawn behind the fullscreen player, so Shift+Enter gave no feedback.
- The fullscreen hint no longer disappears instantly after you change its duration in Settings.
- Optional: copy every screenshot to the clipboard as well as saving it (Settings > Copy to Clipboard Too).
- Slide capture (popup button or `Alt+Shift+S`): while a lecture plays, each slide is saved once, when the next one appears. The popup lists the shortcuts as you've set them.
- File and folder names use your local date and time instead of UTC.
- Screenshots of videos whose title ends in dots (like "Part 1..."), starts with a dot, or channels named like a Windows device (CON, NUL) now save into their folder. Chrome refused those names and the screenshot ended up outside the folder.
- The Reset to Default and Copy Preview buttons under the file name template now work.
- The Firefox settings page no longer shows the Edge-only folder warning.
- Escaped folder and site names on the settings page.
- With the editor turned on, "Screenshot saved" no longer shows before you click Save, and saving from the editor also uploads to Google Drive or OneDrive when cloud upload is on.

Downloads:

- `youtube-screenshot-helper-chrome.zip`: Chrome, Brave and other Chromium browsers. Unzip it and load the folder unpacked (see the README).
- `youtube-screenshot-helper-edge.zip`: Edge, same steps at `edge://extensions`.
- `youtube-screenshot-helper-firefox.zip`: the Firefox build. It's unsigned, so Firefox only loads it temporarily (`about:debugging`).
- `SHA256SUMS.txt`: checksums for the zips.
