'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const pack = require('../scripts/site-pack.cjs');
const {generate} = require('../scripts/build-site.cjs');
const {assemble} = require('../scripts/incremental.cjs');
const {settings, directoryImpact, pageSize} = require('../scripts/impact.cjs');
const {probesFor} = require('./batches.cjs');

const policy={templates:'v1',checks:'a',runtime:['test']};
const research = {years:[],candidates:[],guides:[]};
const row = (id, props={}) => ({
  id,title:'Test '+id,startDate:'1775-01-01',category:'operation',conflict:'Test',
  summary:'Test record. Internal fixture.',location:'Test',sources:[],branches:[],
  researchStatus:'listed',...props
});

// Use the production templates and compare each incremental result to a cold build.
function fixture(rows, previous, data=research, overrides={}, rules=policy) {
  const text = {
    'CNAME':'example.org', 'index.html':'<link rel="canonical" href="https://example.org/">',
    'events.json':JSON.stringify(rows),'research.json':JSON.stringify(data),
    'app.js':"const DATA_REVISION = 'first';",'archive.css':'html{}',...overrides,
  };
  const build=(out,sink)=>generate(out,sink,name=>text[name],(root,emit)=>{
    for(const [name,value] of Object.entries(text)) if(name!=='index.html') emit(path.join(root,name),value);
  });
  const site=assemble(previous,build,rules);
  site.read=name=>site.files.get(name).toString();
  if (previous) assert.deepEqual(site.files,assemble(null,build,rules).files,'Incremental output diverges from full build');
  return site;
}

test('one edited summary reuses the rest of the archive and opens the exact dialog',()=>{
  const rows = Array.from({length:76},(_,i)=>row('record-'+String(i).padStart(2,'0')));
  const first = fixture(rows);
  assert(first.meta.plan.full);
  const same=fixture(rows,first);
  assert.equal(same.rendered.length,0);
  rows[75].summary='A correction. Same participants.';
  const next=fixture(rows,first);
  assert.deepEqual(next.rendered.sort(),['records/record-75/index.html','records/record-75/record.json','years/1775/page/2/index.html']);
  const plan=next.meta.plan;
  assert.equal(plan.full,false);
  assert.deepEqual(plan.hashes,['#year=1775&page=4']);
  const cfg=settings({paths:[],noScriptPaths:[],probes:[],variants:[]},plan,next.files);
  assert(cfg.noScriptPaths.includes('records/record-75/index.html'));
  const page={file:'index.html',javaScriptEnabled:true,hash:plan.hashes[0]};
  assert.equal(probesFor(cfg,page).length,1);
  assert.equal(probesFor(cfg,{...page,hash:page.hash+'0'}).length,0);
  assert.equal(pageSize,25);
});

test('a source change updates its record and catalog without rewriting the year cards',()=>{
  const e=row('alpha'), first=fixture([e]);
  e.sources=[{title:'Sample citation',url:'https://example.org/evidence'}];
  const next=fixture([e],first);
  assert.equal(next.meta.stats.years,0);
  assert(next.rendered.includes('api/v1/catalog.tsv'));
  assert(next.rendered.includes('api/v1/years/1775.tsv'));
  assert.equal(next.meta.plan.dialogs.alpha,'#year=1775');
});

test('title changes and reparenting invalidate the displayed relationship links',()=>{
  const rows = [row('a'),row('b'),row('part',{parentId:'a'}),row('other')];
  const first=fixture(rows);
  rows[0].title='Changed parent';
  const parent=fixture(rows,first);
  assert(parent.rendered.includes('records/part/index.html'));
  assert(!parent.rendered.includes('records/other/index.html'));
  rows[2].parentId='b';
  const next=fixture(rows,parent);
  for(const id of ['a','b','part'])assert(next.rendered.includes('records/'+id+'/index.html'));
  rows[2].title='Renamed action';
  assert(fixture(rows,next).rendered.includes('records/b/index.html'));
});

test('deletion, pagination shifts, cross-year changes and milestones include both sides',()=>{
  const rows=Array.from({length:76},(_,i)=>row('event-'+i));
  const last=row('span',{startDate:'1776',endDate:'1778',category:'development'});
  const first=fixture([...rows,last]);
  rows.shift();
  const next=fixture([...rows,{...last,startDate:'1777',endDate:'1779'}],first);
  assert(!next.files.has('records/event-0/index.html'));
  assert(!next.files.has('years/1775/page/2/index.html'));
  assert(!next.read('sitemap.xml').includes('/records/event-0/'));
  for (const hash of ['#year=1775','#year=1776','#year=1779','#milestones','#year=1777&view=development']) {
    assert(next.meta.plan.hashes.includes(hash),hash);
  }
  assert(next.meta.plan.removed.includes('event-0'));
  const milestones=rows.map(x=>({...x,category:'development'}));
  assert(directoryImpact([],milestones,research,research).hashes.includes('#milestones?page=2'));
});

