class ScreenshotManager {
  constructor() {
    this.settings = null;
    this.canvas = null;
    this.context = null;
    this.init();
  }

  async init() {
    this.settings = await window.storageManager.getSettings();
    this.createCanvas();
    this.cleanupExistingPopups();
  }

  createCanvas() {
    this.canvas = document.createElement('canvas');
    this.context = this.canvas.getContext('2d');
    this.canvas.style.display = 'none';
    document.body.appendChild(this.canvas);
  }

  cleanupExistingPopups() {

    const existingPopups = document.querySelectorAll('.fullscreen-screenshot-popup');
    existingPopups.forEach(popup => popup.remove());
    

    const popupStyles = document.querySelector('#fullscreen-popup-styles');
    if (popupStyles) {
      popupStyles.remove();
    }
  }

  async captureScreenshot(metadata = {}, forcePreview = false, skipAnnotation = false) {
    try {
      await this.updateSettings();
      if (!window.storageManager.siteEnabled(this.settings)) throw new Error('This site is disabled');
      if (this.settings.fullscreenOnly && !this.isInFullscreen()) {
        throw new Error('Enter fullscreen to take a screenshot');
      }
      let video = this.findVideoElement();
      
      if (!video) {
        const hostname = window.location.hostname.toLowerCase();
        const isEducationalPlatform = hostname.includes('iit') || 
                                    hostname.includes('nptel') || 
                                    hostname.includes('swayam') || 
                                    hostname.includes('mooc') || 
                                    hostname.includes('edu') ||
                                    hostname.includes('learn') ||
                                    hostname.includes('course') ||
                                    hostname.includes('lecture') ||
                                    hostname.includes('university') ||
                                    hostname.includes('academic');
        
        const isIITMadras = hostname.includes('seek.onlinedegree.iitm.ac.in') ||
                           hostname.includes('iitm.ac.in') ||
                           hostname.includes('seek.') && hostname.includes('iit');
        
        const waitTime = (isEducationalPlatform || isIITMadras) ? 10000 : 3000;
        video = await this.waitForVideoElement(waitTime);
      }
      
      if (!video) {
        throw new Error('No video found. Wait for the player to load and try again.');
      }

      const wasPlaying = !video.paused;
      let hidden = [];
      let dataUrl;
      let captureTime;
      try {
        if (wasPlaying) video.pause();
        if (this.settings.autoHideControls) hidden = this.hideVideoControls();
        await this.sleep(this.settings.captureDelay ?? 100);
        captureTime = this.formatVideoTime(video.currentTime);
        dataUrl = await this.captureVideoFrame(video);
      } finally {
        if (hidden.length) this.restoreVideoControls(hidden);
        if (wasPlaying) video.play().catch(error => console.warn('Could not resume playback', error));
      }

      if (!dataUrl || dataUrl === 'data:,') throw new Error('No image captured');
      await this.processScreenshot(dataUrl, { currentTime: captureTime, ...metadata }, forcePreview, skipAnnotation);
      return { success: true };
    } catch (error) {
      console.error('Screenshot capture failed:', error);
      this.showNotification('Failed to capture screenshot: ' + error.message, 'error');
      return { success: false, error: error.message };
    }
  }

  findVideoElement() {
    const root = document.fullscreenElement || document.webkitFullscreenElement || document;
    const allVideos = root.tagName === 'VIDEO' ? [root] : root.querySelectorAll('video');

    // Preview players often use the same classes as the main video.
    const candidates = [];
    for (const video of allVideos) {
      const rect = video.getBoundingClientRect();
      const style = getComputedStyle(video);
      if (!rect.width || !rect.height || style.visibility === 'hidden' || style.opacity === '0') continue;
      const width = Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0);
      const height = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
      candidates.push({
        video,
        ready: !!(video.videoWidth && video.videoHeight),
        visible: width > 0 && height > 0,
        playing: !video.paused && !video.ended,
        area: Math.max(0, width) * Math.max(0, height)
      });
    }
    candidates.sort((a, b) =>
      b.ready - a.ready || b.visible - a.visible || b.playing - a.playing || b.area - a.area
    );
    if (candidates.length) return candidates[0].video;

    const hostname = window.location.hostname.toLowerCase();
    const isEducationalPlatform = hostname.includes('iit') || hostname.includes('nptel') || 
                                hostname.includes('swayam') || hostname.includes('mooc') || 
                                hostname.includes('edu') || hostname.includes('learn') ||
                                hostname.includes('course') || hostname.includes('lecture');
    
    const isIITMadras = hostname.includes('seek.onlinedegree.iitm.ac.in') ||
                       hostname.includes('iitm.ac.in') ||
                       hostname.includes('seek.') && hostname.includes('iit');
    
    if (isEducationalPlatform || isIITMadras) {
      for (const video of allVideos) {
        if (video.readyState >= 1 ||
            video.networkState !== HTMLMediaElement.NETWORK_EMPTY ||
            video.currentTime > 0 ||
            video.duration > 0 ||
            (video.src || video.currentSrc) ||
            video.clientWidth > 30 ||
            video.offsetWidth > 30 ||
            video.getBoundingClientRect().width > 30) {
          return video;
        }
      }

      if (isIITMadras && allVideos.length > 0) {
        return allVideos[0];
      }
    }

