import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// scripts/check.mjs verifies that the three builds share these scripts.
function fixture() {
  const window = { location: { hostname: 'www.youtube.com' } };
  const context = vm.createContext({
    window, document: { readyState: 'loading', addEventListener() {} },
    console: { error() {} }, setTimeout, clearInterval, URL,
  });
  for (const file of ['utils/storage', 'utils/screenshot', 'content/content']) {
    vm.runInContext(readFileSync(new URL('../chrome/' + file + '.js', import.meta.url), 'utf8'), context);
  }
  const manager = Object.create(vm.runInContext('ScreenshotManager.prototype', context));
  window.screenshotManager = manager;
  const settings = { ...window.storageManager.defaultSettings };
  window.storageManager.getSettings = async () => settings;
  const video = {
    paused: false, currentTime: 5, isConnected: true,
    pause() { this.paused = true; },
    async play() { this.paused = false; },
  };
  Object.assign(manager, {
    settings, findVideoElement: () => video, sleep() {}, showNotification() {},
    hideVideoControls: () => [], isInFullscreen: () => false,
  });
  const content = Object.create(vm.runInContext('ScreenshotExtension.prototype', context));
  content.isInitialized = true;
  const capture = () => new Promise(resolve => content.handleMessage({ action: 'captureScreenshot' }, {}, resolve));
  return { manager, video, settings, capture, window, document: context.document };
}

test('failed capture restores the player and reports the error to the popup', async () => {
  const { manager, video, capture } = fixture();
  let restored = false;
  manager.hideVideoControls = () => [{}];
  manager.restoreVideoControls = () => { restored = true; };
  manager.captureVideoFrame = () => { throw new Error('Frame unavailable'); };
  const result = await capture();
  assert.equal(restored, true);
  assert.equal(video.paused, false);
  assert.equal(result.success, false);
  assert.match(result.error, /Frame unavailable/);
});

test('fullscreen only applies to popup captures too', async () => {
  const { manager, settings, capture } = fixture();
  settings.fullscreenOnly = true;
  let captured = false;
  manager.captureVideoFrame = () => { captured = true; };
  const result = await capture();
  assert.equal(captured, false);
  assert.equal(result.success, false);
  assert.match(result.error, /fullscreen/i);
});

test('zero delay and a paused video are preserved', async () => {
  const { manager, settings, video, capture } = fixture();
  settings.captureDelay = 0;
  video.paused = true;
  let delay;
  manager.sleep = ms => { delay = ms; };
  manager.captureVideoFrame = () => 'data:image/png;base64,abc';
  manager.processScreenshot = () => {};
  assert.equal((await capture()).success, true);
  assert.equal(delay, 0);
  assert.equal(video.paused, true);
});

test('folder separators come from the pattern and never from metadata', () => {
  const { manager, settings } = fixture();
  const metadata = { site: 'youtube.com', channelName: 'AC/DC', title: 'Part 1' };
  settings.organizeFolders = 'custom';
  settings.customFolderPattern = '{channel}/{playlist}/{title}';
  assert.equal(manager.generateFolderPath(metadata), 'AC_DC/Part 1');
  settings.organizeFolders = 'channel-video';
  assert.equal(manager.generateFolderPath(metadata), 'AC_DC/Part 1');
});

test('template values are literal even when they contain replacement syntax', () => {
  const { manager } = fixture();
  const metadata = { site: 'youtube.com', title: '$& {channel}', channelName: 'ABC' };
  assert.equal(manager.generateCustomFilename(metadata, '{title}'), '$&-{channel}.png');
});

test('failed slide saves can be retried and are not counted', async () => {
  const { manager } = fixture();
  const state = { count: 0 };
  const slide = { signature: [0], metadata: { currentTime: '00-05' }, frame: {} };
  manager.toImage = () => 'data:image/png;base64,abc';
  manager.processScreenshot = async () => { throw new Error('Save failed'); };
  await assert.rejects(manager.saveSlide(state, slide), /Save failed/);
  assert.equal(state.count, 0);
  manager.processScreenshot = async () => {};
  await manager.saveSlide(state, slide);
  await manager.saveSlide(state, slide);
  assert.equal(state.count, 1);
});

test('selecting no separator joins the filename fields directly', () => {
  const { manager, settings } = fixture();
  settings.titleSeparator = '';
  settings.includeDate = false;
  assert.equal(manager.generateCustomFilename({ title: 'Notes', currentTime: '00-01' }), 'YouTubeNotes00-01.png');
});

test('site settings match domains and subdomains only', async () => {
  const { window, settings } = fixture();
  settings.enabledSites = ['youtube.com', 'school.edu'];
  for (const hostname of ['youtube.com', 'www.youtube-nocookie.com', 'video.school.edu']) {
    window.location.hostname = hostname;
    assert.equal(await window.storageManager.isCurrentSiteEnabled(), true, hostname);
  }
  for (const hostname of ['notschool.edu', 'school.edu.example.com', 'notyoutube.com']) {
    window.location.hostname = hostname;
    assert.equal(await window.storageManager.isCurrentSiteEnabled(), false, hostname);
  }
});

