# YouTube Screenshot Helper

[![Release](https://img.shields.io/github/v/release/PixelCode01/YouTube-Screenshot-Helper-Extension)](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/releases/latest) [![Check](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/actions/workflows/check.yml/badge.svg)](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/actions/workflows/check.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A browser extension for taking screenshots of YouTube, Vimeo and Twitch videos without the player controls in the way. Screenshots can be sorted into folders by channel, playlist or video title.

**[Try it in your browser](https://pixelcode01.github.io/YouTube-Screenshot-Helper-Extension/)**: the extension's capture code and editor running on a sample video, no install needed.

![Setting folders to channel and playlist once, then capturing with Ctrl+Shift+S and Shift+Enter in fullscreen; each screenshot lands in its channel's folder](docs/demo.gif)

The real Chrome build on a mock watch page: [as a video (MP4, 45 s)](docs/demo.mp4). A second one shows [the editor and slide capture](docs/editor-and-slides.mp4).

![Screenshot from 2025-06-22 20-26-14](https://github.com/user-attachments/assets/3a4986cd-2d0f-4f62-bc0f-32e229de7641)
![Screenshot from 2025-06-22 20-26-31](https://github.com/user-attachments/assets/d005c5dd-1288-4659-b040-f0f2bb9e5119)
![Screenshot from 2025-06-22 20-26-40](https://github.com/user-attachments/assets/3c1ac805-7572-455a-88f8-cf1019a5da18)

## What it does

- Capture with `Ctrl+Shift+S`, the popup button, or `Shift+Enter` in fullscreen (all configurable; the browser shortcuts at `chrome://extensions/shortcuts`, and the popup shows the ones you've set)
- Hides the player controls before capturing and puts them back afterwards
- Names files from a template (title, channel, playlist, timestamp, date, site) and can put them in folders inside Downloads, e.g. `{channel}/{date}`
- Saves PNG, or JPEG or WebP at a quality you choose for smaller files
- Can copy each screenshot to the clipboard as well, for pasting straight into notes
- Slide capture: while a lecture plays, saves each slide once, when the next one appears, with everything it ended up showing. Turn it on and off with `Alt+Shift+S` or the popup button
- Optional editor before saving: pen, highlighter, arrows, rectangles, circles, text, crop and undo, and a Copy button that puts the image on the clipboard
- Optional upload to Google Drive or OneDrive (Chrome and Edge)
- Works on extra sites you add in the settings

## Install

| Browser | Download |
| --- | --- |
| Chrome, Brave, Opera, Vivaldi | [youtube-screenshot-helper-chrome.zip](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/releases/latest/download/youtube-screenshot-helper-chrome.zip) |
| Edge | [youtube-screenshot-helper-edge.zip](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/releases/latest/download/youtube-screenshot-helper-edge.zip) |
| Firefox (temporary) | [youtube-screenshot-helper-firefox.zip](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/releases/latest/download/youtube-screenshot-helper-firefox.zip) |

The extension isn't updated on the Edge or Firefox add-on stores any more, so install it from a release. Steps for Chrome (in Edge use `edge://extensions` and the Edge zip):

1. Download `youtube-screenshot-helper-chrome.zip` from the [latest release](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/releases/latest) and unzip it somewhere you'll keep it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the unzipped folder (the one with `manifest.json` in it).
4. Optional: pin it from the puzzle-piece menu so the button is always visible.

To update, download the new zip, replace the folder's contents and click the reload icon on the extension's card. Each release lists its SHA-256 checksums in `SHA256SUMS.txt`.

For Firefox, unzip the Firefox download and load its `manifest.json` using the steps below.

### From source

Clone the repository and load the `chrome/` or `edge/` folder the same way. In Firefox, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `firefox/manifest.json`. Temporary add-ons are removed when Firefox restarts.

## Cloud upload

Uploads are off by default. Nothing leaves your machine unless you turn one of these on:

- **Google Drive / OneDrive:** uploads to your own account after you sign in. To build it yourself, create OAuth client IDs in the [Google Cloud Console](https://console.cloud.google.com/) and [Azure Portal](https://portal.azure.com/) and put them in `utils/cloudConfig.js` in each browser folder. Chromium builds use `chrome.identity.getRedirectURL()` for the redirect.
- **Simple Cloud** (Chrome only): no sign-in. Uploads to [file.io](https://file.io), falling back to [tmpfiles.org](https://tmpfiles.org), and gives you a share link. These are public hosts and anyone with the link can open the file, so don't use it for anything private.

Firefox has no cloud upload because its `identity` API doesn't support the OAuth flow the other builds use.

## Permissions

| Permission | Why |
| --- | --- |
| `activeTab` | access the active tab |
| `tabs` | find the tab playing the video |
| HTTP and HTTPS site access | support embedded players and sites you add |
| `scripting` | inject the capture code into video pages (Chrome and Edge) |
| `alarms` | declared in Edge and Firefox, currently unused |
| `downloads` | save screenshots and create folders |
| `storage` | keep your settings |
| `notifications` | show capture results |
| `identity` | Drive and OneDrive sign-in (Chrome and Edge only) |

## Troubleshooting

- **Video not detected:** wait for playback to start and try again. For other sites, add the domain in the settings.
- **Black or blank screenshot:** usually DRM or hardware acceleration. Try fullscreen, or turn off hardware acceleration.
- **Shortcut does nothing:** the page or browser may already use it. Change it in the settings.
- **Edge ignores folder templates:** The Edge build doesn't support automatic nested folders, so use filename templates there.

Turn on **Debug Mode** in the settings to get detailed logs in the console.

## Development

Each browser has its own folder that loads as-is:

| Folder | Manifest | Notes |
| --- | --- | --- |
| `chrome/` | MV3, service worker | everything |
| `edge/` | MV3, service worker | no nested download folders, uses `browser-polyfill.js` |
| `firefox/` | MV2, background page | no Drive or OneDrive |

The three folders started as copies. Code that should stay the same (`content/`, `utils/`, `popup/popup.js` and a few more) is listed in `scripts/check.mjs`, and the check fails if one copy changes without the others.

```bash
npm run check          # manifests, referenced files, JS syntax, no inline handlers, shared files in sync
npm test               # capture, slide and filename tests
npm run lint:firefox   # Mozilla's web-ext linter
npm run package        # store zips in dist/
```

CI runs these checks and the browser tests on pull requests and pushes to master. It keeps the zips as a build artifact.

### Browser tests

On Linux, install Chrome for Testing, Firefox, Xvfb, xauth and xdotool. Run these commands from the repository root. Replace `/path/to/chrome` with the Chrome for Testing executable.

```bash
python3 -m venv /tmp/yt-helper-venv
source /tmp/yt-helper-venv/bin/activate
python -m pip install -r tests/requirements.txt
npm run package
export CHROME_BINARY=/path/to/chrome
xvfb-run -a -s "-screen 0 1366x900x24" npm run test:browser
```

The Firefox test uses geckodriver’s `--allow-system-access` to read the extension’s Settings page in a temporary profile. Set `FIREFOX_BINARY` if Firefox is outside your path. Use a private display because Chrome sends keyboard shortcuts and reads the clipboard. Allow about a minute for the idle checks.

The suite checks options, player selection, shortcuts and the editor, then installs the packaged Chrome and Firefox extensions in temporary profiles. It uses local pages and generated video. To rerun just Chrome, use `xvfb-run -a python -B tests/chrome_native.py` after packaging.

### Releasing

1. Write the notes in `.github/release-notes.md`.
2. `npm run set-version 1.2.3` (updates `package.json` and the three manifests).
3. Commit and push to `master`. The Release workflow checks, packages and publishes `v1.2.3` with the zips and checksums. It can also be started by hand from the Actions tab; it skips versions that are already released.

## More screenshots

<details>
<summary>Settings, popup and editor</summary>

![Screenshot from 2025-06-22 20-26-49](https://github.com/user-attachments/assets/ef8adde1-6376-44c0-86e9-49f81f1e8612)
![Screenshot from 2025-06-22 20-26-55](https://github.com/user-attachments/assets/1ce232ba-096b-42a0-9374-32c1311fbd12)
![Screenshot from 2025-06-22 20-27-01](https://github.com/user-attachments/assets/8218b3f1-ef0a-4ee1-bf93-78607fd6a33a)
![Screenshot from 2025-06-22 20-27-07](https://github.com/user-attachments/assets/31bfc0b3-65ef-441f-b646-39081a2cb9f6)
![Screenshot from 2025-06-22 20-27-07-1](https://github.com/user-attachments/assets/8666d65e-1fc0-4f18-a462-86c671fe2e39)
![Screenshot from 2025-06-22 20-27-11](https://github.com/user-attachments/assets/1d482ea5-e572-4f66-85f7-b23929f83216)
![Screenshot from 2025-06-22 20-27-27](https://github.com/user-attachments/assets/3a31b0d5-7577-4944-a71c-8673ab1c9b8f)
![Screenshot from 2025-06-22 20-27-31](https://github.com/user-attachments/assets/cc621740-49a0-4166-a9b9-563d9dfa7a98)
![Screenshot from 2025-06-22 20-27-36](https://github.com/user-attachments/assets/e398e847-328f-4d7e-9955-99df90b6aa23)
![Screenshot from 2025-06-22 20-34-40](https://github.com/user-attachments/assets/4ed7f2c1-2926-4b86-acd5-5e095ba3cf6d)
![Screenshot from 2025-06-22 20-34-51](https://github.com/user-attachments/assets/6139e12d-2f32-4495-99f6-7ef99526fb10)
![Screenshot from 2025-06-22 20-35-16](https://github.com/user-attachments/assets/ab23b690-6ef4-440d-b06e-ca51b1d5349a)
![Screenshot from 2025-06-22 20-35-52](https://github.com/user-attachments/assets/a4e7043d-0ad9-45dd-bdfa-a287c0f1fdab)
![Screenshot from 2025-06-22 20-35-53](https://github.com/user-attachments/assets/096b4952-b3c9-4416-a11c-91d18e68930d)
![Screenshot from 2025-06-22 20-36-35](https://github.com/user-attachments/assets/c77c21f7-5f75-442d-80bd-4549771ac2d0)
![Screenshot from 2025-06-22 20-36-41](https://github.com/user-attachments/assets/23927108-afd2-4f5a-af2a-b1c1ae6bc573)
![Screenshot from 2025-06-22 20-36-46](https://github.com/user-attachments/assets/e5428c17-8978-4fa2-9224-44381db9b1b3)
![Screenshot from 2025-06-22 20-36-49](https://github.com/user-attachments/assets/f184f4f7-d267-4afe-82f5-6a4b5ee8951a)
![Screenshot from 2025-06-22 20-36-56](https://github.com/user-attachments/assets/0d57425f-994a-460d-91dd-1a7e3bae21e6)

</details>

## License

MIT, see [LICENSE](LICENSE).
