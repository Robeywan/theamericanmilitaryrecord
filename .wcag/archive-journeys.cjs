'use strict';

const assert = require('node:assert/strict');
const records = new Map(require('../events.json').map(event => [event.id, event]));
const referenceRecord = records.get('yr26-12-12-george-washington-return');
assert(referenceRecord && referenceRecord.summary && referenceRecord.sources.length);
const reviewedRecords = [
  records.get('yr26-07-29-hagen-fire'),
  records.get('recent-2026-09-19-u-s-strike-on-a-go-fast-vessel-in-the-caribbean'),
  records.get('nav11-2026-09-07-navy-marine-interdiction-and-sinking-of-a-floating-refueling-vessel'),
];
assert(reviewedRecords.every(event => event && event.summary && event.sources.length));
assert.match(reviewedRecords[0].summary, /Four Oregon Army National Guard helicopters/);
assert.match(reviewedRecords[1].summary, /four people[\s\S]*Just Security lists three/);
assert.match(reviewedRecords[2].summary, /transfer[\s\S]*planned/);

async function verifyArchiveJourney(browser, base, width, touch) {
  const context = await browser.newContext({
    javaScriptEnabled: false, viewport: { width, height: 850 },
    hasTouch: touch, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.setDefaultNavigationTimeout(25000);
    await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    async function follow(link, path) {
      if (touch) await link.tap();
      else {
        await link.focus();
        await page.keyboard.press('Enter');
      }
      await page.waitForURL(base + path);
      assert.equal(await page.locator('h1').count(), 1);
      assert(await page.getByRole('main').isVisible());
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(overflow <= 1, `Page is wider than its viewport at ${path}`);
    }

    const home = await page.goto(base, { waitUntil: 'load' });
    assert(home.ok());
    assert(!await page.locator('#search').isVisible(), 'The inactive search should be hidden without scripts');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Skip to the year index');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'directory');

    await follow(page.getByRole('link', { name: 'Browse records by year', exact: true }), 'records/');
    await follow(page.getByRole('link', { name: '1943', exact: true }), 'years/1943/');
    await follow(page.getByRole('link', { name: 'Next page', exact: true }).first(), 'years/1943/page/2/');
    const record = page.locator('.archive-year-records a').first();
    const recordUrl = await record.getAttribute('href');
    assert(recordUrl.startsWith('/records/'));
    await follow(record, recordUrl.slice(1));
    assert(await page.getByRole('heading', { name: 'Sources', exact: true }).isVisible());
    assert(await page.locator('#record-sources a').first().isVisible());
    assert.equal(await page.locator('button, input, select').count(), 0);
    assert.equal(await page.locator('script:not([type="application/ld+json"])').count(), 0);

    const exact = await page.goto(base + 'records/ww2-dec27-31-lampang-1943-12-31/', { waitUntil: 'load' });
    assert(exact.ok());
    assert(await page.getByRole('heading', { name: 'Fourteenth Air Force bombers raid the Lampang rail yards' }).isVisible());
    assert.match(await page.locator('#record-sources a').first().getAttribute('href'), /govinfo\.gov\/.+#page=277$/);
    assert(await page.getByRole('heading', { name: 'Cite this record', exact: true }).isVisible());

    const missing = await page.goto(base + 'records/battle-of-harlem-heights/', { waitUntil: 'load' });
    assert(missing.ok());
    assert(await page.getByText('No reference is attached to this starter record yet.').isVisible());

    const recent = await page.goto(base + 'records/' + referenceRecord.id + '/', { waitUntil: 'load' });
    assert(recent.ok());
    assert(await page.getByRole('heading', { level: 1, name: referenceRecord.title, exact: true }).isVisible());
    assert.equal(await page.locator('.archive-summary').first().textContent(), referenceRecord.summary);
    assert.equal(await page.locator('#record-sources a').first().getAttribute('href'), referenceRecord.sources[0].url);
    assert(await page.getByRole('heading', { name: 'Cite this record', exact: true }).isVisible());

    for (const event of reviewedRecords) {
      const response = await page.goto(base + 'records/' + event.id + '/', { waitUntil: 'load' });
      assert(response.ok());
      assert(await page.getByRole('heading', { level: 1, name: event.title, exact: true }).isVisible());
      assert.equal(await page.locator('.archive-summary').first().textContent(), event.summary);
      assert.equal(await page.locator('#record-sources a').last().getAttribute('href'), event.sources.at(-1).url);
      assert(await page.getByRole('heading', { name: 'Cite this record', exact: true }).isVisible());
    }
  } finally {
    await context.close();
  }
}

async function verifyEnhancedRecord(browser, base, width) {
  const page = await browser.newPage({
    viewport: { width, height: 850 }, reducedMotion: 'reduce', serviceWorkers: 'block',
    acceptDownloads: true,
  });
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(25000);
  try {
    await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    await page.goto(base + '#year=1775&entry=siege-of-boston', { waitUntil: 'load' });
    const dialog = page.getByRole('dialog', { name: 'Siege of Boston', exact: true });
    const permanent = dialog.getByRole('link', { name: 'Open permanent record' });
    await permanent.waitFor();
    assert.equal(await permanent.getAttribute('href'), '/records/siege-of-boston/');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    const card = page.locator('#record-list a[data-entry="siege-of-boston"]');
    await card.focus();
    await page.keyboard.press('Enter');
    await dialog.waitFor();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Export this record' }).click(),
    ]);
    assert.equal(download.suggestedFilename(), 'siege-of-boston.json');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await card.evaluate(node => document.activeElement === node), true, 'Focus should return to the record link');
    await page.keyboard.press('Enter');
    await dialog.waitFor();
    await permanent.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(base + 'records/siege-of-boston/');
    assert(await page.getByRole('heading', { level: 1, name: 'Siege of Boston' }).isVisible());

    await page.goto(base + '#year=2026&entry=' + referenceRecord.id, { waitUntil: 'load' });
    const recentDialog = page.getByRole('dialog', { name: referenceRecord.title, exact: true });
    await recentDialog.waitFor();
    assert.equal(await recentDialog.locator('.detail-summary').first().textContent(), referenceRecord.summary);
    assert.equal(await recentDialog.locator('.source-list a').first().getAttribute('href'), referenceRecord.sources[0].url);
    const recentPermanent = recentDialog.getByRole('link', { name: 'Open permanent record' });
    await recentPermanent.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(base + 'records/' + referenceRecord.id + '/');
    assert.equal(await page.locator('.archive-summary').first().textContent(), referenceRecord.summary);

    const wildfire = reviewedRecords[0];
    await page.goto(base + '#year=2026&entry=' + wildfire.id, { waitUntil: 'load' });
    const wildfireDialog = page.getByRole('dialog', { name: wildfire.title, exact: true });
    await wildfireDialog.waitFor();
    assert.equal(await wildfireDialog.locator('.detail-summary').first().textContent(), wildfire.summary);
    assert.equal(await wildfireDialog.locator('.source-list a').first().getAttribute('href'), wildfire.sources[0].url);
    await wildfireDialog.getByRole('link', { name: 'Open permanent record' }).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(base + 'records/' + wildfire.id + '/');
    assert.equal(await page.locator('.archive-summary').first().textContent(), wildfire.summary);
  } finally {
    await page.close();
  }
}

async function verifyPluginWalkthrough(browser, base, width) {
  const page = await browser.newPage({
    viewport: { width, height: 850 }, javaScriptEnabled: false,
    reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  page.setDefaultTimeout(12000);
  try {
    await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const overview = await page.goto(base + 'plugin/', { waitUntil: 'domcontentloaded' });
    assert(overview.ok());
    await page.getByRole('link', { name: 'Watch the Codex walkthrough or read its transcript' }).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(base + 'plugin/demo/');
    const player = page.locator('video[controls][aria-label]');
    await player.focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('video').currentTime > 0);
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('video').paused);
    await page.getByRole('link', { name: 'Read the complete transcript' }).focus();
    await page.keyboard.press('Enter');
    assert.match(page.url(), /#walkthrough-transcript$/);
    assert.equal(await page.getByRole('heading', { level: 3 }).count(), 8);
    assert(await page.getByRole('link', { name: 'PDF page 277' }).isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally {
    await page.close();
  }
}

module.exports = { verifyArchiveJourney, verifyEnhancedRecord, verifyPluginWalkthrough };