test('the last steady slide is saved once when playback ends', async () => {
  const { manager, video } = fixture();
  const last = { steady: true };
  manager.slideCapture = { video, last, count: 0 };
  video.ended = video.paused = true;
  const saves = [];
  manager.saveSlide = async (state, slide) => saves.push(slide);
  await manager.slideCaptureTick();
  await manager.slideCaptureTick();
  assert.deepEqual(saves, [last]);
  assert.equal(manager.slideCaptureRunning, false);
});

test('slide filenames and folders use the same capture time', async () => {
  const { manager, settings } = fixture();
  settings.filenameTemplate = '{timestamp}';
  settings.organizeFolders = 'custom';
  settings.customFolderPattern = 'slides/{timestamp}';
  manager.extractVideoMetadata = () => ({ currentTime: '00-30' });
  let saved;
  manager.downloadScreenshot = async (...args) => { saved = args; };
  await manager.processScreenshot('data:image/webp;base64,abc', { currentTime: '00-25' });
  assert.deepEqual(saved.slice(1), ['00-25.webp', 'slides/00-25']);
});

test('an upload failure does not retry a local download or skip the clipboard', async () => {
  const { manager, settings } = fixture();
  Object.assign(settings, { uploadToCloud: true, cloudService: 'one-drive', copyToClipboard: true });
  const events = [];
  manager.downloadScreenshot = async () => events.push('download');
  manager.uploadToCloud = async () => { throw new Error('offline'); };
  manager.copyImage = async () => events.push('copy');
  manager.showNotification = message => events.push(message);
  await manager.saveScreenshot('data:image/png;base64,abc', 'sample.png');
  assert.deepEqual(events.slice(0, 2), ['download', 'copy']);
  assert.match(events[2], /offline/);
});

test('OneDrive receives the encoded image type', async () => {
  let requests = 0;
  const context = vm.createContext({
    window: { CLOUD_CONFIG: { ONEDRIVE: { apiUrl: 'https://example.invalid' } } },
    chrome: { storage: { local: { get: async () => ({}) }, sync: { get: async () => ({}) } } },
    Blob, atob, console,
    fetch: async (_, options) => {
      requests++;
      assert.equal(options.headers['Content-Type'], 'image/webp');
      assert.equal(options.body.type, 'image/webp');
      return { ok: true, json: async () => ({}) };
    },
  });
  vm.runInContext(readFileSync(new URL('../chrome/utils/cloudStorage.js', import.meta.url), 'utf8'), context);
  const cloud = context.window.cloudStorageManager;
  cloud.ensureToken = async () => ({});
  await cloud.uploadToOneDrive('data:image/webp;base64,YQ==', 'sample.webp');
  assert.equal(requests, 1);
});

test('a reused YouTube player stops saving slides when the video changes', async () => {
  const { manager, video, window } = fixture();
  const last = { steady: true };
  manager.slideCapture = { video, last, count: 0, videoId: 'first' };
  window.location.href = 'https://www.youtube.com/watch?v=second';
  const saved = [];
  manager.saveSlide = async (_, slide) => saved.push(slide);
  await manager.slideCaptureTick();
  assert.equal(manager.slideCaptureRunning, false);
  assert.deepEqual(saved, [last]);
});

test('slide capture keeps the last bullet and skips moving frames across timestamp changes', async () => {
  const { manager, video, window, document } = fixture();
  Object.assign(video, { videoWidth: 10, videoHeight: 10 });
  manager.slideCapture = {
    video, count: 0, videoId: 'first', sample: { width: 10, height: 10 },
    context: {
      drawImage() {},
      getImageData: () => ({ data: new Uint8Array(400).fill(255, 0, video.whitePixels * 4) }),
    },
  };
  document.createElement = () => {
    const canvas = { getContext: () => ({ drawImage(source) { canvas.pixels = source.whitePixels; } }) };
    return canvas;
  };
  manager.extractVideoMetadata = () => ({});
  manager.toImage = canvas => canvas.pixels;
  const saved = [];
  manager.processScreenshot = async (pixels, metadata) => saved.push([pixels, metadata.currentTime]);

  async function sample(time, whitePixels) {
    Object.assign(video, { currentTime: time, whitePixels });
    await manager.slideCaptureTick();
  }

  window.location.href = 'https://www.youtube.com/watch?v=first';
  await sample(1, 10);
  await sample(2, 10);
  window.location.href += '&t=3s';
  await sample(3, 12);
  assert.equal(manager.slideCaptureRunning, true);
  assert.deepEqual(saved, []);
  await sample(4, 50);
  assert.deepEqual(saved, [[12, '00-03']]);
  await sample(5, 80);
  await sample(6, 100);
  await manager.stopSlideCapture();
  assert.deepEqual(saved, [[12, '00-03']]);
});
