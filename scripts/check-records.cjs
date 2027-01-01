'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { recordPath, yearPath, firstYear, pageSize } = require('./build-site.cjs');

const pack = require('./site-pack.cjs').current();
const site = pack ? null : fs.realpathSync(process.argv[2] || '.build/site');
const modules = [
  path.join(__dirname, '..', '.wcag'),
  path.join(os.homedir(), 'Codex Projects', 'Tools', 'WCAG-2.2-AA', '.wcag'),
];
const { parse } = require(require.resolve('parse5', { paths: modules }));
const read = pack ? pack.read : name => fs.readFileSync(path.join(site, name), 'utf8');
const sourceRecords = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'events.json'), 'utf8'));
const origin = 'https://' + read('CNAME').trim();
const events = new Map(sourceRecords.map(event => [recordPath(event.id), event]));
const allYears = new Map();
const recordLinks = new Map();
const outputFiles = new Set(pack ? [...pack.files.keys()].map(name=>name.split('/')[0]) : fs.readdirSync(site));

// The same description feeds the interactive directory, static index and citation page.
// Detect boilerplate across collections, even when the opening sentence varies.
const revolutionaryEndings = new Map();
for (const event of sourceRecords) {
  const year = Number(event.startDate.slice(0, 4));
  if (year < 1775 || year > 1783) continue;
  const sentences = event.summary.trim()
    .replace(/\b(St|Gen|Maj|Col|Capt|Lt|Mr|Mrs|Dr|Ft|Jr|Sr|[A-Z])\. /gu, '$1 ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9“‘])/u);
  assert(sentences.length > 1, `Missing context for ${event.id}`);
  const ending = sentences.at(-1).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  assert(!revolutionaryEndings.has(ending),
    `Repeated closing sentence on ${event.id} and ${revolutionaryEndings.get(ending)}`);
  revolutionaryEndings.set(ending, event.id);
}

for (const name of ['.wcag', '.github', 'scripts', '.git', 'AGENTS.md', '.env', 'README.md']) {
  assert(!outputFiles.has(name), `Internal file in publish output: ${name}`);
}

function attr(node, name) {
  return (node.attrs ?? []).find(attribute => attribute.name === name)?.value;
}

function children(node) {
  return node.childNodes ?? [];
}

function walk(node, visitor) {
  visitor(node);
  for (const child of children(node)) walk(child, visitor);
}

function text(node) {
  return node.nodeName === '#text' ? node.value : children(node).map(text).join('');
}

function within(node, predicate) {
  const collected = [];
  walk(node, child => { if (predicate(child)) collected.push(child); });
  return collected;
}

function checkPage(route, event) {
  const file = route.slice(1) + 'index.html';
  const doc = parse(read(file));
  const links = within(doc, node => node.tagName === 'a');
  const canonicals = within(doc, node => node.tagName === 'link' && attr(node, 'rel') === 'canonical');
  assert.deepEqual(canonicals.map(node => attr(node, 'href')), [origin + route], `Canonical URL in ${route}`);
  assert.equal(within(doc, node => node.tagName === 'main').length, 1, `Landmark in ${route}`);
  const headings = within(doc, node => node.tagName === 'h1');
  assert.equal(headings.length, 1, `Primary heading in ${route}`);
  if (route === '/') {
    const milestones = sourceRecords.filter(event => event.category === 'development').length;
    for (const [id, count] of [['total-entries', sourceRecords.length], ['total-milestones', milestones], ['collection-milestone-count', milestones]]) {
      assert.deepEqual(within(doc, node => attr(node, 'id') === id).map(text), [String(count)], `Homepage count for ${id}`);
    }
  }
  for (const link of links) {
    assert(text(link).trim() || attr(link, 'aria-label'), `Unnamed link at ${route}`);
  }
  if (route !== '/') {
    assert(!within(doc, node => node.tagName === 'script' && attr(node, 'type') !== 'application/ld+json').length,
      `Executable script in static page ${route}`);
  }
  if (route.startsWith('/years/')) {
    for (const list of within(doc, node => attr(node, 'class') === 'archive-year-records')) {
      for (const item of children(list).filter(node => node.tagName === 'li')) {
        const links = within(item, node => node.tagName === 'a');
        assert.equal(links.length, 1, `Record link in ${route}`);
        const indexed = events.get(attr(links[0], 'href'));
        assert(indexed, `Unknown record in ${route}`);
        const summaries = within(item, node => attr(node, 'class') === 'archive-record-summary');
        assert.deepEqual(summaries.map(text), [indexed.summary], `Directory summary for ${indexed.id} in ${route}`);
      }
    }
  }
  if (event) {
    assert.equal(text(headings[0]), event.title, route);
    const summaries = within(doc, node => attr(node, 'class') === 'archive-summary');
    assert.deepEqual(summaries.map(text), [event.summary], `Summary in ${route}`);
    const datetimes = within(doc, node => node.tagName === 'time').map(node => attr(node, 'datetime'));
    assert.deepEqual(datetimes, [event.startDate, event.endDate].filter(Boolean), `Date precision in ${route}`);
    const article = within(doc, node => attr(node, 'id') === 'record')[0];
    assert(article && text(article).includes(event.location), `Location in ${route}`);
    const sources = within(doc, node => attr(node, 'id') === 'record-sources')[0];
    const linkedSources = sources ? within(sources, node => node.tagName === 'a') : [];
    const expected = event.sources.map(source => ({ url: new URL(source.url).href, name: source.title }));
    assert.deepEqual(linkedSources.map(link => ({ url: attr(link, 'href'), name: text(link) })), expected, `Sources in ${route}`);
    if (event.sourceSections?.length) {
      const topics = within(doc, node => attr(node, 'aria-label') === 'Source topics')[0];
      const links = within(topics, node => node.tagName === 'a');
      const sections = within(sources, node => node.tagName === 'section');
      assert.equal(sections.length, event.sourceSections.length, route);
      assert(text(article).includes(event.sourceReview));
      for (const [i, group] of event.sourceSections.entries()) {
        const heading = within(sections[i], node => node.tagName === 'h3')[0];
        assert.equal(attr(links[i], 'href'), '#' + attr(heading, 'id'));
        assert.equal(text(links[i]), group.heading);
        assert.equal(text(heading), group.heading);
        assert.equal(text(within(sections[i], node => node.tagName === 'p')[0]), group.summary);
        assert.deepEqual(within(sections[i], node => node.tagName === 'a').map(a => attr(a, 'href')),
          event.sources.filter(s => s.section === group.id).map(s => new URL(s.url).href));
      }
      assert.equal(attr(links.at(-1), 'href'), '#citation-title');
    }
    if (!expected.length) assert(text(article).includes('No reference is attached'), `Missing source notice in ${route}`);
    const structured = within(doc, node => node.tagName === 'script' && attr(node, 'type') === 'application/ld+json');
    assert.equal(structured.length, 1, `Structured data in ${route}`);
    const data = JSON.parse(text(structured[0]));
    assert.equal(data['@type'], 'WebPage', route);
    assert.equal(data.url, origin + route, route);
    assert.equal(data.mainEntity.identifier, event.id, route);
    const publicRecord = JSON.parse(read(route.slice(1) + 'record.json'));
    assert.deepEqual(publicRecord, {
      id: event.id, title: event.title, url: origin + route,
      startDate: event.startDate, endDate: event.endDate || null,
      category: event.category, conflict: event.conflict, location: event.location,
      participants: event.branches, summary: event.summary, researchStatus: event.researchStatus,
      ...(event.sourceSections?.length ? {
        sourceReview: event.sourceReview, sourceSections: event.sourceSections,
      } : {}),
      sources: expected.map(({ name, url }, i) => ({
        title: name, url, ...(event.sourceSections?.length ? { section: event.sources[i].section } : {}),
      })),
      parentId: event.parentId || null,
    }, 'Public plugin record in ' + route);
    assert.deepEqual((data.mainEntity.citation ?? []).map(({url, name}) => ({url, name})), expected, route);
    if (event.parentId) assert(links.some(link => attr(link, 'href') === recordPath(event.parentId)), `Parent record in ${route}`);
  }
  return links.map(link => attr(link, 'href')).filter(url => url?.startsWith('/') && !url.startsWith('//'));
}

for (const [route, event] of events) {
  const start = Number(event.startDate.slice(0, 4));
  const end = Number((event.endDate || event.startDate).slice(0, 4));
  for (let year = start; year <= end; year++) {
    if (!allYears.has(year)) allYears.set(year, new Set());
    allYears.get(year).add(route);
  }
}
const lastYear = Math.max(...allYears.keys());
const publicRoutes = new Set(['/', '/records/', ...Object.keys(require('./plugin-pages.cjs')), ...events.keys()]);
for (let year = firstYear; year <= lastYear; year++) {
  const entries = allYears.get(year) ?? new Set();
  for (let page = 1; page <= Math.max(1, Math.ceil(entries.size / pageSize)); page++) publicRoutes.add(yearPath(year, page));
}
const sitemap = read('sitemap.xml');
const sitemapUrls = [...sitemap.matchAll(/<url><loc>([^<]+)<\/loc><\/url>/g)].map(match => match[1]);
assert.equal(sitemapUrls.length, publicRoutes.size, 'Sitemap size and public page count disagree');
assert.deepEqual(new Set(sitemapUrls), new Set([...publicRoutes].map(route => origin + route)), 'Sitemap routes disagree');
assert(read('robots.txt').includes(`Sitemap: ${origin}/sitemap.xml`), 'Sitemap discovery missing');
const walkthrough = read('plugin/demo/index.html');
assert(walkthrough.includes('id="walkthrough-transcript"'), 'The video needs an HTML transcript');
assert(walkthrough.includes('src="/assets/plugin/codex-review.webm"'), 'The walkthrough video link is missing');
assert((pack ? pack.files.get('assets/plugin/codex-review.webm').length :
  fs.statSync(path.join(site, 'assets', 'plugin', 'codex-review.webm')).size) > 0, 'The walkthrough video is missing');

let parsed = 0;
const mustCheck = new Set(pack?.meta.plan.html);
for (const route of publicRoutes) {
  const file = route.slice(1)+'index.html';
  if (pack) {
    assert(pack.files.has(file), 'Missing ' + file);
    if (events.has(route)) assert(pack.files.has(route.slice(1)+'record.json'), 'Missing JSON for ' + route);
    const cached = pack.meta.links[route];
    if (!pack.meta.plan.full && !mustCheck.has(file) && Array.isArray(cached)) {
      recordLinks.set(route,cached);
      continue;
    }
  }
  recordLinks.set(route, checkPage(route, events.get(route)));
  parsed++;
}
for (const [route, event] of events) {
  if (!event.parentId) continue;
  const parent = recordPath(event.parentId);
  assert(recordLinks.get(parent)?.includes(route), `Missing related record ${route} on ${parent}`);
}
for (let year = firstYear; year <= lastYear; year++) {
  const expected = allYears.get(year) ?? new Set();
  const pages = Math.max(1, Math.ceil(expected.size / pageSize));
  const seen = [];
  for (let page = 1; page <= pages; page++) {
    const links = recordLinks.get(yearPath(year, page));
    seen.push(...links.filter(route => events.has(route)));
    if (page < pages) assert(links.includes(yearPath(year, page + 1)), `Pagination in ${year}`);
  }
  assert.equal(seen.length, expected.size, `Duplicated or missing records for ${year}`);
  assert.deepEqual(new Set(seen), expected, `Year coverage in ${year}`);
}
function checkCatalog(file,expected) {
  const ids=new Set();
  for(const line of read(file).trimEnd().split('\n').filter(Boolean)){
    const delimiter=line.indexOf('\t');
    assert(delimiter>0,'Search index row without a keyword field');
    const row=JSON.parse(line.slice(delimiter+1));
    const route=recordPath(row.id), record=events.get(route);
    assert(record&&expected.has(route)&&!ids.has(route),'Invalid catalog entry '+row.id);
    assert.deepEqual(row,{
      id:record.id,title:record.title,startDate:record.startDate,endDate:record.endDate||null,
      category:record.category,conflict:record.conflict,location:record.location,sourceCount:record.sources.length,
    },'Catalog metadata for '+row.id);
    ids.add(route);
  }
  assert.deepEqual(ids,expected,'Catalog coverage in '+file);
}
checkCatalog('api/v1/catalog.tsv',new Set(events.keys()));
for(let year=firstYear;year<=lastYear;year++){
  checkCatalog('api/v1/years/'+year+'.tsv',allYears.get(year)??new Set());
}
const reached = new Set(['/']);
const queue = ['/'];
for (let i = 0; i < queue.length; i++) {
  for (const link of recordLinks.get(queue[i]) ?? []) {
    if (!publicRoutes.has(link) || reached.has(link)) continue;
    reached.add(link);
    queue.push(link);
  }
}
assert.equal(reached.size, publicRoutes.size, 'Some pages cannot be reached through ordinary HTML links');
if (pack) {
  // Persist the verified link graph for unchanged HTML, never a public asset.
  fs.writeFileSync(process.env.AMR_LINKS, JSON.stringify(Object.fromEntries(recordLinks)), {flag:'wx'});
}
console.log('Parsed ' + parsed + ' pages. Verified complete sitemap, catalog, pagination, relationships and navigation across ' + publicRoutes.size + ' routes.');
