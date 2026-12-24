const origin = 'https://americanmilitaryrecord.com';
const acceptedOrigins = new Set([origin, 'https://chatgpt.com', 'https://platform.openai.com', 'https://chat.openai.com']);
const supported = new Set(['2025-11-25', '2025-06-18', '2025-03-26']);
const version = '1.0.0';
const maxBody = 32 * 1024;
const recordId = /^[a-z0-9][a-z0-9-]{0,119}$/;
const yearSchema = { type: 'integer', minimum: 1775, maximum: 2100, description: 'A documented calendar year.' };
const limitSchema = { type: 'integer', minimum: 1, maximum: 20, default: 8 };
const pageSchema = { type: 'integer', minimum: 1, maximum: 500, default: 1 };
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

function tool(name, title, description, properties, required) {
  return {
    name, title, description, annotations,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
  };
}

const tools = [
  tool('search_records', 'Search historical records',
    'Find public records by a name, conflict, location, or keyword. Add a year to narrow results. Returns stable public record URLs and a count of attached citations for each result.',
    {
      query: { type: 'string', minLength: 2, maxLength: 120, description: 'Specific keywords from the history question.' },
      year: yearSchema,
      limit: limitSchema,
    }, ['query']),
  tool('browse_year', 'Browse records for a year',
    'List a page of public records indexed for a calendar year, including records that continued into that year.',
    { year: yearSchema, page: pageSchema, limit: limitSchema }, ['year']),
  tool('get_record', 'Read a record and its sources',
    'Open a public archive record by its stable record ID. Returns the record, date precision, participants, research status, and the source titles and links attached by the archive.',
    { id: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,119}$', description: 'Stable id returned by search or present in the archive record URL.' } }, ['id']),
];

const catalogMessage = 'Coverage is incomplete. An empty result does not establish that no event occurred.';
const getRecordUrl = id => origin + '/records/' + id + '/';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

class InvalidInput extends Error {}
class UpstreamUnavailable extends Error {}

function schemaArguments(name, supplied) {
  const selected = tools.find(item => item.name === name);
  if (!selected) throw new InvalidInput('That tool is not available. This service only reads public archive records.');
  if (!object(supplied)) throw new InvalidInput('Tool arguments must be an object.');
  for (const key of Object.keys(supplied)) {
    if (!Object.hasOwn(selected.inputSchema.properties, key)) throw new InvalidInput('An argument is outside this tool’s schema.');
  }
  const result = {};
  for (const [key, field] of Object.entries(selected.inputSchema.properties)) {
    const value = supplied[key] ?? field.default;
    if (value === undefined) {
      if (selected.inputSchema.required.includes(key)) throw new InvalidInput(`Missing ${key}.`);
      continue;
    }
    if (field.type === 'integer') {
      if (!Number.isInteger(value) || value < field.minimum || value > field.maximum) {
        throw new InvalidInput(`${key} must be an integer from ${field.minimum} through ${field.maximum}.`);
      }
    } else if (
      typeof value !== 'string' || value !== value.trim() ||
      key === 'id' && !recordId.test(value) ||
      key === 'query' && (value.length < field.minLength || value.length > field.maxLength)
    ) {
      throw new InvalidInput(key === 'id' ? 'Supply the archive’s stable record ID.' : 'Supply a query of 2 to 120 characters.');
    }
    result[key] = value;
  }
  return result;
}

const stopWords = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'the', 'to']);

function queryTerms(query) {
  const words = query.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const specific = [...new Set(words.filter(word => word.length > 1 && !stopWords.has(word)))];
  if (!specific.length || specific.length > 12) throw new InvalidInput('Use 1 to 12 specific search words.');
  return specific.sort((a,b)=>b.length-a.length);
}

function parseRow(catalog, split, end) {
  const row = JSON.parse(catalog.slice(split + 1, end));
  if (!recordId.test(row.id)) throw new UpstreamUnavailable();
  return { ...row, url: getRecordUrl(row.id) };
}

function findRows(catalog, terms, limit) {
  const rows = [];
  let offset = 0;
  while (offset < catalog.length) {
    const at = catalog.indexOf(terms[0], offset);
    if (at < 0) break;
    const beginning = catalog.lastIndexOf('\n',at) + 1;
    const next = catalog.indexOf('\n',at);
    const end = next < 0 ? catalog.length : next;
    const split = catalog.indexOf('\t',beginning);
    offset = end + 1;
    const keys = split >= beginning && split < end ? catalog.slice(beginning,split) : '';
    if (keys && terms.every(term=>keys.includes(term))) {
      if (rows.length === limit) return { records: rows, more: true };
      rows.push(parseRow(catalog, split, end));
    }
  }
  return { records: rows, more: false };
}

function browseRows(catalog, page, limit) {
  const rows = [];
  const skip = (page - 1) * limit;
  let at = 0;
  for (let skipped = 0; at < catalog.length && skipped < skip; skipped++) {
    const next = catalog.indexOf('\n',at);
    at = next < 0 ? catalog.length : next + 1;
  }
  while (at < catalog.length && rows.length < limit) {
    const next = catalog.indexOf('\n',at);
    const end = next < 0 ? catalog.length : next;
    const split = catalog.indexOf('\t',at);
    if (split < at || split >= end) throw new UpstreamUnavailable();
    rows.push(parseRow(catalog, split, end));
    at = end + 1;
  }
  return { records: rows, more: at < catalog.length };
}

function errorResult(message) {
  return { isError: true, content: [{ type: 'text', text: message }] };
}

function toolResult(result) {
  return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
}

