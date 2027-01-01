'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const buildRoot = path.join(root, '.build');
const publicFiles = [
  '.nojekyll', 'CNAME', 'app.js', 'styles.css', 'archive.css', 'homepage-noscript.css',
  'decor.js', 'decor.css', 'events.json', 'research.json', 'image-credits.json',
];
const firstYear = 1775;
const pageSize = 75;
const categoryNames = {
  battle: 'Battle', siege: 'Siege', skirmish: 'Skirmish', naval: 'Naval action',
  air: 'Air action', operation: 'Operation', development: 'Development', massacre: 'Massacre',
};
const statuses = {
  listed: 'Listed from a discovery source · verification pending',
  'references-located': 'Initial references located · detailed verification pending',
  indexed: 'Indexed · further verification pending',
};
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const entities = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
const html = value => String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const yearOf = date => Number(date.slice(0, 4));
const recordPath = id => `/records/${id}/`;
const yearPath = (year, page = 1) => `/years/${year}/${page === 1 ? '' : `page/${page}/`}`;

function sourceLink(source) {
  const url = new URL(source.url);
  assert(url.protocol === 'https:' && !url.username && !url.password, 'Expected a public HTTPS source URL');
  return `<li><a href="${html(url.href)}">${html(source.title)}</a></li>`;
}

function dateMarkup(date) {
  const [year, month, day] = date.split('-');
  if (!month) return `<time datetime="${year}">${year}</time> (month and day to verify)`;
  const label = day ? `${months[Number(month) - 1]} ${Number(day)}, ${year}` : `${months[Number(month) - 1]} ${year}`;
  return `<time datetime="${html(date)}">${html(label)}</time>${day ? '' : ' (day to verify)'}`;
}

function dates(event) {
  return dateMarkup(event.startDate) + (event.endDate ? ' – ' + dateMarkup(event.endDate) : '');
}

function compareRecords(a, b) {
  return yearOf(a.startDate) - yearOf(b.startDate) ||
    Number(a.startDate.length === 4) - Number(b.startDate.length === 4) ||
    a.startDate.localeCompare(b.startDate, 'en') ||
    a.title.localeCompare(b.title, 'en') || a.id.localeCompare(b.id, 'en');
}

