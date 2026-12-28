Fixes since 1.2.1

- On pages with more than one player, the shortcut and popup now capture the active video. This also works with embedded players.
- The screenshot button now shows up in compact YouTube embeds.
- Taking a screenshot of a paused video leaves it paused. If capture fails, the player controls come back and the popup shows the error.
- The popup respects the fullscreen-only setting. Setting the capture delay to 0 now takes effect.
- Slide capture stops when YouTube loads the next video in the same player. Jumping to a timestamp in the current video keeps it running.
- The editor keeps your undo history. If you click Save or Copy while typing, the screenshot includes the text you just entered.
- If saving fails, you can try again without losing your edits.
- Slide filenames and folders use the time the frame was captured. A slash in a video title no longer creates an extra folder.
- If a cloud upload fails, the screenshot still goes to the clipboard when Copy to Clipboard Too is on. The extension no longer downloads a second copy.

Downloads:

- `youtube-screenshot-helper-chrome.zip`: Chrome, Brave and other Chromium browsers. Unzip it and load the folder unpacked (see the README).
- `youtube-screenshot-helper-edge.zip`: Edge, same steps at `edge://extensions`.
- `youtube-screenshot-helper-firefox.zip`: the Firefox build. It's unsigned, so Firefox only loads it temporarily (`about:debugging`).
- `SHA256SUMS.txt`: checksums for the zips.
