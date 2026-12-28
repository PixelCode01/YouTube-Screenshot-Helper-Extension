class ScreenshotExtension {
  constructor() {
    this.isInitialized = false;
    this.settings = null;
    this.init();
  }

  async init() {
    try {
      await this.waitForUtilities();
      
      this.settings = await window.storageManager.getSettings();
      
      this.setupStorageListener();
      
      const isEnabledSite = await window.storageManager.isCurrentSiteEnabled();
      if (!isEnabledSite) {
        this.isInitialized = true;
        return;
      }

      this.setupMessageListeners();
      this.setupMutationObserver();
      
      this.setupFullscreenListener();
      
      this.waitForVideoContent();
      
      this.isInitialized = true;
      this.showReadyNotification();
      
    } catch (error) {
      console.error('YouTube Screenshot Helper: Initialization failed:', error);
    }
  }

  async waitForUtilities() {
    let attempts = 0;
    const maxAttempts = 50;
    
    while (attempts < maxAttempts) {
      if (window.storageManager && window.keyHandler && window.screenshotManager) {
        return;
      }

      await new Promise(resolve => setTimeout(resolve, 100));
      attempts++;
    }
    
    throw new Error('Utility scripts failed to load');
  }

  setupMessageListeners() {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.embeddedOnly && (window === window.top ||
          (!this.findVideoElement() && !window.screenshotManager.slideCaptureRunning))) {
        return false;
      }
      this.handleMessage(message, sender, sendResponse);
      return true;
    });
  }

  async handleMessage(message, sender, sendResponse) {
    switch (message.action) {
      case 'ping':
        sendResponse({ status: 'alive' });
        break;
        
      case 'captureScreenshot':
        if (!this.isInitialized) {
          this.setupMessageListeners();
          this.setupMutationObserver();
          this.setupFullscreenListener();
          this.isInitialized = true;
        }
        
        if (window.screenshotManager) {
          try {
            sendResponse(await window.screenshotManager.captureScreenshot({}, !!message.forcePreview));
          } catch (error) {
            console.error('Screenshot capture failed:', error);
            sendResponse({ success: false, error: error.message });
          }
        } else {
          sendResponse({ success: false, error: 'Extension not initialized' });
        }
        break;
        
      case 'toggleSlideCapture':
        try {
          sendResponse({ success: true, running: window.screenshotManager.toggleSlideCapture() });
        } catch (error) {
          sendResponse({ success: false, error: error.message });
        }
        break;

      case 'updateSettings':
        await this.updateSettings();
        sendResponse({ success: true });
        break;
        
      case 'getStatus':
        const videoFound = !!this.findVideoElement();
        const isEnabledSite = await window.storageManager.isCurrentSiteEnabled();
        
        sendResponse({
          frameId: window === window.top ? 0 : await extensionApi.runtime.sendMessage({ action: 'getFrameId' }),
          initialized: this.isInitialized && isEnabledSite,
          site: window.location.hostname,
          fullscreen: this.isInFullscreen(),
          videoFound: videoFound,
          enabledSite: isEnabledSite,
          slideCapture: !!window.screenshotManager?.slideCaptureRunning
        });
        break;
        
      default:
        sendResponse({ success: false, error: 'Unknown action' });
    }
  }

  setupMutationObserver() {
    const observer = new MutationObserver((mutations) => {
      this.handleDOMChanges(mutations);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style']
    });
  }

  handleDOMChanges(mutations) {
    const hostname = window.location.hostname;
    
    if (hostname.includes('youtube.com')) {
      this.handleYouTubeChanges(mutations);
    } else if (hostname.includes('vimeo.com')) {
      this.handleVimeoChanges(mutations);
    } else if (hostname.includes('twitch.tv')) {
      this.handleTwitchChanges(mutations);
    } else {
      this.handleGenericSiteChanges(mutations);
    }
  }

  handleGenericSiteChanges(mutations) {
    mutations.forEach(mutation => {
      if (mutation.type === 'childList') {
        mutation.addedNodes.forEach(node => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            let videos = [];
            if (node.tagName === 'VIDEO') {
              videos.push(node);
            } else if (node.querySelector) {
              videos = Array.from(node.querySelectorAll('video'));
            }
            
            videos.forEach(video => {
              this.attachVideoListeners(video);
            });
          }
        });
      }
    });
  }

  handleYouTubeChanges(mutations) {
    mutations.forEach(mutation => {
      if (mutation.type === 'childList') {
        mutation.addedNodes.forEach(node => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const video = node.querySelector ? node.querySelector('video') : null;
            if (video || node.tagName === 'VIDEO') {
              this.attachVideoListeners(video || node);
            }
          }
        });
      }
    });
  }

  handleVimeoChanges(mutations) {}

  handleTwitchChanges(mutations) {}

  waitForVideoContent() {
    let attempts = 0;
    const maxAttempts = 30;
    
    const checkForVideo = () => {
      const videoElement = this.findVideoElement();
      if (videoElement) {
        this.attachVideoListeners(videoElement);
        return;
      }
      
      attempts++;
      if (attempts < maxAttempts) {
        setTimeout(checkForVideo, 1000);
      }
    };
    
    setTimeout(checkForVideo, 1000);
  }

  attachVideoListeners(video) {
    if (!video || video.hasScreenshotListeners) return;
    video.hasScreenshotListeners = true;
  }

  findVideoElement() {
    const video = window.screenshotManager.findVideoElement();
    return video?.videoWidth && video.videoHeight ? video : null;
  }

  isInFullscreen() {
    return !!(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
  }

  async updateSettings() {
    this.settings = await window.storageManager.getSettings();
    
    if (window.keyHandler) {
      await window.keyHandler.updateSettings();
    }
    
    if (window.screenshotManager) {
      await window.screenshotManager.updateSettings();
      if (window.screenshotManager.slideCaptureRunning && !window.storageManager.siteEnabled(this.settings)) {
        await window.screenshotManager.stopSlideCapture('site disabled');
      }
    }
  }

  getKeyDisplayName(keyCode) {
    const keyMap = {
      'Space': 'Space',
      'Enter': 'Enter',
      'Shift+KeyS': 'Shift+S',
      'Shift+KeyA': 'Shift+A',
      'Shift+KeyB': 'Shift+B',
      'Shift+KeyC': 'Shift+C',
      'Shift+KeyD': 'Shift+D',
      'Shift+KeyE': 'Shift+E',
      'Shift+KeyF': 'Shift+F',
      'Shift+KeyG': 'Shift+G',
      'Shift+KeyH': 'Shift+H',
      'Shift+KeyI': 'Shift+I',
      'Shift+KeyJ': 'Shift+J',
      'Shift+KeyK': 'Shift+K',
      'Shift+KeyL': 'Shift+L',
      'Shift+KeyM': 'Shift+M',
      'Shift+KeyN': 'Shift+N',
      'Shift+KeyO': 'Shift+O',
      'Shift+KeyP': 'Shift+P',
      'Shift+KeyQ': 'Shift+Q',
      'Shift+KeyR': 'Shift+R',
      'Shift+KeyT': 'Shift+T',
      'Shift+KeyU': 'Shift+U',
      'Shift+KeyV': 'Shift+V',
      'Shift+KeyW': 'Shift+W',
      'Shift+KeyX': 'Shift+X',
      'Shift+KeyY': 'Shift+Y',
      'Shift+KeyZ': 'Shift+Z',
      'KeyS': 'S',
      'KeyA': 'A',
      'KeyB': 'B',
      'KeyC': 'C',
      'KeyD': 'D',
      'KeyE': 'E',
      'KeyF': 'F',
      'KeyG': 'G',
      'KeyH': 'H',
      'KeyI': 'I',
      'KeyJ': 'J',
      'KeyK': 'K',
      'KeyL': 'L',
      'KeyM': 'M',
      'KeyN': 'N',
      'KeyO': 'O',
      'KeyP': 'P',
      'KeyQ': 'Q',
      'KeyR': 'R',
      'KeyT': 'T',
      'KeyU': 'U',
      'KeyV': 'V',
      'KeyW': 'W',
      'KeyX': 'X',
      'KeyY': 'Y',
      'KeyZ': 'Z'
    };
    
    return keyMap[keyCode] || keyCode;
  }

  getShortcutDisplayName(shortcut) {
    if (!shortcut) return 'undefined';
    
    const keyDisplayMap = {
        'enter': 'Enter',
        'space': 'Space',
    };

    return shortcut.toLowerCase().split('+').map(part => {
        if (keyDisplayMap[part]) {
            return keyDisplayMap[part];
        }
        if (part.startsWith('key')) {
            return part.substring(3).toUpperCase();
        }
        return part.charAt(0).toUpperCase() + part.slice(1);
    }).join('+');
  }

  showReadyNotification() {
    if (!this.settings.showNotifications) return;
    
    const notification = document.createElement('div');
    notification.className = 'screenshot-ready-notification';
    notification.innerHTML = `
      <div class="notification-content">
        <strong>YouTube Screenshot Helper</strong><br>
        Ready to capture screenshots
      </div>
    `;
    
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #2196F3;
      color: white;
      padding: 12px 16px;
      border-radius: 6px;
      z-index: 10000;
      font-family: Arial, sans-serif;
      font-size: 12px;
      box-shadow: 0 3px 12px rgba(0,0,0,0.15);
      max-width: 250px;
      opacity: 0;
      transform: translateX(100%);
      transition: all 0.3s ease;
    `;

    (document.fullscreenElement || document.webkitFullscreenElement || document.body).appendChild(notification);

    setTimeout(() => {
      notification.style.opacity = '1';
      notification.style.transform = 'translateX(0)';
    }, 100);

    setTimeout(() => {
      notification.style.opacity = '0';
      notification.style.transform = 'translateX(100%)';
      
      setTimeout(() => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      }, 300);
    }, 3000);
  }

  setupFullscreenListener() {
    document.addEventListener('fullscreenchange', () => {
      this.handleFullscreenChange();
    });
    
    document.addEventListener('webkitfullscreenchange', () => {
      this.handleFullscreenChange();
    });
    
    document.addEventListener('mozfullscreenchange', () => {
      this.handleFullscreenChange();
    });
    
    document.addEventListener('MSFullscreenChange', () => {
      this.handleFullscreenChange();
    });
  }

  async handleFullscreenChange() {
    const isFullscreen = this.isInFullscreen();

    const existingPopups = document.querySelectorAll('.fullscreen-screenshot-popup');
    existingPopups.forEach(popup => popup.remove());
    const existingStyles = document.querySelector('#fullscreen-popup-styles');
    if (existingStyles) {
        existingStyles.remove();
    }

    if (isFullscreen && this.settings.showFullscreenPopup) {
        await this.updateSettings();
        
        const shortcut = this.settings.fullscreenShortcut || 'shift+enter';
        const keyDisplayName = this.getShortcutDisplayName(shortcut);

        const popup = document.createElement('div');
        popup.className = 'fullscreen-screenshot-popup';
        popup.innerHTML = `
            <div class="popup-content">
                Press <strong></strong> to pause and capture a screenshot
            </div>
        `;

        popup.querySelector('strong').textContent = keyDisplayName;
        const style = document.createElement('style');
        style.id = 'fullscreen-popup-styles';
        style.innerHTML = `
            .fullscreen-screenshot-popup {
                position: fixed;
                top: 20px;
                left: 50%;
                transform: translateX(-50%);
                background-color: rgba(0, 0, 0, 0.8);
                color: white;
                padding: 12px 24px;
                border-radius: 8px;
                z-index: 2147483647;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
                font-size: 16px;
                font-weight: 500;
                opacity: 0;
                transition: opacity 0.4s ease-in-out;
                box-shadow: 0 4px 15px rgba(0,0,0,0.3);
                text-align: center;
            }
            .fullscreen-screenshot-popup.show {
                opacity: 1;
            }
            .fullscreen-screenshot-popup kbd {
                background-color: #333;
                border: 1px solid #555;
                padding: 3px 6px;
                border-radius: 4px;
                font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, Courier, monospace;
            }
        `;
        document.head.appendChild(style);
        (document.fullscreenElement || document.webkitFullscreenElement || document.body).appendChild(popup);

        setTimeout(() => {
            popup.classList.add('show');
        }, 50);

        // Settings saves seconds (1-10); older installs may still hold milliseconds.
        const raw = Number(this.settings.fullscreenPopupDuration) || 3;
        const duration = raw < 100 ? raw * 1000 : raw;
        setTimeout(() => {
            popup.classList.remove('show');
            setTimeout(() => {
                if (popup.parentNode) {
                    popup.parentNode.removeChild(popup);
                }
                if (style.parentNode) {
                    style.parentNode.removeChild(style);
                }
            }, 400);
        }, duration);
    }
  }

  setupStorageListener() {
    chrome.storage.onChanged.addListener(async (changes, namespace) => {
      if (namespace === 'sync') {
        await this.updateSettings();
      }
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    new ScreenshotExtension();
  });
} else {
  new ScreenshotExtension();
}
