// Firefox exposes promise-based extension APIs through browser.
const extensionApi = globalThis.browser?.runtime?.getBrowserInfo ? browser : globalThis.chrome;

// Local date/time for file and folder names. toISOString() is UTC, so near
// midnight it gave a different day than the {time} and {hour} fields.
function localDateString(d) {
  d = d || new Date();
  const pad = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function localDateTimeString(d) {
  d = d || new Date();
  const pad = n => String(n).padStart(2, '0');
  return localDateString(d) + '_' + pad(d.getHours()) + '-' + pad(d.getMinutes()) + '-' + pad(d.getSeconds());
}



// One file or folder name for the downloads API. It refuses names Windows
// can't create, so a title like "Part 1..." or a channel called "CON" used to
// make the download fail and fall back to saving outside the folder.
function safePathPart(value, fallback, maxLength) {
  let part = String(value || '')
    .replace(/\s+/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .trim();
  if (maxLength) part = part.substring(0, maxLength);
  part = part.replace(/^[.\s]+|[.\s]+$/g, '');
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(part)) part = '_' + part;
  return part || fallback || '';
}

function screenshotFolder(settings, metadata) {
  const channel = metadata.channelName || 'Unknown Channel';
  const title = metadata.title || 'Unknown Video';
  const playlist = metadata.playlistName || 'No Playlist';
  const date = localDateString();
  const folders = {
    channel: [channel],
    playlist: [metadata.playlistName || metadata.channelName || 'No Playlist'],
    video: [title],
    date: [date],
    'channel-date': [channel, date],
    'channel-video': [channel, title],
    'date-channel': [date, channel],
    'channel-playlist': [channel, playlist]
  };

  let parts = folders[settings.organizeFolders] || [];
  if (settings.organizeFolders === 'custom') {
    // Only separators in the pattern should create folders.
    parts = (settings.customFolderPattern || '').split(/[\\/]/)
      .map(part => expandTemplate(part, metadata));
  }
  return parts.map(part => safePathPart(part, '', 50)).filter(Boolean).join('/');
}

function screenshotFilename(settings, metadata, template) {
  const pattern = template?.trim() || settings.filenameTemplate?.trim();
  if (pattern) return applyTemplate(pattern, metadata);

  const components = [];
  const separator = settings.titleSeparator ?? ' - ';

  if (settings.includeYoutube) {
    components.push('YouTube');
  }

  if (settings.includeChannelName && metadata.channelName) {
    const cleanChannel = metadata.channelName.replace(/[<>:"/\\|?*]/g, '').substring(0, 40);
    components.push(cleanChannel);
  }

  if (settings.includePlaylistName && metadata.playlistName) {
    const cleanPlaylist = metadata.playlistName.replace(/[<>:"/\\|?*]/g, '').substring(0, 40);
    components.push(cleanPlaylist);
  }

  if (settings.includeVideoTitle && metadata.title) {

    const cleanTitle = metadata.title.replace(/[<>:"/\\|?*]/g, '').substring(0, 50);
    components.push(cleanTitle);
  }

  if (settings.includeChapter && metadata.chapter) {
    const cleanChapter = metadata.chapter.replace(/[<>:"/\\|?*]/g, '').substring(0, 30);
    components.push(cleanChapter);
  }

  if (settings.includeTimestamp && metadata.currentTime) {
    components.push(metadata.currentTime);
  }

  if (settings.includeDate) {
    const date = localDateString();
    components.push(date);
  }

  if (settings.includeTime) {
    const time = new Date().toTimeString().split(' ')[0].substring(0, 5).replace(':', '-');
    components.push(time);
  }

  const filename = components.join(separator).replace(/[<>:"/\\|?*]/g, '');
  return safePathPart(filename, 'youtube-screenshot') + '.png';
}

function expandTemplate(template, metadata) {
  const now = new Date();

  const replacements = {
    '{site}': (metadata.site || window.location.hostname).replace(/[<>:"/\\|?*]/g, '_'),
    '{title}': metadata.title || 'video',
    '{chapter}': metadata.chapter || '',
    '{timestamp}': metadata.currentTime || '',
    '{date}': localDateString(now),
    '{time}': now.toTimeString().split(' ')[0].substring(0, 5).replace(':', '-'),
    '{datetime}': localDateTimeString(now),
    '{year}': now.getFullYear().toString(),
    '{month}': (now.getMonth() + 1).toString().padStart(2, '0'),
    '{day}': now.getDate().toString().padStart(2, '0'),
    '{hour}': now.getHours().toString().padStart(2, '0'),
    '{minute}': now.getMinutes().toString().padStart(2, '0'),
    '{second}': now.getSeconds().toString().padStart(2, '0'),

    '{channel}': metadata.channelName || '',
    '{playlist}': metadata.playlistName || ''
  };

  return template.replace(/\{\w+\}/g, key => replacements[key] ?? key);
}

function applyTemplate(template, metadata) {
  const filename = expandTemplate(template, metadata)
    .replace(/[-_\s]+/g, '-')
    .replace(/^[-_\s]+|[-_\s]+$/g, '')
    .replace(/\.png$/, '');

  return safePathPart(filename, 'screenshot') + '.png';
}


class StorageManager {
  constructor() {
    this.defaultSettings = {
      enabledSites: ['youtube.com', 'youtube-nocookie.com', 'vimeo.com', 'twitch.tv'],
      fullscreenShortcut: 'shift+enter',
      fullscreenOnly: false,
      autoHideControls: true,
      uploadToCloud: false,
      annotationMode: false,
      cloudService: 'none',
      cloudFolderSelections: {},
      screenshotQuality: 0.9,
      imageFormat: 'png',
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
      showFullscreenPopup: false,
      fullscreenPopupDuration: 3,
      useCustomPath: false,
      customDownloadPath: '',
      silentDownloads: false,
      copyToClipboard: false,
      organizeFolders: 'none',
      customFolderPattern: '{channel}/{date}',
      disablePreviewByDefault: false
    };
  }

  async getSettings() {
    try {
      if (!this.isExtensionContextValid()) {
        console.warn('Extension context invalidated, using default settings');
        return this.defaultSettings;
      }
      const settings = await extensionApi.storage.sync.get(this.defaultSettings);
      const mergedSettings = { ...this.defaultSettings, ...settings };
      return mergedSettings;
    } catch (error) {
      console.error('Error getting settings:', error);
      if (error.message && (
          error.message.includes('Extension context invalidated') ||
          error.message.includes('receiving end does not exist') ||
          error.message.includes('Could not establish connection')
        )) {
        console.warn('Extension context invalidated, using default settings');
        return this.defaultSettings;
      }
      return this.defaultSettings;
    }
  }

  isExtensionContextValid() {
    try {
      if (!chrome || !chrome.runtime) return false;
      if (chrome.runtime.id === undefined) return false;
      if (!chrome.storage || !chrome.storage.sync) return false;
      return true;
    } catch (error) {
      console.error('Extension context validation failed:', error);
      return false;
    }
  }

  async setSetting(key, value) {
    try {
      if (!this.isExtensionContextValid()) {
        console.warn('Extension context invalidated, cannot save setting');
        return false;
      }
      await extensionApi.storage.sync.set({ [key]: value });
      return true;
    } catch (error) {
      console.error('Error setting:', key, error);
      if (error.message && error.message.includes('Extension context invalidated')) {
        console.warn('Extension context invalidated, cannot save setting');
        return false;
      }
      return false;
    }
  }

  async setSettings(settings) {
    try {
      if (!this.isExtensionContextValid()) {
        console.warn('Extension context invalidated, cannot save settings');
        return false;
      }
      await extensionApi.storage.sync.set(settings);
      return true;
    } catch (error) {
      console.error('Error setting multiple settings:', error);
      if (error.message && error.message.includes('Extension context invalidated')) {
        console.warn('Extension context invalidated, cannot save settings');
        return false;
      }
      return false;
    }
  }


  siteEnabled(settings) {
    const hostname = window.location.hostname;
    const matches = site => hostname === site || hostname.endsWith('.' + site);
    return settings.enabledSites.some(matches) ||
      (matches('youtube-nocookie.com') && settings.enabledSites.includes('youtube.com'));
  }

  async isCurrentSiteEnabled() {
    return this.siteEnabled(await this.getSettings());
  }

  generateFilename(template, metadata) {
    const now = new Date();
    
    const replacements = {
      '{site}': metadata.site || window.location.hostname,
      '{title}': metadata.title || 'video',
      '{chapter}': metadata.chapter || '',
      '{timestamp}': metadata.currentTime || '',
      '{date}': localDateString(now),
      '{time}': now.toTimeString().split(' ')[0].substring(0, 5).replace(':', '-'),
      '{datetime}': localDateTimeString(now),
      '{year}': now.getFullYear().toString(),
      '{month}': (now.getMonth() + 1).toString().padStart(2, '0'),
      '{day}': now.getDate().toString().padStart(2, '0'),
      '{hour}': now.getHours().toString().padStart(2, '0'),
      '{minute}': now.getMinutes().toString().padStart(2, '0'),
      '{second}': now.getSeconds().toString().padStart(2, '0')
    };

    let filename = template || '{site}-{title}-{timestamp}';
    Object.entries(replacements).forEach(([placeholder, value]) => {
      filename = filename.replace(new RegExp(placeholder.replace(/[{}]/g, '\\$&'), 'g'), value || '');
    });

    filename = filename
      .replace(/[<>:"/\\|?*]/g, '-')
      .replace(/[-_\s]+/g, '-')
      .replace(/^[-_]+|[-_]+$/g, '');

    return safePathPart(filename, 'screenshot') + '.png';
  }
}


if (typeof window !== 'undefined') {
  window.storageManager = new StorageManager();
}
