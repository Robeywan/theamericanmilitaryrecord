'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { recordPage } = require('../scripts/build-site.cjs');
const records = new Map(require('../events.json').map(event => [event.id, event]));
const havana = records.get('yr26-12-28-havana-shipyard');
assert.equal(havana.startDate, '2026-12-28');
assert.match(havana.summary, /Cuba disputed[\s\S]*one injured guard/);
assert(havana.sources.length >= 100 && havana.sourceSections.length >= 12);
assert.equal(new Set(havana.sources.map(s => s.url)).size, havana.sources.length);
const referenceRecord = records.get('yr26-12-12-george-washington-return');
assert(referenceRecord && referenceRecord.summary && referenceRecord.sources.length);
const first2026Record = records.get('africom-somalia-airstrike-36167');
assert(first2026Record && first2026Record.summary && first2026Record.sources.length);
const reviewedRecords = [
  records.get('yr26-07-29-hagen-fire'),
  records.get('recent-2026-09-19-u-s-strike-on-a-go-fast-vessel-in-the-caribbean'),
  records.get('nav11-2026-09-07-navy-marine-interdiction-and-sinking-of-a-floating-refueling-vessel'),
  records.get('yr26-06-16-boat-eastern-pacific'),
  records.get('yr26-06-21-boat-caribbean'),
  records.get('yr26-03-19-boat-eastern-pacific'),
  records.get('yr26-03-27-prince-sultan-march-late'),
  records.get('port-shuaiba-army-installation-attack-2026'),
  records.get('iran-f15-shootdown-and-aircrew-rescues-2026'),
  records.get('yr26-02-28-minab-school'),
  records.get('yr26-01-23-boat-eastern-pacific'),
  records.get('nigeria-lake-chad-combat-force-drawdown-2026'),
  records.get('nav11-2025-12-30-strike-on-a-three-boat-convoy-and-coast-guard-survivor-search'),
  records.get('farragut-west-guard-ambush-2025'),
  records.get('nav11-2025-10-27-u-s-strikes-on-three-boats-in-the-eastern-pacific'),
  records.get('third-gap-maritime-2025-10-24'),
  records.get('third-gap-maritime-2025-09-15'),
  records.get('nav11-2025-09-02-opening-caribbean-boat-strike-and-subsequent-restrike'),
  records.get('third-gap-al-udeid-missile-defense-2025-06-23'),
  records.get('operation-rough-rider-2025'),
  records.get('modern-gap-africom-35826-2025-05-11-south-of-qandala'),
  records.get('africom-somalia-airstrike-35735-feb-22'),
  records.get('third-gap-dayr-zawr-sdf-capture-jan2025'),
  records.get('al-asad-missile-rocket-attack-2024'),
  records.get('modern-gap-africom-35418-2024-02-15-jilib'),
  records.get('third-gap-dayr-zawr-weapons-truck-strike-2024'),
  records.get('third-gap-qurqanya-masto-strike-2023'),
  records.get('third-gap-shuhayl-maddad-partnered-raid-2023'),
  records.get('carolina-chinese-balloon-shootdown-2023'),
  records.get('atmeh-qurayshi-ground-raid-2022'),
  records.get('ghwayran-prison-joint-battle-2022'),
  records.get('africom-somalia-airstrike-34758'),
  records.get('kabul-ahmadi-family-drone-strike-2021'),
  records.get('abbey-gate-airport-attack-2021'),
  records.get('capitol-january6-guard-response-2021'),
  records.get('africom-somalia-airstrike-33391'),
  records.get('africom-somalia-airstrike-33426-jamaame'),
  records.get('modern-gap-africom-32564-2020-02-02-jilib'),
  records.get('modern-gap-africom-33140-2020-02-17-jilib'),
  records.get('louisville-mcatee-guard-shooting-2020'),
  records.get('modern-gap-africom-31561-2019-02-23-kunyow-barrow'),
  records.get('modern-gap-africom-31645-2019-03-18-awdheegle'),
  records.get('baghuz-american-airstrike-civilian-harm-2019'),
  records.get('somalia-el-burr-airstrike-civilian-harm-2018'),
  records.get('africom-historical-31420-2018-12-08-basra'),
  records.get('africom-historical-31409-2018-11-29-al-uwaynat'),
  records.get('al-jinah-mosque-us-airstrike-2017'),
  records.get('yakla-yemen-seal-raid-2017'),
  records.get('africom-29815-2017-08-16'),
  records.get('tongo-tongo-ambush-2017'),
  records.get('sabratha-american-airstrike-2016'),
  records.get('boz-qandahari-spooky43-air-support-2016'),
  records.get('kunduz-msf-hospital-us-gunship-attack-2015'),
  records.get('khorasan-opening-strikes-syria-2014-09-22'),
  records.get('nav11-2013-01-15-operation-new-hope-at-kajaki'),
  records.get('nav11-2013-02-27-operation-psarlay-taba'),
  records.get('nav11-2012-07-16-rappahannock-firing-on-a-civilian-fishing-boat'),
  records.get('unified-protector-us-participation-2011'),
  records.get('uruzgan-civilian-convoy-attack-2010'),
  records.get('farah-gerani-air-strikes-2009'),
  records.get('azizabad-american-air-support-2008'),
  records.get('modern-gap-somalia-ac130-jan7-2007'),
  records.get('mahmudiyah-al-janabi-family-killings-2006'),
  records.get('nav01-2005-11-19-haditha-patrol-bombing-and-civilian-killings'),
  records.get('first-battle-of-fallujah-2004'),
  records.get('second-battle-of-fallujah'),
  records.get('operation-iraqi-freedom-2003'),
  records.get('hazer-qadam-compound-raid-2002'),
  records.get('pentagon-attack-september11-2001'),
  records.get('nav91-2000-10-12-bomb-boat-attack-on-cole-at-aden'),
  records.get('modern-gap-zamboanga-bombing-2002'),
  records.get('modern-gap-cobra-lightning-2005'),
  records.get('modern-gap-squeeze-play-2005'),
  records.get('modern-gap-uscybercom-initial-capability-2010'),
  records.get('operation-southern-watch-1992'),
  records.get('operation-northern-watch-1997'),
  records.get('operation-joint-forge-1998'),
  records.get('chinese-embassy-belgrade-bombing-1999'),
  records.get('nav91-1998-08-07-nairobi-embassy-bombing-and-marine-guard-casualties'),
  records.get('onondaga-state-police-dispersal-1997'),
  records.get('khobar-towers-bombing-1996'),
  records.get('oklahoma-city-murrah-bombing-1995'),
  records.get('nav91-1994-09-24-cap-haitien-central-police-station-shooting'),
  records.get('battle-of-mogadishu'),
  records.get('ruby-ridge-armed-standoff-1992'),
  records.get('amiriyah-al-firdos-shelter-bombing-1991'),
  records.get('ganienkeh-police-cordon-1990'),
  records.get('operation-just-cause'),
  records.get('ph-heitman-0668-1900-01-01'),
  records.get('cuba-first-military-government-1898-1902'),
  records.get('nav-1902-01-19-samar-porter-executions'),
  records.get('phil-bud-dajo-1906'),
  records.get('ludlow-battle-massacre-1914'),
  records.get('meuse-argonne-offensive'),
  records.get('tulsa-race-massacre-1921'),
  records.get('bonus-army-expulsion-1932'),
  records.get('ww2nav-1941-12-08-defense-of-wake-island'),
  records.get('bataan-death-march-1942'),
  records.get('japanese-american-military-removal-1942'),
  records.get('tule-lake-army-control-1943'),
  records.get('ww2-dec27-31-lampang-1943-12-31'),
  records.get('wwii-aaf-u-s-bombing-of-the-auschwitz-monowitz-industrial-complex-1944-08-20'),
  records.get('wwii-aaf-atomic-bombing-of-hiroshima-1945-08-06'),
  records.get('no-gun-ri-massacre-1950'),
  records.get('korea-usaf-usaf-bombing-of-toksan-dam-1953-05-13'),
  records.get('little-rock-federal-military-protection-1957'),
  records.get('selma-bloody-sunday-1965'),
  records.get('my-lai-four-massacre-1968'),
  records.get('kent-state-shootings-1970'),
  records.get('wounded-knee-armed-standoff-1973'),
  records.get('operation-babylift-1975'),
  records.get('nav76-1983-10-23-beirut-marine-barracks-bombing'),
  records.get('nav76-1988-07-03-uss-vincennes-shoots-down-iran-air-flight-655'),
  records.get('just-cause-usaf-opening-air-operation-1989'),
  records.get('postnav-1951-11-06-soviet-fighters-shoot-down-a-vp-6-neptune'),
  records.get('postnav-1952-07-31-chinese-fighters-attack-a-vp-731-mariner'),
  records.get('postnav-1952-08-27-sarsi-sunk-by-a-mine'),
  records.get('nav91-1993-01-17-navy-tomahawk-strike-on-the-zaafaraniyah-facility'),
  records.get('r4-1775-boston-light-july20'),
  records.get('r4-1775-boston-light-july31'),
  records.get('nj-acquackanonk-1776-11-21'),
  records.get('inventory-sc-hanging-rock-2-1780-08-06'),
  records.get('washington-resigns-commission'),
  records.get('ww2-jan01-07-herring-nagoya-maru-1944-01-01'),
  records.get('saidor-army-landing-1944'),
  records.get('ww2-jan01-07-pt145-1944-01-04'),
  records.get('ww2-jan01-07-piva-cape-st-george-1944-01-07'),
  records.get('wwii-cervaro-1944'),
  records.get('ww2marine-1944-01-14-capture-and-defense-of-hill-660'),
  records.get('ww2-jan08-14-pommern-bay-1944-01-07'),
  records.get('ww2-jan08-14-tobera-1944-01-09'),
  records.get('ww2-jan08-14-yms127-1944-01-10'),
  records.get('ww2-jan08-14-shingle-final-1944-01-12'),
  records.get('ww2-jan08-14-tarung-last-1944-01-13'),
  records.get('ww2-jan08-14-simpson-harbor-1944-01-14'),
  havana,
];
assert(reviewedRecords.every(event => event && event.summary && event.sources.length));
assert.match(reviewedRecords[0].summary, /Four Oregon Army National Guard helicopters/);
assert.match(reviewedRecords[1].summary, /four people[\s\S]*Just Security lists three/);
assert.match(reviewedRecords[2].summary, /transfer[\s\S]*planned/);
assert.match(reviewedRecords[3].summary, /two initial survivors[\s\S]*did not establish that the two were recovered/);
assert.match(reviewedRecords[4].summary, /six initial survivors[\s\S]*had not confirmed a later rescue/);
assert.match(reviewedRecords[5].summary, /three initial survivors[\s\S]*one survivor and two deaths[\s\S]*had not established/);
assert.match(reviewedRecords[6].summary, /Reuters[\s\S]*12 wounded[\s\S]*Associated Press[\s\S]*15/);
assert.match(reviewedRecords[7].summary, /six soldiers killed[\s\S]*four/);
assert.match(reviewedRecords[8].summary, /April 2[\s\S]*April 4[\s\S]*April 3[\s\S]*April 5/);
assert.match(reviewedRecords[9].summary, /reasonable grounds to attribute the strike to the United States[\s\S]*death tolls vary/);
assert.match(reviewedRecords[10].summary, /two people killed and one initial survivor[\s\S]*survivor had not been found/);
assert.match(reviewedRecords[11].summary, /did not establish the month or day/);
assert.match(reviewedRecords[12].summary, /eight people went overboard[\s\S]*without recovering them[\s\S]*does not establish each person/);
assert.match(reviewedRecords[13].summary, /One member died the following day[\s\S]*seriously injured[\s\S]*charges remain allegations/);
assert.match(reviewedRecords[14].summary, /four vessels[\s\S]*14 people[\s\S]*one initial survivor[\s\S]*missing person presumed dead/);
assert.match(reviewedRecords[15].summary, /October 24[\s\S]*October 23 or 24/);
assert.equal(reviewedRecords[15].startDate, '2025-10-23');
assert.equal(reviewedRecords[15].endDate, '2025-10-24');
assert.match(reviewedRecords[16].summary, /alleged[\s\S]*family[\s\S]*complaint/);
assert.match(reviewedRecords[17].summary, /11 people[\s\S]*second strike[\s\S]*two people survived/);
assert.match(reviewedRecords[18].summary, /no U.S. or Qatari casualties[\s\S]*one Iranian missile struck the base/);
assert.match(reviewedRecords[19].summary, /Airwars[\s\S]*224 civilian deaths[\s\S]*ceasefire/);
assert.match(reviewedRecords[20].summary, /several airstrikes[\s\S]*May 11[\s\S]*did not disclose a casualty count/);
assert.match(reviewedRecords[21].summary, /February 21 and 22[\s\S]*three operatives[\s\S]*combined action/);
assert.match(reviewedRecords[22].summary, /January 2–3[\s\S]*capture of an ISIS attack-cell leader/);
assert.match(reviewedRecords[23].summary, /initially reported missiles and rockets[\s\S]*unguided ballistic rockets/);
assert.match(reviewedRecords[24].summary, /two civilians[\s\S]*later assessed/);
assert.match(reviewedRecords[25].summary, /Airwars[\s\S]*coalition later assessed/);
assert.match(reviewedRecords[26].summary, /civilian[\s\S]*misidentified/);
assert.match(reviewedRecords[27].summary, /child[\s\S]*shattered glass/);
assert.match(reviewedRecords[28].summary, /surveillance[\s\S]*China said/);
assert.match(reviewedRecords[29].summary, /civilian deaths[\s\S]*differing/);
assert.match(reviewedRecords[30].summary, /displaced[\s\S]*children/);
assert.match(reviewedRecords[31].summary, /reports that two civilians[\s\S]*unsubstantiated/);
assert.match(reviewedRecords[32].summary, /ten civilians[\s\S]*seven children[\s\S]*mistaken/);
assert.match(reviewedRecords[33].summary, /13 U.S.[\s\S]*Afghan civilians[\s\S]*one bomber/);
assert.match(reviewedRecords[34].summary, /later[\s\S]*differ/);
assert.match(reviewedRecords[35].summary, /one strike with two engagements[\s\S]*likely injured three civilians/);
assert.match(reviewedRecords[36].summary, /report that a civilian was killed[\s\S]*unsubstantiated/);
assert.match(reviewedRecords[37].summary, /one civilian was killed and three others were injured/);
assert.match(reviewedRecords[38].summary, /injured two civilians/);
assert.match(reviewedRecords[39].summary, /Guard bullet killed McAtee[\s\S]*declined charges/);
assert.match(reviewedRecords[40].summary, /two civilians were likely killed and three injured/);
assert.match(reviewedRecords[41].summary, /three people killed were civilians[\s\S]*disputed/);
assert.match(reviewedRecords[42].summary, /four civilians killed and 15 injured[\s\S]*higher civilian-harm allegations/);
assert.match(reviewedRecords[43].summary, /two civilians were killed/);
assert.match(reviewedRecords[44].summary, /one civilian and injured another[\s\S]*correspondence require further verification/);
assert.match(reviewedRecords[45].summary, /disputing the victims’ identities[\s\S]*unsubstantiated/);
assert.match(reviewedRecords[46].summary, /38 people killed[\s\S]*one civilian likely killed/);
assert.match(reviewedRecords[47].summary, /civilians[\s\S]*estimates differ/);
assert.match(reviewedRecords[48].summary, /seven civilians killed[\s\S]*connection[\s\S]*uncertain/);
assert.match(reviewedRecords[49].summary, /Four U.S. and four Nigerien soldiers were killed/);

