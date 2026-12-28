# YouTube Screenshot Helper

[![Release](https://img.shields.io/github/v/release/PixelCode01/YouTube-Screenshot-Helper-Extension)](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/releases/latest) [![Check](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/actions/workflows/check.yml/badge.svg)](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/actions/workflows/check.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Capture a frame from YouTube, Vimeo or Twitch without the player controls. Save it to Downloads, copy it into your notes or mark it up first.

[Try the editor and capture shortcuts on a sample video](https://pixelcode01.github.io/YouTube-Screenshot-Helper-Extension/). The demo runs the extension’s capture code in your browser. You can try it without installing anything.

## Install

Download the zip for your browser from the [latest release](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/releases/latest). The Edge and Firefox add-on store listings no longer receive updates.

| Browser | Download | Extensions page |
| --- | --- | --- |
| Chrome, Brave, Opera, Vivaldi | [Chrome zip](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/releases/latest/download/youtube-screenshot-helper-chrome.zip) | `chrome://extensions` in Chrome, or your browser’s extensions page |
| Edge | [Edge zip](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/releases/latest/download/youtube-screenshot-helper-edge.zip) | `edge://extensions` |
| Firefox | [Firefox zip](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/releases/latest/download/youtube-screenshot-helper-firefox.zip) | `about:debugging#/runtime/this-firefox` |

**Chrome and Edge**

1. Unzip the download somewhere you’ll keep it. The browser reads the extension from this folder.
2. Open the extensions page and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.
4. Pin the extension from the puzzle-piece menu if you want the capture button on your toolbar.

To update, replace the contents of that folder with the new files and click **Reload** on the extension’s card. Each release includes `SHA256SUMS.txt` so you can verify the downloads.

**Firefox**

Unzip the Firefox build, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and select `manifest.json`. Firefox removes temporary add-ons when you restart it. Repeat these steps after a restart or when you download an update.

**From source**

Clone this repository and follow the same steps with `chrome/`, `edge/` or `firefox/manifest.json`. You can load the source directly without a build step.

## Take a screenshot

Start a video and press `Ctrl+Shift+S` (`Command+Shift+S` on macOS). You can also open the extension and click **Capture Screenshot**. The extension hides the controls during capture and restores them afterwards.

| Action | Default shortcut |
| --- | --- |
| Capture the current frame | `Ctrl+Shift+S` or `Command+Shift+S` on macOS |
| Capture in fullscreen | `Shift+Enter` |
| Start or stop slide capture | `Alt+Shift+S` |

The popup shows your current shortcuts. Change the browser commands in `chrome://extensions/shortcuts`, `edge://extensions/shortcuts` or Firefox’s **Manage Extension Shortcuts** menu. Change the fullscreen shortcut in the extension settings.

### Save slides from a lecture

Start playback and click **Slide Capture** in the popup or press `Alt+Shift+S`. The first download happens when the slide changes. Waiting lets the extension capture the last bullet point or annotation on the previous slide.

Press the shortcut again to stop and save the last steady slide. Capture also stops when the video ends or YouTube switches videos. The detector compares frames, so it works best with slides that stay still between changes.

### Edit or copy a frame

Turn on **Enable Annotation Mode** to open the editor before saving. Use the pen, highlighter, arrows, rectangles, circles or text to mark up a frame. You can crop it, undo changes or click **Copy** to paste the result into your notes.

For a clipboard copy with every download, enable **Copy to Clipboard Too**. Under **Image Format**, choose PNG for lossless screenshots or adjust the quality of JPEG or WebP to reduce file size.

### Name and organize downloads

Under **Advanced Template (Optional)**, use a filename template such as `{title}-{timestamp}` to include the playback position. For example, a PNG captured 12 minutes and 34 seconds into a video called “Recursion” becomes `Recursion-12-34.png`.

In Chrome and Firefox, open **Folder Organization** to group screenshots by channel, playlist or video. Choose **Custom Pattern (Advanced)** and enter `{channel}/{date}` for a folder per channel and day. With the filename above, you might get `Downloads/CS Lectures/2026-01-10/Recursion-12-34.png`. Edge users can put the channel and date in the filename instead.

Templates also accept `{site}`, `{playlist}`, `{chapter}` and `{time}`. Dates and clock times use your local time zone. The slash in a folder pattern creates a subfolder. A slash in a video title stays within the filename as an underscore.

### Demos

![Organizing screenshots by channel and playlist, then capturing in normal and fullscreen playback](docs/demo.gif)

Watch the [45-second Chrome recording](docs/demo.mp4) on a mock watch page or see [the editor and slide capture](docs/editor-and-slides.mp4).

## Cloud upload

Screenshots stay local by default. Enable uploads only if you want to send them to a cloud service.

- **Google Drive and OneDrive** are available in Chrome and Edge. Sign in to upload to your account. For a custom build, create OAuth client IDs in the [Google Cloud Console](https://console.cloud.google.com/) and [Azure Portal](https://portal.azure.com/). Add them to `utils/cloudConfig.js` in each Chromium build. Use `chrome.identity.getRedirectURL()` for the redirect URL.
- **Simple Cloud** in Chrome uploads to [file.io](https://file.io) without a login. If that fails, it tries [tmpfiles.org](https://tmpfiles.org). Anyone with the share link can open the file. Keep private screenshots off these public hosts.

The Firefox build omits cloud uploads because its `identity` API doesn’t support the OAuth flow used here.

## Permissions

| Permission | What it’s for |
| --- | --- |
| `activeTab`, `tabs` | Find the active tab and send capture commands to the player |
| HTTP and HTTPS site access | Support embedded players and additional sites you enable in settings |
| `scripting` | Load capture scripts on video pages in Chrome and Edge |
| `downloads` | Save files and organize them under Downloads |
| `storage` | Remember settings |
| `notifications` | Show capture results |
| `identity` | Sign in to Drive or OneDrive in Chrome and Edge |
| `alarms` | Declared by Edge and Firefox. The current builds don’t schedule alarms. |

## Troubleshooting

| Problem | What to try |
| --- | --- |
| Video not detected | Start playback and try again. For an additional site, add its domain in settings and reload the page. |
| Black or blank screenshot | Try fullscreen or disable browser hardware acceleration. DRM-protected video may still block capture. |
| Shortcut does nothing | Check the shortcut in the popup. If the page or browser already uses it, reassign it in the [shortcut settings](#take-a-screenshot). |
| Edge ignores folder templates | The Edge build doesn’t support automatic nested folders. Use a filename template such as `{channel}-{date}-{title}-{timestamp}`. |

For more detail, enable **Debug Mode** in settings and check the browser console.

## Development

Each browser loads directly from its own folder. CI uses Node.js 22 and Python 3.12.

| Folder | Manifest | Notes |
| --- | --- | --- |
| `chrome/` | MV3, service worker | Includes Simple Cloud |
| `edge/` | MV3, service worker | no nested download folders, uses `browser-polyfill.js` |
| `firefox/` | MV2, background page | no Drive or OneDrive |

When you edit shared files in `content/`, `utils/` or `popup/popup.js`, update all three copies. See `scripts/check.mjs` for the full list. The check fails if those files differ across builds.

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

1. Check the [latest release](https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/releases/latest) and write the changes since that version in `.github/release-notes.md`.
2. Run `npm run set-version 1.2.3`, substituting the next version. This updates `package.json` and all three manifests.
3. Run the checks above before pushing to `master`. **Check** and **Release** run independently. A push that changes `package.json` starts **Release**, which runs the code checks, unit tests and Firefox lint before packaging the zips and SHA-256 checksums.
4. Verify the tag and downloads on the Releases page. If the version already exists, the workflow succeeds and skips publication. You can rerun **Release** from the Actions tab for an unpublished version.

## More screenshots

<details>
<summary>Settings, popup and editor</summary>

![Screenshot from 2025-06-22 20-26-14](https://github.com/user-attachments/assets/3a4986cd-2d0f-4f62-bc0f-32e229de7641)
![Screenshot from 2025-06-22 20-26-31](https://github.com/user-attachments/assets/d005c5dd-1288-4659-b040-f0f2bb9e5119)
![Screenshot from 2025-06-22 20-26-40](https://github.com/user-attachments/assets/3c1ac805-7572-455a-88f8-cf1019a5da18)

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