function documentPage({ title, description, route, body, origin, siteName, data }) {
  const canonical = origin + route;
  const structuredData = data
    ? `\n  <script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>` : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5f2e9">
  <meta name="description" content="${html(description)}">
  <title>${html(title)} · ${html(siteName)}</title>
  <link rel="canonical" href="${html(canonical)}">
  <link rel="stylesheet" href="/styles.css">
  <link rel="stylesheet" href="/archive.css?v=20261220-directory-descriptions-1">${structuredData}
</head>
<body class="permanent-archive">
  <a class="skip-link" href="#main-content">Skip to main content</a>
  <div class="topline"><span>Independent historical directory</span><span>Research edition</span></div>
  <header class="archive-masthead page-width">
    <a class="archive-home" href="/">${html(siteName)}</a>
  </header>
  <main class="page-width archive-reading" id="main-content" tabindex="-1">
${body}
  </main>
  <footer class="site-footer page-width archive-footer">
    <a class="footer-brand" href="/">${html(siteName)}</a>
    <a href="/records/">Browse records by year</a>
    <a href="/plugin/">Research plugin</a>
  </footer>
</body>
</html>
`;
}

function groupedReferences(event) {
  const { sourceReview, sourceSections, sources } = event;
  assert(sourceReview && new Set(sourceSections.map(s => s.id)).size === sourceSections.length);
  const groups = sourceSections.map(({id, heading, summary}) => {
    const refs = sources.filter(s => s.section === id);
    assert(/^[a-z][a-z0-9-]*$/.test(id) && heading && summary && refs.length, 'Invalid source section in ' + event.id);
    return { id, heading, summary, refs };
  });
  assert.deepEqual(groups.flatMap(g => g.refs), sources, 'Each source must appear once in order');
  assert.equal(new Set(sources.map(s => new URL(s.url).href)).size, sources.length, 'Duplicate citation in ' + event.id);
  return `<p>${sources.length} references. ${html(sourceReview)}</p>
    <nav aria-label="Source topics">
      <ul class="archive-links">
        ${groups.map(g => `<li><a href="#sources-${g.id}">${html(g.heading)}</a></li>`).join('')}
        <li><a href="#citation-title">Cite this record</a></li>
      </ul>
    </nav>
    <div id="record-sources">
      ${groups.map(g => `<section>
        <h3 id="sources-${g.id}" tabindex="-1">${html(g.heading)}</h3>
        <p>${html(g.summary)}</p>
        <ul class="archive-links">${g.refs.map(sourceLink).join('')}</ul>
      </section>`).join('')}
    </div>`;
}

function recordPage(event, records, components, site) {
  const route = recordPath(event.id);
  const canonical = site.origin + route;
  const firstYearOfRecord = yearOf(event.startDate);
  const publicNotes = event.researchNotes
    ? (Array.isArray(event.researchNotes) ? event.researchNotes : [event.researchNotes]) : [];
  const parent = records.get(event.parentId);
  const childRecords = components.get(event.id) ?? [];
  const sourceTitle = event.researchStatus === 'listed' ? 'Discovery pointers' : 'Initial references';
  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': canonical,
    url: canonical,
    name: event.title,
    description: event.summary,
    inLanguage: 'en',
    isPartOf: { '@type': 'WebSite', '@id': site.origin + '/#website', url: site.origin + '/', name: site.siteName },
    mainEntity: {
      '@type': 'CreativeWork', '@id': canonical + '#record', identifier: event.id,
      name: event.title, description: event.summary,
      ...(event.sources.length ? {
        citation: event.sources.map(source => ({ '@type': 'CreativeWork', name: source.title, url: new URL(source.url).href })),
      } : {}),
    },
  };
  const parentMarkup = parent ? `<p>Part of <a href="${recordPath(parent.id)}">${html(parent.title)}</a>.</p>` : '';
  const childrenMarkup = childRecords.length
    ? `<ul class="archive-links">${childRecords.map(child => `<li><a href="${recordPath(child.id)}">${html(child.title)}</a></li>`).join('')}</ul>` : '';
  const body = `
    <nav class="archive-path" aria-label="Record navigation">
      <a href="/records/">All record years</a>
      <a href="${yearPath(firstYearOfRecord)}">${firstYearOfRecord} records</a>
    </nav>
    <article class="archive-paper" id="record" aria-labelledby="record-title">
      <p class="eyebrow">${html(categoryNames[event.category])} · ${html(event.conflict)}</p>
      <h1 id="record-title">${html(event.title)}</h1>
      <p class="archive-summary">${html(event.summary)}</p>
      <dl class="detail-facts archive-facts">
        <div><dt>${event.researchStatus === 'listed' ? 'Date as listed' : event.endDate ? 'Dates' : 'Date'}</dt><dd>${dates(event)}</dd></div>
        <div><dt>Location</dt><dd>${html(event.location)}</dd></div>
        <div><dt>Participants / services</dt><dd>${html(event.branches.length ? event.branches.join(', ') : 'Participants to be detailed')}</dd></div>
        <div><dt>Research status</dt><dd>${html(statuses[event.researchStatus])}</dd></div>
      </dl>
      <section aria-labelledby="sources-title">
        <h2 id="sources-title">Sources</h2>
        ${event.sourceSections?.length ? groupedReferences(event) : event.sources.length ? `<p>${sourceTitle}. These references are starting points for research. Dates, terminology, participants and context remain open to verification.</p>
        <ul class="archive-links" id="record-sources">${event.sources.map(sourceLink).join('')}</ul>` : '<p>No reference is attached to this starter record yet.</p>'}
      </section>
      ${publicNotes.length ? `<section aria-labelledby="notes-title">
        <h2 id="notes-title">Open research questions</h2>
        <ul>${publicNotes.map(note => `<li>${html(note)}</li>`).join('')}</ul>
      </section>` : ''}
      ${parentMarkup || childrenMarkup ? `<section aria-labelledby="relationships-title">
        <h2 id="relationships-title">Related records</h2>
        ${parentMarkup}
        ${childrenMarkup ? '<p>Actions indexed as part of this record.</p>' + childrenMarkup : ''}
      </section>` : ''}
      <section aria-labelledby="citation-title">
        <h2 id="citation-title">Cite this record</h2>
        <p><cite>${html(event.title)}</cite>, ${html(site.siteName)}. Record ID <span class="archive-id">${html(event.id)}</span>.</p>
        <p><a href="${html(route)}">${html(canonical)}</a></p>
      </section>
    </article>`;
  return documentPage({ ...site, title: event.title, description: event.summary, route, body, data });
}

function allYearsPage(years, count, site) {
  const groups = new Map();
  for (const [year, records] of years) {
    const decade = Math.floor(year / 10) * 10;
    if (!groups.has(decade)) groups.set(decade, []);
    groups.get(decade).push(`<li><a href="${yearPath(year)}">${year}</a> <span>${records.length} ${records.length === 1 ? 'record' : 'records'}</span></li>`);
  }
  const body = `
    <article class="archive-paper">
      <h1>Browse records by year</h1>
      <p class="archive-summary">${count.toLocaleString('en-US')} historical records. The directory remains a work in progress.</p>
      ${[...groups].map(([decade, links]) => `<section aria-labelledby="decade-${decade}">
        <h2 id="decade-${decade}">${decade}s</h2>
        <ul class="archive-years">${links.join('')}</ul>
      </section>`).join('\n')}
    </article>`;
  return documentPage({ ...site, title: 'Browse records by year', description: 'Browse the public historical record directory by year.', route: '/records/', body });
}

function yearlyPage(year, records, page, site) {
  const pageCount = Math.max(1, Math.ceil(records.length / pageSize));
  const title = `${year} historical records${page > 1 ? ` · Page ${page}` : ''}`;
  const start = (page - 1) * pageSize;
  const shown = records.slice(start, start + pageSize);
  const pagination = pageCount > 1 ? `<nav class="archive-pagination" aria-label="Record pages">
      ${page > 1 ? `<a href="${yearPath(year, page - 1)}">Previous page</a>` : ''}
      <span>Page ${page} of ${pageCount}</span>
      ${page < pageCount ? `<a href="${yearPath(year, page + 1)}">Next page</a>` : ''}
    </nav>` : '';
  const body = `
    <nav class="archive-path" aria-label="Year navigation"><a href="/records/">All record years</a></nav>
    <article class="archive-paper">
      <h1>${title}</h1>
      <p class="archive-summary">${records.length} indexed ${records.length === 1 ? 'record' : 'records'}. Coverage is incomplete.</p>
      ${pagination}
      ${shown.length ? `<ul class="archive-year-records">
        ${shown.map(event => `<li><a href="${recordPath(event.id)}">${html(event.title)}<span class="sr-only">— ${dates(event)}</span></a><p class="archive-record-summary">${html(event.summary)}</p><p>${dates(event)} · ${html(categoryNames[event.category])}</p></li>`).join('\n        ')}
      </ul>` : '<p>Indexing is pending for this year.</p>'}
      ${pagination}
    </article>`;
  return documentPage({ ...site, title, description: `Browse the public historical records indexed for ${year}.`, route: yearPath(year, page), body });
}

function recordData(event, origin) {
  const route = recordPath(event.id);
  return {
    id: event.id, title: event.title, url: origin + route,
    startDate: event.startDate, endDate: event.endDate || null,
    category: event.category, conflict: event.conflict,
    location: event.location, participants: event.branches,
    summary: event.summary, researchStatus: event.researchStatus,
    ...(event.sourceSections?.length ? {
      sourceReview: event.sourceReview,
      sourceSections: event.sourceSections.map(({ id, heading, summary }) => ({ id, heading, summary })),
    } : {}),
    sources: event.sources.map(source => ({
      title: source.title, url: new URL(source.url).href,
      ...(event.sourceSections?.length ? { section: source.section } : {}),
    })),
    parentId: event.parentId || null,
  };
}

function catalogRow(event) {
  const tokens = [
    event.id, event.title, event.conflict, event.location, categoryNames[event.category],
    ...event.branches, ...(Array.isArray(event.aliases) ? event.aliases : []),
  ].join(' ').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const info = {
    id: event.id, title: event.title, startDate: event.startDate,
    endDate: event.endDate || null, category: event.category,
    conflict: event.conflict, location: event.location, sourceCount: event.sources.length,
  };
  return tokens + '\t' + JSON.stringify(info);
}

const pluginPages = new Map(Object.entries(require('./plugin-pages.cjs')));

// A retry can verify the exact candidate already on disk instead of allocating
// another copy. Never write to an existing build, accept extra files or follow links.
function checkedOutput(output, verify) {
  const existing = new Set();
  function inventory(dir) {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const file = path.join(dir, entry.name);
      assert(!entry.isSymbolicLink(), 'Unexpected link in release output');
      if (entry.isDirectory()) inventory(file);
      else {
        assert(entry.isFile(), 'Unexpected object in release output');
        existing.add(file);
      }
    }
  }
  if (verify) {
    assert(fs.realpathSync(output) === output, 'Release output must be a real directory');
    inventory(output);
  } else {
    fs.mkdirSync(output);
  }
  function emit(file, content) {
    if (!verify) {
      fs.mkdirSync(path.dirname(file), {recursive:true});
      return fs.writeFileSync(file, content, {flag:'wx'});
    }
    assert(existing.delete(file), 'Missing or duplicate release file ' + file);
    assert(fs.readFileSync(file).equals(Buffer.from(content)), 'Stale release file ' + file);
  }
  return {emit, finish: () => assert.equal(existing.size, 0, 'Unexpected files in release output')};
}

function copyPublicFiles(output, emit) {
  function copyAssets(dir) {
    for (const entry of fs.readdirSync(path.join(root, dir), {withFileTypes:true})) {
      const name = path.join(dir, entry.name);
      if (entry.isDirectory()) copyAssets(name);
      else {
        assert(entry.isFile(), 'Invalid public asset ' + name);
        emit(path.join(output, name), fs.readFileSync(path.join(root, name)));
      }
    }
  }
  for (const name of publicFiles) emit(path.join(output, name), fs.readFileSync(path.join(root, name)));
  copyAssets('assets');
}

function build(requested) {
  const output = path.resolve(requested || path.join(buildRoot, 'site'));
  const relative = path.relative(buildRoot, output);
  assert(relative && !path.isAbsolute(relative) && !relative.split(path.sep).includes('..'), 'Build into a new child folder of .build');
  fs.mkdirSync(buildRoot, { recursive: true });
  const verify = process.env.AMR_VERIFY_OUTPUT === '1';
  assert(fs.realpathSync(buildRoot) === buildRoot && (verify || !fs.existsSync(output)), 'Build output must be a new directory in .build');
  assert(path.dirname(output) === buildRoot, 'Use a direct child of .build as output');
  return generate(output, checkedOutput(output, verify));
}

function generate(output, writer, readSource = read, copy = copyPublicFiles) {
  const domain = readSource('CNAME').trim();
  assert(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain), 'Expected one canonical host in CNAME');
  const site = {
    origin: 'https://' + domain,
    siteName: 'American Military Record',
  };
  const events = JSON.parse(readSource('events.json'));
  assert(Array.isArray(events) && events.length, 'The public record index is empty');
  const records = new Map();
  const components = new Map();
  let lastYear = firstYear;
  for (const event of events) {
    assert(/^[a-z0-9][a-z0-9-]*$/.test(event.id) && !records.has(event.id), `Invalid or duplicate stable ID ${event.id}`);
    assert(Object.hasOwn(categoryNames, event.category) && Object.hasOwn(statuses, event.researchStatus), `Invalid record classification for ${event.id}`);
    assert(/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(event.startDate) &&
      (!event.endDate || /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(event.endDate)), `Unknown date format for ${event.id}`);
    records.set(event.id, event);
    lastYear = Math.max(lastYear, yearOf(event.endDate || event.startDate));
    if (event.parentId) {
      if (!components.has(event.parentId)) components.set(event.parentId, []);
      components.get(event.parentId).push(event);
    }
  }
  const years = new Map(Array.from({length: lastYear - firstYear + 1}, (_, i) => [firstYear + i, []]));
  for (const event of events.sort(compareRecords)) {
    for (let year = yearOf(event.startDate); year <= yearOf(event.endDate || event.startDate); year++) {
      years.get(year).push(event);
    }
  }

  const {emit, finish, render = (file, inputs, make) => emit(file, make())} = writer;
  copy(output, emit);
  const urls = ['/'];
  function savePage(route, inputs, make) {
    const save = path.join(output, '.' + route, 'index.html');
    render(save, [site, inputs], make);
    urls.push(route);
  }
  const milestones = events.filter(event => event.category === 'development').length;
  const homepage = readSource('index.html')
    .replace('id="total-entries">—', `id="total-entries">${events.length}`)
    .replace('id="total-milestones">—', `id="total-milestones">${milestones}`)
    .replace('id="collection-milestone-count">—', `id="collection-milestone-count">${milestones}`);
  const re = /<link rel="canonical" href="https:\/\/[^"<>]+\/">/;
  assert(re.test(homepage), 'Homepage canonical element is missing');
  emit(path.join(output, 'index.html'), homepage.replace(re, `<link rel="canonical" href="${site.origin}/">`));
  savePage('/records/', [events.length, Array.from(years, ([year, rows]) => [year, rows.length])],
    () => allYearsPage(years, events.length, site));
  for (const [year, eventsForYear] of years) {
    const pageCount = Math.max(1, Math.ceil(eventsForYear.length / pageSize));
    for (let page = 1; page <= pageCount; page++) {
      const visible = eventsForYear.slice((page - 1) * pageSize, page * pageSize)
        .map(e => [e.id, e.title, e.summary, e.startDate, e.endDate, e.category]);
      savePage(yearPath(year, page), [eventsForYear.length, visible],
        () => yearlyPage(year, eventsForYear, page, site));
    }
  }
  for (const [route, entry] of pluginPages) {
    const body = '<article class="archive-paper"><h1>' + html(entry.title) + '</h1>\n' + entry.body + '</article>';
    savePage(route, entry, () => documentPage({ ...site, route, title: entry.title, description: entry.description, body }));
  }
  for (const event of events) {
    const route = recordPath(event.id);
    const related = e => e && [e.id, e.title];
    const parent = records.get(event.parentId);
    if (event.parentId) assert(parent, 'Missing parent of ' + event.id);
    const children = (components.get(event.id) || []).map(related);
    savePage(route, [event, related(parent), children], () => recordPage(event, records, components, site));
    render(path.join(output, '.' + route, 'record.json'), [site.origin, event],
      () => JSON.stringify(recordData(event,site.origin)) + '\n');
  }
  const api = path.join(output,'api','v1');
  const catalog = new Map(events.map(event => [event.id,
    writer.catalogRow ? writer.catalogRow(event, catalogRow) : catalogRow(event)]));
  const rows = entries => entries.map(e => catalog.get(e.id));
  const all = rows(events);
  render(path.join(api,'catalog.tsv'), all, () => all.join('\n')+'\n');
  for (const [year, entries] of years) {
    const lines = rows(entries);
    render(path.join(api,'years',year+'.tsv'), lines, () => lines.join('\n'));
  }
  assert(urls.length <= 50000, 'Split the sitemap before publishing more than 50,000 URLs');
  render(path.join(output, 'sitemap.xml'), [site.origin, urls], () => {
    const sitemap = urls.map(route => `  <url><loc>${html(site.origin + route)}</loc></url>`).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap}\n</urlset>\n`;
  });
  emit(path.join(output, 'robots.txt'), `User-agent: *\nSitemap: ${site.origin}/sitemap.xml\n`);
  finish();
  if (!writer.render) console.log(`${process.env.AMR_VERIFY_OUTPUT === '1' ? 'Matched existing' : 'Generated'} ${events.length.toLocaleString('en-US')} permanent record pages and ${urls.length.toLocaleString('en-US')} sitemap URLs in ${output}.`);
}

if (require.main === module) build(process.argv[2]);
module.exports = { recordPage, recordPath, yearPath, firstYear, pageSize, checkedOutput, generate };