// Preserve source attribution, casualty uncertainty and the corrected year of the Psarlay Taba record.
assert.match(records.get('sabratha-american-airstrike-2016').summary, /Serbian officials[\s\S]*Pentagon said it had no evidence/);
assert.match(records.get('boz-qandahari-spooky43-air-support-2016').summary, /UNAMA[\s\S]*32 civilians killed and 36 injured/);
assert.match(records.get('kunduz-msf-hospital-us-gunship-attack-2015').summary, /MSF reported[\s\S]*42 people/);
assert.match(records.get('nav11-2012-07-16-rappahannock-firing-on-a-civilian-fishing-boat').summary, /Navy said[\s\S]*survivors said/);
assert.match(records.get('farah-gerani-air-strikes-2009').summary, /U.S. inquiry[\s\S]*26 civilian deaths[\s\S]*Afghan government inquiry[\s\S]*140/);
assert.match(records.get('azizabad-american-air-support-2008').summary, /33 civilian deaths[\s\S]*about 90/);
assert.match(records.get('hazer-qadam-compound-raid-2002').summary, /sixteen Afghans[\s\S]*released the detainees/);
assert.match(records.get('nav91-2000-10-12-bomb-boat-attack-on-cole-at-aden').summary, /Seventeen sailors[\s\S]*37 wounded[\s\S]*totals vary/);
assert.equal(records.get('nav11-2013-02-27-operation-psarlay-taba').startDate, '2012');
assert.equal(records.get('nav11-2013-02-27-operation-psarlay-taba').endDate, null);
assert.match(records.get('ph-heitman-0668-1900-01-01').summary, /OCR[\s\S]*need comparison[\s\S]*unverified/);
assert.match(records.get('phil-bud-dajo-1906').summary, /women and children[\s\S]*not everyone/);
assert.match(records.get('nav-1902-01-19-samar-porter-executions').summary, /executed without trial/);
assert.match(records.get('japanese-american-military-removal-1942').summary, /Ancestry and incarceration did not establish/);
assert.match(records.get('no-gun-ri-massacre-1950').summary, /civilian refugees[\s\S]*dispute/);
assert.match(records.get('my-lai-four-massacre-1968').summary, /unarmed Vietnamese civilians[\s\S]*estimates vary/);
assert.match(records.get('postnav-1951-11-06-soviet-fighters-shoot-down-a-vp-6-neptune').summary, /ten crew members were killed/);
assert.match(records.get('postnav-1952-07-31-chinese-fighters-attack-a-vp-731-mariner').summary, /two killed and two wounded/);
assert.match(records.get('postnav-1952-08-27-sarsi-sunk-by-a-mine').summary, /Army history reports four killed[\s\S]*Navy loss table lists two/);
assert(records.get('nav91-1993-01-17-navy-tomahawk-strike-on-the-zaafaraniyah-facility').sources.some(source => source.url.includes('la-xpm-1993-01-19-mn-1650-story.html')));
assert(records.get('nav91-1994-09-24-cap-haitien-central-police-station-shooting').sources.some(source => source.url.includes('la-xpm-1994-09-30-mn-44873-story.html')));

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
    const firstListed = page.locator('.archive-year-records li').first();
    const firstListedId = (await firstListed.locator('a').getAttribute('href')).split('/')[2];
    assert.equal(await firstListed.locator('.archive-record-summary').textContent(), records.get(firstListedId).summary);
    assert(await firstListed.locator('.archive-record-summary').isVisible());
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

    const year = await page.goto(base + 'years/2026/', { waitUntil: 'load' });
    assert(year.ok());
    const example = page.locator('.archive-year-records li').filter({ has: page.locator('a[href="/records/' + first2026Record.id + '/"]') });
    assert.equal(await example.locator('.archive-record-summary').textContent(), first2026Record.summary);
    assert(await example.locator('.archive-record-summary').isVisible());

    await page.goto(base + 'years/2026/page/5/', { waitUntil: 'load' });
    const cubaCard = page.locator('.archive-year-records li').filter({has: page.locator('a[href="/records/' + havana.id + '/"]')});
    assert.equal(await cubaCard.locator('.archive-record-summary').textContent(), havana.summary);

    const year2000 = await page.goto(base + 'years/2000/', { waitUntil: 'load' });
    assert(year2000.ok());
    for (const id of ['operation-southern-watch-1992', 'operation-northern-watch-1997', 'operation-joint-forge-1998']) {
      const item = page.locator('.archive-year-records li').filter({ has: page.locator('a[href="/records/' + id + '/"]') });
      assert.equal(await item.locator('.archive-record-summary').textContent(), records.get(id).summary);
      assert(await item.locator('.archive-record-summary').isVisible());
    }

    for (const [year, id] of [[1999, 'chinese-embassy-belgrade-bombing-1999'], [1991, 'amiriyah-al-firdos-shelter-bombing-1991'], [1990, 'ganienkeh-police-cordon-1990'], [1990, 'operation-just-cause'], [1900, 'ph-heitman-0668-1900-01-01'], [1902, 'nav-1902-01-19-samar-porter-executions'], [1906, 'phil-bud-dajo-1906'], [1914, 'ludlow-battle-massacre-1914'], [1921, 'tulsa-race-massacre-1921'], [1932, 'bonus-army-expulsion-1932'], [1942, 'japanese-american-military-removal-1942'], [1943, 'tule-lake-army-control-1943'], [1944, 'wwii-aaf-u-s-bombing-of-the-auschwitz-monowitz-industrial-complex-1944-08-20'], [1945, 'wwii-aaf-atomic-bombing-of-hiroshima-1945-08-06'], [1950, 'no-gun-ri-massacre-1950'], [1968, 'my-lai-four-massacre-1968'], [1975, 'operation-babylift-1975'], [1988, 'nav76-1988-07-03-uss-vincennes-shoots-down-iran-air-flight-655']]) {
      const rows = [...records.values()].filter(e => Number(e.startDate.slice(0, 4)) <= year && Number((e.endDate || e.startDate).slice(0, 4)) >= year);
      rows.sort((a, b) => Number(a.startDate.slice(0, 4)) - Number(b.startDate.slice(0, 4)) || Number(a.startDate.length === 4) - Number(b.startDate.length === 4) || a.startDate.localeCompare(b.startDate, 'en') || a.title.localeCompare(b.title, 'en') || a.id.localeCompare(b.id, 'en'));
      const index = rows.findIndex(e => e.id === id); assert(index >= 0, id);
      const number = Math.floor(index / 75) + 1;
      const response = await page.goto(base + 'years/' + year + '/' + (number === 1 ? '' : 'page/' + number + '/'), { waitUntil: 'load' });
      assert(response.ok());
      const item = page.locator('.archive-year-records li').filter({ has: page.locator('a[href="/records/' + id + '/"]') });
      assert.equal(await item.locator('.archive-record-summary').textContent(), records.get(id).summary);
      assert(await item.locator('.archive-record-summary').isVisible());
    }

    const corrected2012 = await page.goto(base + 'years/2012/', { waitUntil: 'load' });
    assert(corrected2012.ok());
    const correctedLink = page.locator('.archive-year-records a[href="/records/nav11-2013-02-27-operation-psarlay-taba/"]');
    assert(await correctedLink.isVisible());
    const corrected2013 = await page.goto(base + 'years/2013/', { waitUntil: 'load' });
    assert(corrected2013.ok());
    assert.equal(await page.locator('.archive-year-records a[href="/records/nav11-2013-02-27-operation-psarlay-taba/"]').count(), 0);

    const harlem = await page.goto(base + 'records/battle-of-harlem-heights/', { waitUntil: 'load' });
    assert(harlem.ok());
    assert.equal(await page.locator('#record-sources a').first().getAttribute('href'),
      'https://www.nps.gov/articles/000/primus-hall-story-map.htm');
    assert(await page.getByRole('heading', { name: 'Cite this record', exact: true }).isVisible());

    // All current records have sources. Exercise the no-source rendering with
    // a generated, intercepted fixture rather than publishing a fake record.
    const fixture = { ...records.get('battle-of-harlem-heights'), id: 'accessibility-unsourced-fixture',
      title: 'Unsourced record accessibility fixture', sources: [], researchNotes: [], parentId: null };
    const fixtureUrl = base + 'records/accessibility-unsourced-fixture/';
    const fixtureHtml = recordPage(fixture, new Map([[fixture.id, fixture]]), new Map(),
      { origin: 'https://' + fs.readFileSync(path.join(__dirname, '..', 'CNAME'), 'utf8').trim(), siteName: 'American Military Record' });
    await page.route(fixtureUrl, route => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fixtureHtml }));
    const missing = await page.goto(fixtureUrl, { waitUntil: 'load' });
    assert(missing.ok());
    assert(await page.getByText('No reference is attached to this starter record yet.').isVisible());
    assert.equal(await page.locator('#record-sources a').count(), 0);
    assert(await page.getByRole('heading', { name: 'Cite this record', exact: true }).isVisible());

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
      if (event === havana) {
        const jump = page.locator('a[href="#sources-claims"]');
        if (touch) await jump.tap();
        else { await jump.focus(); await page.keyboard.press('Enter'); }
        await page.waitForURL(base + 'records/' + event.id + '/#sources-claims');
        assert.deepEqual(await page.locator('#record-sources h3').allTextContents(), event.sourceSections.map(s => s.heading));
        assert.deepEqual(await page.locator('#record-sources a').evaluateAll(links => links.map(a => a.href)), event.sources.map(s => s.url));
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement.href), event.sources.find(s => s.section === 'claims').url);
      }
      assert(await page.getByRole('heading', { name: 'Cite this record', exact: true }).isVisible());
    }
  } finally {
    await context.close();
  }
}

