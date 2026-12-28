"""Run after serving the built demo on port 8000."""

from playwright.sync_api import sync_playwright


def check_editor(page):
    page.goto("http://127.0.0.1:8000/")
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
    with page.expect_download() as download:
        page.click(".download-btn")
    assert download.value.path().read_bytes().startswith(b"\x89PNG")
    assert canvas.count() == 0


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium")
        check_editor(browser.new_page())
        browser.close()
