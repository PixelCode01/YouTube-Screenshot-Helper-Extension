// Lets the extension's content scripts (chrome/utils/*.js and
// chrome/content/content.js, copied unchanged) run on this page: settings
// live in localStorage, and "downloads" save through the browser's normal
// download instead of the downloads API, so folders aren't created.
(function () {
  const PREFIX = 'ysh-demo:';
  const listeners = [];
  const messageListeners = [];

  function area(name) {
    const key = k => PREFIX + name + ':' + k;
    const read = k => {
      const raw = localStorage.getItem(key(k));
      return raw === null ? undefined : JSON.parse(raw);
    };
    return {
      async get(query) {
        const out = {};
        if (typeof query === 'string') query = [query];
        if (Array.isArray(query)) {
          for (const k of query) { const v = read(k); if (v !== undefined) out[k] = v; }
        } else {
          for (const [k, def] of Object.entries(query || {})) { const v = read(k); out[k] = v === undefined ? def : v; }
        }
        return out;
      },
      async set(items) {
        const changes = {};
        for (const [k, v] of Object.entries(items)) {
          changes[k] = { oldValue: read(k), newValue: v };
          localStorage.setItem(key(k), JSON.stringify(v));
        }
        listeners.forEach(fn => fn(changes, name));
      },
      async remove(k) {
        localStorage.removeItem(key(k));
      },
    };
  }

  function save(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
  }

  window.chrome = {
    storage: { sync: area('sync'), local: area('local'), onChanged: { addListener: fn => listeners.push(fn) } },
    runtime: {
      id: 'demo',
      onMessage: { addListener: fn => messageListeners.push(fn) },
      async sendMessage(message) {
        if (message && message.action === 'downloadScreenshot') {
          save(message.dataUrl, message.filename);
          return { success: true };
        }
        return { success: false, error: 'Not available in the demo' };
      },
    },
  };

  // The extension only runs on the sites in its list; add this one.
  if (localStorage.getItem(PREFIX + 'sync:enabledSites') === null) {
    localStorage.setItem(PREFIX + 'sync:enabledSites', JSON.stringify(
      ['youtube.com', 'youtube-nocookie.com', 'vimeo.com', 'twitch.tv', location.hostname]));
  }

  // The extension's Ctrl+Shift+S is a browser command that background.js
  // forwards to the page; here the page listens for it directly.
  document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.shiftKey && e.code === 'KeyS') {
      e.preventDefault();
      window.screenshotManager && window.screenshotManager.captureScreenshot();
    }
  });
})();
