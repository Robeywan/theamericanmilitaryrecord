'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { generate } = require('./build-site.cjs');
const { planRelease } = require('./impact.cjs');
const { digest, key, safeName, open } = require('./site-pack.cjs');

const root = path.resolve(__dirname,'..');
// Git may check the same JavaScript out as CRLF on one worktree and LF
// on another. Normalize only tool sources. Public files stay byte-exact.
const fingerprint = names => key(names.map(name => [
  name, digest(fs.readFileSync(path.join(root,name),'utf8').replace(/\r\n/g,'\n')),
]));
function rules() {
  const {paths, noScriptPaths, variants, probes, ...controls} =
    JSON.parse(fs.readFileSync(path.join(root,'.wcag/config.json'),'utf8'));
  return {
    selection: {paths, noScriptPaths, variants, probes},
    templates: fingerprint(['scripts/build-site.cjs','scripts/incremental.cjs','scripts/site-pack.cjs']),
    checks: key([controls, fingerprint(['scripts/check-records.cjs','scripts/impact.cjs','.wcag/check.cjs',
      'scripts/release.cjs','.wcag/affected-journeys.cjs','.wcag/batches.cjs','.wcag/archive-journeys.cjs','.wcag/package-lock.json','.wcag/release.cjs'])]),
    runtime: [process.versions.node.split('.')[0], process.versions.icu, Intl.DateTimeFormat().resolvedOptions().locale],
  };
}

// A route added to the test manifest is an extra test for that route.
// A change to the test engine or its global settings still affects every page.
function includeCoverage(plan, old, selection) {
  if (plan.full || !selection) return;
  const html = new Set(plan.html), hashes = new Set(plan.hashes);
  const added = (field) => {
    const before = new Set((old?.[field] || []).map(key));
    return selection[field].filter(item => !before.has(key(item)));
  };
  for (const file of [...added('paths'), ...added('noScriptPaths')]) html.add(file);
  for (const view of added('variants')) {
    html.add(view.file);
    hashes.add(view.hash);
  }
  for (const probe of added('probes')) {
    html.add(probe.file);
    if (probe.hashExact) hashes.add(probe.hashExact);
    else for (const view of selection.variants) {
      if (view.file === probe.file && (!probe.hashPrefix || view.hash.startsWith(probe.hashPrefix))) {
        hashes.add(view.hash);
      }
    }
  }
  plan.html = [...html];
  plan.hashes = [...hashes];
}

function loadPrevious(filename) {
  if (!fs.existsSync(filename)) return null;
  try {
    const site = open(filename);
    assert(site.meta.inputs && site.meta.rules && site.meta.links && site.meta.records && site.meta.plan);
    return site;
  } catch (error) {
    console.warn('Ignoring unusable release cache. Full validation required.', error.message);
    return null;
  }
}

function assemble(previous, build = generate, policy = rules()) {
  const reusable = previous && previous.meta.rules.templates === policy.templates &&
    key(previous.meta.rules.runtime) === key(policy.runtime);
  const files = new Map(), inputs = Object.create(null), records = Object.create(null);
  const rendered = [], reused = [];
  const relative = file => safeName(path.relative(root,file).split(path.sep).join('/'));
  function emit(file, content) {
    const name = relative(file);
    assert(!files.has(name), 'Duplicate output ' + name);
    files.set(name, Buffer.isBuffer(content) ? content : Buffer.from(content));
  }
  const catalog = new Map();
  if (reusable) {
    for (const row of previous.read('api/v1/catalog.tsv').trimEnd().split('\n')) {
      catalog.set(JSON.parse(row.slice(row.indexOf('\t') + 1)).id, row);
    }
  }
  build(root, {
    emit, finish() {},
    catalogRow(event, make) {
      const input = records[event.id] = key(event);
      return reusable && input === previous.meta.records[event.id] && catalog.has(event.id)
        ? catalog.get(event.id) : make(event);
    },
    render(file, dependencies, make) {
      const name = relative(file);
      const input = inputs[name] = key(dependencies);
      if (reusable && input === previous.meta.inputs[name] && previous.files.has(name)) {
        emit(file, previous.files.get(name));
        reused.push(name);
      } else {
        emit(file, make());
        rendered.push(name);
      }
    },
  });

  const plan = planRelease(files,previous,!reusable || previous.meta.rules.checks !== policy.checks);
  includeCoverage(plan,previous?.meta.rules.selection,policy.selection);
  const links = Object.create(null);
  const changed = new Set(plan.html);
  if (!plan.full) {
    for (const [route, targets] of Object.entries(previous.meta.links)) {
      const name = route.slice(1)+'index.html';
      if (!changed.has(name) && files.has(name)) links[route] = targets;
    }
  }
  const stats = {rendered:rendered.length, reused:reused.length,
    records:rendered.filter(f=>/^records\/[^/]+\/index\.html$/.test(f)).length,
    years:rendered.filter(f=>f.startsWith('years/')).length};
  return {files, meta:{rules:policy,inputs,records,plan,links,stats}, rendered};
}

module.exports = {assemble, loadPrevious, rules};
