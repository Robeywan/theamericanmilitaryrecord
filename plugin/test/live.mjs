import assert from 'node:assert/strict';

const site = 'https://americanmilitaryrecord.com';
const endpoint = 'https://mcp.americanmilitaryrecord.com/mcp';
const protocol = '2025-11-25';

async function send(method, params, headers = {}, id = 1) {
  return fetch(endpoint, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
    headers: {
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
      'MCP-Protocol-Version': protocol,
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });
}

async function call(method, params) {
  const reply = await send(method, params);
  assert.equal(reply.status, 200, method + ' HTTP status');
  const body = await reply.json();
  assert(!body.error, body.error?.message);
  return body.result;
}

async function tool(name, args) {
  const result = await call('tools/call', { name, arguments: args });
  assert(!result.isError, result.content?.[0]?.text);
  return result.structuredContent;
}

async function publicPage(path, expected) {
  const response = await fetch(site + path, { redirect: 'error', signal: AbortSignal.timeout(20_000) });
  assert.equal(response.status, 200, path);
  assert.match(await response.text(), expected);
}

const initialized = await call('initialize', { protocolVersion: protocol, capabilities: {}, clientInfo: {name: 'archive-release-check', version: '1'} });
assert.equal(initialized.protocolVersion, protocol);
const tools = await call('tools/list', {});
assert.deepEqual(tools.tools.map(tool=>tool.name), ['search_records','browse_year','get_record']);
assert(tools.tools.every(tool=>tool.annotations.readOnlyHint && !tool.annotations.destructiveHint && !tool.annotations.openWorldHint));

const cases = [
  ['year-filtered search and original citation',async()=>{
    const result = await tool('search_records', { query: 'Lampang rail yards', year: 1943 });
    const match = result.records.find(row=>row.id==='ww2-dec27-31-lampang-1943-12-31');
    assert(match);
    const { record } = await tool('get_record', { id: match.id });
    assert.equal(record.url, match.url);
    assert.equal(new URL(record.url).origin, site);
    assert.equal(record.startDate, '1943-12-31');
    assert.match(record.sources[0].url, /^https:\/\/www\.govinfo\.gov\/.+#page=277$/);
    await publicPage(new URL(record.url).pathname, /PDF page 277/);
  }],
  ['search across all years and verify a date range',async()=>{
    const result = await tool('search_records', { query: 'Siege of Boston' });
    assert(result.records.some(row=>row.id==='siege-of-boston'));
    const { record } = await tool('get_record', { id: 'siege-of-boston' });
    assert.equal(record.startDate, '1775-04-19');
    assert.equal(record.endDate, '1776-03-17');
    assert.match(record.sources[0].url, /nps\.gov\/.+siege-of-boston/);
  }],
  ['two distinct pages of the 1943 archive',async()=>{
    const first = await tool('browse_year', { year: 1943, page: 1, limit: 3 });
    const second = await tool('browse_year', { year: 1943, page: 2, limit: 3 });
    assert.equal(second.records.length, 3);
    assert.equal(second.more, true);
    assert(second.records.every(item=>!first.records.some(old=>old.id===item.id)));
  }],
  ['year-only dates and a historical citation',async()=>{
    const { record: siege } = await tool('get_record', { id: 'siege-of-quebec-1775-1776' });
    assert.deepEqual([siege.startDate,siege.endDate], ['1775','1776']);
    const { record: battle } = await tool('get_record', { id: 'battle-of-harlem-heights' });
    assert.equal(battle.sources[0].url, 'https://www.nps.gov/articles/000/primus-hall-story-map.htm');
  }],
  ['reject write and invalid and untrusted requests',async()=>{
    for (const [name,args] of [
      ['update_record',{id:'siege-of-boston'}],
      ['get_record',{id:'../not-a-record'}],
      ['search_records',{query:'public records', includePrivate:true}],
    ]) {
      const invalid = await call('tools/call', { name, arguments: args });
      assert.equal(invalid.isError,true);
    }
    const rejected = await send('tools/list', {}, {Origin:'https://example.net'});
    assert.equal(rejected.status,403);
  }],
  ['read the plugin and policy pages at their permanent URLs',async()=>{
    await Promise.all([
      publicPage('/plugin/', /American Military Record plugin/),
      publicPage('/plugin/privacy/', /Data retention/),
      publicPage('/plugin/terms/', /Plugin terms of use/),
      publicPage('/plugin/support/', /Plugin support/),
      publicPage('/plugin/demo/', /id="walkthrough-transcript"/),
    ]);
    const recording = await fetch(site + '/assets/plugin/codex-review.webm', {
      method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(20_000),
    });
    assert.equal(recording.status,200);
    assert.match(recording.headers.get('Content-Type') ?? '', /^video\/webm\b/);
  }],
];
const results = await Promise.allSettled(cases.map(([,run])=>run()));
results.forEach((result,index)=>{
  if (result.status==='fulfilled') console.log('Passed ' + cases[index][0]);
  else console.error(cases[index][0] + ' failed. ' + result.reason.message);
});
if(results.some(result=>result.status==='rejected'))process.exitCode=1;
