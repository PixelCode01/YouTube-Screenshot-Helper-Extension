class YouTubeHandler {
  constructor() {
    this.addScreenshotButton();
    // YouTube can replace the controls without navigating to a new URL.
    const observer = new MutationObserver(() => {
      if (!this.button?.isConnected) this.addScreenshotButton();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  addScreenshotButton() {
    const controlsBar = document.querySelector('.ytp-right-controls') ||
                       document.querySelector('.ytp-chrome-controls') ||
                       document.querySelector('.player-controls-bottom-right');

    if (!controlsBar || controlsBar.querySelector('.screenshot-btn')) {
      return;
    }

    const screenshotBtn = document.createElement('button');
    this.button = screenshotBtn;
    const compact = controlsBar.classList.contains('player-controls-bottom-right');
    screenshotBtn.type = 'button';
    screenshotBtn.className = compact ? 'icon-button screenshot-btn' : 'ytp-button screenshot-btn';
    screenshotBtn.setAttribute('aria-label', 'Take screenshot');
    screenshotBtn.title = 'Take screenshot (Shift+click to edit)';
    screenshotBtn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M21,17H7V3H21M21,1H7A2,2 0 0,0 5,3V17A2,2 0 0,0 7,19H21A2,2 0 0,0 23,17V3A2,2 0 0,0 21,1M3,5H1V21A2,2 0 0,0 3,23H19V21H3M15.5,11L13.5,13.5L11.5,11.5L9,15H19L15.5,11Z"/></svg>';

    screenshotBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (window.screenshotManager) {
        await window.screenshotManager.captureScreenshot({}, e.shiftKey);
      }
    });

    const fullscreenBtn = controlsBar.querySelector(':scope > .ytp-fullscreen-button, :scope > .ytwPlayerBottomControlsFullscreenButtonWrapper');
    if (fullscreenBtn && fullscreenBtn.parentNode === controlsBar) {
      controlsBar.insertBefore(screenshotBtn, fullscreenBtn);
    } else {
      controlsBar.appendChild(screenshotBtn);
    }
  }
}

const youtubeHostPatterns = ['youtube.com', 'youtube-nocookie.com'];
if (youtubeHostPatterns.some(domain => window.location.hostname === domain || window.location.hostname.endsWith('.' + domain))) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.youtubeHandler = new YouTubeHandler();
    });
  } else {
    window.youtubeHandler = new YouTubeHandler();
  }
}