async function verifyRenderedContrast(page, locator, label) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await locator.scrollIntoViewIfNeeded();
  const color = await locator.evaluate(node => getComputedStyle(node).color);
  const match = color.match(/^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/);
  assert(match, label + ' needs an opaque text color for the contrast check');
  await locator.evaluate(node => node.setAttribute('data-contrast-review', ''));
  let overlay;
  try {
    const foreground = await locator.screenshot({ animations: 'disabled' });
    overlay = await page.addStyleTag({ content: '[data-contrast-review], [data-contrast-review] * { -webkit-text-fill-color: var(--review-fill) !important; text-shadow: none !important; caret-color: transparent !important; }' });
    async function sample(fill) {
      await overlay.evaluate((el, value) => el.sheet.cssRules[0].style.setProperty('--review-fill', value), fill);
      return (await locator.screenshot({ animations: 'disabled' })).toString('base64');
    }
    const background = await sample('transparent');
    const black = await sample('black');
    const white = await sample('white');
    const result = await page.evaluate(async ({ foreground, background, black, white, ink }) => {
      async function pixels(value) {
        const image = new Image(); image.src = 'data:image/png;base64,' + value; await image.decode();
        const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d', { willReadFrequently: true }); context.drawImage(image, 0, 0);
        return { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data };
      }
      const [a, b, dark, light] = await Promise.all([foreground, background, black, white].map(pixels));
      if ([b, dark, light].some(image => image.width !== a.width || image.height !== a.height)) throw Error('Contrast screenshot dimensions changed');
      const linear = value => { value /= 255; return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4; };
      const luminance = value => .2126 * linear(value[0]) + .7152 * linear(value[1]) + .0722 * linear(value[2]);
      const inkLuminance = luminance(ink); let minimum = Infinity, count = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        // Small glyphs may have no fully covered pixels. Black and white
        // renders reveal coverage per channel at the same pixel. Recover
        // the ink color and require the same match as for solid strokes.
        let distance = 0, recoveredDistance = 0, difference = 0;
        for (let j = 0; j < 3; j++) {
          const k = i + j;
          const coverage = (light.data[k] - dark.data[k]) / 255;
          distance += (a.data[k] - ink[j]) ** 2;
          difference += (a.data[k] - b.data[k]) ** 2;
          recoveredDistance += coverage >= 0.4 ? ((a.data[k] - dark.data[k]) / coverage - ink[j]) ** 2 : Infinity;
        }
        if (Math.min(distance, recoveredDistance) < 25 ** 2 && difference > 35 ** 2) {
          const backgroundLuminance = luminance([b.data[i], b.data[i+1], b.data[i+2]]);
          minimum = Math.min(minimum, (Math.max(inkLuminance, backgroundLuminance) + .05) / (Math.min(inkLuminance, backgroundLuminance) + .05));
          count++;
        }
      }
      return { minimum, count };
    }, { foreground: foreground.toString('base64'), background, black, white, ink: match.slice(1).map(Number) });
    assert(result.count >= 3, label + ' contrast could not be measured from rendered text');
    assert(result.minimum >= 4.5, label + ' needs 4.5:1 contrast; measured ' + result.minimum.toFixed(2) + ':1');
  } finally {
    if (overlay) await overlay.evaluate(node => node.remove());
    await locator.evaluate(node => node.removeAttribute('data-contrast-review'));
  }
}