    const iframes = root.tagName === 'IFRAME' ? [root] : root.querySelectorAll('iframe');
    for (const iframe of iframes) {
      try {
        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        if (iframeDoc) {
          const iframeVideos = iframeDoc.querySelectorAll('video');
          if (iframeVideos.length > 0) {
            return iframeVideos[0];
          }
        }
      } catch (e) {}
    }

    return null;
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  hideVideoControls() {
    const hiddenElements = [];
    

    const youtubeSelectors = [
      '.ytp-chrome-top',
      '.ytp-chrome-bottom',
      '.ytp-gradient-top',
      '.ytp-gradient-bottom',
      '.ytp-title',
      '.ytp-watermark',
      '.ytp-ce-element',
      '.ytp-cards-teaser',
      '.ytp-endscreen-element'
    ];


    const vimeoSelectors = [
      '.vp-controls',
      '.vp-title',
      '.vp-overlay'
    ];


    const twitchSelectors = [
      '.player-controls',
      '.player-overlay-background',
      '[data-a-target="player-overlay-click-handler"]'
    ];

    const allSelectors = [...youtubeSelectors, ...vimeoSelectors, ...twitchSelectors];

    allSelectors.forEach(selector => {
      const elements = document.querySelectorAll(selector);
      elements.forEach(element => {
        if (element && getComputedStyle(element).display !== 'none') {
          hiddenElements.push({
            element: element,
            originalDisplay: element.style.display,
            originalVisibility: element.style.visibility,
            originalOpacity: element.style.opacity
          });
          
          element.style.display = 'none';
        }
      });
    });

    return hiddenElements;
  }

  restoreVideoControls(hiddenElements) {
    hiddenElements.forEach(({ element, originalDisplay, originalVisibility, originalOpacity }) => {
      element.style.display = originalDisplay;
      element.style.visibility = originalVisibility;
      element.style.opacity = originalOpacity;
    });
  }

  async captureVideoFrame(video) {
    if (!video) {
      throw new Error('No video element found on this page. Try adding this site to custom sites in settings.');
    }


    if (!video.videoWidth || !video.videoHeight) {
      const hostname = window.location.hostname.toLowerCase();
      const isIITMadras = hostname.includes('seek.onlinedegree.iitm.ac.in') ||
                         hostname.includes('iitm.ac.in') ||
                         (hostname.includes('seek.') && hostname.includes('iit'));
      
      if (isIITMadras) {
        const clientWidth = video.clientWidth || video.offsetWidth || 640;
        const clientHeight = video.clientHeight || video.offsetHeight || 360;
        this.canvas.width = clientWidth;
        this.canvas.height = clientHeight;
        
        try {

          this.context.drawImage(video, 0, 0, clientWidth, clientHeight);
          

          const dataUrl = this.toImage(this.canvas);
          return dataUrl;
        } catch (error) {
        }
      }
      

      await this.sleep(1000);
      
      if (!video.videoWidth || !video.videoHeight) {

        if (isIITMadras) {
          this.canvas.width = 640;
          this.canvas.height = 360;
          
          try {
            this.context.drawImage(video, 0, 0, 640, 360);
            const dataUrl = this.toImage(this.canvas);
            return dataUrl;
          } catch (error) {
          }
        }
        
        throw new Error('Video found but not ready. Please wait for the video to load and try again.');
      }
    }


    this.canvas.width = video.videoWidth;
    this.canvas.height = video.videoHeight;


    this.context.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);


