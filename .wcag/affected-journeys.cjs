'use strict';
const assert = require('node:assert/strict');
const {recordPath} = require('../scripts/build-site.cjs');

async function openPage(browser, base, width, javascript) {
  const page = await browser.newPage({
    viewport:{width,height:850}, hasTouch:width===768, reducedMotion:'reduce',
    javaScriptEnabled:javascript, serviceWorkers:'block',
  });
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(25000);
  await page.route('**/*', r=>r.request().url().startsWith(base)?r.continue():r.abort());
  return page;
}

async function verifyAffected(browser,base,pack) {
  const {plan} = pack.meta;
  const records = new Map(JSON.parse(pack.read('events.json')).map(r=>[r.id,r]));
  const impacted = plan.html.filter(f=>/^records\/[^/]+\/index\.html$/.test(f));
  for (const width of [1366,320,768]) {
    const page = await openPage(browser,base,width,false);
    try {
      for (const file of impacted) {
        const e = records.get(file.split('/')[1]);
        const response = await page.goto(base+file.slice(0,-10));
        assert(response.ok());
        assert.equal(await page.locator('h1').textContent(),e.title);
        assert.equal(await page.locator('.archive-summary').textContent(),e.summary);
        assert.deepEqual(await page.locator('#record-sources a').evaluateAll(a=>a.map(x=>x.href)),
          e.sources.map(s=>new URL(s.url).href));
        assert(await page.getByRole('heading',{name:'Cite this record',exact:true}).isVisible());
        if (e.sourceSections?.length) {
          const topic = page.locator('nav[aria-label="Source topics"] a').first();
          if (width===768) await topic.tap(); else await topic.press('Enter');
          await page.waitForURL(base+recordPath(e.id).slice(1)+'#sources-'+e.sourceSections[0].id);
          await page.keyboard.press('Tab');
          assert.equal(await page.evaluate(()=>document.activeElement.href),new URL(e.sources[0].url).href);
        }
        if (width===320) {
          // Chromium with page scripts disabled does not signal a style-tag
          // load event. Apply user styles directly and verify the size changed.
          const reflow = await page.evaluate(()=>{
            const style=document.createElement('style');
            const root=document.documentElement;
            const initial=parseFloat(getComputedStyle(root).fontSize);
            style.textContent='html{font-size:200%!important} *{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}';
            document.head.append(style);
            return parseFloat(getComputedStyle(root).fontSize)>=initial*2 && root.scrollWidth<=innerWidth+1;
          });
          assert(reflow,'Text reflow at '+file);
        }
      }
    } finally { await page.close(); }
    if (!plan.changed.length) continue;
    const app = await openPage(browser,base,width,true);
    try {
      // Check the actual directory location (including page shifts), and the
      // search result, using the title, summary, citations and permanent link.
      for (const [id,hash] of Object.entries(plan.dialogs)) {
        const e = records.get(id);
        await app.goto(base+hash);
        const link = app.locator('#record-list a[data-entry="'+id+'"]');
        await link.waitFor();
        const card = app.locator('article.record').filter({has:app.locator('a[data-entry="'+id+'"]')});
        assert.equal(await card.locator('.record-summary').textContent(),e.summary);
        assert.equal(await link.getAttribute('href'),recordPath(id));
        if (width===768) await card.locator('.record-summary').tap();
        else await link.press('Enter');
        const dialog = app.getByRole('dialog',{name:e.title,exact:true});
        await dialog.waitFor();
        assert.equal(await dialog.locator('.detail-summary').first().textContent(),e.summary);
        assert.equal(await dialog.locator('#permanent-entry').getAttribute('href'),recordPath(id));
        assert.deepEqual(await dialog.locator('.source-list a:not([data-topic])').evaluateAll(a=>a.map(x=>x.href)),
          e.sources.map(s=>new URL(s.url).href));
        await app.keyboard.press('Escape');
        await dialog.waitFor({state:'hidden'});
        if (width!==768) assert(await link.evaluate(a=>document.activeElement===a),'Return focus for '+id);
        await app.locator('#search').fill(e.title);
        await link.waitFor();
        await app.locator('#search').fill('');
      }
    } finally { await app.close(); }
  }
  console.log('Verified affected no-script records, keyboard, touch, search, focus, citations and reflow.');
}

module.exports = {verifyAffected};