async function verifyEnhancedRecord(browser, base, width, touch = false) {
  const page = await browser.newPage({
    viewport: { width, height: 850 }, hasTouch: touch, reducedMotion: 'reduce', serviceWorkers: 'block',
    acceptDownloads: true,
  });
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(25000);
  try {
    await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    // Check both sides of the contrast threshold with small, smoothed text.
    await page.setContent('<body style="background:white;font:9px Arial,sans-serif"><span style="color:#505b4e">Listed for research</span><span style="color:#999">Listed for research</span></body>');
    await verifyRenderedContrast(page, page.locator('span').first(), 'Dark reference label');
    await assert.rejects(verifyRenderedContrast(page, page.locator('span').last(), 'Pale reference label'),
      /Pale reference label needs 4\.5:1 contrast/);
    await page.goto(base + '#year=2026', { waitUntil: 'load' });
    const firstCard = page.locator('#record-list article.record').first();
    const firstLink = firstCard.getByRole('link', { name: first2026Record.title });
    await firstLink.waitFor();
    assert.equal(await firstCard.getByRole('link', { name: first2026Record.title + ' — Jan 1, 2026', exact: true }).count(), 1);
    assert.equal(await firstCard.locator('.record-summary').textContent(), first2026Record.summary);
    assert(await firstCard.locator('.record-summary').isVisible());
    assert.equal(await firstLink.getAttribute('href'), '/records/' + first2026Record.id + '/');
    for (const selector of ['.record-date', '.record-conflict', '.record-tag']) {
      await verifyRenderedContrast(page, firstCard.locator(selector), selector + ' at ' + width + 'px');
    }
    await firstLink.focus();
    await page.keyboard.press('Enter');
    const firstDialog = page.getByRole('dialog', { name: first2026Record.title, exact: true });
    await firstDialog.waitFor();
    assert.equal(await firstDialog.locator('.detail-summary').first().textContent(), first2026Record.summary);
    await page.keyboard.press('Escape');
    await firstDialog.waitFor({ state: 'hidden' });
    assert.equal(await firstLink.evaluate(node => document.activeElement === node), true, 'Focus should return to the card title');
    await firstCard.locator('.record-summary').scrollIntoViewIfNeeded();
    const descriptionReceivesPointer = await firstCard.locator('.record-summary').evaluate(node => {
      const box = node.getBoundingClientRect();
      const target = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return target === node || node.contains(target);
    });
    assert(descriptionReceivesPointer, 'Description text should remain selectable');
    const description = firstCard.locator('.record-summary');
    if (!touch && width >= 1000) {
      const drag = await description.evaluate(node => {
        const text = node.firstChild, range = document.createRange();
        if (!text || text.nodeType !== Node.TEXT_NODE || text.length < 12) throw Error('Missing selectable summary text');
        range.setStart(text, 0); range.setEnd(text, 1); const first = range.getBoundingClientRect();
        range.setStart(text, 10); range.setEnd(text, 11); const last = range.getBoundingClientRect();
        return { x1: first.left + 1, y1: first.top + first.height / 2, x2: last.right - 1, y2: last.top + last.height / 2 };
      });
      await page.mouse.move(drag.x1, drag.y1); await page.mouse.down();
      await page.mouse.move(drag.x2, drag.y2, { steps: 8 }); await page.mouse.up();
      assert((await page.evaluate(() => window.getSelection().toString())).length > 0, 'Dragging over a description should select text');
      assert.equal(await firstDialog.isVisible(), false, 'Selecting description text must not open the record');
      await page.evaluate(() => window.getSelection().removeAllRanges());
    }
    if (touch) await description.tap(); else await description.click();
    await firstDialog.waitFor({ timeout: 3000 });
    if (touch) await firstDialog.getByRole('button', { name: 'Close entry' }).tap(); else await page.keyboard.press('Escape');
    await firstDialog.waitFor({ state: 'hidden' });
    assert.equal(await firstLink.evaluate(node => document.activeElement === node), true, 'Focus should return after opening a description');
    const arrow = firstCard.locator('.record-arrow');
    await arrow.scrollIntoViewIfNeeded();
    const arrowBox = await arrow.boundingBox();
    if (touch) await page.touchscreen.tap(arrowBox.x + arrowBox.width / 2, arrowBox.y + arrowBox.height / 2);
    else await page.mouse.click(arrowBox.x + arrowBox.width / 2, arrowBox.y + arrowBox.height / 2);
    await firstDialog.waitFor();
    await page.keyboard.press('Escape');
    await firstDialog.waitFor({ state: 'hidden' });

    const development = page.locator('.category-tab[data-view="development"]');
    const developmentBox = await development.boundingBox();
    assert(developmentBox.x >= 0 && developmentBox.x + developmentBox.width <= width, 'Development filter should remain within the viewport');
    await development.focus();
    await page.keyboard.press('Enter');
    assert.equal(await development.getAttribute('aria-pressed'), 'true');
    await page.locator('.category-tab[data-view="all"]').focus();
    await page.keyboard.press('Enter');

    await page.locator('#search').fill('Hagen Fire');
    const filtered = page.locator('#record-list article.record').first();
    assert.equal(await filtered.locator('.record-summary').textContent(), reviewedRecords[0].summary);
    assert(await filtered.locator('.record-summary').isVisible());

    await page.goto(base + '#year=2026&page=2', { waitUntil: 'load' });
    const paged = page.locator('#record-list article.record').first();
    const pagedLink = paged.locator('a[data-entry]');
    await pagedLink.waitFor();
    const pagedRecord = records.get(await pagedLink.getAttribute('data-entry'));
    assert(pagedRecord);
    assert.equal(await paged.locator('.record-summary').textContent(), pagedRecord.summary);

    await page.goto(base + '#year=2000', { waitUntil: 'load' });
    for (const id of ['operation-southern-watch-1992', 'operation-northern-watch-1997', 'operation-joint-forge-1998']) {
      const item = page.locator('#record-list article.record').filter({ has: page.locator('a[data-entry="' + id + '"]') });
      await item.locator('.record-summary').waitFor();
      assert.equal(await item.locator('.record-summary').textContent(), records.get(id).summary);
      assert(await item.locator('.record-summary').isVisible());
    }

    for (const hash of ['#year=2012', '#year=2012&page=2']) {
      await page.goto(base + hash, { waitUntil: 'load' });
      await page.locator('#record-list a[data-entry]').first().waitFor();
      const sourceToggle = page.locator('#year-research > details > summary');
      await sourceToggle.waitFor();
      if (!await page.locator('#year-research > details').evaluate(node => node.open)) {
        await sourceToggle.focus();
        await page.keyboard.press('Enter');
      }
      const publisher = page.locator('#year-research .source-kind').filter({ hasText: 'medcoeckapwstorprd01.blob.core.usgovcloudapi.net' });
      await publisher.waitFor();
      assert(await publisher.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'Long source publisher should wrap within the panel');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Year sources should not cause page-wide overflow');
    }

    await page.goto(base + '#year=1991&page=4', { waitUntil: 'load' });
    const longTitle = page.locator('#record-list a[data-entry="task-force-iron-counterreconnaissance-1991"]');
    await longTitle.waitFor();
    assert(await longTitle.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'Long record titles should wrap within their cards');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Long record titles should not cause page-wide overflow');
    await longTitle.focus();
    await page.keyboard.press('Enter');
    const longTitleDialog = page.locator('#entry-dialog[open]');
    await longTitleDialog.waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'The record dialog should not cause page-wide overflow');
    assert(await longTitleDialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'Long record titles should wrap inside the dialog');
    await page.keyboard.press('Escape');
    await longTitleDialog.waitFor({ state: 'hidden' });
    assert(await longTitle.evaluate(node => document.activeElement === node), 'Focus should return to the long record title');
    const longTitleSources = page.locator('#year-research > details > summary');
    await longTitleSources.focus();
    if (!await page.locator('#year-research > details').evaluate(node => node.open)) await page.keyboard.press('Enter');
    await page.locator('#year-research > details[open] .year-sources').waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Year sources should not cause page-wide overflow');

    await page.goto(base + '#year=1901&page=10', { waitUntil: 'load' });
    const longDialogTitle = page.locator('#record-list a[data-entry="phil-batangas-concentration-1901-1902"]');
    await longDialogTitle.waitFor();
    await longDialogTitle.focus();
    await page.keyboard.press('Enter');
    const longDialog = page.locator('#entry-dialog[open]');
    await longDialog.waitFor();
    assert(await longDialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'Long headings should not overflow the record dialog');
    const dialogHeader = await longDialog.evaluate(node => {
      const label = node.querySelector('.eyebrow'), close = node.querySelector('.dialog-close');
      const labelBox = label.getBoundingClientRect(), closeBox = close.getBoundingClientRect();
      return { textRight: labelBox.right - parseFloat(getComputedStyle(label).paddingRight), textTop: labelBox.top, closeLeft: closeBox.left, closeBottom: closeBox.bottom };
    });
    assert(dialogHeader.textRight <= dialogHeader.closeLeft - 2 || dialogHeader.textTop >= dialogHeader.closeBottom, 'Dialog label should not run under its close control');
    await page.keyboard.press('Escape');
    await longDialog.waitFor({ state: 'hidden' });
    assert(await longDialogTitle.evaluate(node => document.activeElement === node), 'Focus should return after closing the record dialog');

    await page.goto(base + '#year=2009', { waitUntil: 'load' });
    await page.locator('#search').fill('Uzbin Valley partnered-patrol ambush');
    const recordWithSources = page.locator('#record-list a[data-entry="fourth-gap-uzbin-nagel-patrol-2009-07-29"]');
    await recordWithSources.waitFor();
    await recordWithSources.focus();
    await page.keyboard.press('Enter');
    const sourcesDialog = page.locator('#entry-dialog[open]');
    await sourcesDialog.waitFor();
    const sourceLinks = sourcesDialog.locator('.source-list a');
    assert((await sourceLinks.count()) >= 2, 'The regression record should retain its sources');
    for (const link of await sourceLinks.all()) {
      const box = await link.boundingBox();
      assert(box && box.width >= 24 && box.height >= 24, 'Record source links should have a 24 CSS pixel target');
    }
    await page.keyboard.press('Escape');
    await sourcesDialog.waitFor({ state: 'hidden' });
    assert(await recordWithSources.evaluate(node => document.activeElement === node), 'Focus should return to the record after closing its sources');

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

    await page.goto(base + '#year=2026', { waitUntil: 'load' });
    const contextLink = page.locator('#havana-update a');
    await contextLink.waitFor();
    assert.equal(await contextLink.getAttribute('href'), '/records/' + havana.id + '/');
    await page.goto(base + '#year=2026&page=14', { waitUntil: 'load' });
    const havanaLink = page.locator('#record-list a[data-entry="' + havana.id + '"]');
    await havanaLink.waitFor();
    await havanaLink.focus();
    if (touch) await havanaLink.tap(); else await page.keyboard.press('Enter');
    const havanaDialog = page.getByRole('dialog', { name: havana.title, exact: true });
    await havanaDialog.waitFor();
    assert.equal(await havanaDialog.locator('.detail-summary').first().textContent(), havana.summary);
    assert.deepEqual(await havanaDialog.locator('#detail-sources h4').allTextContents(), havana.sourceSections.map(s => s.heading));
    assert.deepEqual(await havanaDialog.locator('#detail-sources a').evaluateAll(links => links.map(a => a.href)), havana.sources.map(s => s.url));
    assert(await havanaDialog.locator('#detail-sources a').evaluateAll(links => links.every(a => {
      const bounds = a.getBoundingClientRect();
      return bounds.width >= 24 && bounds.height >= 24;
    })), 'The Havana source links need a 24 CSS pixel target');
    const jump = havanaDialog.locator('[data-topic="claims"]');
    if (touch) await jump.tap();
    else { await jump.focus(); await page.keyboard.press('Enter'); }
    assert.equal(await page.evaluate(() => document.activeElement.id), 'detail-claims');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.href), havana.sources.find(s => s.section === 'claims').url);
    // A close event can still be queued when a new record link is followed.
    await page.evaluate(id => {
      document.querySelector('#entry-dialog').close();
      location.hash = 'year=2026&entry=' + id;
    }, referenceRecord.id);
    await recentDialog.waitFor();
    assert(page.url().endsWith('&entry=' + referenceRecord.id));
    await page.keyboard.press('Escape');
    await recentDialog.waitFor({ state: 'hidden' });
    await page.goto(base + '#year=2026', { waitUntil: 'load' });
    const enlargedCard = page.locator('#record-list article.record').first();
    await enlargedCard.locator('.record-summary').waitFor();
    await page.addStyleTag({ content: 'html { font-size: 200% !important; } * { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }' });
    const reading = await enlargedCard.locator('.record-summary').evaluate(node => {
      const box = node.getBoundingClientRect(), next = node.nextElementSibling.getBoundingClientRect();
      const overflowNodes = [...document.querySelectorAll('body *')].filter(item => item.getBoundingClientRect().right > innerWidth + 1).slice(0, 8).map(item => ({ tag: item.tagName, id: item.id, className: typeof item.className === 'string' ? item.className : '', right: Math.round(item.getBoundingClientRect().right) }));
      return { text: node.innerText, fontSize: parseFloat(getComputedStyle(node).fontSize), pageWidth: document.documentElement.scrollWidth, viewport: innerWidth, contentWidth: node.scrollWidth, containerWidth: node.clientWidth, overlapsNext: next.top < box.bottom, overflowNodes };
    });
    assert.equal(reading.text, first2026Record.summary);
    assert(reading.fontSize >= 28 && reading.pageWidth <= reading.viewport && reading.contentWidth <= reading.containerWidth && !reading.overlapsNext, 'Enlarged and spaced directory text must remain readable and reflow: ' + JSON.stringify({ width, ...reading }));
    await page.emulateMedia({ forcedColors: 'active' });
    await enlargedCard.locator('a').focus();
    assert.notEqual(await enlargedCard.locator('a').evaluate(node => getComputedStyle(node).outlineStyle), 'none', 'Focused card link needs an outline in forced colors');
  } finally {
    await page.close();
  }
}

