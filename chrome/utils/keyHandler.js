

class KeyHandler {
  constructor() {
    this.settings = null;
    this.isListening = false;
    this.boundKeyHandler = this.handleKeyPress.bind(this);
    this.lastTriggerTime = 0;
    this.debounceDelay = 500;
    this.init();
  }

  async init() {
    this.settings = await window.storageManager.getSettings();
    this.startListening();
  }

  startListening() {
    if (this.isListening) return;
    
    document.addEventListener('keydown', this.boundKeyHandler, true);
    this.isListening = true;
  }

  stopListening() {
    if (!this.isListening) return;
    
    document.removeEventListener('keydown', this.boundKeyHandler, true);
    this.isListening = false;
  }

  handleKeyPress(event) {
    if (!this.settings || !this.shouldHandleKey(event)) return;
    if (this.settings.fullscreenOnly && !this.isInFullscreen()) return;
    if (!window.storageManager.siteEnabled(this.settings) || !window.screenshotManager) return;

    // Cancel the site's shortcut before the keydown event finishes dispatching.
    if (this.settings.preventDefault) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    const now = Date.now();
    if (event.repeat || now - this.lastTriggerTime < this.debounceDelay) return;
    this.lastTriggerTime = now;
    window.screenshotManager.captureScreenshot();
  }

  shouldHandleKey(event) {
    if (this.isInputFocused() || event.ctrlKey || event.altKey || event.metaKey) return false;
    const shortcut = this.settings.fullscreenShortcut || this.settings.shortcutKey || 'shift+enter';
    const key = event.code === 'NumpadEnter' ? 'Enter' : event.code;
    const code = (event.shiftKey ? 'shift+' : '') + key.toLowerCase();
    return code === shortcut.toLowerCase();
  }

  isInFullscreen() {
    return !!(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
  }


  isInputFocused() {
    const activeElement = document.activeElement;
    if (!activeElement) return false;
    const inputTypes = ['input', 'textarea', 'select'];
    const isInput = inputTypes.includes(activeElement.tagName.toLowerCase());
    const isContentEditable = activeElement.isContentEditable;
    return isInput || isContentEditable;
  }


  async updateSettings() {
    this.settings = await window.storageManager.getSettings();
  }

  destroy() {
    this.stopListening();
  }
}


if (typeof window !== 'undefined') {
  window.keyHandler = new KeyHandler();
}
