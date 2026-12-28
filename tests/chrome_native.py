"""Run npm run package:chrome, then use Chrome for Testing on a private X display.

Requires Python Playwright and xdotool. Set CHROME_BINARY to the browser executable.
"""

import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from lecture import lecture


def check_extension(context, downloads):
    worker = next(iter(context.service_workers), None) or context.wait_for_event("serviceworker")
    root = worker.url.split("/background/")[0]
    options = context.new_page()
    options.goto(root + "/options/options.html")
    options.set_default_timeout(6000)
    page = context.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda error: errors.append(error.message))
    # Preserve real filenames and duplicate suffixes instead of Playwright's download IDs.
    context.browser.new_browser_cdp_session().send("Browser.setDownloadBehavior", {"behavior": "default"})
    embed = '<iframe src="https://player.vimeo.com/video/1"></iframe>'
    pages = {
        "https://www.youtube.com/watch?v=lecture": lecture(640) + embed,
        "https://player.vimeo.com/video/1": lecture(160),
        "https://www.youtube.com/embed-only": embed,
        "https://classes.example.org/lesson": lecture(320),
        "https://www.youtube-nocookie.com/embed/lecture": lecture(480).replace(
            '<div class="ytp-right-controls"></div>',
            '<div class="player-controls-bottom-right">'
            '<div class="ytwPlayerBottomControlsFullscreenButtonWrapper">'
            '<button class="fullscreen-icon">Fullscreen</button></div></div>'
        ),
    }
    page.route("**/*", lambda route: route.fulfill(
        content_type="text/html", body=pages.get(route.request.url, "")
    ))

    def shortcut(keys):
        page.bring_to_front()
        subprocess.run(["xdotool", "key", keys], check=True)

    def popup(expression):
        return options.evaluate("""() => {
          const view = chrome.extension.getViews({type:'popup'})[0];
          const field = id => view.document.getElementById(id);
          return """ + expression + ";}")

    def open_popup():
        worker.evaluate("chrome.action.openPopup()")
        options.wait_for_function("""() => {
          const view = chrome.extension.getViews({type:'popup'})[0];
          return view?.document.getElementById('videoStatus')?.textContent === 'Found';
        }""")

    folder = downloads / "Lectures" / "Lecture"

    def expect_files(count, width):
        page.wait_for_function("document.querySelector('video')?.paused !== true")
        for _ in range(50):
            if len(list(downloads.rglob("*.png"))) >= count:
                break
            page.wait_for_timeout(100)
        page.wait_for_timeout(500)
        images = sorted(downloads.rglob("*.png"), key=lambda path: path.stat().st_mtime_ns)
        assert len(images) == count, images
        image = images[-1]
        assert image.parent == folder, image
        data = image.read_bytes()
        assert data.startswith(b"\x89PNG") and int.from_bytes(data[16:20], "big") == width
        print(image.name, width)

    worker.evaluate("""chrome.storage.sync.set({
        organizeFolders:'custom', customFolderPattern:'Lectures/{title}',
        filenameTemplate:'Frame-{timestamp}', captureDelay:0
    })""")
    page.goto("https://www.youtube.com/watch?v=lecture")
    page.wait_for_selector(".screenshot-btn")
    page.wait_for_function("document.querySelector('video').videoWidth")
    page.frames[1].wait_for_function("document.querySelector('video').videoWidth")
    shortcut("ctrl+shift+s")
    expect_files(1, 640)
    open_popup()
    assert popup("field('currentShortcut').textContent") == "Ctrl+Shift+S"
    popup("field('captureBtn').click()")
    expect_files(2, 640)

    shortcut("alt+shift+s")
    page.wait_for_timeout(3400)
    open_popup()
    assert popup("field('slideBtnLabel').textContent") == "Stop Slide Capture"
    popup("field('slideBtn').click()")
    expect_files(3, 640)
    popup("field('fullscreenOnlyToggle').click()")
    options.wait_for_function("""() => chrome.extension.getViews({type:'popup'})[0]
        .document.getElementById('captureBtn').disabled""")
    assert popup("field('slideBtn').disabled")
    popup("view.close()")
    page.evaluate("document.querySelector('#movie_player').requestFullscreen()")
    page.keyboard.press("Shift+Enter")
    expect_files(4, 640)
    page.evaluate("document.exitFullscreen()")
    worker.evaluate("chrome.storage.sync.set({fullscreenOnly:false})")

    page.goto("https://www.youtube.com/embed-only")
    page.frames[1].wait_for_function("document.querySelector('video').videoWidth")
    shortcut("ctrl+shift+s")
    expect_files(5, 160)

    options.bring_to_front()
    options.click('[data-tab="sites"]')
    options.fill("#newSiteInput", "classes.example.org")
    options.click("#addSiteBtn")
    options.wait_for_function("""async () => (await chrome.storage.sync.get('enabledSites'))
        .enabledSites.includes('classes.example.org')""")
    page.bring_to_front()
    page.goto("https://classes.example.org/lesson")
    page.wait_for_selector(".screenshot-ready-notification")
    open_popup()
    assert popup("view.document.querySelector('.site-text').textContent") == "Custom site"
    popup("field('captureBtn').click()")
    expect_files(6, 320)

    shortcut("alt+shift+s")
    page.get_by_text("Slide capture on:", exact=False).wait_for()
    options.bring_to_front()
    options.click(".remove-site-btn")
    page.bring_to_front()
    page.wait_for_timeout(350)
    status = worker.evaluate("""async () => {
        const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
        return sendToPlayer(tab.id, {action:'getStatus'});
    }""")
    assert not status['enabledSite'] and not status['slideCapture'], status

    page.goto("https://www.youtube.com/watch?v=lecture")
    page.wait_for_selector(".screenshot-btn")
    page.evaluate("""() => {
      const bar = document.querySelector('.ytp-right-controls');
      bar.replaceWith(bar.cloneNode(false));
    }""")
    page.wait_for_selector(".screenshot-btn")
    page.click(".screenshot-btn", modifiers=["Shift"])
    canvas = page.locator(".annotation-canvas")
    canvas.wait_for()
    original = canvas.evaluate("c => c.toDataURL()")
    page.click('[data-tool="text"]')
    page.locator(".color-picker").evaluate("el => el.value = '#ffffff'")
    canvas.click(position={"x": 80, "y": 80})
    page.keyboard.type("Copy this note")
    page.click(".copy-btn")
    page.get_by_text("Copied to the clipboard", exact=True).wait_for()
    context.grant_permissions(["clipboard-read"], origin="https://www.youtube.com")
    copied = page.evaluate("""async () => {
        const [item] = await navigator.clipboard.read();
        const bitmap = await createImageBitmap(await item.getType('image/png'));
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext('2d').drawImage(bitmap, 0, 0);
        return canvas.toDataURL();
    }""")
    context.clear_permissions()
    assert copied != original and copied == canvas.evaluate("c => c.toDataURL()")
    page.click(".download-btn")
    expect_files(7, 640)

    for image_format, suffix, header in [("jpeg", "jpg", b"\xff\xd8"), ("webp", "webp", b"RIFF")]:
        worker.evaluate("""format => chrome.storage.sync.set({
          imageFormat:format, copyToClipboard:true, filenameTemplate:'Export'
        })""", image_format)
        # Let transient activation from the editor expire before using the command.
        # The longer wait also lets Chrome idle the MV3 worker.
        page.wait_for_timeout(35000 if image_format == "webp" else 5500)
        shortcut("ctrl+shift+s")
        image = folder / ("Export." + suffix)
        for _ in range(50):
            if image.exists():
                break
            page.wait_for_timeout(100)
        assert image.read_bytes().startswith(header)
        message = page.locator(".screenshot-notification").filter(has_text=image.name)
        message.wait_for(state="attached")
        print(message.inner_text())
        assert "and copied" in message.inner_text()
        context.grant_permissions(["clipboard-read"], origin="https://www.youtube.com")
        size = page.evaluate("""async () => {
            const [item] = await navigator.clipboard.read();
            const bitmap = await createImageBitmap(await item.getType('image/png'));
            return [bitmap.width, bitmap.height];
        }""")
        assert size == [640, 320], size
        context.clear_permissions()
    page.goto("https://www.youtube-nocookie.com/embed/lecture")
    controls = page.locator(".player-controls-bottom-right")
    button = controls.get_by_role("button", name="Take screenshot")
    button.wait_for()
    assert controls.locator("button").count() == 2
    worker.evaluate("chrome.storage.sync.set({imageFormat:'png', copyToClipboard:false})")
    page.wait_for_function("document.querySelector('video').videoWidth")
    button.click()
    expect_files(8, 480)

    # A single-page navigation can keep the video element and replace its source.
    shortcut("alt+shift+s")
    page.get_by_text("Slide capture on:", exact=False).wait_for()
    page.evaluate("history.pushState({}, '', '/embed/lecture?t=30')")
    page.wait_for_timeout(3400)
    page.evaluate("history.pushState({}, '', '/embed/next')")
    page.get_by_text("Slide capture off, 1 slide saved", exact=False).wait_for()
    expect_files(9, 480)
    # Switching tabs during the delay should still capture the original player.
    worker.evaluate("chrome.storage.sync.set({captureDelay:800})")
    shortcut("ctrl+shift+s")
    page.wait_for_function("document.querySelector('video').paused")
    options.bring_to_front()
    expect_files(10, 480)
    assert not errors, errors


def run(playwright, directory):
    version = json.loads(Path("chrome/manifest.json").read_text())["version"]
    extension = directory / "extension"
    with ZipFile(f"dist/youtube-screenshot-helper-chrome-{version}.zip") as package:
        package.extractall(extension)
    profile = directory / "profile"
    downloads = directory / "downloads"
    (profile / "Default").mkdir(parents=True)
    (profile / "Default/Preferences").write_text(json.dumps({
        "download": {"default_directory": str(downloads), "prompt_for_download": False}
    }))
    context = playwright.chromium.launch_persistent_context(
        profile, executable_path=os.environ["CHROME_BINARY"], headless=False,
        ignore_default_args=["--disable-extensions"],
        args=[f"--load-extension={extension}", f"--disable-extensions-except={extension}"],
    )
    try:
        check_extension(context, downloads)
    finally:
        context.close()


if __name__ == "__main__":
    with TemporaryDirectory() as directory, sync_playwright() as playwright:
        run(playwright, Path(directory))
