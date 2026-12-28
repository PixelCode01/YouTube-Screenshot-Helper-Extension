"""Exercise the content scripts on a local watch page with the demo storage shim."""

import os
from pathlib import Path
from playwright.sync_api import sync_playwright


def check_shortcuts(page):
    page.route("https://www.youtube.com/**", lambda route: route.fulfill(
        content_type="text/html",
        body='<div id="movie_player"><video></video><div class="ytp-right-controls"></div></div>'
    ))
    page.goto("https://www.youtube.com/watch?v=sample")
    page.add_script_tag(path="demo/shim.js")
    for script in ["utils/storage", "utils/keyHandler", "utils/screenshot",
                   "content/content", "content/youtube"]:
        page.add_script_tag(path=str(Path("chrome", script + ".js")))
    page.evaluate("""() => {
        window.captures = [];
        screenshotManager.captureScreenshot = (...args) => captures.push(args);
        window.pressSpace = () => document.dispatchEvent(new KeyboardEvent('keydown', {
          code: 'Space', cancelable: true, bubbles: true
        }));
    }""")
    page.evaluate("chrome.storage.sync.set({fullscreenOnly:true, fullscreenShortcut:'space'})")
    page.wait_for_function("keyHandler.settings.fullscreenOnly")
    assert page.evaluate("pressSpace()"), "Space must still play video outside fullscreen"
    assert page.evaluate("captures.length") == 0
    page.evaluate("document.querySelector('#movie_player').requestFullscreen()")
    assert not page.evaluate("pressSpace()")
    assert page.evaluate("captures.length") == 1
    page.evaluate("chrome.storage.sync.set({preventDefault:false})")
    page.wait_for_function("!keyHandler.settings.preventDefault")
    page.wait_for_timeout(550)
    assert page.evaluate("pressSpace()"), "Override disabled"
    assert page.evaluate("captures.length") == 2
    page.click(".screenshot-btn", modifiers=["Shift"])
    assert page.evaluate("captures[2][1]") is True


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_BINARY", "/usr/bin/chromium"))
        check_shortcuts(browser.new_page())
        browser.close()
