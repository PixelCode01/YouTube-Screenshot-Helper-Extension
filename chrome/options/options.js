// Local date for previews and file names; toISOString() is UTC.
function localDateString(d) {
  d = d || new Date();
  const pad = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

// Folder names come from the user's Drive/OneDrive and site names are typed
// in by the user, so escape them before building HTML strings.
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

class OptionsManager {
  constructor() {
    this.settings = {};
  this.isConnecting = false;
    this.defaults = {
      enabledSites: ['youtube.com', 'vimeo.com', 'twitch.tv'],
      fullscreenShortcut: 'shift+enter',
      includeYoutube: true,
      includeVideoTitle: true,
      includeChannelName: false,
      includePlaylistName: false,
      includeChapter: false,
      includeTimestamp: true,
      includeDate: true,
      includeTime: false,
      titleSeparator: ' - ',
      filenameTemplate: '',
      organizeFolders: 'none',
      customFolderPattern: '{channel}/{date}',
      uploadToCloud: false,
      cloudService: 'none',
  cloudFolderSelections: {},
      themePreference: 'auto',
      debugMode: false,
      fullscreenOnly: false,
      autoHideControls: true,
      screenshotQuality: 0.9,
      imageFormat: 'png',
      annotationMode: false,
      preventDefault: true,
      captureDelay: 100,
      showFullscreenPopup: false,
      fullscreenPopupDuration: 3,
      useCustomPath: false,
      customDownloadPath: '',
      silentDownloads: false,
      copyToClipboard: false,
      overrideSiteShortcuts: false,
      disablePreviewByDefault: false
    };
    this.darkThemeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  }

  async init() {
    await this.loadSettings();
    this.setupEventListeners();
    this.updateUI();
    this.initializeTheme();
    this.updateTitlePreview();

    if (this.settings.uploadToCloud) {
      this.tryAutoConnectToCloud(this.settings.cloudService);
    }
  }

  async loadSettings() {
    try {
      const result = await chrome.storage.sync.get(null);
      this.settings = { ...this.defaults, ...result };
      if (!this.settings.cloudFolderSelections || typeof this.settings.cloudFolderSelections !== 'object') {
        this.settings.cloudFolderSelections = {};
      }
    } catch (error) {
      console.error('Failed to load settings:', error);
      this.settings = { ...this.defaults };
    }
  }

  setupEventListeners() {

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        this.switchTab(e.target.dataset.tab);
      });
    });

    this.darkThemeMediaQuery.addEventListener('change', (e) => {
        if (this.settings.themePreference === 'auto') {
            this.applyTheme('auto');
        }
    });


    this.setupToggle('uploadToCloud', () => {
      const serviceKey = this.settings.uploadToCloud
        ? this.ensureDefaultCloudService()
        : 'none';

      this.updateCloudServiceVisibility();

      if (this.settings.uploadToCloud) {
        this.tryAutoConnectToCloud(serviceKey);
      }
    });
    this.setupToggle('debugMode');
    this.setupToggle('fullscreenOnly');
    this.setupToggle('autoHideControls');
    this.setupToggle('annotationMode');
    this.setupToggle('preventDefault');
    this.setupToggle('showFullscreenPopup');
    this.setupToggle('useCustomPath', () => {
      this.updateCustomPathVisibility();
    });
    this.setupToggle('silentDownloads');
    this.setupToggle('copyToClipboard');
    this.setupToggle('overrideSiteShortcuts');
    this.setupToggle('disablePreviewByDefault');

    this.setupControl('imageFormat', 'change', (e) => {
      this.updateSetting('imageFormat', e.target.value);
      this.updateQualityVisibility();
    });

    // The slider used to have no handler, so it was never saved.
    this.setupControl('screenshotQuality', 'input', (e) => {
      document.getElementById('qualityValue').textContent = Number(e.target.value).toFixed(1);
    });
    this.setupControl('screenshotQuality', 'change', (e) => {
      this.updateSetting('screenshotQuality', Number(e.target.value));
    });


    this.setupControl('cloudService', 'change', (e) => {
      this.updateSetting('cloudService', e.target.value);
      this.updateCloudStatus();
    });

    this.setupButton('connectCloudBtn', () => {
      this.connectToCloud();
    });

    this.setupButton('chooseCloudFolderBtn', () => {
      this.chooseCloudFolder();
    });

    this.setupButton('disconnectCloudBtn', () => {
      this.disconnectCloud();
    });


    this.setupToggle('includeYoutube', () => this.updateTitlePreview());
    this.setupToggle('includeVideoTitle', () => this.updateTitlePreview());
    this.setupToggle('includeChannelName', () => this.updateTitlePreview());
    this.setupToggle('includePlaylistName', () => this.updateTitlePreview());
    this.setupToggle('includeChapter', () => this.updateTitlePreview());
    this.setupToggle('includeTimestamp', () => this.updateTitlePreview());
    this.setupToggle('includeDate', () => this.updateTitlePreview());
    this.setupToggle('includeTime', () => this.updateTitlePreview());


    this.setupControl('titleSeparator', 'input', (e) => {
      this.updateSetting('titleSeparator', e.target.value);
      this.updateTitlePreview();
    });

    this.setupButton('resetTitleTemplateBtn', () => this.resetTitleTemplate());
    this.setupButton('copyTitlePreviewBtn', () => this.copyTitlePreview());


    this.setupControl('themePreference', 'change', (e) => {
      this.updateSetting('themePreference', e.target.value);
      this.applyTheme(e.target.value);
    });

    this.setupControl('fullscreenShortcut', 'change', (e) => {
      this.updateSetting('fullscreenShortcut', e.target.value);
    });

    this.setupControl('fullscreenPopupDuration', 'input', (e) => {
      this.updateSetting('fullscreenPopupDuration', parseInt(e.target.value));
    });

    this.setupControl('customDownloadPath', 'input', (e) => {
  const inputValue = e.target.value;
      

      const isAbsolute = inputValue.startsWith('/') || inputValue.match(/^[a-zA-Z]:\\/);
      
      if (isAbsolute && inputValue.length > 0) {

  console.warn('Absolute paths not allowed, converting to relative path');
        

        const pathParts = inputValue.split(/[/\\]/).filter(part => part.length > 0);
        const folderName = pathParts[pathParts.length - 1] || '';
        

        e.target.value = folderName;
        

        this.showToast(`Absolute paths are not supported. Using "${folderName}" instead. Files will save to Downloads/${folderName}/`, 'warning');
        

        this.updateSetting('customDownloadPath', folderName);
      } else {

        this.updateSetting('customDownloadPath', inputValue);
      }
    });

    this.setupControl('cloudService', 'change', (e) => {
      this.updateSetting('cloudService', e.target.value);
      this.updateCloudServiceVisibility();
    });


    this.setupControl('organizeFolders', 'change', (e) => {
      this.updateSetting('organizeFolders', e.target.value);
      this.updateFolderOrganizationVisibility();
      this.updateFolderPreview();
    });

    this.setupControl('customFolderPattern', 'input', (e) => {
      this.updateSetting('customFolderPattern', e.target.value);
      this.updateFolderPreview();
    });


    this.setupPatternBuilderEvents();
    

    this.setupSitesTab();


    this.setupButton('openShortcutsBtn', () => {
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    });

    this.setupButton('browsePathBtn', () => {
      this.browsePath();
    });

    this.setupButton('refreshPreview', () => {
      this.updateFolderPreview();
    });

    this.setupButton('addSiteBtn', () => {
      this.addSite();
    });


    this.setupButton('themeToggle', () => {
      this.toggleTheme();
    });


    this.setupButton('exportBtn', () => {
      this.exportSettings();
    });

    this.setupButton('importBtn', () => {
      this.importSettings();
    });

    this.setupButton('resetBtn', () => {
      this.resetToDefaults();
    });
  }

  setupControl(id, event, handler) {
    const element = document.getElementById(id);
    if (element) {
      element.addEventListener(event, handler);
    } else {
      console.warn(`Element with id '${id}' not found`);
    }
  }

  setupButton(id, handler) {
    const element = document.getElementById(id);
    if (element) {
      element.addEventListener('click', handler);
    } else {
      console.warn(`Button with id '${id}' not found`);
    }
  }

  setupToggle(key, callback = null) {
    const element = document.getElementById(key);
    if (element) {
      element.addEventListener('change', (e) => {
        this.updateSetting(key, e.target.checked);
        if (callback) callback();
      });
    } else {
      console.warn(`Toggle with id '${key}' not found`);
    }
  }

  switchTab(tabName) {

    document.querySelectorAll('.tab-content').forEach(tab => {
      tab.classList.remove('active');
    });


    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.remove('active');
    });


    const targetTab = document.getElementById(tabName);
    const targetBtn = document.querySelector(`[data-tab="${tabName}"]`);
    
    if (targetTab) targetTab.classList.add('active');
    if (targetBtn) targetBtn.classList.add('active');
  }

  async updateSetting(key, value) {
    

    if (key === 'useCustomPath' || key === 'customDownloadPath') {
    }
    
    this.settings[key] = value;
    
    try {
      await chrome.storage.sync.set({ [key]: value });
      

      if (key === 'useCustomPath' || key === 'customDownloadPath') {
        setTimeout(async () => {
          const verification = await chrome.storage.sync.get([key]);
          if (verification[key] !== value) {
            console.error(`Save path verification failed: expected ${JSON.stringify(value)}, received ${JSON.stringify(verification[key])}`);
          } else {
          }
        }, 100);
      }
      
    } catch (error) {
      console.error(`Failed to save setting ${key}:`, error);
    }
  }

  updateUI() {

    Object.keys(this.settings).forEach(key => {
      const element = document.getElementById(key);
      if (element) {
        if (element.type === 'checkbox') {
          element.checked = this.settings[key];
        } else {
          element.value = this.settings[key];
        }
      }
    });


    const qualityValue = document.getElementById('qualityValue');
    if (qualityValue) qualityValue.textContent = Number(this.settings.screenshotQuality || 0.9).toFixed(1);
    this.updateQualityVisibility();
    this.updateCustomPathVisibility();
    this.updateCloudServiceVisibility();
    this.updateFolderOrganizationVisibility();
    this.updateFolderPreview();
    this.populateSitesList();
  }

  updateQualityVisibility() {
    const row = document.getElementById('qualitySetting');
    if (row) row.style.display = (this.settings.imageFormat || 'png') === 'png' ? 'none' : '';
  }

  updateCustomPathVisibility() {
    const container = document.getElementById('customPathContainer');
    const browseBtn = document.getElementById('browsePathBtn');
    if (container) {
      container.style.display = this.settings.useCustomPath ? 'block' : 'none';
    }
    if (browseBtn) {
      browseBtn.style.display = this.settings.useCustomPath ? 'inline-block' : 'none';
    }
  }


  initializeTheme() {
    const savedTheme = this.settings.themePreference || 'auto';
    this.applyTheme(savedTheme);
  }

  applyTheme(theme) {
    const body = document.body;
    const themeSelect = document.getElementById('themePreference');
    

    if (themeSelect) {
      themeSelect.value = theme;
    }
    
    let effectiveTheme = theme;
    if (theme === 'auto') {
      effectiveTheme = this.darkThemeMediaQuery.matches ? 'dark' : 'light';
    }
    
    if (effectiveTheme === 'dark') {
      body.setAttribute('data-theme', 'dark');
    } else {
      body.removeAttribute('data-theme');
    }
    

    this.updateThemeToggleButton();
  }

  updateThemeToggleButton() {
    const themeToggle = document.getElementById('themeToggle');
    if (!themeToggle) return;

    const isDark = document.body.getAttribute('data-theme') === 'dark';
    

    if (isDark) {
      themeToggle.textContent = 'Light Mode';
      themeToggle.title = 'Switch to Light Mode';
    } else {
      themeToggle.textContent = 'Dark Mode';
      themeToggle.title = 'Switch to Dark Mode';
    }
  }

  toggleTheme() {
    const currentTheme = this.settings.themePreference || 'auto';
    let nextTheme;
    

    switch (currentTheme) {
      case 'auto':
        nextTheme = 'light';
        break;
      case 'light':
        nextTheme = 'dark';
        break;
      case 'dark':
        nextTheme = 'auto';
        break;
      default:
        nextTheme = 'auto';
    }
    
    this.updateSetting('themePreference', nextTheme);
    this.applyTheme(nextTheme);
  }


  async browsePath() {
    try {

      const currentPath = this.settings.customDownloadPath || '';
  const message = `Enter a relative folder path (within Downloads folder):\n\nExamples:\n- Screenshots\n- YouTube/Captures\n- Media/2025\n\nFiles will be saved to Downloads/[your-path]/`;
      
      const path = prompt(message, currentPath);
      if (path !== null) {

        const isAbsolute = path.startsWith('/') || path.match(/^[a-zA-Z]:\\/);
        
        let finalPath = path;
        if (isAbsolute && path.length > 0) {

          const pathParts = path.split(/[/\\]/).filter(part => part.length > 0);
          finalPath = pathParts[pathParts.length - 1] || '';
          
          this.showToast(`Converted absolute path to relative: "${finalPath}". Files will save to Downloads/${finalPath}/`, 'warning');
        }
        
        const pathInput = document.getElementById('customDownloadPath');
        if (pathInput) {
          pathInput.value = finalPath;
          this.updateSetting('customDownloadPath', finalPath);
        }
      }
    } catch (error) {
      console.error('Error browsing path:', error);
      this.showToast('Error selecting path. Please enter path manually.', 'error');
    }
  }


  async setupCloudService() {
    const service = this.settings.cloudService;
    
    try {

      if (!window.CLOUD_CONFIG) {
        const configScript = document.createElement('script');
        configScript.src = '../utils/cloudConfig.js';
        document.head.appendChild(configScript);
        await new Promise(resolve => {
          configScript.onload = resolve;
          configScript.onerror = () => resolve();
        });
      }
      

      if (window.CLOUD_CONFIG) {
        const isConfigured = service === 'google-drive' ? 
          window.CLOUD_CONFIG.isConfigured('google') : 
          false;
          
        if (!isConfigured && service === 'google-drive') {
          const message = window.CLOUD_CONFIG.getConfigurationMessage('google');
          this.showToast(message, 'warning');
          

          const setupUrl = 'https://developers.google.com/drive/api/quickstart/js';
          chrome.tabs.create({ url: setupUrl });
          return;
        }
      }
      
      switch (service) {
        case 'google-drive':
          await this.setupGoogleDrive();
          break;
        case 'none':
          this.showToast('Cloud storage is disabled. Enable "Auto-Upload to Cloud" to configure.', 'info');
          break;
        default:
          this.showToast('Please select a cloud service first', 'error');
      }
    } catch (error) {
      console.error('Cloud setup failed:', error);
      this.showToast(`Cloud setup failed: ${error.message}`, 'error');
    }
  }

  async setupGoogleDrive() {
    try {

      if (!window.cloudStorageManager) {
        const configScript = document.createElement('script');
        configScript.src = '../utils/cloudConfig.js';
        document.head.appendChild(configScript);
        await new Promise(resolve => configScript.onload = resolve);
        
        const script = document.createElement('script');
        script.src = '../utils/cloudStorage.js';
        document.head.appendChild(script);
        await new Promise(resolve => script.onload = resolve);
      }

      this.showToast('Connecting to Google Drive...', 'info');
      const token = await window.cloudStorageManager.authenticateGoogleDrive();
      
      if (token) {
        this.showToast('Google Drive connected successfully!', 'success');
        this.updateCloudStatus();
      } else {
        throw new Error('Authentication failed');
      }
    } catch (error) {
      console.error('Google Drive setup failed:', error);
      this.showToast('Google Drive setup failed. Please try again.', 'error');
    }
  }

  extractTokenFromUrl(url) {
    const params = new URLSearchParams(url.split('#')[1]);
    return params.get('access_token');
  }

  showToast(message, type = 'info') {

    let toast = document.getElementById('toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'toast';
      toast.className = 'toast';
      document.body.appendChild(toast);
    }
    
    toast.textContent = message;
    toast.className = `toast ${type} show`;
    
    setTimeout(() => {
      toast.classList.remove('show');
    }, 3000);
  }

  updateTitlePreview() {
    const previewElement = document.getElementById('titlePreview');
    if (!previewElement) return;

    const components = [];
    const separator = this.settings.titleSeparator || ' - ';
    
    if (this.settings.includeYoutube) {
      components.push('YouTube');
    }
    
    if (this.settings.includeChannelName) {
      components.push('Channel Name');
    }
    
    if (this.settings.includePlaylistName) {
      components.push('Playlist Name');
    }
    
    if (this.settings.includeVideoTitle) {
      components.push('Amazing Video Title');
    }
    
    if (this.settings.includeChapter) {
      components.push('Chapter 1');
    }
    
    if (this.settings.includeTimestamp) {
      components.push('12m34s');
    }
    
    if (this.settings.includeDate) {
      components.push('2024-06-20');
    }
    
    if (this.settings.includeTime) {
      components.push('14-30');
    }
    
    const filename = components.join(separator) || 'youtube-screenshot';
    previewElement.textContent = filename + '.png';
  }


  setupPatternBuilderEvents() {

    document.querySelectorAll('.variable-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const variable = btn.dataset.variable;
        const patternInput = document.getElementById('customFolderPattern');
        if (patternInput && variable) {
          const currentValue = patternInput.value || '';
          const cursorPos = patternInput.selectionStart || currentValue.length;
          const newValue = currentValue.slice(0, cursorPos) + variable + currentValue.slice(cursorPos);
          patternInput.value = newValue;
          patternInput.focus();

          patternInput.setSelectionRange(cursorPos + variable.length, cursorPos + variable.length);

          patternInput.dispatchEvent(new Event('input'));
        }
      });
    });


    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const pattern = btn.dataset.pattern;
        const patternInput = document.getElementById('customFolderPattern');
        if (patternInput && pattern) {
          patternInput.value = pattern;
          patternInput.focus();

          patternInput.dispatchEvent(new Event('input'));
        }
      });
    });
  }

  updateFolderOrganizationVisibility() {
    const customPatternContainer = document.getElementById('customFolderPatternContainer');
    const folderPreview = document.getElementById('folderPreview');
    const organizeFolders = this.settings.organizeFolders || 'none';
    

    if (customPatternContainer) {
      customPatternContainer.style.display = organizeFolders === 'custom' ? 'block' : 'none';
    }
    

    if (folderPreview) {
      folderPreview.style.display = organizeFolders !== 'none' ? 'block' : 'none';
    }
  }

  updateFolderPreview() {
    const previewPath = document.getElementById('folderPreviewPath');
    if (!previewPath) return;

    const organizeFolders = this.settings.organizeFolders || 'none';
    

    const mockData = {
      channel: 'TechChannel',
      playlist: 'Tutorial Series',
      title: 'Amazing Video Tutorial',
  date: localDateString(),
  time: new Date().toTimeString().slice(0, 5).replace(':', '-'),
      site: 'YouTube'
    };

    let folderPath = '';
    
    switch (organizeFolders) {
      case 'none':
        folderPath = '';
        break;
      case 'channel':
        folderPath = mockData.channel;
        break;
      case 'playlist':
        folderPath = mockData.playlist;
        break;
      case 'video':
        folderPath = mockData.title;
        break;
      case 'date':
        folderPath = mockData.date;
        break;
      case 'channel-date':
        folderPath = `${mockData.channel}/${mockData.date}`;
        break;
      case 'channel-video':
        folderPath = `${mockData.channel}/${mockData.title}`;
        break;
      case 'date-channel':
        folderPath = `${mockData.date}/${mockData.channel}`;
        break;
      case 'channel-playlist':
        folderPath = `${mockData.channel}/${mockData.playlist}`;
        break;
      case 'custom':
        const customPattern = this.settings.customFolderPattern || '{channel}/{date}';
        folderPath = this.applyTemplate(customPattern, mockData);
        break;
      default:
        folderPath = '';
    }


    if (folderPath) {

      folderPath = folderPath
        .replace(/[<>:"|?*\\]/g, '_')
        .replace(/\s+/g, ' ')
        .trim();
      previewPath.textContent = `Downloads/${folderPath}/screenshot.png`;
    } else {
      previewPath.textContent = 'Downloads/screenshot.png';
    }
  }


  applyTemplate(template, data) {
    if (!template) return '';
    
    return template
      .replace(/\{channel\}/g, data.channel || 'Unknown Channel')
      .replace(/\{playlist\}/g, data.playlist || 'Playlist')
      .replace(/\{title\}/g, data.title || 'Video Title')
      .replace(/\{date\}/g, data.date || localDateString())
      .replace(/\{time\}/g, data.time || new Date().toTimeString().slice(0, 5).replace(':', '-'))
      .replace(/\{site\}/g, data.site || 'Website');
  }

  normalizeCloudServiceKey(service) {
    switch (service) {
      case 'google-drive':
      case 'gdrive':
        return 'google-drive';
      case 'one-drive':
      case 'onedrive':
      case 'ms-onedrive':
        return 'one-drive';
      default:
        return service || 'none';
    }
  }

  getCloudProviderName(service) {
    const key = this.normalizeCloudServiceKey(service);
    switch (key) {
      case 'google-drive':
        return 'Google Drive';
      case 'one-drive':
        return 'Microsoft OneDrive';
      case 'simple-cloud':
        return 'Simple Cloud';
      default:
        return 'Cloud Storage';
    }
  }

  getCloudProviderDescription(service) {
    const key = this.normalizeCloudServiceKey(service);
    switch (key) {
      case 'simple-cloud':
        return 'No sign-in required! Screenshots get instant shareable links that expire after 1 week.';
      case 'google-drive':
        return 'Sign in once to save screenshots permanently to your Google Drive.';
      case 'one-drive':
        return 'Sign in once to save screenshots permanently to your Microsoft OneDrive.';
      default:
        return 'Cloud storage provider';
    }
  }

  getCloudRootLabel(service) {
    const key = this.normalizeCloudServiceKey(service);
    switch (key) {
      case 'google-drive':
        return 'My Drive';
      case 'one-drive':
        return 'OneDrive';
      default:
        return 'Root';
    }
  }

  getCloudFolderSelections() {
    if (!this.settings.cloudFolderSelections || typeof this.settings.cloudFolderSelections !== 'object') {
      this.settings.cloudFolderSelections = {};
    }
    return this.settings.cloudFolderSelections;
  }

  ensureDefaultCloudService() {
    const current = this.normalizeCloudServiceKey(this.settings.cloudService);

    if (!this.settings.uploadToCloud) {
      return current;
    }

    // Default to simple-cloud for best user experience (no sign-in needed)
    if (!current || current === 'none') {
      const defaultService = 'simple-cloud';
      this.settings.cloudService = defaultService;

      const select = document.getElementById('cloudService');
      if (select) {
        select.value = defaultService;
      }

      chrome.storage.sync.set({ cloudService: defaultService }, () => {
        if (chrome.runtime.lastError) {
          console.error('Failed to persist default cloud service:', chrome.runtime.lastError);
        }
      });

      return defaultService;
    }

    return current;
  }

  async persistCloudFolderSelection(serviceKey, selection) {
    const selections = { ...this.getCloudFolderSelections() };

    if (selection) {
      selections[serviceKey] = selection;
    } else {
      delete selections[serviceKey];
    }

    this.settings.cloudFolderSelections = selections;
    await chrome.storage.sync.set({ cloudFolderSelections: selections });
    return selection || null;
  }

  async ensureDefaultFolderSelection(serviceKey, { interactive = false } = {}) {
    const key = this.normalizeCloudServiceKey(serviceKey);
    if (!key || key === 'none') {
      return null;
    }

    await this.ensureCloudScriptsLoaded();

    if (!window.cloudStorageManager?.ensureDefaultFolder) {
      return null;
    }

    try {
      const selection = await window.cloudStorageManager.ensureDefaultFolder(key, { interactive });
      if (selection?.id) {
        await this.persistCloudFolderSelection(key, selection);
      }
      return selection || null;
    } catch (error) {
      console.warn('Failed to ensure default folder selection:', error);
      return null;
    }
  }

  async tryAutoConnectToCloud(serviceKey = null) {
    if (!this.settings.uploadToCloud || this.isConnecting) {
      return;
    }

    const key = this.normalizeCloudServiceKey(serviceKey || this.settings.cloudService);
    if (!key || key === 'none') {
      return;
    }

    await this.ensureCloudScriptsLoaded();

    if (!this.validateCloudConfiguration(key)) {
      return;
    }

    if (window.cloudStorageManager?.isAuthenticated(key)) {
      await this.ensureDefaultFolderSelection(key, { interactive: false });
      this.updateCloudStatus();
      return;
    }

    this.connectToCloud();
  }


  updateCloudServiceVisibility() {
    const cloudServiceContainer = document.getElementById('cloudServiceContainer');
    const cloudStatusContainer = document.getElementById('cloudStatusContainer');
    const isEnabled = this.settings.uploadToCloud;
    
    if (cloudServiceContainer) {
      cloudServiceContainer.style.display = isEnabled ? 'flex' : 'none';
    }
    if (cloudStatusContainer) {
      cloudStatusContainer.style.display = isEnabled ? 'flex' : 'none';
    }
    
    if (isEnabled) {
      const defaultService = this.ensureDefaultCloudService();
      const select = document.getElementById('cloudService');
      if (select && this.normalizeCloudServiceKey(select.value) !== defaultService) {
        select.value = defaultService;
      }
    }

    this.updateCloudStatus();
  }

  async updateCloudStatus() {
    const serviceKey = this.normalizeCloudServiceKey(this.settings.cloudService);
    const statusContainer = document.getElementById('cloudStatus');
    if (!statusContainer) return;

    const statusIcon = statusContainer.querySelector('.status-icon');
    const statusText = statusContainer.querySelector('.status-text');
    const statusDesc = document.getElementById('cloudStatusDesc');
    const infoBox = document.getElementById('cloudInfoBox');
    const connectBtn = document.getElementById('connectCloudBtn');
    const chooseBtn = document.getElementById('chooseCloudFolderBtn');
    const disconnectBtn = document.getElementById('disconnectCloudBtn');

    // Hide all action buttons initially
    if (connectBtn) connectBtn.style.display = 'none';
    if (chooseBtn) chooseBtn.style.display = 'none';
    if (disconnectBtn) disconnectBtn.style.display = 'none';
    if (infoBox) infoBox.style.display = 'none';

    if (!this.settings.uploadToCloud || serviceKey === 'none') {
      if (statusIcon) statusIcon.textContent = '';
      if (statusText) statusText.textContent = 'Cloud backup disabled';
      if (statusDesc) statusDesc.textContent = 'Enable cloud backup to get started';
      statusContainer.className = 'cloud-status';
      this.updateCloudFolderSummary();
      return;
    }

    await this.ensureCloudScriptsLoaded();
    const providerName = this.getCloudProviderName(serviceKey);

    // Simple Cloud doesn't require authentication
    if (serviceKey === 'simple-cloud') {
      if (statusIcon) statusIcon.textContent = '';
      if (statusText) statusText.textContent = 'Simple Cloud is ready!';
      if (statusDesc) statusDesc.textContent = 'No setup needed - you\'re all set!';
      if (infoBox) {
        infoBox.style.display = 'block';
        infoBox.style.background = '#d4edda';
        infoBox.style.borderColor = '#28a745';
        infoBox.querySelector('p').style.color = '#155724';
        infoBox.querySelector('p').textContent = 'Perfect! Your screenshots will automatically get shareable links. Links expire after 1 week. Just take a screenshot and the link will be ready!';
      }
      statusContainer.className = 'cloud-status connected';
      this.updateCloudFolderSummary();
      return;
    }

    // Check configuration for Google Drive / OneDrive
    if (!this.validateCloudConfiguration(serviceKey)) {
      if (statusIcon) statusIcon.textContent = '';
      if (statusText) statusText.textContent = `${providerName} not configured`;
      if (statusDesc) statusDesc.textContent = 'OAuth client ID required';
      if (infoBox) {
        infoBox.style.display = 'block';
        infoBox.style.background = '#fff3cd';
        infoBox.style.borderColor = '#ffc107';
        infoBox.querySelector('p').style.color = '#856404';
        infoBox.querySelector('p').textContent = `${providerName} requires OAuth client ID setup. This is a technical process. Click the button below for detailed setup instructions, or use Simple Cloud for instant uploads with no configuration.`;
      }
      statusContainer.className = 'cloud-status warning';
      if (connectBtn) {
        connectBtn.style.display = 'inline-flex';
        connectBtn.textContent = `Setup ${providerName}`;
        connectBtn.disabled = false;
      }
      if (chooseBtn) chooseBtn.style.display = 'none';
      if (disconnectBtn) disconnectBtn.style.display = 'none';
      this.updateCloudFolderSummary();
      return;
    }

    const isConnected = window.cloudStorageManager?.isAuthenticated(serviceKey);

    if (isConnected) {
      await this.ensureDefaultFolderSelection(serviceKey, { interactive: false });

      if (statusIcon) statusIcon.textContent = '';
      if (statusText) statusText.textContent = `${providerName} connected`;
      if (statusDesc) statusDesc.textContent = 'Your screenshots will be saved securely';
      if (infoBox) {
        infoBox.style.display = 'block';
        infoBox.style.background = '#d4edda';
        infoBox.style.borderColor = '#28a745';
        infoBox.querySelector('p').style.color = '#155724';
        infoBox.querySelector('p').textContent = `Connected to ${providerName}. Your screenshots are backed up automatically!`;
      }
      statusContainer.className = 'cloud-status connected';
      if (connectBtn) {
        connectBtn.style.display = 'inline-flex';
        connectBtn.textContent = `Reconnect`;
        connectBtn.disabled = false;
      }
      if (chooseBtn) {
        chooseBtn.style.display = 'inline-flex';
        chooseBtn.disabled = false;
      }
      if (disconnectBtn) {
        disconnectBtn.style.display = 'inline-flex';
        disconnectBtn.disabled = false;
      }
      this.updateCloudFolderSummary();
    } else {
      if (statusIcon) statusIcon.textContent = '';
      if (statusText) statusText.textContent = `Connect to ${providerName}`;
      if (statusDesc) statusDesc.textContent = 'One-time sign-in required';
      if (infoBox) {
        infoBox.style.display = 'block';
        infoBox.querySelector('p').textContent = `We'll securely connect to your ${providerName} account. You only need to do this once.`;
      }
      statusContainer.className = 'cloud-status error';
      if (connectBtn) {
        connectBtn.style.display = 'inline-flex';
        connectBtn.textContent = `Sign in to ${providerName}`;
        connectBtn.disabled = false;
      }
      if (chooseBtn) {
        chooseBtn.style.display = 'inline-flex';
        chooseBtn.disabled = true;
      }
      this.updateCloudFolderSummary();
    }
  }

  updateCloudFolderSummary() {
    const summary = document.getElementById('cloudFolderSummary');
    const summaryValue = document.getElementById('cloudFolderSummaryValue');
    if (!summary || !summaryValue) return;

    const serviceKey = this.normalizeCloudServiceKey(this.settings.cloudService);
    if (!this.settings.uploadToCloud || serviceKey === 'none') {
      summary.style.display = 'none';
      return;
    }

    // Simple Cloud always ready
    if (serviceKey === 'simple-cloud') {
      summaryValue.textContent = 'Instant shareable links (auto-generated)';
      summary.style.display = 'block';
      return;
    }

    const isConnected = window.cloudStorageManager?.isAuthenticated?.(serviceKey);
    if (!isConnected) {
      summary.style.display = 'none';
      return;
    }

    const selections = this.getCloudFolderSelections();
    const selection = selections[serviceKey];
    const rootLabel = this.getCloudRootLabel(serviceKey);

    if (selection && (selection.path || selection.name)) {
      summaryValue.textContent = selection.path || selection.name;
    } else {
      summaryValue.textContent = `${rootLabel} (root folder)`;
    }

    summary.style.display = 'block';
  }

  async connectToCloud() {
    const serviceKey = this.normalizeCloudServiceKey(this.settings.cloudService);
    const providerName = this.getCloudProviderName(serviceKey);
    const statusContainer = document.getElementById('cloudStatus');
    const statusIcon = statusContainer?.querySelector('.status-icon');
    const statusText = statusContainer?.querySelector('.status-text');

    if (!this.settings.uploadToCloud || serviceKey === 'none') {
      this.showToast('Please enable cloud backup first!', 'warning');
      return;
    }

    // Simple Cloud doesn't need connection
    if (serviceKey === 'simple-cloud') {
      this.showToast('Simple Cloud is already ready! Just take a screenshot to get a shareable link.', 'success');
      return;
    }

    if (!statusContainer) {
      return;
    }

    if (this.isConnecting) {
      this.showToast('Connection in progress, please wait...', 'warning');
      return;
    }

    this.isConnecting = true;

    try {
      await this.ensureCloudScriptsLoaded();

      if (!this.validateCloudConfiguration(serviceKey)) {
        const docsUrl = serviceKey === 'google-drive'
          ? 'https://developers.google.com/drive/api/quickstart/js'
          : 'https://learn.microsoft.com/azure/active-directory/develop/quickstart-register-app';
        
        const confirmSetup = confirm(
          `${providerName} Setup Required\n\n` +
          `This requires creating OAuth credentials, which is a technical process:\n\n` +
          `1. Create a Google Cloud / Azure account\n` +
          `2. Register an application\n` +
          `3. Configure OAuth consent screen\n` +
          `4. Generate client ID credentials\n` +
          `5. Add the credentials to this extension\n\n` +
          `This process can take 10-15 minutes.\n\n` +
          `Alternative: Use "Simple Cloud" for instant uploads with no setup.\n\n` +
          `Do you want to continue with ${providerName} setup?`
        );
        
        if (confirmSetup) {
          this.showToast('Opening setup documentation...', 'info');
          chrome.tabs.create({ url: docsUrl });
        } else {
          this.showToast('Setup cancelled. Consider using Simple Cloud for easy uploads!', 'info');
        }
        
        return;
      }

      if (statusIcon) statusIcon.textContent = '';
      if (statusText) statusText.textContent = `Connecting to ${providerName}...`;
      statusContainer.className = 'cloud-status connecting';

      const token = await this.authenticateWithTimeout(serviceKey, 30000);
      if (token) {
        await this.ensureDefaultFolderSelection(serviceKey, { interactive: true });
        this.showToast(`${providerName} connected successfully!`, 'success');
      } else {
        throw new Error('Authentication failed - no token received');
      }
    } catch (error) {
      console.error(`${providerName} connection failed:`, error);
      let errorMessage = error?.message || 'Unknown error';
      let friendlyMessage = `Connection failed`;
      
      if (errorMessage.includes('timed out')) {
        friendlyMessage = 'Connection timed out. Please try again.';
      } else if (errorMessage.includes('cancelled')) {
        friendlyMessage = 'Sign-in was cancelled. No worries!';
      } else if (errorMessage.includes('not configured')) {
        friendlyMessage = `${providerName} needs to be configured first.`;
      } else {
        friendlyMessage = `Couldn't connect to ${providerName}. Try again or use Simple Cloud instead!`;
      }

      if (statusIcon) statusIcon.textContent = '';
      if (statusText) statusText.textContent = 'Connection failed';
      statusContainer.className = 'cloud-status error';
      this.showToast(friendlyMessage, 'error');
    } finally {
      this.isConnecting = false;
      this.updateCloudStatus();
    }
  }

  async chooseCloudFolder() {
    const serviceKey = this.normalizeCloudServiceKey(this.settings.cloudService);
    const providerName = this.getCloudProviderName(serviceKey);

    if (!this.settings.uploadToCloud || serviceKey === 'none') {
      this.showToast('Enable cloud backup first!', 'warning');
      return;
    }

    // Simple Cloud doesn't support custom folders
    if (serviceKey === 'simple-cloud') {
      this.showToast('Simple Cloud uses automatic links - no folder selection needed!', 'info');
      return;
    }

    await this.ensureCloudScriptsLoaded();

    if (!window.cloudStorageManager?.isAuthenticated(serviceKey)) {
      this.showToast(`Please sign in to ${providerName} first!`, 'warning');
      return;
    }

    try {
      const selection = await this.openFolderPicker(serviceKey);
      if (!selection) {
        return;
      }

      await window.cloudStorageManager.setSelectedFolder(serviceKey, selection);
      await this.persistCloudFolderSelection(serviceKey, selection);

      this.updateCloudFolderSummary();
      this.showToast(`Folder set! Screenshots will go to "${selection.name}" on ${providerName}`, 'success');
    } catch (error) {
      console.error('Failed to choose folder:', error);
      this.showToast(`Couldn't access folders: ${error.message}`, 'error');
    }
  }

  async disconnectCloud() {
    const serviceKey = this.normalizeCloudServiceKey(this.settings.cloudService);
    const providerName = this.getCloudProviderName(serviceKey);

    if (!this.settings.uploadToCloud || serviceKey === 'none') {
      return;
    }

    if (serviceKey === 'simple-cloud') {
      this.showToast('Simple Cloud is always ready - no need to disconnect!', 'info');
      return;
    }

    await this.ensureCloudScriptsLoaded();

    try {
      await window.cloudStorageManager.clearAuthentication(serviceKey);
      await window.cloudStorageManager.setSelectedFolder(serviceKey, null);
      await this.persistCloudFolderSelection(serviceKey, null);

      this.showToast(`Disconnected from ${providerName}`, 'success');
    } catch (error) {
      console.error('Failed to disconnect service:', error);
      this.showToast(`Disconnect failed: ${error.message}`, 'error');
    }

    this.updateCloudStatus();
  }

  validateFolderName(name, serviceKey) {
    if (!name || !name.trim()) {
      this.showToast('Folder name cannot be empty.', 'error');
      return false;
    }

    const trimmed = name.trim();
    if (/[<>:"/\\|?*]/.test(trimmed)) {
      this.showToast('Folder name cannot contain <>:"/\\|?* characters.', 'error');
      return false;
    }

    if (serviceKey === 'one-drive' && /[. ]$/.test(trimmed)) {
      this.showToast('OneDrive folders cannot end with a period or space.', 'error');
      return false;
    }

    return true;
  }

  async openFolderPicker(serviceKey) {
    const providerName = this.getCloudProviderName(serviceKey);
    const rootLabel = this.getCloudRootLabel(serviceKey);

    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'cloud-folder-picker-overlay';
      overlay.innerHTML = `
        <div class="cloud-folder-picker">
          <div class="picker-header">
            <h3>Select folder for ${providerName}</h3>
            <button type="button" class="picker-close" aria-label="Close">&times;</button>
          </div>
          <div class="picker-body">
            <div class="picker-path" id="pickerPath"></div>
            <div class="picker-list" id="pickerList"></div>
          </div>
          <div class="picker-footer">
            <div class="picker-action-group">
              <button type="button" class="btn btn-outline" id="pickerBackBtn">Back</button>
              <button type="button" class="btn btn-outline" id="pickerNewFolderBtn">New Folder</button>
            </div>
            <div class="picker-action-group right">
              <button type="button" class="btn btn-secondary" id="pickerSelectBtn">Use this folder</button>
              <button type="button" class="btn btn-outline" id="pickerCancelBtn">Cancel</button>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(overlay);

      const pathEl = overlay.querySelector('#pickerPath');
      const listEl = overlay.querySelector('#pickerList');
      const backBtn = overlay.querySelector('#pickerBackBtn');
      const newFolderBtn = overlay.querySelector('#pickerNewFolderBtn');
      const selectBtn = overlay.querySelector('#pickerSelectBtn');
      const cancelBtn = overlay.querySelector('#pickerCancelBtn');
      const closeBtn = overlay.querySelector('.picker-close');

      const stack = [{ id: 'root', name: rootLabel }];
      let active = true;
      let renderToken = 0;

      const cleanup = () => {
        if (!active) return;
        active = false;
        overlay.remove();
      };

      const render = async () => {
        const token = ++renderToken;
        const current = stack[stack.length - 1];
        pathEl.textContent = stack.map(item => item.name).join(' / ');
        backBtn.disabled = stack.length <= 1;
  listEl.innerHTML = '<div class="picker-loading">Loading folders...</div>';

        try {
          const { folders } = await window.cloudStorageManager.listFolders(serviceKey, current.id);
          if (token !== renderToken || !active) {
            return;
          }

          if (!folders || folders.length === 0) {
            listEl.innerHTML = '<div class="picker-empty">No subfolders here yet.</div>';
            return;
          }

          listEl.innerHTML = '';
          folders.forEach(folder => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'picker-item';
            item.innerHTML = '<span class="picker-item-icon" aria-hidden="true">></span><span class="picker-item-name">' + escapeHtml(folder.name) + '</span>';
            item.addEventListener('click', () => {
              stack.push({ id: folder.id, name: folder.name || 'Unnamed Folder' });
              render();
            });
            listEl.appendChild(item);
          });
        } catch (error) {
          console.error('Failed to list folders:', error);
          listEl.innerHTML = '<div class="picker-empty error">' + escapeHtml(error.message) + '</div>';
        }
      };

      const finish = (result) => {
        cleanup();
        resolve(result || null);
      };

      backBtn.addEventListener('click', () => {
        if (stack.length > 1) {
          stack.pop();
          render();
        }
      });

      newFolderBtn.addEventListener('click', async () => {
        const current = stack[stack.length - 1];
        const input = prompt(`Create a new folder inside ${current.name}`, 'New Folder');
        if (input === null) {
          return;
        }

        const trimmed = input.trim();
        if (!this.validateFolderName(trimmed, serviceKey)) {
          return;
        }

        try {
          newFolderBtn.disabled = true;
          const created = await window.cloudStorageManager.createFolder(serviceKey, current.id, trimmed);
          this.showToast(`Created folder "${trimmed}"`, 'success');
          if (created?.id) {
            stack.push({ id: created.id, name: created.name || trimmed });
          }
          await render();
        } catch (error) {
          console.error('Failed to create folder:', error);
          this.showToast(`Failed to create folder: ${error.message}`, 'error');
        } finally {
          newFolderBtn.disabled = false;
        }
      });

      selectBtn.addEventListener('click', () => {
        const current = stack[stack.length - 1];
        const path = stack.map(item => item.name).join(' / ');
        finish({
          id: current.id,
          name: current.name,
          path
        });
      });

      cancelBtn.addEventListener('click', () => finish(null));
      closeBtn.addEventListener('click', () => finish(null));
      overlay.addEventListener('click', (event) => {
        if (event.target === overlay) {
          finish(null);
        }
      });

      render();
    });
  }
  
  async ensureCloudScriptsLoaded() {

    if (!window.CLOUD_CONFIG) {
      await this.loadScript('../utils/cloudConfig.js');
    }
    

    if (!window.cloudStorageManager) {
      await this.loadScript('../utils/cloudStorage.js');
    }
  }
  
  loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(script);
    });
  }
  
  validateCloudConfiguration(service) {
    if (!window.CLOUD_CONFIG) {
      console.error('Cloud config not loaded');
      return false;
    }

    const key = this.normalizeCloudServiceKey(service);
    switch (key) {
      case 'google-drive':
        return typeof window.CLOUD_CONFIG.isConfigured === 'function'
          ? window.CLOUD_CONFIG.isConfigured('google')
          : window.CLOUD_CONFIG.GOOGLE_DRIVE_CLIENT_ID !== 'YOUR_GOOGLE_DRIVE_CLIENT_ID_HERE';
      case 'one-drive':
        return typeof window.CLOUD_CONFIG.isConfigured === 'function'
          ? window.CLOUD_CONFIG.isConfigured('onedrive')
          : window.CLOUD_CONFIG.ONEDRIVE_CLIENT_ID !== 'YOUR_ONEDRIVE_CLIENT_ID_HERE';
      default:
        return false;
    }
  }
  
  async authenticateWithTimeout(service, timeoutMs = 30000) {
    return new Promise(async (resolve, reject) => {

      const timeoutId = setTimeout(() => {
        console.error(`Authentication timeout for ${service}`);
        reject(new Error(`Authentication timed out after ${timeoutMs/1000} seconds`));
      }, timeoutMs);
      
      try {
        let token;
        const key = this.normalizeCloudServiceKey(service);
        if (key === 'google-drive') {
          token = await window.cloudStorageManager.authenticateGoogleDrive();
        } else if (key === 'one-drive') {
          token = await window.cloudStorageManager.authenticateOneDrive();
        } else {
          throw new Error(`Unsupported service: ${service}`);
        }
        
        clearTimeout(timeoutId);
        resolve(token);
      } catch (error) {
        clearTimeout(timeoutId);
        reject(error);
      }
    });
  }


  setupSitesTab() {

    

    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('remove-site-btn')) {
        const site = e.target.dataset.site;
        this.removeSite(site);
      }
    });
  }

  populateSitesList() {
    const sitesList = document.getElementById('sitesList');
    if (!sitesList) return;

    const enabledSites = this.settings.enabledSites || ['youtube.com', 'vimeo.com', 'twitch.tv'];
    const defaultSites = ['youtube.com', 'vimeo.com', 'twitch.tv'];

    sitesList.innerHTML = '';

    enabledSites.forEach(site => {
      const siteItem = document.createElement('div');
      siteItem.className = 'site-item';
      
      const isDefault = defaultSites.includes(site);
      if (isDefault) {
        siteItem.classList.add('default');
      }

      siteItem.innerHTML = `
        <span class="site-name">${escapeHtml(site)}</span>
        <div class="site-controls">
          <span class="site-status">${isDefault ? 'Built-in support' : 'Custom site'}</span>
          ${!isDefault ? `<button class="btn btn-danger btn-sm remove-site-btn" data-site="${escapeHtml(site)}" title="Remove site">Remove</button>` : ''}
        </div>
      `;

      sitesList.appendChild(siteItem);
    });
  }

  addSite() {
    const newSiteInput = document.getElementById('newSiteInput');
    if (!newSiteInput) return;

    const newSite = newSiteInput.value.trim().toLowerCase();
    
    if (!newSite) {
      this.showToast('Please enter a valid domain', 'error');
      return;
    }


    const domainRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
    if (!domainRegex.test(newSite)) {
      this.showToast('Please enter a valid domain format (e.g., example.com)', 'error');
      return;
    }

    const currentSites = this.settings.enabledSites || [];
    
    if (currentSites.includes(newSite)) {
      this.showToast('Site already exists in the list', 'warning');
      return;
    }


    const updatedSites = [...currentSites, newSite];
    this.updateSetting('enabledSites', updatedSites);
    

    newSiteInput.value = '';
    this.populateSitesList();
    
    this.showToast(`Added ${newSite} to enabled sites`, 'success');
  }

  removeSite(site) {
    const currentSites = this.settings.enabledSites || [];
    const defaultSites = ['youtube.com', 'vimeo.com', 'twitch.tv'];
    

    if (defaultSites.includes(site)) {
      this.showToast('Cannot remove built-in sites', 'error');
      return;
    }

    const updatedSites = currentSites.filter(s => s !== site);
    this.updateSetting('enabledSites', updatedSites);
    
    this.populateSitesList();
    this.showToast(`Removed ${site} from enabled sites`, 'success');
  }


  exportSettings() {
    try {

      const settingsToExport = { ...this.settings };
      

      const exportData = {
        version: '1.0',
        timestamp: new Date().toISOString(),
        settings: settingsToExport
      };
      

      const dataStr = JSON.stringify(exportData, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      
      const link = document.createElement('a');
      link.href = URL.createObjectURL(dataBlob);
      link.download = `youtube-screenshot-helper-settings-${localDateString()}.json`;
      link.click();
      

      URL.revokeObjectURL(link.href);
      
      this.showToast('Settings exported successfully', 'success');
    } catch (error) {
      console.error('Failed to export settings:', error);
      this.showToast('Failed to export settings', 'error');
    }
  }

  importSettings() {
    const fileInput = document.getElementById('importFile');
    if (!fileInput) {
      this.showToast('Import file input not found', 'error');
      return;
    }
    
    fileInput.onchange = (event) => {
      const file = event.target.files[0];
      if (!file) return;
      
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const importData = JSON.parse(e.target.result);
          

          if (!importData.settings) {
            this.showToast('Invalid settings file format', 'error');
            return;
          }
          

          const importedSettings = { ...this.defaults, ...importData.settings };
          

          Object.keys(importedSettings).forEach(key => {
            this.settings[key] = importedSettings[key];
          });
          

          chrome.storage.sync.set(this.settings).then(() => {

            this.updateUI();
            this.updateTitlePreview();
            this.showToast('Settings imported successfully', 'success');
          }).catch(error => {
            console.error('Failed to save imported settings:', error);
            this.showToast('Failed to save imported settings', 'error');
          });
          
        } catch (error) {
          console.error('Failed to parse settings file:', error);
          this.showToast('Invalid settings file', 'error');
        }
      };
      
      reader.readAsText(file);
      

      fileInput.value = '';
    };
    

    fileInput.click();
  }

  async resetTitleTemplate() {
    const keys = [
      'includeYoutube', 'includeVideoTitle', 'includeChannelName', 'includePlaylistName',
      'includeChapter', 'includeTimestamp', 'includeDate', 'includeTime',
      'titleSeparator', 'filenameTemplate'
    ];
    for (const key of keys) {
      await this.updateSetting(key, this.defaults[key]);
    }
    this.updateUI();
    this.updateTitlePreview();
    this.showToast('File name template reset', 'success');
  }

  async copyTitlePreview() {
    const text = document.getElementById('titlePreview')?.textContent ?? '';
    try {
      await navigator.clipboard.writeText(text);
      this.showToast('Preview copied', 'success');
    } catch (error) {
      this.showToast('Could not copy the preview', 'error');
    }
  }

  resetToDefaults() {
    if (confirm('Are you sure you want to reset all settings to their default values? This action cannot be undone.')) {
      try {

        this.settings = { ...this.defaults };
        

        chrome.storage.sync.clear().then(() => {
          return chrome.storage.sync.set(this.settings);
        }).then(() => {

          this.updateUI();
          this.updateTitlePreview();
          this.showToast('Settings reset to defaults successfully', 'success');
        }).catch(error => {
          console.error('Failed to reset settings:', error);
          this.showToast('Failed to reset settings', 'error');
        });
        
      } catch (error) {
        console.error('Failed to reset settings:', error);
        this.showToast('Failed to reset settings', 'error');
      }
    }
  }


}


if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    window.optionsManager = new OptionsManager();
    window.optionsManager.init();
  });
} else {
  window.optionsManager = new OptionsManager();
  window.optionsManager.init();
}

// Read the version from the manifest so the label can't go stale.
const versionLabel = document.getElementById('extVersion');
if (versionLabel) versionLabel.textContent = 'v' + chrome.runtime.getManifest().version;
