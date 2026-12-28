"""Run after sh demo/build.sh _site."""

import os
from base64 import b64decode
from pathlib import Path
from playwright.sync_api import sync_playwright


def check_editor(page):
    page.route("http://localhost/**", lambda route: route.fulfill(
        path=Path(os.getenv("DEMO_DIR", "_site")) / route.request.url.split("localhost/")[1]
    ))
    page.goto("http://localhost/index.html")
    page.wait_for_function("window.screenshotManager && document.querySelector('#lecture').videoWidth")
    page.check("#editor")
    page.click("#capture")
    canvas = page.locator(".annotation-canvas")
    canvas.wait_for()

    def pixels():
        return canvas.evaluate("c => c.toDataURL()")

    def crop(size):
        page.click('[data-tool="crop"]')
        box = canvas.bounding_box()
        x, y = box["x"] + 30, box["y"] + 30
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + size, y + size)
        page.mouse.up()

    original = pixels()
    page.click('[data-tool="text"]')
    canvas.click(position={"x": 80, "y": 90})
    page.keyboard.type("Lecture notes")
    page.keyboard.press("Enter")
    assert pixels() != original
    canvas.click(position={"x": 160, "y": 150})
    page.keyboard.press("Escape")
    page.click(".undo-btn")
    assert pixels() == original, "Cancelling text consumed the next undo"
    page.evaluate("window.screenshotManager.captureScreenshot()")
    page.wait_for_timeout(250)
    assert canvas.count() == 1, "A second editor covered unsaved work"
    crop(120)
    assert pixels() != original
    page.click(".undo-btn")
    assert pixels() == original
    crop(2)
    assert pixels() == original
    crop(120)
    page.click(".clear-btn")
    assert pixels() == original
    page.click(".close-btn")
    page.evaluate('document.querySelector("main").requestFullscreen()')
    page.evaluate("window.screenshotManager.captureScreenshot()")
    page.click(".close-btn")
    assert canvas.count() == 0
    page.evaluate("window.screenshotManager.captureScreenshot()")
    before = b64decode(pixels().split(",")[1])
    page.click('[data-tool="text"]')
    canvas.click(position={"x": 90, "y": 100})
    page.keyboard.type("Save this note")
    with page.expect_download() as download:
        page.click(".download-btn")
    assert download.value.path().read_bytes().startswith(b"\x89PNG")
    assert download.value.path().read_bytes() != before, "Save discarded the pending note"
    assert canvas.count() == 0

    page.evaluate("window.screenshotManager.captureScreenshot()")
    page.evaluate("""() => {
      const manager = window.screenshotManager;
      const download = manager.downloadScreenshot.bind(manager);
      manager.downloadScreenshot = async () => {
        manager.downloadScreenshot = download;
        throw new Error("Download unavailable");
      };
    }""")
    page.click(".download-btn")
    assert canvas.count() == 1, "Failed save discarded the editor"
    with page.expect_download():
        page.click(".download-btn")
    assert canvas.count() == 0


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_BINARY", "/usr/bin/chromium"))
        check_editor(browser.new_page())
        browser.close()
