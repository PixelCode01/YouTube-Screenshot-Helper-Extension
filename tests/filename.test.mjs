// India is UTC+5:30, so 00:30 there is still the previous day in UTC.
process.env.TZ = 'Asia/Kolkata';

import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function load(browser, now) {
  const RealDate = Date;
  const FixedDate = class extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(now ? now.getTime() : RealDate.now()); }
  };
  const context = {
    window: { location: { hostname: 'www.youtube.com' } },
    chrome: { storage: { sync: { get() {}, set() {} }, local: { get() {}, set() {} } }, runtime: {} },
    browser: undefined, console, Date: FixedDate, URL,
  };
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL(`../${browser}/utils/storage.js`, import.meta.url), 'utf8'), context);
  return context;
}

for (const browser of ['chrome', 'edge', 'firefox']) {
  test(`${browser}: local date near midnight`, () => {
    const ctx = load(browser);
    // 23:30 in India is 18:00 UTC the same day; 00:30 IST is still the previous day in UTC.
    const lateNight = new Date(2026, 0, 10, 0, 30, 5);
    assert.strictEqual(ctx.localDateString(lateNight), '2026-01-10');
    assert.strictEqual(ctx.localDateTimeString(lateNight), '2026-01-10_00-30-05');
  });

  test(`${browser}: filename template`, () => {
    const ctx = load(browser);
    const name = ctx.window.storageManager.generateFilename('{site} {title} {timestamp}', {
      site: 'youtube', title: 'Paging: OS lecture / part 1?', currentTime: '12:34',
    });
    assert.strictEqual(name, 'youtube-Paging-OS-lecture-part-1-12-34.png');
  });

  test(`${browser}: {date} in a template uses the local day`, () => {
    const ctx = load(browser, new Date(2026, 0, 10, 0, 30, 5));
    const name = ctx.window.storageManager.generateFilename('{date} {hour}-{minute}', {});
    assert.strictEqual(name, '2026-01-10-00-30.png');
  });
}