async function verifyMobileCard(browser, base) {
  const context = await browser.newContext({
    viewport: { width: 412, height: 839 }, screen: { width: 412, height: 915 },
    deviceScaleFactor: 2.625, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  try {
    await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    for (const year of [1775, 1777, 1781, 1783, 1944, 2026]) {
      await page.goto(base + '#year=' + year, { waitUntil: 'load' });
      const card = page.locator('#record-list article.record').first();
      const link = card.locator('a[data-entry]');
      await link.waitFor();
      const event = records.get(await link.getAttribute('data-entry'));
      assert(event && event.summary);
      assert.equal(await card.locator('.record-summary').textContent(), event.summary);
      assert(await card.locator('.record-summary').isVisible());
      for (const part of ['.record-title', '.record-summary', '.record-arrow']) {
        const target = card.locator(part);
        await target.scrollIntoViewIfNeeded();
        const box = await target.boundingBox();
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        const dialog = page.getByRole('dialog', { name: event.title, exact: true });
        await dialog.waitFor({ timeout: 3000 });
        assert.equal(await dialog.locator('.detail-summary').first().textContent(), event.summary);
        await dialog.getByRole('button', { name: 'Close entry' }).tap();
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(await link.evaluate(node => document.activeElement === node), true, 'Focus should return after a mobile card tap');
      }
    }
  } finally {
    await context.close();
  }
}

async function verifyExtremeZoomReflow(browser, base) {
  for (const width of [220, 234, 240, 280, 320, 375]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    page.setDefaultTimeout(12000);
    try {
      await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      await page.goto(base + '#year=1775', { waitUntil: 'load' });
      const firstLink = page.locator('#record-list a[data-entry]').first();
      await firstLink.waitFor();
      const escapedStats = await page.locator('.archive-strip').evaluate(container => [...container.children].flatMap(card => {
        const box = card.getBoundingClientRect();
        return [...card.children].filter(child => { const item = child.getBoundingClientRect(); return item.left < box.left - 1 || item.right > box.right + 1; }).map(child => child.textContent.trim());
      }));
      assert.equal(escapedStats.length, 0, 'Archive statistics must stay inside their cards at ' + width + 'px: ' + escapedStats.join(', '));
      for (const selector of ['.milestone-stat small', '#collection-index > small', '#collection-milestones > small']) {
        await verifyRenderedContrast(page, page.locator(selector), selector + ' at ' + width + 'px');
      }
      if (width === 375) {
        await page.locator('#collection-milestones').hover();
        await verifyRenderedContrast(page, page.locator('#collection-milestones > small'), 'Milestones tab while hovered');
        await page.locator('.milestone-stat').hover();
        await verifyRenderedContrast(page, page.locator('.milestone-stat small'), 'Milestone shortcut while hovered');
        await page.mouse.move(0, 0);
        await page.keyboard.press('Tab');
        await page.locator('.milestone-stat').focus();
        assert(await page.locator('.milestone-stat').evaluate(node => node.matches(':focus-visible')), 'Milestone shortcut should show keyboard focus');
        await verifyRenderedContrast(page, page.locator('.milestone-stat small'), 'Milestone shortcut with keyboard focus');
      }
      for (const state of ['year', 'all years', 'milestones']) {
        if (state === 'all years') await page.locator('#search-scope').selectOption('all');
        if (state === 'milestones') await page.locator('#collection-milestones').click();
        const layout = await page.evaluate(() => {
          const heading = document.querySelector('.year-heading');
          const headingBox = heading.getBoundingClientRect();
          const elements = ['#year-era', '#active-year', '#year-label', '#prev-year', '#next-year']
            .map(selector => document.querySelector(selector))
            .filter(node => node && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');
          const boxes = elements.map(node => { const r = node.getBoundingClientRect(); return { id: node.id, left: r.left, right: r.right, top: r.top, bottom: r.bottom, overflow: node.scrollWidth - node.clientWidth }; });
          const labels = boxes.filter(box => ['year-era', 'active-year', 'year-label'].includes(box.id));
          const arrows = boxes.filter(box => ['prev-year', 'next-year'].includes(box.id));
          return {
            viewport: innerWidth, page: document.documentElement.scrollWidth,
            clippedLabels: labels.filter(box => box.overflow > 1).map(box => box.id),
            outOfBounds: boxes.filter(box => box.left < headingBox.left - 1 || box.right > headingBox.right + 1 || box.top < headingBox.top - 1 || box.bottom > headingBox.bottom + 1).map(box => box.id),
            overlap: labels.flatMap(label => arrows.filter(arrow => label.left < arrow.right && arrow.left < label.right && label.top < arrow.bottom && arrow.top < label.bottom).map(arrow => label.id + ' / ' + arrow.id)),
          };
        });
        assert(layout.page <= layout.viewport + 1 && !layout.clippedLabels.length && !layout.outOfBounds.length && !layout.overlap.length,
          state + ' must reflow at ' + width + 'px: ' + JSON.stringify(layout));
      }
      await page.goto(base + '#year=1775', { waitUntil: 'load' });
      await firstLink.waitFor(); await firstLink.focus(); await page.keyboard.press('Enter');
      const dialog = page.locator('#entry-dialog[open]'); await dialog.waitFor();
      assert(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'Record details must reflow at ' + width + 'px');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'The record dialog must not widen the page at ' + width + 'px');
      await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
      assert(await firstLink.evaluate(node => document.activeElement === node), 'Focus should return after the enlarged dialog closes');
    } finally {
      await page.close();
    }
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
    await page.waitForURL(/#walkthrough-transcript$/);
    assert.match(page.url(), /#walkthrough-transcript$/);
    assert.equal(await page.getByRole('heading', { level: 3 }).count(), 8);
    assert(await page.getByRole('link', { name: 'PDF page 277' }).isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally {
    await page.close();
  }
}

module.exports = { verifyArchiveJourney, verifyEnhancedRecord, verifyMobileCard, verifyExtremeZoomReflow, verifyPluginWalkthrough };
