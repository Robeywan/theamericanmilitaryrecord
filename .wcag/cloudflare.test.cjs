'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {deliveryFiles,manifest,groupFor,parts,script,upload}=require('../scripts/cloudflare.cjs');

const entries=[{id:'example',summary:'Text   remains intact.\nSecond line.',sources:[{title:'Public record'}]}];
function sample(){
  return new Map([
    ['CNAME',Buffer.from('americanmilitaryrecord.com\n')],
    ['events.json',Buffer.from(JSON.stringify(entries,null,2))],
    ['index.html',Buffer.from('test')],
    ['records/north/index.html',Buffer.from('north')],
    ['records/west/record.json',Buffer.from('{}')],
    ['records/north/record.json',Buffer.from('{}')],
    ['records/west/index.html',Buffer.from('west')],
    ['years/1944/index.html',Buffer.from('test')],
  ]);
}
test('only JSON formatting changes, including with multi-line summaries',()=>{
  const original=sample(), files=deliveryFiles(original);
  assert.deepEqual(JSON.parse(files.get('events.json')),entries);
  assert(files.get('events.json').length<original.get('events.json').length);
  assert.equal(files.size,original.size);
  for (const [name,bytes] of files) if(name!=='events.json') assert.equal(bytes,original.get(name));
});

test('only affected plugin lookups run and stale, missing or retired data blocks promotion',async()=>{
  const {verifyPluginRecords}=require('../scripts/cloudflare.cjs');
  const record={id:'north',sources:[{url:'https://example.com/source'}]};
  const site={meta:{plan:{changed:['north'],removed:['old']}},files:sample()};
  site.files.set('records/north/record.json',Buffer.from(JSON.stringify(record)));
  const seen=[];
  const plugin=(current,stillPresent=false)=>async(url,options)=>{
    assert.equal(url,'https://mcp.americanmilitaryrecord.com/mcp');
    assert.equal(options.redirect,'error');
    const {params}=JSON.parse(options.body);
    assert.equal(params.name,'get_record');
    const {id}=params.arguments;
    seen.push(id);
    const data=id==='old' ? {found:stillPresent,id} : {found:Boolean(current),record:current};
    return Response.json({result:{structuredContent:data}});
  };
  await verifyPluginRecords(site,plugin(record));
  assert.deepEqual(seen,['north','old']);
  await assert.rejects(verifyPluginRecords(site,plugin({...record,sources:[]})),/data differs/);
  await assert.rejects(verifyPluginRecords(site,plugin(null)),/availability differs/);
  await assert.rejects(verifyPluginRecords(site,plugin(record,true)),/availability differs/);
  await assert.rejects(verifyPluginRecords(site,async()=>new Response('',{status:503})),/HTTP error/);
});

test('Cloudflare preserves directory paths and invokes media code only for the walkthrough',async()=>{
  const {uploadForm,mediaModule}=require('../scripts/cloudflare.cjs');
  const form=uploadForm(script,'test-receipt');
  const metadata=JSON.parse(await form.get('metadata').text());
  assert.equal(metadata.assets.jwt,'test-receipt');
  assert.equal(metadata.assets.config.html_handling,'auto-trailing-slash');
  assert.deepEqual(metadata.assets.config.run_worker_first,['/assets/plugin/codex-review.webm']);
  assert.deepEqual(metadata.bindings,[{type:'assets',name:'ASSETS'}]);
  assert.equal(await form.get(metadata.main_module).text(),mediaModule());
});
test('unsafe inputs fail before upload',()=>{
  assert.throws(()=>deliveryFiles(sample().set('CNAME',Buffer.from('other.example'))));
  assert.throws(()=>deliveryFiles(sample().set('events.json',Buffer.from('!'))));
  assert.throws(()=>deliveryFiles(sample().set('bad.exe',Buffer.from('bad'))));
  assert.throws(()=>deliveryFiles(sample().set('large.json',{length:25*1024*1024+1})),/25 MiB/);
});
test('asset manifest includes every checked path and distinguishes content types',()=>{
  const files=deliveryFiles(sample());
  files.set('example.js',Buffer.from('test'));
  const {body,byHash}=manifest(files);
  assert.equal(Object.keys(body).length,files.size);
  for(const [name,data] of files) {
    const row=body['/'+name];
    assert.match(row.hash,/^[0-9a-f]{32}$/);
    assert.equal(row.size,data.length);
    assert(byHash.get(row.hash).data.equals(data));
  }
  assert.equal(body['/index.html'].hash,body['/years/1944/index.html'].hash);
  assert.notEqual(body['/index.html'].hash,body['/example.js'].hash);
});
test('static asset partitions keep a record and its JSON on the same host',()=>{
  const files=sample();
  assert.equal(parts(files).size,1);
  const split=parts(files,true);
  assert.equal(split.size,3);
  assert.equal(groupFor('records/index.html',true),script);
  assert.equal(groupFor('events.json',true),script);
  for(const [name,bytes] of files){
    assert.equal(split.get(groupFor(name,true)).get(name),bytes);
    assert.equal([...split.values()].filter(g=>g.has(name)).length,1);
  }
  for (const id of ['north','west','east']) assert.equal(groupFor('records/'+id+'/index.html',true),groupFor('records/'+id+'/record.json',true));
});
test('reusable assets need no upload and missing hashes fail closed',async()=>{
  const account='a'.repeat(32);
  const files=manifest(sample());
  assert.equal(await upload(account,files,{jwt:'example',buckets:[]}), 'example');
  await assert.rejects(upload(account,files,{jwt:'example',buckets:[['unknown']]}),/Unknown/);
});
