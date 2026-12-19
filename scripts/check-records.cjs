'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { recordPath, yearPath, firstYear, pageSize } = require('./build-site.cjs');

const site = fs.realpathSync(process.argv[2] || '.build/site');
const modules = [
  path.join(__dirname, '..', '.wcag'),
  path.join(os.homedir(), 'Codex Projects', 'Tools', 'WCAG-2.2-AA', '.wcag'),
];
const { parse } = require(require.resolve('parse5', { paths: modules }));
const read = name => fs.readFileSync(path.join(site, name), 'utf8');
const sourceRecords = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'events.json'), 'utf8'));
const origin = 'https://' + read('CNAME').trim();
const events = new Map(sourceRecords.map(event => [recordPath(event.id), event]));
const allYears = new Map();
const recordLinks = new Map();
const outputFiles = new Set(fs.readdirSync(site));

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
  for (const link of links) {
    assert(text(link).trim() || attr(link, 'aria-label'), `Unnamed link at ${route}`);
  }
  if (route !== '/') {
    assert(!within(doc, node => node.tagName === 'script' && attr(node, 'type') !== 'application/ld+json').length,
      `Executable script in static page ${route}`);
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
    if (!expected.length) assert(text(article).includes('No reference is attached'), `Missing source notice in ${route}`);
    const structured = within(doc, node => node.tagName === 'script' && attr(node, 'type') === 'application/ld+json');
    assert.equal(structured.length, 1, `Structured data in ${route}`);
    const data = JSON.parse(text(structured[0]));
    assert.equal(data['@type'], 'WebPage', route);
    assert.equal(data.url, origin + route, route);
    assert.equal(data.mainEntity.identifier, event.id, route);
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
const publicRoutes = new Set(['/', '/records/', ...events.keys()]);
for (let year = firstYear; year <= lastYear; year++) {
  const entries = allYears.get(year) ?? new Set();
  for (let page = 1; page <= Math.max(1, Math.ceil(entries.size / pageSize)); page++) publicRoutes.add(yearPath(year, page));
}
const sitemap = read('sitemap.xml');
const sitemapUrls = [...sitemap.matchAll(/<url><loc>([^<]+)<\/loc><\/url>/g)].map(match => match[1]);
assert.equal(sitemapUrls.length, publicRoutes.size, 'Sitemap size and public page count disagree');
assert.deepEqual(new Set(sitemapUrls), new Set([...publicRoutes].map(route => origin + route)), 'Sitemap routes disagree');
assert(read('robots.txt').includes(`Sitemap: ${origin}/sitemap.xml`), 'Sitemap discovery missing');

for (const route of publicRoutes) {
  recordLinks.set(route, checkPage(route, events.get(route)));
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
console.log(`Verified dates, record text, ${sourceRecords.reduce((sum, record) => sum + record.sources.length, 0).toLocaleString('en-US')} source links, canonical URLs, structured data, year pagination, and linked coverage of all ${publicRoutes.size.toLocaleString('en-US')} public routes.`);
