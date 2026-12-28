"""Run after npm run package:firefox with Selenium and Firefox installed."""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread

from selenium import webdriver
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import Select, WebDriverWait

from lecture import lecture


class Lecture(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(lecture(640).encode())


def check_extension(driver, downloads, port):
    version = json.loads(Path("firefox/manifest.json").read_text())["version"]
    package = Path("dist", f"youtube-screenshot-helper-firefox-{version}.zip")
    # Firefox can reuse an empty startup tab when opening Settings.
    driver.get(f"http://127.0.0.1:{port}/")
    original_tabs = set(driver.window_handles)
    driver.install_web_extension(str(package.resolve()), permanent=False)
    wait = WebDriverWait(driver, 10)
    driver.implicitly_wait(2)

    def field(name):
        return driver.find_element(By.ID, name)

    settings_tabs = wait.until(lambda d: set(d.window_handles) - original_tabs)
    driver.switch_to.window(settings_tabs.pop())
    wait.until(lambda d: d.title.endswith("Settings"))
    Select(field("imageFormat")).select_by_value("webp")
    Select(field("organizeFolders")).select_by_value("custom")
    pattern = field("customFolderPattern")
    pattern.clear()
    pattern.send_keys("Lectures/{title}")
    driver.find_element(By.CSS_SELECTOR, '[data-tab="sites"]').click()
    field("newSiteInput").send_keys("127.0.0.1")
    field("addSiteBtn").click()
    wait.until(lambda d: "127.0.0.1" in field("sitesList").text)
    driver.refresh()
    wait.until(lambda d: "127.0.0.1" in field("sitesList").get_attribute("textContent"))
    assert field("imageFormat").get_attribute("value") == "webp"

    driver.switch_to.new_window("tab")
    driver.get(f"http://127.0.0.1:{port}/")
    wait.until(lambda d: d.find_elements(By.CLASS_NAME, "screenshot-ready-notification"))
    wait.until(lambda d: d.execute_script("return document.querySelector('video').videoWidth"))
    folder = Path(downloads, "Lectures", "Lecture")
    for count, key in enumerate([Keys.RETURN, Keys.ENTER], start=1):
        ActionChains(driver).pause(.55).key_down(Keys.SHIFT).send_keys(key).key_up(Keys.SHIFT).perform()
        wait.until(lambda d: len([p for p in folder.glob("*.webp") if p.stat().st_size > 12]) == count)
    for image in folder.glob("*.webp"):
        assert image.read_bytes()[8:12] == b"WEBP"


if __name__ == "__main__":
    with TemporaryDirectory() as downloads, ThreadingHTTPServer(("127.0.0.1", 0), Lecture) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        options = webdriver.FirefoxOptions()
        options.add_argument("-headless")
        # Recent Firefox versions treat moz-extension pages as privileged contexts.
        service = webdriver.FirefoxService(service_args=["--allow-system-access"])
        if os.getenv("FIREFOX_BINARY"):
            options.binary_location = os.environ["FIREFOX_BINARY"]
        options.set_preference("browser.download.folderList", 2)
        options.set_preference("browser.download.dir", downloads)
        options.set_preference("browser.download.useDownloadDir", True)
        try:
            with webdriver.Firefox(options=options, service=service) as driver:
                check_extension(driver, downloads, server.server_port)
        finally:
            server.shutdown()
