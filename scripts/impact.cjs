'use strict';

const assert = require('node:assert/strict');
const { key } = require('./site-pack.cjs');
const { recordPath } = require('./build-site.cjs');
const pageSize = 25;
const year = date => Number(date.slice(0,4));
const recordFile = id => recordPath(id).slice(1) + 'index.html';
const get = (files, name) => JSON.parse(files.get(name).toString('utf8'));

// Match the interactive directory's chronological ordering, including undated rows.
function compare(a,b) {
  return year(a.startDate) - year(b.startDate) ||
    Number(a.startDate.length === 4) - Number(b.startDate.length === 4) ||
    a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title);
}
function views(events) {
  const lists = new Map();
  function add(name, row) {
    if (!lists.has(name)) lists.set(name, []);
    lists.get(name).push(row.id);
  }
  for (const event of [...events].sort(compare)) {
    const milestone = event.category === 'development';
    if (milestone) add('#milestones',event);
    for (let n=year(event.startDate); n<=year(event.endDate || event.startDate); n++) {
      add('#year='+n,event);
      if (milestone) add('#year='+n+'&view=development',event);
    }
  }
  return lists;
}
function researchPanels(data) {
  const result = new Map();
  for (const row of [...data.years,...data.candidates]) {
    if (!result.has(row.year)) result.set(row.year,[]);
    result.get(row.year).push(row);
  }
  return result;
}
const hashFor = (prefix, index) => prefix + (index ? (prefix === '#milestones' ? '?page=' : '&page=') + (index+1) : '');

function directoryImpact(before, after, oldResearch, research) {
  const old = new Map(before.map(e=>[e.id,key(e)]));
  const current = new Map(after.map(e=>[e.id,key(e)]));
  const changed = new Set([...current.keys()].filter(id=>old.get(id)!==current.get(id)));
  const removed = [...old.keys()].filter(id=>!current.has(id));
  const hashes = new Set(), dialogs = Object.create(null);
  const from = views(before), to = views(after);
  for (const prefix of new Set([...from.keys(), ...to.keys()])) {
    const a = from.get(prefix) || [], b = to.get(prefix) || [];
    const count = Math.max(1,Math.ceil(b.length/pageSize));
    if (a.length !== b.length) hashes.add(prefix);
    if (Math.ceil(a.length/pageSize) !== count && a.length !== b.length) {
      hashes.add(hashFor(prefix,count-1));
      if (count > 1) hashes.add(hashFor(prefix,count-2));
    }
    for (let i=0;i<count;i++) {
      const page = b.slice(i*pageSize,(i+1)*pageSize);
      if (!page.some((id,j)=>changed.has(id)||a[i*pageSize+j]!==id) &&
          page.length===a.slice(i*pageSize,(i+1)*pageSize).length) continue;
      const hash = hashFor(prefix,i);
      hashes.add(hash);
      // Each changed record needs a modal check, including records below the fold.
      if (/^#year=\d+$/.test(prefix)) {
        for (const id of page) if (changed.has(id) && !dialogs[id]) dialogs[id]=hash;
      }
    }
  }
  assert.equal(Object.keys(dialogs).length,changed.size,'Missing dialog coverage');
  const prior = researchPanels(oldResearch), next = researchPanels(research);
  for (const y of new Set([...prior.keys(), ...next.keys()])) {
    if (key(prior.get(y)||[])!==key(next.get(y)||[])) hashes.add('#year='+y);
  }
  return {changed:[...changed], removed, dialogs, hashes:[...hashes]};
}

function planRelease(files, previous, rulesChanged = false) {
  const all = Array.from(files.keys());
  const changedFiles = new Set(all.filter(name=>!previous?.files.get(name)?.equals(files.get(name))));
  const removedFiles = previous ? [...previous.files.keys()].filter(name=>!files.has(name)) : [];
  const records = get(files,'events.json');
  const research = get(files,'research.json');
  const data = previous ? directoryImpact(get(previous.files,'events.json'), records,
    get(previous.files,'research.json'), research) : {changed:[], removed:[], dialogs:{}, hashes:[]};
  const reasons = [];
  if (!previous) reasons.push('no verified baseline');
  if (rulesChanged) reasons.push('shared templates or release rules changed');
  // A cache-busting edit alone is not a new template. All other executable,
  // stylesheet, asset and shared layout changes receive the broad checks.
  const shared = name => {
    if (/^(?:records\/|years\/|api\/|events\.json$|research\.json$|sitemap\.xml$|plugin\/)/.test(name)) return false;
    if (previous?.files.has(name) && files.has(name) && ['app.js','index.html'].includes(name)) {
      const normalize = source => name === 'app.js'
        ? source.replace(/const DATA_REVISION = '[\w.-]+';/,"const DATA_REVISION = '';")
        : source.replace(/app\.js\?v=[\w.-]+/,'app.js').replace(/(id="(?:total-entries|total-milestones|collection-milestone-count)">)\d+/g,'$1');
      return normalize(files.get(name).toString())!==normalize(previous.files.get(name).toString());
    }
    return true;
  };
  const assets = previous ? [...changedFiles,...removedFiles].filter(shared) : [];
  const directoryFiles = new Set(['index.html','app.js','decor.js','decor.css','homepage-noscript.css','image-credits.json']);
  const directory = assets.some(name=>directoryFiles.has(name));
  const guides = !!previous && key(get(previous.files,'research.json').guides||[])!==key(research.guides||[]);
  if (assets.some(name=>!directoryFiles.has(name) && !name.startsWith('assets/plugin/'))) {
    reasons.push('shared site files changed');
  }
  const full = reasons.length>0;
  if (directory || full) {
    const hashes = new Set(data.hashes);
    for (const [prefix, rows] of views(records)) {
      for (let page=0; page*pageSize<rows.length; page++) hashes.add(hashFor(prefix,page));
    }
    data.hashes = [...hashes];
  }
  const html = new Set(full ? all.filter(x=>x.endsWith('.html')) :
    [...changedFiles].filter(x=>x.endsWith('.html')));
  for (const id of data.changed) html.add(recordFile(id));
  html.add('index.html');
  if (data.removed.length) html.add('records/index.html');
  if (assets.some(name=>name.startsWith('assets/plugin/'))) {
    for (const file of all) if (file.startsWith('plugin/') && file.endsWith('.html')) html.add(file);
  }
  return {full,directory,guides,reasons,html:[...html], removedFiles, ...data};
}