test('year evidence changes affect the corresponding directory, shared inputs invalidate wider coverage',()=>{
  const rows=[row('a')], first=fixture(rows);
  const next=fixture(rows,first,{...research,years:[{year:1775,summary:'Updated'}]});
  assert.deepEqual(next.meta.plan.hashes,['#year=1775']);
  assert.equal(next.meta.stats.records,0);
  assert(!fixture(rows,first,research,{'app.js':"const DATA_REVISION = 'next';"}).meta.plan.full);
  const directory=fixture(rows,first,research,{'app.js':'changed()'}).meta.plan;
  assert(directory.directory && !directory.full);
  assert.deepEqual(directory.html,['index.html']);
  assert.deepEqual(directory.hashes,['#year=1775']);
  const styles=fixture(rows,first,research,{'archive.css':'body{}'});
  assert(styles.meta.plan.full);
  assert.equal(styles.meta.stats.records,0);
  assert(fixture(rows,first,research,{},{...policy,checks:'b'}).meta.plan.full);
  const templates=fixture(rows,first,research,{},{...policy,templates:'v2'});
  assert(templates.meta.plan.full);
  assert.equal(templates.meta.stats.records,1);
});

test('new coverage is scoped even when the public files are identical',()=>{
  const rows=[row('alpha'),row('bravo')];
  const selection={paths:[],noScriptPaths:[],variants:[],probes:[]};
  const first=fixture(rows,null,research,{},{...policy,selection});
  const routes={...selection, noScriptPaths:['records/alpha/index.html'],
    variants:[{name:'Test year',file:'index.html',hash:'#year=1775'}]};
  const next=fixture(rows,first,research,{},{...policy,selection:routes});
  assert.equal(next.rendered.length,0);
  assert(!next.meta.plan.full);
  assert.deepEqual(next.meta.plan.html,['index.html','records/alpha/index.html']);
  assert.deepEqual(next.meta.plan.hashes,['#year=1775']);
  const probe={file:'index.html',selector:'#search',hashPrefix:'#year=1775'};
  const flow=fixture(rows,next,research,{},{...policy,selection:{...routes,probes:[probe]}});
  assert.deepEqual(flow.meta.plan.hashes,['#year=1775']);
  assert.deepEqual(flow.meta.plan.html,['index.html']);
});

test('existing record probes follow a card pushed onto another page',()=>{
  const rows=Array.from({length:25},(_,i)=>row('id-'+String(i).padStart(2,'0')));
  const before=fixture(rows);
  const after=fixture([...rows,row('a')],before);
  const config={paths:[],noScriptPaths:[],variants:[],probes:[
    {file:'index.html',selector:'a[data-entry="id-24"]',hashPrefix:'#year=1775',expect:'#note'}]};
  const setup=settings(config,after.meta.plan,after.files);
  const moved=setup.probes.find(p=>p.expect==='#note');
  assert.equal(moved.hashExact,'#year=1775&page=2');
  assert.equal(moved.hashPrefix,undefined);
  assert(setup.variants.some(v=>v.hash===moved.hashExact));
});

test('pack integrity and public tree checks reject missing, altered and extra files',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'amr-pack-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const name=path.join(dir,'test.amr'), out=path.join(dir,'site');
  const files=new Map([['index.html',Buffer.from('content')]]);
  pack.save(name,files,{});
  const read=pack.open(name);
  pack.materialize(read,out);
  pack.verifyTree(read,out);
  fs.writeFileSync(path.join(out,'index.html'),'changed');
  assert.throws(()=>pack.verifyTree(read,out),/Changed/);
  fs.unlinkSync(path.join(out,'index.html'));
  assert.throws(()=>pack.verifyTree(read,out),/Missing/);
  fs.writeFileSync(path.join(out,'private'),'private');
  assert.throws(()=>pack.verifyTree(read,out),/Unexpected/);
  const bytes=fs.readFileSync(name); bytes[65]^=1; fs.writeFileSync(name,bytes);
  assert.throws(()=>pack.open(name),/Damaged/);
  for(const bad of ['../test','/absolute','bad\\file','folder/.git/config'])assert.throws(()=>pack.safeName(bad));
});
