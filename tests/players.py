"""Check selection between two players in the same document."""

import os
from playwright.sync_api import sync_playwright


def check_players(page):
    page.route("http://localhost/**", lambda route: route.fulfill(
        content_type="text/html",
        body="""<video id="preview" muted></video>
                <div id="player"><video id="lecture" muted></video></div>"""
    ))
    page.goto("http://localhost/watch")
    for script in ["demo/shim.js", "chrome/utils/storage.js", "chrome/utils/screenshot.js"]:
        page.add_script_tag(path=script)
    page.evaluate("""async () => {
      for (const video of document.querySelectorAll('video')) {
        const canvas = document.createElement('canvas');
        canvas.width = video.id === 'preview' ? 160 : 640;
        canvas.height = canvas.width * 9 / 16;
        const ctx = canvas.getContext('2d');
        video.srcObject = canvas.captureStream(10);
        setInterval(() => ctx.fillRect(0, 0, canvas.width, canvas.height), 100);
        await video.play();
      }
      document.querySelector('#preview').className = 'video-stream';
    }""")

    def selected():
        return page.evaluate("screenshotManager.findVideoElement()?.id")

    assert selected() == "lecture", "The larger playing video should win"
    page.evaluate("document.querySelector('#preview').style.display = 'none'")
    page.evaluate("document.querySelector('#lecture').pause()")
    assert selected() == "lecture", "A hidden autoplay preview should not win"
    page.evaluate("document.querySelector('#preview').style.display = ''")
    page.evaluate("document.querySelector('#player').requestFullscreen()")
    assert selected() == "lecture", "Fullscreen should win even while paused"
    with page.expect_download() as result:
        page.evaluate("screenshotManager.captureScreenshot()")
    png = result.value.path().read_bytes()
    assert int.from_bytes(png[16:20], 'big') == 640


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_BINARY", "/usr/bin/chromium"))
        check_players(browser.new_page())
        browser.close()