    return this.toImage(this.canvas);
  }

  // Slide capture: while the video plays, compare a small grey copy of the
  // frame with the one from the previous look. When a large part of the
  // picture changes at once (a new slide), the previous frame, the old slide
  // with everything it ended up showing, is saved. Gradual changes such as
  // bullet points appearing don't count, and nothing is saved while the
  // picture keeps moving (a talking head).
  get slideCaptureRunning() {
    return !!this.slideCapture;
  }

  toggleSlideCapture() {
    if (this.slideCapture) {
      this.stopSlideCapture();
      return false;
    }
    this.startSlideCapture();
    return true;
  }

  youtubeVideoId() {
    const { hostname, href } = window.location;
    if (!href || !/(^|\.)youtube(?:-nocookie)?\.com$/.test(hostname)) return null;
    const url = new URL(href);
    if (url.pathname === '/watch') return url.searchParams.get('v');
    return url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] || null;
  }

  startSlideCapture(intervalMs = 1500) {
    if (this.slideCapture) return;
    const video = this.findVideoElement();
    if (!video) throw new Error('No video found on this page');
    if (!window.storageManager.siteEnabled(this.settings)) throw new Error('This site is disabled');
    if (this.settings.fullscreenOnly && !this.isInFullscreen()) {
      throw new Error('Enter fullscreen to capture slides');
    }
    const sample = document.createElement('canvas');
    sample.width = 160;
    sample.height = 90;
    this.slideCapture = {
      video,
      videoId: this.youtubeVideoId(),
      sample,
      context: sample.getContext('2d', { willReadFrequently: true }),
      last: null,        // { signature, frame, steady } from the previous look
      savedSignature: null,
      count: 0,
      busy: false,
    };
    this.slideCapture.timer = setInterval(() => this.slideCaptureTick(), intervalMs);
    this.showNotification('Slide capture on: each slide is saved when the next one appears', 'success');
  }

  async stopSlideCapture(reason = '') {
    const state = this.slideCapture;
    if (!state) return;
    clearInterval(state.timer);
    this.slideCapture = null;
    // The slide on screen now has no next slide to trigger it.
    try {
      if (state.pending) await state.pending;
      else if (!reason && state.last?.steady) await this.saveSlide(state, state.last);
    } catch (error) {
      reason = error.message;
    }
    const saved = `${state.count} slide${state.count === 1 ? '' : 's'} saved`;
    this.showNotification(reason ? `Slide capture stopped: ${reason} (${saved})` : `Slide capture off, ${saved}`,
      reason ? 'error' : 'success');
  }

  slideSignature(video, state = this.slideCapture) {
    const { context, sample } = state;
    context.drawImage(video, 0, 0, sample.width, sample.height);
    const { data } = context.getImageData(0, 0, sample.width, sample.height);
    const grey = new Uint8Array(data.length / 4);
    for (let i = 0; i < grey.length; i++) {
      grey[i] = (data[i * 4] * 299 + data[i * 4 + 1] * 587 + data[i * 4 + 2] * 114) / 1000;
    }
    return grey;
  }

  // Share of pixels, in percent, whose brightness changed noticeably.
  slideDifference(a, b) {
    let changed = 0;
    for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 32) changed++;
    return changed / a.length * 100;
  }

  async slideCaptureTick() {
    const NEW_SLIDE = 3;  // percent of pixels; a new slide is ~6%, a bullet point ~1.5%
    const state = this.slideCapture;
    if (!state || state.busy) return;
    const video = state.video;
    // YouTube may reuse the same video element for the next watch page.
    if (video.ended || !video.isConnected || (state.videoId && this.youtubeVideoId() !== state.videoId)) {
      return this.stopSlideCapture();
    }
    if (this.settings.fullscreenOnly && !this.isInFullscreen()) return;
    if (video.paused || !video.videoWidth) return;
    state.busy = true;
    try {
      let signature;
      try {
        signature = this.slideSignature(video, state);
      } catch (error) {
        this.stopSlideCapture("this video can't be read (cross-origin)");
        return;
      }
      const last = state.last;
      const jump = last ? this.slideDifference(signature, last.signature) : 0;
      if (last && jump > NEW_SLIDE && last.steady) {
        state.pending = this.saveSlide(state, last);
        await state.pending;
        if (this.slideCapture !== state) return;
      }

      const frame = last?.frame || document.createElement('canvas');
      frame.width = video.videoWidth;
      frame.height = video.videoHeight;
      frame.getContext('2d').drawImage(video, 0, 0, frame.width, frame.height);
      const metadata = this.extractVideoMetadata();
      metadata.currentTime = this.formatVideoTime(video.currentTime);
      state.last = { signature, frame, metadata, steady: !!last && jump <= NEW_SLIDE };
    } catch (error) {
      console.error('Slide capture failed:', error);
    } finally {
      state.pending = null;
      state.busy = false;
    }
  }

  async saveSlide(state, slide) {
    const NEW_SLIDE = 3;
    if (state.savedSignature && this.slideDifference(slide.signature, state.savedSignature) <= NEW_SLIDE) return;
    await this.updateSettings();
    await this.processScreenshot(this.toImage(slide.frame), slide.metadata, false, true);
    state.savedSignature = slide.signature;
    state.count += 1;
  }

  async processScreenshot(dataUrl, metadata = {}, forcePreview = false, skipAnnotation = false) {

    await this.updateSettings();
    const combinedMetadata = {
      ...this.extractVideoMetadata(),
      ...metadata
    };
    
    const filename = this.withExtension(
      this.generateCustomFilename(combinedMetadata, this.settings.filenameTemplate), dataUrl);
    const folderPath = this.generateFolderPath(combinedMetadata);
    const shouldShowPreview = !skipAnnotation && this.shouldShowPreview(forcePreview);
    if (shouldShowPreview) {
      await this.showAnnotationInterface(dataUrl, filename, folderPath);
    } else {
      await this.saveScreenshot(dataUrl, filename, folderPath);
    }
  }

  // PNG, JPEG or WebP from the settings. The quality setting only applies to
  // JPEG and WebP; it used to be passed with PNG, which ignores it.
  toImage(canvas) {
    const type = { jpeg: 'image/jpeg', webp: 'image/webp' }[this.settings?.imageFormat] || 'image/png';
    return canvas.toDataURL(type, Number(this.settings?.screenshotQuality) || 0.9);
  }

  // The extension for what the browser really produced: one that can't
  // encode WebP returns PNG instead.
  withExtension(filename, dataUrl) {
    const type = (/^data:([^;,]+)/.exec(dataUrl) || [])[1];
    const ext = { 'image/jpeg': '.jpg', 'image/webp': '.webp' }[type] || '.png';
    return filename.replace(/\.(png|jpe?g|webp)$/i, '') + ext;
  }

  // Used straight after capturing, or from the editor's Save button. The
  // editor used to skip the cloud upload, and "saved" was shown as soon as
  // the editor opened.
  async saveScreenshot(dataUrl, filename, folderPath, onDownloaded) {
    await this.downloadScreenshot(dataUrl, filename, folderPath);
    // The editor can close once the local save starts, even if the upload is slow.
    onDownloaded?.();
    const warnings = [];
    let message = 'Screenshot saved as: ' + filename;
    if (this.settings.copyToClipboard) {
      try {
        await this.copyImage(dataUrl);
        message += ' and copied';
      } catch (error) {
        warnings.push('Copy failed: ' + error.message);
      }
    }

    let shareUrl;
    if (this.settings.uploadToCloud && this.settings.cloudService !== 'none') {
      try {
        const result = await this.uploadToCloud(dataUrl, filename, folderPath);
        shareUrl = result?.shareUrl;
        message += ' · Uploaded to ' + this.getCloudProviderName(this.settings.cloudService);
      } catch (error) {
        warnings.push('Upload failed: ' + error.message);
      }
    }
    this.showNotification([message, ...warnings].join(' — '), warnings.length ? 'warning' : 'success', shareUrl);
  }

  // Clipboards only take PNG, so other formats are redrawn first.
  async copyImage(dataUrl) {
    let blob = await (await fetch(dataUrl)).blob();
    if (blob.type !== 'image/png') {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext('2d').drawImage(bitmap, 0, 0);
      blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  }

  shouldShowPreview(forcePreview = false) {
    if (forcePreview) {
      return true;
    }
    

    if (this.settings.disablePreviewByDefault === true) {
      return false;
    }
    

    const shouldShow = this.settings.annotationMode === true;
    return shouldShow;
  }

  async downloadScreenshot(dataUrl, filename, folderPath) {
    try {
      if (!this.settings) {
        console.error('Settings not loaded');
        this.settings = await window.storageManager.getSettings();
      }

      const downloadMessage = {
        action: 'downloadScreenshot',
        dataUrl: dataUrl,
        filename: filename,
        folderPath: folderPath,
        silentDownloads: !!this.settings.silentDownloads
      };

      const response = await extensionApi.runtime.sendMessage(downloadMessage);
      if (!response || !response.success) {
        throw new Error(response?.error || 'Unknown download error');
      }
    } catch (error) {
      console.error('Download error:', error);
      
      if (error.message && (
          error.message.includes('Extension context invalidated') ||
          error.message.includes('receiving end does not exist') ||
          error.message.includes('Could not establish connection')
        )) {
        this.showNotification('Extension was reloaded, using direct download fallback', 'warning');
      } else {
        this.showNotification('Download failed, using direct download fallback', 'warning');
      }
      this.fallbackDownload(dataUrl, filename);
    }
  }

  async uploadToCloud(dataUrl, filename, folderPath) {
    if (!window.cloudStorageManager) throw new Error('Cloud storage manager not available');
    return window.cloudStorageManager.uploadScreenshot({
      service: this.normalizeCloudServiceKey(this.settings.cloudService),
      dataUrl,
      filename,
      folderPath
    });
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
        return service;
    }
  }

  getCloudProviderName(serviceKey) {
    switch (serviceKey) {
      case 'google-drive':
        return 'Google Drive';
      case 'one-drive':
        return 'OneDrive';
      case 'simple-cloud':
        return 'Simple Cloud';
      default:
        return 'Cloud Storage';
    }
  }



  generateFolderPath(metadata) {
    return screenshotFolder(this.settings, metadata);
  }

  fallbackDownload(dataUrl, filename) {
    const link = document.createElement('a');
    link.download = filename;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  async showAnnotationInterface(dataUrl, filename, folderPath) {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    if (document.querySelector('.screenshot-annotation-overlay')) {
      throw new Error('Save or close the current screenshot before opening another');
    }

    const overlay = document.createElement('div');
    overlay.className = 'screenshot-annotation-overlay';
    overlay.innerHTML = `
      <div class="annotation-container">
        <div class="annotation-header">
          <h3>Annotate Your Screenshot</h3>
          <div class="header-controls">
            <button class="undo-btn" title="Undo last action">Undo</button>
            <button class="clear-btn" title="Clear all annotations">Clear</button>
            <button class="close-btn" title="Close without saving">&times;</button>
          </div>
        </div>
        <div class="annotation-canvas-container">
          <canvas class="annotation-canvas"></canvas>
          <div class="canvas-hint">Click and drag to start annotating</div>
        </div>
        <div class="annotation-tools">
          <div class="tool-group">
            <label class="tool-group-label">Drawing Tools:</label>
            <button class="tool-btn active" data-tool="arrow" title="Draw arrows">Arrow</button>
            <button class="tool-btn" data-tool="rectangle" title="Draw rectangles">Rectangle</button>
            <button class="tool-btn" data-tool="circle" title="Draw circles">Circle</button>
            <button class="tool-btn" data-tool="highlight" title="Highlight areas">Highlight</button>
            <button class="tool-btn" data-tool="text" title="Add text">Text</button>
            <button class="tool-btn" data-tool="pen" title="Free drawing">Pen</button>
            <button class="tool-btn" data-tool="crop" title="Crop image">Crop</button>
          </div>
          <div class="tool-group">
            <label class="tool-group-label">Style:</label>
            <input type="color" class="color-picker" value="#ff0000" title="Choose color">
            <select class="line-width-select" title="Line thickness">
              <option value="2">Thin</option>
              <option value="4" selected>Medium</option>
              <option value="6">Thick</option>
              <option value="8">Extra Thick</option>
            </select>
          </div>
          <div class="tool-group">
            <button class="copy-btn" title="Copy the image to the clipboard">Copy</button>
            <button class="download-btn">Save Screenshot</button>
          </div>
        </div>
      </div>
    `;

    const canvas = overlay.querySelector('.annotation-canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    overlay.querySelector('.canvas-hint').remove();
    this.setupAnnotationTools(overlay, canvas, filename, folderPath);
    (document.fullscreenElement || document.webkitFullscreenElement || document.body).appendChild(overlay);
  }

  setupAnnotationTools(overlay, canvas, filename, folderPath) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let currentTool = 'arrow';
    let isDrawing = false;
    let startX, startY;
    const snapshot = () => ctx.getImageData(0, 0, canvas.width, canvas.height);
    const original = snapshot();
    const undoStack = [];
    let originalImageData;
    let commitText;

    const restore = image => {
      canvas.width = image.width;
      canvas.height = image.height;
      ctx.putImageData(image, 0, 0);
    };

    const pushToUndoStack = () => {
      undoStack.push(snapshot());
      if (undoStack.length > 20) undoStack.shift();
    };

    const undo = () => {
      if (undoStack.length) restore(undoStack.pop());
    };

    const clearCanvas = () => {
      pushToUndoStack();
      restore(original);
    };

    const firstToolBtn = overlay.querySelector('.tool-btn[data-tool="arrow"]');
    if (firstToolBtn) {
      firstToolBtn.classList.add('active');
    }


    overlay.querySelectorAll('.tool-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        commitText?.();
        currentTool = btn.dataset.tool;
        overlay.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        

        if (currentTool === 'crop') {
          canvas.style.cursor = 'crosshair';
          canvas.className = 'annotation-canvas crop-mode';
        } else if (currentTool === 'pen') {
          canvas.className = 'annotation-canvas pen-mode';
        } else {
          canvas.className = 'annotation-canvas arrow-mode';
        }
      });
    });


    const undoBtn = overlay.querySelector('.undo-btn');
    if (undoBtn) {
      undoBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        commitText?.();
        undo();
      });
    }


    const clearBtn = overlay.querySelector('.clear-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        commitText?.();
        clearCanvas();
      });
    }


    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      commitText?.();
      canvas.setPointerCapture(e.pointerId);
      isDrawing = true;
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      startX = (e.clientX - rect.left) * scaleX;
      startY = (e.clientY - rect.top) * scaleY;
      if (currentTool === 'text') return;

      pushToUndoStack();
      originalImageData = undoStack[undoStack.length - 1];
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!isDrawing) return;
      
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const currentX = (e.clientX - rect.left) * scaleX;
      const currentY = (e.clientY - rect.top) * scaleY;
      

      const color = overlay.querySelector('.color-picker').value;
      const lineWidth = overlay.querySelector('.line-width-select').value;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = parseInt(lineWidth);
      ctx.lineCap = 'round';
      
      if (currentTool === 'arrow') {

        if (originalImageData) {
          ctx.putImageData(originalImageData, 0, 0);
        }
        this.drawArrow(ctx, startX, startY, currentX, currentY);
      } else if (currentTool === 'rectangle') {

        if (originalImageData) {
          ctx.putImageData(originalImageData, 0, 0);
        }
        ctx.beginPath();
        ctx.rect(startX, startY, currentX - startX, currentY - startY);
        ctx.stroke();
      } else if (currentTool === 'circle') {

        if (originalImageData) {
          ctx.putImageData(originalImageData, 0, 0);
        }
        const radius = Math.sqrt(Math.pow(currentX - startX, 2) + Math.pow(currentY - startY, 2));
        ctx.beginPath();
        ctx.arc(startX, startY, radius, 0, 2 * Math.PI);
        ctx.stroke();
      } else if (currentTool === 'highlight') {
        // Redraw from the snapshot, or every mousemove stacks another
        // translucent box on top of the last one.
        if (originalImageData) {
          ctx.putImageData(originalImageData, 0, 0);
        }
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.rect(startX, startY, currentX - startX, currentY - startY);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1.0;
      } else if (currentTool === 'crop') {

        if (originalImageData) {
          ctx.putImageData(originalImageData, 0, 0);
        }

        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        

        const cropX = Math.min(startX, currentX);
        const cropY = Math.min(startY, currentY);
        const cropWidth = Math.abs(currentX - startX);
        const cropHeight = Math.abs(currentY - startY);
        
        ctx.putImageData(originalImageData, 0, 0, cropX, cropY, cropWidth, cropHeight);
        

        ctx.strokeStyle = '#ff0000';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(cropX, cropY, cropWidth, cropHeight);
        ctx.setLineDash([]);
        

        const handleSize = 8;
        ctx.fillStyle = '#ff0000';

        ctx.fillRect(cropX - handleSize/2, cropY - handleSize/2, handleSize, handleSize);

        ctx.fillRect(cropX + cropWidth - handleSize/2, cropY - handleSize/2, handleSize, handleSize);

        ctx.fillRect(cropX - handleSize/2, cropY + cropHeight - handleSize/2, handleSize, handleSize);

        ctx.fillRect(cropX + cropWidth - handleSize/2, cropY + cropHeight - handleSize/2, handleSize, handleSize);
      } else if (currentTool === 'pen') {

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(currentX, currentY);
        ctx.stroke();
        startX = currentX;
        startY = currentY;
      }
    });

    canvas.addEventListener('pointercancel', () => {
      if (isDrawing && currentTool !== 'text') undo();
      isDrawing = false;
    });

    canvas.addEventListener('pointerup', (e) => {
      if (!isDrawing || !e.isPrimary) return;
      isDrawing = false;

      if (currentTool === 'crop') {
        const rect = canvas.getBoundingClientRect();
        const endX = Math.max(0, Math.min(canvas.width, (e.clientX - rect.left) * canvas.width / rect.width));
        const endY = Math.max(0, Math.min(canvas.height, (e.clientY - rect.top) * canvas.height / rect.height));
        const width = Math.floor(Math.abs(endX - startX));
        const height = Math.floor(Math.abs(endY - startY));
        if (width <= 10 || height <= 10) {
          undo();
          return;
        }
        canvas.width = width;
        canvas.height = height;
        ctx.putImageData(originalImageData, -Math.min(startX, endX), -Math.min(startY, endY));
      } else if (currentTool === 'text') {
        commitText = this.createTextInput(overlay, canvas, ctx, startX, startY, pushToUndoStack);
      }
    });

    const saveButton = overlay.querySelector('.download-btn');
    saveButton.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (saveButton.disabled) return;
      saveButton.disabled = true;
      try {
        commitText?.();
        const image = this.toImage(canvas);
        if (!image || image === 'data:,') throw new Error('Could not encode the image');
        await this.saveScreenshot(image, this.withExtension(filename, image), folderPath, () => overlay.remove());
      } catch (error) {
        saveButton.disabled = false;
        this.showNotification('Save failed: ' + error.message, 'error');
      }
    });

    overlay.querySelector('.copy-btn').addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      commitText?.();
      // Clipboards take PNG whatever the save format is.
      canvas.toBlob(async (blob) => {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          this.showNotification('Copied to the clipboard', 'success');
        } catch (error) {
          this.showNotification(`Couldn't copy: ${error.message}`, 'error');
        }
      }, 'image/png');
    });

    overlay.querySelector('.close-btn').addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      overlay.remove();
    });
  }

  drawArrow(ctx, fromX, fromY, toX, toY) {
    const headlen = 15;
    const angle = Math.atan2(toY - fromY, toX - fromX);


    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();


    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(
      toX - headlen * Math.cos(angle - Math.PI / 6),
      toY - headlen * Math.sin(angle - Math.PI / 6)
    );
    ctx.moveTo(toX, toY);
    ctx.lineTo(
      toX - headlen * Math.cos(angle + Math.PI / 6),
      toY - headlen * Math.sin(angle + Math.PI / 6)
    );
    ctx.stroke();
  }

  showNotification(message, type = 'info', shareUrl) {
    if (this.settings?.showNotifications === false) return;

    const existingNotifications = document.querySelectorAll('.screenshot-notification');
    existingNotifications.forEach(n => n.remove());

    const notification = document.createElement('div');
    notification.className = `screenshot-notification ${type}`;
    notification.textContent = message;
    if (shareUrl) {
      const copy = document.createElement('button');
      copy.textContent = 'Copy share link';
      copy.addEventListener('click', async event => {
        if (!event.isTrusted) return;
        try {
          await navigator.clipboard.writeText(shareUrl);
          copy.textContent = 'Link copied';
        } catch {
          copy.textContent = 'Could not copy link';
        }
      });
      notification.append(' ', copy);
    }
    

    // Inside the fullscreen element, or it is hidden behind the video.
    (document.fullscreenElement || document.webkitFullscreenElement || document.body).appendChild(notification);


    setTimeout(() => {
      notification.classList.add('show');
    }, 100);

    setTimeout(() => {
      if (notification.parentNode) {
        notification.classList.remove('show');
        setTimeout(() => {
          if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
          }
        }, 400);
      }
    }, shareUrl ? 15000 : 3000);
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
  }

  sanitizeFilePart(value, maxLength = 100) {
    if (!value || typeof value !== 'string') {
      return '';
    }

    return value
      .replace(/[\t\n\r]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/[<>:"/\\|?*]/g, '_')
      .trim()
      .substring(0, maxLength);
  }

  getYouTubePlayerDetails() {
    try {
      const initialDetails = window.ytInitialPlayerResponse?.videoDetails;
      if (initialDetails && typeof initialDetails.title === 'string') {
        return initialDetails;
      }

      const ytPlayerArgs = window.ytplayer?.config?.args;
      if (ytPlayerArgs?.player_response) {
        const response = typeof ytPlayerArgs.player_response === 'string'
          ? JSON.parse(ytPlayerArgs.player_response)
          : ytPlayerArgs.player_response;

        if (response?.videoDetails) {
          return response.videoDetails;
        }
      }
    } catch (error) {
      console.warn('Error accessing YouTube player details:', error);
    }

    return null;
  }

  getYouTubePlaylistTitleFromData() {
    try {
      const data = window.ytInitialData;
      if (!data) return '';

      const playlistContainer = data?.contents?.twoColumnWatchNextResults?.playlist;
      if (!playlistContainer) return '';

      const sources = [
        playlistContainer.playlist?.title,
        playlistContainer.playlistPanelRenderer?.title,
        playlistContainer.playlistPanelRenderer?.header?.playlistHeaderRenderer?.title
      ];

      for (const source of sources) {
        if (!source) continue;
        if (typeof source === 'string' && source.trim()) {
          return source.trim();
        }
        if (source.simpleText && source.simpleText.trim()) {
          return source.simpleText.trim();
        }
        if (Array.isArray(source.runs)) {
          const text = source.runs.map(run => run.text).join('').trim();
          if (text) {
            return text;
          }
        }
      }
    } catch (error) {
      console.warn('Error accessing YouTube playlist data:', error);
    }

    return '';
  }


  extractVideoMetadata() {
    const metadata = {
      title: this.getVideoTitle(),
      chapter: this.getCurrentChapter(),
      currentTime: this.getCurrentTime(),
      site: window.location.hostname,
      url: window.location.href,
      timestamp: new Date().toISOString(),
      channelName: this.getChannelName(),
      playlistName: this.getPlaylistName()
    };
    return metadata;
  }

  getVideoTitle() {
    const hostname = window.location.hostname.toLowerCase();
    let title = '';

    try {
      if (hostname.includes('youtube.com')) {
        const videoDetails = this.getYouTubePlayerDetails();
        if (videoDetails?.title) {
          title = videoDetails.title;
        }

        if (!title) {
          const selectors = [
            'ytd-watch-metadata h1 > yt-formatted-string',
            'ytd-watch-metadata #title h1',
            '#title.ytd-watch-metadata h1',
            '#title h1.ytd-watch-metadata',
            '#container h1.ytd-watch-metadata',
            '.ytp-title-text'
          ];

          for (const selector of selectors) {
            const titleElement = document.querySelector(selector);
            if (titleElement && titleElement.textContent.trim()) {
              title = titleElement.textContent.trim();
              break;
            }
          }
        }

        if (!title && document.title) {
          title = document.title.replace(/ - YouTube$/, '');
        }
      } else if (hostname.includes('vimeo.com')) {
        const selectors = [
          '.player_title',
          'h1[data-test-id="title"]',
          '.clip_info-wrapper h1',
          '.title'
        ];

        for (const selector of selectors) {
          const titleElement = document.querySelector(selector);
          if (titleElement && titleElement.textContent.trim()) {
            title = titleElement.textContent.trim();
            break;
          }
        }

        if (!title && document.title) {
          title = document.title.replace(/ on Vimeo$/, '');
        }
      } else if (hostname.includes('twitch.tv')) {
        const selectors = [
          '[data-a-target="stream-title"]',
          '.channel-info-content h2',
          '.tw-title'
        ];

        for (const selector of selectors) {
          const titleElement = document.querySelector(selector);
          if (titleElement && titleElement.textContent.trim()) {
            title = titleElement.textContent.trim();
            break;
          }
        }

        if (!title && document.title) {
          title = document.title.replace(/ - Twitch$/, '');
        }
      } else {
        title = document.title;
      }
    } catch (error) {
      console.warn('Error extracting video title:', error);
      title = document.title;
    }

    return this.sanitizeFilePart(title, 100);
  }

  getChannelName() {
    const hostname = window.location.hostname.toLowerCase();
    let channelName = '';

    try {
      if (hostname.includes('youtube.com')) {
        const videoDetails = this.getYouTubePlayerDetails();
        if (videoDetails?.author) {
          channelName = videoDetails.author;
        }

        const selectors = [
          'ytd-video-owner-renderer #channel-name yt-formatted-string a',
          'ytd-watch-metadata #owner-name a',
          'ytd-watch-metadata ytd-channel-name a',
          '#owner-text a.yt-simple-endpoint',
          '#channel-name a.yt-simple-endpoint'
        ];
        
        if (!channelName) {
          for (const selector of selectors) {
            const channelElement = document.querySelector(selector);
            if (channelElement && channelElement.textContent.trim()) {
              channelName = channelElement.textContent.trim();
              break;
            }
          }
        }

        if (!channelName) {
          const metaAuthor = document.querySelector('meta[itemprop="author"]') ||
            document.querySelector('link[itemprop="name"]');
          if (metaAuthor?.content) {
            channelName = metaAuthor.content;
          }
        }
      } else if (hostname.includes('vimeo.com')) {

        const selectors = [
          '.user-link',
          '.byline a',
          '[data-test-id="byline"] a'
        ];
        
        for (const selector of selectors) {
          const userElement = document.querySelector(selector);
          if (userElement && userElement.textContent.trim()) {
            channelName = userElement.textContent.trim();
            break;
          }
        }
      } else if (hostname.includes('twitch.tv')) {

        const selectors = [
          '[data-a-target="user-display-name"]',
          '.channel-info-content h1',
          '.tw-title'
        ];
        
        for (const selector of selectors) {
          const channelElement = document.querySelector(selector);
          if (channelElement && channelElement.textContent.trim()) {
            channelName = channelElement.textContent.trim();
            break;
          }
        }
        

        if (!channelName) {
          const pathParts = window.location.pathname.split('/');
          if (pathParts.length > 1) {
            channelName = pathParts[1];
          }
        }
      }
    } catch (error) {
      console.warn('Error extracting channel name:', error);
    }

    return this.sanitizeFilePart(channelName, 50);
  }

  getPlaylistName() {
    const hostname = window.location.hostname.toLowerCase();
    let playlistName = '';

    try {
      if (hostname.includes('youtube.com')) {

        const urlParams = new URLSearchParams(window.location.search);
        const playlistId = urlParams.get('list');
        
        if (playlistId) {
          playlistName = this.getYouTubePlaylistTitleFromData();

          if (!playlistName) {
            const playlistSelectors = [
              'ytd-playlist-panel-renderer #header #title-text',
              'ytd-playlist-panel-renderer #header h3',
              'ytd-playlist-panel-renderer #title a',
              'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"] ytd-playlist-panel-renderer #header #title-text'
            ];

            for (const selector of playlistSelectors) {
              const playlistElement = document.querySelector(selector);
              if (playlistElement && playlistElement.textContent.trim()) {
                playlistName = playlistElement.textContent.trim();
                break;
              }
            }
          }
        }
      }
    } catch (error) {
      console.warn('Error extracting playlist name:', error);
    }

    return this.sanitizeFilePart(playlistName, 50);
  }

  getCurrentChapter() {
    const hostname = window.location.hostname;
    let chapter = '';

    try {
      if (hostname.includes('youtube.com')) {

        const chapterSelectors = [
          '.ytp-chapter-title-content',
          '.ytp-chapter-title',
          '.ytd-macro-markers-list-item-renderer.iron-selected .ytd-macro-markers-list-item-renderer',
          '.ytp-progress-bar-container .ytp-chapter-title'
        ];
        
        for (const selector of chapterSelectors) {
          const chapterElement = document.querySelector(selector);
          if (chapterElement && chapterElement.textContent.trim()) {
            chapter = chapterElement.textContent.trim();
            break;
          }
        }
      }

    } catch (error) {
      console.warn('Error extracting chapter:', error);
    }

    return chapter.replace(/[<>:"/\\|?*]/g, '_').substring(0, 50);
  }

  getCurrentTime() {
    try {
      const video = this.findVideoElement();
      if (video && !isNaN(video.currentTime)) {
        return this.formatVideoTime(video.currentTime);
      }
    } catch (error) {
      console.warn('Error getting current time:', error);
    }
    
    return '';
  }

  formatVideoTime(currentTime) {
    const time = Math.floor(currentTime);
    const pad = n => n.toString().padStart(2, '0');
    const hours = Math.floor(time / 3600);
    const minutes = Math.floor((time % 3600) / 60);
    const seconds = time % 60;
    return hours > 0 ? `${pad(hours)}-${pad(minutes)}-${pad(seconds)}` : `${pad(minutes)}-${pad(seconds)}`;
  }

  generateCustomFilename(metadata, template) {
    return screenshotFilename(this.settings, metadata, template);
  }

  createTextInput(overlay, canvas, ctx, x, y, beforeDraw) {

    const textOverlay = document.createElement('div');
    textOverlay.style.cssText = `
      position: absolute;
      left: ${x}px;
      top: ${y}px;
      z-index: 10002;
      background: white;
      border: 2px solid #2196F3;
      border-radius: 4px;
      padding: 8px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    `;
    
    const textInput = document.createElement('input');
    textInput.type = 'text';
    textInput.placeholder = 'Enter text...';
    textInput.style.cssText = `
      border: none;
      outline: none;
      font-size: 14px;
      min-width: 150px;
      background: transparent;
    `;
    
    const confirmBtn = document.createElement('button');
  confirmBtn.textContent = 'OK';
    confirmBtn.style.cssText = `
      background: #4CAF50;
      color: white;
      border: none;
      border-radius: 3px;
      padding: 4px 8px;
      margin-left: 8px;
      cursor: pointer;
    `;
    
    const cancelBtn = document.createElement('button');
  cancelBtn.textContent = 'Cancel';
    cancelBtn.style.cssText = `
      background: #f44336;
      color: white;
      border: none;
      border-radius: 3px;
      padding: 4px 8px;
      margin-left: 4px;
      cursor: pointer;
    `;
    
    textOverlay.appendChild(textInput);
    textOverlay.appendChild(confirmBtn);
    textOverlay.appendChild(cancelBtn);
    

    const canvasRect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / canvasRect.width;
    const scaleY = canvas.height / canvasRect.height;
    
    textOverlay.style.left = (canvasRect.left + (x / scaleX)) + 'px';
    textOverlay.style.top = (canvasRect.top + (y / scaleY)) + 'px';
    
    overlay.appendChild(textOverlay);
    textInput.focus();
    
    const addText = () => {
      if (!textOverlay.isConnected) return;
      const text = textInput.value.trim();
      if (text) {
        beforeDraw();
        const color = overlay.querySelector('.color-picker').value;
        const lineWidth = parseInt(overlay.querySelector('.line-width-select').value);
        
        ctx.fillStyle = color;
        ctx.font = `${lineWidth * 8}px Arial`;
        ctx.fillText(text, x, y);
      }
      textOverlay.remove();
    };
    
    const cancelText = () => {
      textOverlay.remove();
    };
    
    confirmBtn.addEventListener('click', addText);
    cancelBtn.addEventListener('click', cancelText);
    
    textInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addText();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancelText();
      }
    });
    return addText;
  }

  async waitForVideoElement(maxWaitTime = 5000) {
    const deadline = Date.now() + maxWaitTime;
    do {
      const video = this.findVideoElement();
      if (video) return video;
      await this.sleep(150);
    } while (Date.now() < deadline);
    return null;
  }
}


if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.screenshotManager = new ScreenshotManager();
    });
  } else {
    window.screenshotManager = new ScreenshotManager();
  }
}