function settings(config, plan, files) {
  const changed = plan.html;
  const cfg = structuredClone(config);
  // Retire paths for removed records. A newly misspelled configured path is
  // still an error rather than an implicit exception.
  const retired = new Set(plan.removedFiles);
  for (const field of ['paths','noScriptPaths']) {
    const list = plan.full ? cfg[field].filter(file=>!retired.has(file)) : [];
    cfg[field] = [...new Set([...list,...changed])];
    for (const file of cfg[field]) assert(files.has(file),'Missing checked page '+file);
  }
  const variants = new Map((plan.full || plan.directory ? cfg.variants : []).map(v=>[v.hash,v]));
  for (const hash of plan.hashes) {
    const configured = config.variants.find(v=>v.hash===hash);
    variants.set(hash,configured || {file:'index.html', name:'Affected directory '+hash, hash});
  }
  cfg.variants = [...variants.values()];
  // A record-specific probe follows that record if an insertion or a date
  // change moves it to a different page. Preserve the configured assertion.
  let lists;
  cfg.probes = cfg.probes.filter(p=>{
    const id = p.selector.match(/\[data-entry="([^"]+)"\]/)?.[1];
    if (!id) return true;
    if (plan.removed.includes(id)) return false;
    if (!p.hashPrefix && !p.hashExact) return true;
    lists ||= views(get(files,'events.json'));
    const desired = (p.hashExact || p.hashPrefix).replace(/[?&]page=\d+$/,'');
    const prefix = lists.get(desired)?.includes(id) ? desired :
      [...lists.keys()].find(k=>/^#year=\d+$/.test(k) && lists.get(k).includes(id));
    assert(prefix, 'Unknown record in directory test '+id);
    p.hashExact = hashFor(prefix,Math.floor(lists.get(prefix).indexOf(id)/pageSize));
    delete p.hashPrefix;
    return true;
  });
  if (plan.guides) cfg.probes.push({file:'index.html',name:'Updated discovery guides',
    selector:'#footer-about',key:'Enter',expect:'#about-dialog[open]',dismiss:'Escape'});
  const additions = Object.entries(plan.dialogs).map(([id,hash])=>({
    file:'index.html',name:'Record dialog '+id,hashExact:hash,
    selector:'#record-list a[data-entry="'+id+'"]',key:'Enter',
    expect:'#entry-dialog[open] #permanent-entry[href="'+recordPath(id)+'"]',dismiss:'Escape'
  }));
  cfg.probes.unshift(...additions);
  return cfg;
}

function adoption(files) {
  const sample = new Set(['index.html','records/index.html']);
  const events = get(files,'events.json');
  // Visit examples of each supported record layout as well as the year
  // pagination, shared controls and complete existing scripted journeys.
  const layouts = new Set();
  for (const e of events) {
    const kind = [e.researchStatus,!!e.parentId,!!e.sourceSections,!!e.endDate,!!e.researchNotes].join('-');
    if (layouts.has(kind)) continue;
    layouts.add(kind);
    sample.add(recordFile(e.id));
  }
  for (const file of files.keys()) if (file.endsWith('index.html') && file.startsWith('plugin/')) sample.add(file);
  for (const year of [1775,1944,2026]) sample.add('years/'+year+'/index.html');
  sample.add('years/2026/page/2/index.html');
  return {full:false, migration:true, reasons:[], changed:[], removed:[], removedFiles:[],
    dialogs:{},html:[...sample],hashes:['#year=2026','#year=2026&page=14','#year=1944','#milestones']};
}

module.exports = {adoption, directoryImpact, planRelease, settings, recordFile, views, pageSize};
