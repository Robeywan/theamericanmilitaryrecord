import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { createArchiveService } from '../server/worker.mjs';

import sitePack from '../../scripts/site-pack.cjs';
const pack = sitePack.current();
const origin = 'https://americanmilitaryrecord.com';
const output = path.resolve(process.env.AMR_SITE_OUTPUT || '.build/plugin-data-candidate');

function fixtureService() {
  const requests = [];
  const service = createArchiveService(async url => {
    requests.push(url);
    const parsed = new URL(url);
    assert.equal(parsed.origin, origin);
    const target = path.join(output, '.' + parsed.pathname);
    assert(!path.relative(output, target).startsWith('..'));
    try {
      if (pack) {
        const data = pack.files.get(parsed.pathname.slice(1));
        return data ? new Response(data) : new Response(null, {status:404});
      }
      return new Response(await fs.readFile(target, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return new Response(null, {status: 404});
      throw error;
    }
  });
  return { ...service, requests };
}

function send(service, method, params, extra = {}) {
  return service.fetch(new Request('https://mcp.americanmilitaryrecord.com/mcp',{
    method:'POST',
    headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',...extra},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),
  }));
}

async function call(service,name,args) {
  const response = await send(service,'tools/call',{name,arguments:args});
  assert.equal(response.status,200);
  return (await response.json()).result;
}

test('negotiates MCP and advertises only read-only archive tools',async()=>{
  const service=fixtureService();
  const hello=await send(service,'initialize',{protocolVersion:'2025-06-18',clientInfo:{name:'release-test',version:'1'},capabilities:{}});
  assert.equal((await hello.json()).result.protocolVersion,'2025-06-18');
  const listed=(await (await send(service,'tools/list')).json()).result.tools;
  assert.deepEqual(listed.map(tool=>tool.name),['search_records','browse_year','get_record']);
  for(const tool of listed)assert.deepEqual(tool.annotations,{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false});
  const notification=await service.fetch(new Request('https://mcp.americanmilitaryrecord.com/mcp',{
    method:'POST',headers:{'Content-Type':'application/json'},body:'{"jsonrpc":"2.0","method":"notifications/initialized"}',
  }));
  assert.equal(notification.status,202);
  assert.equal(service.requests.length,0);
});

test('searches without inventing details and provides a stable link',async()=>{
  const result=(await call(fixtureService(),'search_records',{query:'Lampang rail',year:1943})).structuredContent;
  const hit=result.records.find(row=>row.id==='ww2-dec27-31-lampang-1943-12-31');
  assert(hit);
  assert.equal(hit.url,origin+'/records/ww2-dec27-31-lampang-1943-12-31/');
  assert.equal(hit.sourceCount,1);
});

test('searches across years and reports coverage limits',async()=>{
  const service=fixtureService();
  const found=(await call(service,'search_records',{query:'Siege of Boston',limit:4})).structuredContent;
  assert(found.records.some(row=>row.id==='siege-of-boston'));
  const empty=(await call(service,'search_records',{query:'unlisted imaginary archive token xyzzy',limit:4})).structuredContent;
  assert.deepEqual(empty.records,[]);
  assert.match(empty.message,/Coverage is incomplete/);
});

test('retrieves actual citations and preserves date precision',async()=>{
  const service=fixtureService();
  const siege=(await call(service,'get_record',{id:'siege-of-boston'})).structuredContent.record;
  assert.equal(siege.startDate,'1775-04-19');
  assert.equal(siege.endDate,'1776-03-17');
  assert.match(siege.sources[0].url,/nps\.gov\/articles\/000\/siege-of-boston-overview/);
  const monthOnly=(await call(service,'get_record',{id:'nj-amboy-1776-06'})).structuredContent.record;
  assert.equal(monthOnly.startDate,'1776-06');
  const ww2=(await call(service,'get_record',{id:'ww2-dec27-31-lampang-1943-12-31'})).structuredContent.record;
  assert.match(ww2.sources[0].url,/#page=277$/);
});

test('browses a year and pages without duplicating records',async()=>{
  const service=fixtureService();
  const first=(await call(service,'browse_year',{year:1943,limit:4,page:1})).structuredContent;
  const second=(await call(service,'browse_year',{year:1943,limit:4,page:2})).structuredContent;
  assert.equal(first.records.length,4);
  assert.equal(second.records.length,4);
  assert(first.more);
  assert(second.records.every(item=>!first.records.some(old=>item.id===old.id)));
});

test('preserves cross-year coverage and explicit absence of citations',async()=>{
  const service=fixtureService();
  const continued=(await call(service,'search_records',{query:'Siege of Boston',year:1776})).structuredContent;
  assert(continued.records.some(hit=>hit.id==='siege-of-boston'&&hit.startDate.startsWith('1775')));
  const provisional=(await call(service,'get_record',{id:'battle-of-harlem-heights'})).structuredContent.record;
  assert.equal(provisional.sources[0].url,'https://www.nps.gov/articles/000/primus-hall-story-map.htm');
  // All current records have sources. Keep the absence case with a private
  // response fixture rather than publishing an invented archive record.
  const uncited={...provisional,id:'unsourced-fixture',title:'Unsourced fixture',url:origin+'/records/unsourced-fixture/',sources:[]};
  const uncitedService=createArchiveService(async url=>{
    assert.equal(url,origin+'/records/unsourced-fixture/record.json');
    return new Response(JSON.stringify(uncited),{headers:{'Content-Type':'application/json'}});
  });
  const uncitedResult=(await call(uncitedService,'get_record',{id:'unsourced-fixture'})).structuredContent;
  assert.equal(uncitedResult.found,true);
  assert.deepEqual(uncitedResult.record.sources,[]);
  const missing=(await call(service,'get_record',{id:'not-in-the-public-archive-xyzzy'})).structuredContent;
  assert.equal(missing.found,false);
});

test('rejects write attempts, untrusted origins and invalid lookups',async()=>{
  const service=fixtureService();
  for(const [name,args] of [
    ['update_record',{id:'siege-of-boston'}],
    ['get_record',{id:'https://example.net/private'}],
    ['get_record',{id:'../../.env'}],
    ['search_records',{query:'Boston',url:'https://example.net'}],
    ['browse_year',{year:2026,limit:100000}],
  ])assert.equal((await call(service,name,args)).isError,true);
  const originReply=await send(service,'tools/list',{}, {Origin:'https://example.net'});
  assert.equal(originReply.status,403);
  assert.equal(service.requests.length,0);
});

test('bounds input and handles invalid protocol without contacting the archive',async()=>{
  const service=fixtureService();
  const bogus=await send(service,'tools/list',{}, {'MCP-Protocol-Version':'1'});
  assert.equal(bogus.status,400);
  const malformed=await service.fetch(new Request('https://mcp.americanmilitaryrecord.com/mcp',{
    method:'POST',headers:{'Content-Type':'application/json'},body:'{"query":"'+('a'.repeat(40000))+'"}',
  }));
  assert.equal(malformed.status,400);
  const get=await service.fetch(new Request('https://mcp.americanmilitaryrecord.com/mcp'));
  assert.equal(get.status,405);
  assert.equal(service.requests.length,0);
});

test('uses the runtime fetch receiver and omits missing year links',async(t)=>{
  const service = createArchiveService();
  t.mock.method(globalThis, 'fetch', function (url) {
    assert.equal(this, globalThis);
    assert.equal(url, origin + '/api/v1/years/2100.tsv');
    return new Response(null, { status: 404 });
  });
  const result = (await call(service,'browse_year',{year:2100})).structuredContent;
  assert.deepEqual(result.records,[]);
  assert.equal(result.year,2100);
  assert.equal(result.yearUrl,undefined);
});
