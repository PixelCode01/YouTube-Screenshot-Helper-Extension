// Firefox exposes promise-based extension APIs through browser.
const extensionApi = globalThis.browser?.runtime?.getBrowserInfo ? browser : globalThis.chrome;

class PopupManager {
  constructor() {
    this.currentTab = null;
    this.settings = {};
    this.init();
  }

  async init() {
    try {
      const tabs = await extensionApi.tabs.query({ active: true, currentWindow: true });
      this.currentTab = tabs[0];

      await this.loadSettings();

      this.setupEventListeners();
      this.updateUI();

      await this.checkExtensionStatus();
      
    } catch (error) {
      console.error('Popup initialization failed:', error);
      this.showNotification('Failed to initialize popup', 'error');
    }
  }

  async loadSettings() {
    try {
      const result = await extensionApi.storage.sync.get();
      this.settings = {
        enabledSites: ['youtube.com', 'vimeo.com', 'twitch.tv'],
        fullscreenShortcut: 'shift+enter',
        fullscreenOnly: false,
        autoHideControls: true,
        uploadToCloud: false,
        annotationMode: false,
        cloudService: 'none',
        screenshotQuality: 0.9,
  filenameTemplate: '',
        debugMode: false,
        showNotifications: true,
        captureDelay: 100,
        preventDefault: true,
        themePreference: 'auto',
        includeYoutube: true,
        includeVideoTitle: true,
        includeChannelName: false,
        includePlaylistName: false,
        includeChapter: false,
        includeTimestamp: true,
        includeDate: true,
        includeTime: false,
        titleSeparator: ' - ',
        organizeFolders: 'none',
        customFolderPattern: '{channel}/{date}',
        showFullscreenPopup: false,
        fullscreenPopupDuration: 3,
        useCustomPath: false,
        customDownloadPath: '',
        ...result
      };
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  }

  setupEventListeners() {
    document.getElementById('captureBtn').addEventListener('click', event => {
      this.captureScreenshot(event.shiftKey);
    });

    document.getElementById('slideBtn').addEventListener('click', () => {
      this.toggleSlideCapture();
    });

    document.getElementById('settingsBtn').addEventListener('click', () => {
      chrome.runtime.openOptionsPage();
      window.close();
    });

    document.getElementById('fullscreenOnlyToggle').addEventListener('change', (e) => {
      this.updateSetting('fullscreenOnly', e.target.checked);
    });

    document.getElementById('autoHideToggle').addEventListener('change', (e) => {
      this.updateSetting('autoHideControls', e.target.checked);
    });

    document.getElementById('annotationToggle').addEventListener('change', (e) => {
      this.updateSetting('annotationMode', e.target.checked);
    });

    document.getElementById('helpBtn').addEventListener('click', () => {
      chrome.tabs.create({ url: 'https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension#readme' });
    });

    document.getElementById('feedbackBtn').addEventListener('click', () => {
      chrome.tabs.create({ url: 'https://github.com/PixelCode01/YouTube-Screenshot-Helper-Extension/issues' });
    });

    document.querySelector('.notification-close').addEventListener('click', () => {
      this.hideNotification();
    });
  }

  // The browser keeps the real key for each command, and users can change it
  // (chrome://extensions/shortcuts, or about:addons in Firefox).
  async showCommandShortcuts() {
    try {
      const commands = await extensionApi.commands.getAll();
      const labels = { 'capture-screenshot': 'currentShortcut', 'toggle-slide-capture': 'slideShortcut' };
      for (const command of commands) {
        const el = document.getElementById(labels[command.name]);
        if (el) el.textContent = command.shortcut || 'not set';
      }
    } catch (error) {
      // Keep the defaults written in the page.
    }
  }

  updateUI() {
    document.getElementById('fullscreenOnlyToggle').checked = this.settings.fullscreenOnly;
    document.getElementById('autoHideToggle').checked = this.settings.autoHideControls;
    document.getElementById('annotationToggle').checked = this.settings.annotationMode;

    this.showCommandShortcuts();
    document.getElementById('alternativeShortcut').textContent = this.getKeyDisplayName(this.settings.fullscreenShortcut || 'shift+enter');

    if (this.currentTab && this.currentTab.url) {
      const url = new URL(this.currentTab.url);
      document.getElementById('currentSite').textContent = url.hostname;
      
      const matches = site => url.hostname === site || url.hostname.endsWith('.' + site);
      const isBuiltInSite = ['youtube.com', 'youtube-nocookie.com', 'vimeo.com', 'twitch.tv'].some(matches);
      const isCustomSite = this.settings.enabledSites.some(matches);

      const siteIndicator = document.querySelector('.site-indicator');
      const siteText = document.querySelector('.site-text');
      
      if (isBuiltInSite) {
        siteIndicator.classList.remove('unsupported');
        siteText.textContent = 'Built-in support';
      } else if (isCustomSite) {
        siteIndicator.classList.remove('unsupported');
        siteText.textContent = 'Custom site';
      } else {
        siteIndicator.classList.add('unsupported');
        siteText.textContent = 'Not supported';
      }
    }
  }

  getKeyDisplayName(keyCode) {
    return keyCode.toLowerCase().split('+').map(key => {
      if (key === 'space') return 'Spacebar';
      if (key.startsWith('key')) return key.slice(3).toUpperCase();
      return key.charAt(0).toUpperCase() + key.slice(1);
    }).join(' + ');
  }

  async checkExtensionStatus() {
    if (!this.currentTab) return;

    try {
      const response = await sendToPlayer(this.currentTab.id, {
        action: 'getStatus'
      });

      this.updateStatusIndicator(response);
      this.updatePageInfo(response);
      this.updateSlideButton(response && response.slideCapture);
      
    } catch (error) {
      this.updateStatusIndicator({ initialized: false });
      this.updatePageInfo({ 
        initialized: false, 
        videoFound: false, 
        fullscreen: false 
      });
    }
  }

  updateStatusIndicator(status) {
    const statusDot = document.querySelector('.status-dot');
    const statusText = document.querySelector('.status-text');
    
    if (status && status.initialized) {
      statusDot.className = 'status-dot active';
      statusText.textContent = 'Active';
    } else {
      statusDot.className = 'status-dot inactive';
      statusText.textContent = 'Inactive';
    }
  }

  updatePageInfo(status) {
    const videoStatus = document.getElementById('videoStatus');
    if (status && status.videoFound) {
      videoStatus.textContent = 'Found';
      videoStatus.style.color = '#4caf50';
    } else {
      videoStatus.textContent = 'Not found';
      videoStatus.style.color = '#f44336';
    }

    const fullscreenStatus = document.getElementById('fullscreenStatus');
    if (status && status.fullscreen) {
      fullscreenStatus.textContent = 'Yes';
      fullscreenStatus.style.color = '#4caf50';
    } else {
      fullscreenStatus.textContent = 'No';
      fullscreenStatus.style.color = '#666';
    }

    const captureBtn = document.getElementById('captureBtn');
    const needsFullscreen = this.settings.fullscreenOnly && !status?.fullscreen;
    captureBtn.disabled = !status?.enabledSite || needsFullscreen;
    if (needsFullscreen) {
      captureBtn.title = 'Enter fullscreen to take a screenshot';
    } else if (!status?.enabledSite) {
      captureBtn.title = 'Extension inactive on this site';
    } else {
      captureBtn.title = status.videoFound ? 'Capture screenshot' : 'Try to capture while the player loads';
    }
    const canStartSlides = status?.enabledSite && status.videoFound && !needsFullscreen;
    document.getElementById('slideBtn').disabled = !status?.slideCapture && !canStartSlides;
  }

  updateSlideButton(running) {
    document.getElementById('slideBtnLabel').textContent = running ? 'Stop Slide Capture' : 'Slide Capture';
    document.getElementById('slideBtn').classList.toggle('running', !!running);
  }

  async toggleSlideCapture() {
    if (!this.currentTab) return;
    try {
      const response = await sendToPlayer(this.currentTab.id, { action: 'toggleSlideCapture' });
      if (!response || !response.success) throw new Error(response?.error || 'Slide capture failed to start');
      this.updateSlideButton(response.running);
      if (response.running) window.close();
    } catch (error) {
      this.showNotification(error.message, 'error');
    }
  }

  async captureScreenshot(forcePreview = false) {
    if (!this.currentTab) {
      this.showNotification('No active tab found', 'error');
      return;
    }

    try {
      const response = await sendToPlayer(this.currentTab.id, {
        action: 'captureScreenshot', forcePreview
      });

      if (response && response.success) {
        this.showNotification('Screenshot captured successfully!', 'success');
        window.close();
      } else {
        throw new Error(response?.error || 'Failed to capture screenshot');
      }
      
    } catch (error) {
      console.error('Screenshot capture failed:', error);
      this.showNotification(error.message || 'Failed to capture screenshot', 'error');
    }
  }

  async updateSetting(key, value) {
    try {
      this.settings[key] = value;
      await extensionApi.storage.sync.set({ [key]: value });
      
      if (this.currentTab) {
        extensionApi.tabs.sendMessage(this.currentTab.id, {
          action: 'updateSettings'
        }).catch(() => {});
      }
      
      if (key === 'fullscreenOnly') await this.checkExtensionStatus();
      this.showNotification('Setting updated', 'success');
    } catch (error) {
      console.error('Failed to update setting:', error);
      this.showNotification('Failed to update setting', 'error');
    }
  }

  showNotification(message, type = 'info') {
    const notification = document.getElementById('notification');
    const notificationText = document.querySelector('.notification-text');
    
    notificationText.textContent = message;
    notification.className = `notification ${type}`;
    notification.style.display = 'flex';
    
    setTimeout(() => {
      this.hideNotification();
    }, 3000);
  }

  hideNotification() {
    const notification = document.getElementById('notification');
    notification.style.display = 'none';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new PopupManager();
});

// Read the version from the manifest so the label can't go stale.
const versionLabel = document.getElementById('extVersion');
if (versionLabel) versionLabel.textContent = 'v' + chrome.runtime.getManifest().version;
