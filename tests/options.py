"""Run from the repository root with Python Playwright and Chromium."""

import os
from pathlib import Path
from playwright.sync_api import sync_playwright


def check_options(page, build):
    errors = []
    page.on("pageerror", lambda error: errors.append(error))
    page.route("http://localhost/**", lambda route: route.fulfill(
        path=Path(build) / route.request.url.split("localhost/")[1]
    ))
    page.add_init_script("""
        window.saved = { fullscreenPopupDuration: 3000 };
        window.chrome = {
          storage: { sync: {
            get: async () => saved,
            set: async values => Object.assign(saved, values)
          } },
          runtime: { id: 'test', getManifest: () => ({ version: '1' }) }
        };
    """)
    page.goto("http://localhost/options/options.html")
    assert page.input_value("#fullscreenPopupDuration") == "3"
    page.fill("#filenameTemplate", "{channel} {timestamp}")
    page.select_option("#imageFormat", "jpeg")
    assert page.text_content("#titlePreview") == "Channel-Name-12-34.jpg"
    page.click('[data-tab="advanced"]')
    page.locator("#showNotifications").evaluate("el => el.click()")
    page.fill("#captureDelay", "0")
    page.press("#captureDelay", "Tab")
    saved = page.evaluate("saved")
    assert saved["filenameTemplate"] == "{channel} {timestamp}"
    assert saved["showNotifications"] is False
    assert saved["captureDelay"] == 0
    page.evaluate("optionsManager.showToast('Saved')")
    assert page.is_visible("#toast")
    page.click('[data-tab="sites"]')
    page.fill("#newSiteInput", "classes.example.org")
    page.click("#addSiteBtn")
    assert page.text_content(".site-item:not(.default) .site-name") == "classes.example.org"
    page.click(".remove-site-btn")
    assert "classes.example.org" not in page.evaluate("saved.enabledSites")
    page.evaluate("""() => {
      window.cloudStorageManager = {
        listFolders: async () => ({ folders: [{ id: "1", name: "Math & Physics" }] })
      };
      optionsManager.openFolderPicker('google-drive');
    }""")
    assert page.text_content(".picker-item-name") == "Math & Physics"
    page.click("#pickerCancelBtn")
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_BINARY", "/usr/bin/chromium"))
        for build in ("chrome", "edge", "firefox"):
            page = browser.new_page()
            page.set_default_timeout(3000)
            check_options(page, build)
            page.close()
        browser.close()