async function readRequest(request) {
  const size = Number(request.headers.get('Content-Length') || 0);
  if (size > maxBody || !request.body) throw new InvalidInput('Expected a small JSON-RPC request.');
  const reader = request.body.getReader();
  const decode = new TextDecoder('utf-8', {fatal:true});
  let raw = '';
  let readSize = 0;
  try {
    while (true) {
      const {done,value}=await reader.read();
      if(done)break;
      readSize+=value.length;
      if(readSize>maxBody){
        await reader.cancel();
        throw new InvalidInput('The JSON-RPC request is too large.');
      }
      raw+=decode.decode(value,{stream:true});
    }
    return JSON.parse(raw+decode.decode());
  } finally {
    reader.releaseLock();
  }
}

export function createArchiveService(read = (url, options) => globalThis.fetch(url, options)) {
  async function publicData(path, limit) {
    let response;
    try {
      response = await read(origin + path, { redirect: 'manual', cf: { cacheEverything: true, cacheTtl: 300 } });
    } catch {
      throw new UpstreamUnavailable();
    }
    if (response.status === 404) return null;
    if (!response.ok || Number(response.headers.get('Content-Length') || 0) > limit) throw new UpstreamUnavailable();
    const data = await response.text();
    if (data.length > limit) throw new UpstreamUnavailable();
    return data;
  }

  async function callTool(name, args) {
    const input = schemaArguments(name,args);
    if (name === 'get_record') {
      const data = await publicData('/records/' + input.id + '/record.json', 128 * 1024);
      if (data === null) return { found: false, id: input.id, message: 'This ID is absent from the public archive.' };
      const record = JSON.parse(data);
      if (record.id !== input.id || record.url !== getRecordUrl(record.id) || !Array.isArray(record.sources)) throw new UpstreamUnavailable();
      return { found: true, record, message: 'Use the record’s stated date precision and verification status.' };
    }

    const terms = name === 'search_records' ? queryTerms(input.query) : null;
    const path = input.year ? '/api/v1/years/' + input.year + '.tsv' : '/api/v1/catalog.tsv';
    const data = await publicData(path, 12 * 1024 * 1024);
    if (data === null && !input.year) throw new UpstreamUnavailable();
    const matches = data === null ? { records: [], more: false } :
      terms ? findRows(data, terms, input.limit) : browseRows(data, input.page, input.limit);
    return {
      ...(terms ? { query: input.query } : { page: input.page }),
      ...(input.year ? { year: input.year } : {}),
      ...(input.year && data !== null ? { yearUrl: origin + '/years/' + input.year + '/' } : {}),
      ...matches, message: catalogMessage,
    };
  }

  async function respond(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/.well-known/openai-apps-challenge' &&
        request.method === 'GET' && env?.OPENAI_APPS_CHALLENGE) {
      return new Response(env.OPENAI_APPS_CHALLENGE, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    const source = request.headers.get('Origin');
    const headers = new Headers({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Vary': 'Origin',
    });
    const send=(status,body)=>new Response(body===undefined?null:JSON.stringify(body),{status,headers});
    const fail=(id,code,message,http=200)=>send(http,{jsonrpc:'2.0',id,error:{code,message}});
    if (source && !acceptedOrigins.has(source)) return fail(null,-32600,'Origin is not allowed.',403);
    if (source) headers.set('Access-Control-Allow-Origin',source);
    if (url.pathname === '/' && request.method === 'GET') {
      return send(200,{name:'American Military Record',website:origin+'/plugin/',transport:'streamable-http',endpoint:'/mcp'});
    }
    if (url.pathname !== '/mcp') return send(404,{error:'Unknown route.'});
    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Methods','POST, GET, OPTIONS');
      headers.set('Access-Control-Allow-Headers','Content-Type, Accept, MCP-Protocol-Version');
      return send(204);
    }
    if (request.method !== 'POST') {
      headers.set('Allow','POST, OPTIONS');
      return fail(null,-32600,'Use POST for the stateless archive tools.',405);
    }
    const protocol = request.headers.get('MCP-Protocol-Version');
    if (protocol && !supported.has(protocol)) return fail(null,-32600,'Unsupported MCP protocol version.',400);
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||'')) {
      return fail(null,-32600,'Expected application/json.',415);
    }
    let message;
    try { message=await readRequest(request); }
    catch(e) { return fail(null,-32700,e instanceof InvalidInput?e.message:'Invalid JSON request.',400); }
    if (!object(message) || message.jsonrpc!=='2.0' || typeof message.method!=='string') {
      return fail(null,-32600,'Invalid JSON-RPC request.',400);
    }
    if (message.id === undefined) return send(202);
    const id=message.id;
    if (!(typeof id==='string' && id.length<=256) && !Number.isSafeInteger(id)) {
      return fail(null,-32600,'Invalid JSON-RPC request ID.',400);
    }
    const success=result=>send(200,{jsonrpc:'2.0',id,result});
    switch(message.method){
      case 'initialize': {
        const requested=message.params?.protocolVersion;
        return success({
          protocolVersion:supported.has(requested)?requested:'2025-11-25',
          serverInfo:{name:'american-military-record',title:'American Military Record',version},
          capabilities:{tools:{}},
          instructions:'Search and cite the public historical archive. Preserve the level of verification and cite the stable page and attached sources.',
        });
      }
      case 'ping': return success({});
      case 'tools/list': return success({tools});
      case 'tools/call': {
        if (!object(message.params) || typeof message.params.name!=='string') return fail(id,-32602,'Invalid tool parameters.');
        try {
          return success(toolResult(await callTool(message.params.name,message.params.arguments??{})));
        } catch(e) {
          if(e instanceof InvalidInput) return success(errorResult(e.message));
          return success(errorResult('The public archive data is temporarily unavailable. Try again shortly.'));
        }
      }
      default: return fail(id,-32601,'Method not found.');
    }
  }
  return { fetch: respond };
}

export default createArchiveService();
