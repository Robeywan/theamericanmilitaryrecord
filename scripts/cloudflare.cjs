'use strict';

// Direct static hosting. No build or publication depends on a remote Git service.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {gzipSync} = require('node:zlib');
const {randomUUID} = require('node:crypto');
const {open, save, digest, key} = require('./site-pack.cjs');
const {assemble,rules} = require('./incremental.cjs');
const {adoption, planRelease} = require('./impact.cjs');
const {localStorage} = require('./release.cjs');

const hostname = 'americanmilitaryrecord.com';
const script = 'american-military-record-site';
const types = {
  '.html':'text/html; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.js':'application/javascript; charset=utf-8',
  '.txt':'text/plain; charset=utf-8', '.xml':'application/xml; charset=utf-8',
  '.tsv':'text/tab-separated-values; charset=utf-8', '.svg':'image/svg+xml',
  '.jpg':'image/jpeg', '.webp':'image/webp', '.webm':'video/webm', '':'text/plain',
};
const mime = name => {
  const type = types[path.extname(name)];
  assert(type,'Missing MIME type for '+name);
  return type;
};
function deliveryFiles(files) {
  const out = new Map(files);
  assert.equal(files.get('CNAME').toString().trim(),hostname);
  // Whitespace is the only permitted change to the published data.
  const source = files.get('events.json').toString('utf8');
  const rows = JSON.parse(source);
  const compact = Buffer.from(JSON.stringify(rows)+'\n');
  assert.deepEqual(JSON.parse(compact),rows);
  out.set('events.json',compact);
  for (const [name,bytes] of out) {
    assert(bytes.length<=25*1024*1024,'Asset exceeds the 25 MiB limit. Stop and review storage for '+name);
    mime(name);
  }
  return out;
}
function verifySource(previous) {
  assert(!previous.meta.imported && previous.meta.rules && key(previous.meta.rules)===key(rules()),
    'Release tools have changed since verification');
  const next=assemble(previous);
  assert.equal(next.files.size,previous.files.size);
  for (const [name,buf] of next.files) assert(buf.equals(previous.files.get(name)),'Stale release input '+name);
}
function needComplete() {
  for(const name of ['AMR_CANDIDATE','AMR_SITE_OUTPUT','AMR_VERIFY_OUTPUT','WCAG_SHARD','WCAG_CONFIG','CI','GITHUB_ACTIONS']){
    assert(!process.env[name],'Only a complete local release may publish. Unset '+name);
  }
}
function mediaModule() {
  return fs.readFileSync(path.join(__dirname,'video-range.mjs'),'utf8').replace(/\r\n/g,'\n');
}
function uploadForm(name,jwt) {
  const form=new FormData();
  const metadata={assets:{jwt,config:{html_handling:'auto-trailing-slash'}}};
  if(name===script){
    metadata.main_module='video-range.mjs';
    metadata.compatibility_date='2026-12-18';
    metadata.bindings=[{type:'assets',name:'ASSETS'}];
    metadata.assets.config.run_worker_first=['/assets/plugin/codex-review.webm'];
    form.append(metadata.main_module,new Blob([mediaModule()],{type:'application/javascript+module'}),metadata.main_module);
  }
  form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}));
  return form;
}
function check() {
  needComplete();
  const base = localStorage();
  const target = path.join(base,'cloudflare');
  fs.mkdirSync(target,{recursive:true});
  const job=fs.mkdtempSync(path.join(target,'verify-'));
  const temp=path.join(job,'tmp');
  fs.mkdirSync(temp);
  const env={...process.env,TEMP:temp,TMP:temp,TMPDIR:temp,WCAG_REPORT:path.join(job,'local.json')};
  const run=(...args)=>execFileSync(process.execPath,args,{cwd:path.join(__dirname,'..'),env,stdio:'inherit'});
  run('.wcag/release.cjs');
  const proven=open(path.join(base,'verified.amr'));
  verifySource(proven);
  const files=deliveryFiles(proven.files);
  const last=path.join(target,'live.amr');
  let plan;
  if (fs.existsSync(last)) {
    const old=open(last);
    plan=planRelease(files,old,key(proven.meta.rules.checks)!==key(old.meta.rules.checks) ||
      key(proven.meta.rules.templates)!==key(old.meta.rules.templates));
    if (proven.meta.plan.full) plan=planRelease(files,old,true);
  } else {
    // A complete successful local release covers every source and template.
    // Recheck every shared journey on the compact transport representation.
    plan=adoption(files);
  }
  const localPlan=proven.meta.plan;
  for(const field of ['html','hashes','changed','removed','removedFiles']) {
    plan[field]=[...new Set([...plan[field],...localPlan[field]])];
  }
  plan.dialogs={...plan.dialogs,...localPlan.dialogs};
  for(const field of ['directory','guides','full']) if(localPlan[field]) plan[field]=true;
  const candidate=path.join(job,'candidate.amr');
  // Initialize the new transport with a fresh parse of every public route.
  const links=plan.migration ? {} : proven.meta.links;
  save(candidate,files,{...proven.meta,links,plan,source:proven.id});
  env.AMR_CANDIDATE=candidate;
  env.AMR_LINKS=path.join(job,'links.json');
  env.AMR_BATCHES=path.join(target,'batches');
  env.WCAG_REPORT=path.join(job,'delivery.json');
  run('scripts/check-records.cjs');
  run('--test','plugin/test/worker.test.mjs','.wcag/batches.test.cjs','.wcag/incremental.test.cjs','.wcag/cloudflare.test.cjs');
  const media=digest(mediaModule());
  run('--test','.wcag/video-range.test.cjs');
  assert.equal(media,digest(mediaModule()));
  run('.wcag/check.cjs',job);
  const report=JSON.parse(fs.readFileSync(env.WCAG_REPORT));
  const checked=open(candidate);
  assert.equal(report.package,checked.id);
  assert(report.checks.length && !report.errors.length && !Object.keys(report.findings).length);
  assert(report.checks.every(c=>!c.violations.length));
  verifySource(proven);
  fs.renameSync(candidate,path.join(target,'checked.amr'));
  assert.equal(media,digest(mediaModule()));
  fs.writeFileSync(path.join(target,'approval.json'),JSON.stringify({id:checked.id,media}));
  console.log('Approved delivery package '+checked.id+' after '+report.checks.length+' browser cases.');
}

function manifest(files) {
  const body=Object.create(null), byHash=new Map();
  for (const [name,data] of files) {
    const type=mime(name);
    const hash=digest(type+'\n'+digest(data)).slice(0,32);
    const duplicate=byHash.get(hash);
    if (duplicate) assert(duplicate.data.equals(data) && duplicate.type===type);
    body['/'+name]={hash,size:data.length};
    byHash.set(hash,{type,data});
  }
  return {body,byHash};
}

function groupFor(name,split) {
  if (!split) return script;
  if (/^records\/w/.test(name)) return script+'-w';
  if (/^records\/[nprvg]/.test(name)) return script+'-nprvg';
  return script;
}
function parts(files,split=false) {
  const groups=new Map();
  for(const [name,data] of files) {
    const group=groupFor(name,split);
    if(!groups.has(group)) groups.set(group,new Map());
    groups.get(group).set(name,data);
  }
  for(const group of groups.values()) assert(group.size<=(split?20000:100000),'Static file count limit exceeded');
  return groups;
}
async function upload(account,assets,session,log=console.log) {
  assert(/^[a-f0-9]{32}$/.test(account));
  let token=session.jwt;
  assert(token && Array.isArray(session.buckets));
  let completed=!session.buckets.length;
  for(const [i,bucket] of session.buckets.entries()) {
    assert(!completed && bucket.length);
    const form=new FormData();
    for(const hash of bucket) {
      const entry=assets.byHash.get(hash);
      assert(entry,'Unknown upload asset');
      form.append(hash,new Blob([entry.data.toString('base64')],{type:entry.type}),hash);
    }
    const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/assets/upload?base64=true',{
      method:'POST',headers:{Authorization:'Bearer '+token},body:form,redirect:'error',signal:AbortSignal.timeout(240000)
    });
    const result=await response.json();
    assert(response.ok && result.success,'Asset upload failed ('+response.status+'): '+(result.errors||[]).map(e=>e.code).join(','));
    log('Uploaded batch '+(i+1)+'/'+session.buckets.length+' ('+bucket.length+' assets)');
    if(result.result?.jwt){completed=true; token=result.result.jwt;}
  }
  assert(completed,'No completion receipt');
  return token;
}
function approved() {
  needComplete();
  const base=localStorage();
  const checked=open(path.join(base,'cloudflare','checked.amr'));
  const previous=open(path.join(base,'verified.amr'));
  const proof=JSON.parse(fs.readFileSync(path.join(base,'cloudflare','approval.json'),'utf8'));
  assert.deepEqual(proof,{id:checked.id,media:digest(mediaModule())},'Unverified release or media code');
  assert.equal(previous.id,checked.meta.source,'Run the delivery check again before upload');
  verifySource(previous);
  const files=deliveryFiles(previous.files);
  assert.equal(files.size,checked.files.size);
  for (const [name,data] of files) assert(data.equals(checked.files.get(name)),name);
  return {checked,base};
}
function writeManifests(split=false) {
  const {checked,base}=approved();
  const folder=path.join(base,'cloudflare',checked.id);
  fs.mkdirSync(folder,{recursive:true});
  for(const [name,group] of parts(checked.files,split)) {
    const {body}=manifest(group);
    const packed=gzipSync(Buffer.from(JSON.stringify(body)));
    fs.writeFileSync(path.join(folder,name+'.json.gz'),packed);
    console.log(name,group.size,packed.length,digest(packed));
  }
  console.log('Delivery',checked.id);
}
async function inspect(site,hosts,split=false) {
  const paths=new Set([...adoption(site.files).html,...site.meta.plan.html,
    'records/ww2-dec27-31-lampang-1943-12-31/index.html',
    'records/ww2-guad-jan01-31-gifu-patrols-probe-pillboxes-1943-01-10/index.html',
    'records/yr26-12-28-havana-shipyard/index.html','records/yr26-12-28-havana-shipyard/record.json',
    'api/v1/catalog.tsv','api/v1/years/2026.tsv','sitemap.xml','robots.txt','events.json','research.json',
    'app.js','styles.css','archive.css','decor.js','assets/plugin/codex-review.webm']);
  for(const [name] of site.files) if(name.startsWith('assets/')) paths.add(name);
  for(const name of [...paths]) if(/^records\/[^/]+\/index.html$/.test(name))paths.add(name.replace(/index\.html$/,'record.json'));
  for(const name of paths) {
    const host=hosts[groupFor(name,split)];
    assert(host && (host===hostname || /^[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(host)));
    const url='https://'+host+'/'+name.replace(/(^|\/)index\.html$/,'$1');
    // Browser navigation can receive markup that a generic fetch does not.
    // Compare the real HTML response, including any edge-injected scripts.
    const headers=name.endsWith('.html') ? {Accept:'text/html,application/xhtml+xml'} : {};
    const res=await fetch(url,{headers,redirect:'manual',signal:AbortSignal.timeout(60000)});
    assert.equal(res.status,200,url);
    assert.equal(res.headers.get('content-type')?.split(';')[0],mime(name).split(';')[0],url);
    assert(Buffer.from(await res.arrayBuffer()).equals(site.files.get(name)),'Different content at '+url);
    assert(!res.headers.get('x-robots-tag')?.includes('noindex')||host!==hostname,'Indexing blocked');
  }
  const video='assets/plugin/codex-review.webm';
  const partial=await fetch('https://'+hosts[script]+'/'+video,{headers:{Range:'bytes=1024-2047'},redirect:'manual'});
  assert.equal(partial.status,206,'Byte-range support is required for seeking');
  assert.equal(partial.headers.get('content-range'),'bytes 1024-2047/'+site.files.get(video).length);
  assert(Buffer.from(await partial.arrayBuffer()).equals(site.files.get(video).subarray(1024,2048)));
  console.log(paths.size+' public responses matched the checked delivery package.');
}
async function directStage(split=false) {
  const {checked}=approved();
  const account=process.env.CLOUDFLARE_ACCOUNT_ID;
  const token=process.env.CLOUDFLARE_API_TOKEN;
  assert(account && /^[a-f0-9]{32}$/.test(account) && token,'Cloudflare authorization is required');
  const api=async(method,resource,body)=>{
    const headers={Authorization:'Bearer '+token};
    if(body && !(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
    const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/'+resource,
      {method,headers,body,redirect:'error',signal:AbortSignal.timeout(150000)});
    const result=await res.json();
    assert(res.ok && result.success,'Cloudflare '+method+' '+resource+' failed with '+res.status+' '+(result.errors||[]).map(e=>e.code).join(','));
    return result.result;
  };
  const domain=(await api('GET','subdomain')).subdomain;
  const hosts={};
  for(const [name,group] of parts(checked.files,split)){
    const uri='scripts/'+name;
    const assets=manifest(group);
    const session=await api('POST',uri+'/assets-upload-session',{manifest:assets.body});
    const jwt=await upload(account,assets,session);
    const form=uploadForm(name,jwt);
    // Uploading a version never changes the production deployment.
    const version=await api('POST',uri+'/versions',form);
    hosts[name]=version.id.slice(0,8)+'-'+name+'.'+domain+'.workers.dev';
    console.log(name+' staged version '+version.id+' at '+hosts[name]);
  }
  await inspect(checked,hosts,split);
}
// Compare the public plugin with the release itself. An older origin can
// otherwise pass static plugin smoke tests after a record is corrected.
async function verifyPluginRecords(site,request=fetch) {
  const {changed,removed}=site.meta.plan;
  const ids=new Set([...changed,...removed]);
  if(!ids.size) {
    ids.add('ww2-dec27-31-lampang-1943-12-31');
    ids.add('yr26-12-28-havana-shipyard');
  }
  const retired=new Set(removed);
  for(const id of ids) {
    const file=site.files.get('records/'+id+'/record.json');
    assert.equal(Boolean(file),!retired.has(id),'Unexpected record inventory for '+id);
    const protocol='2025-11-25';
    const res=await request('https://mcp.americanmilitaryrecord.com/mcp',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
      headers:{Accept:'application/json, text/event-stream','Content-Type':'application/json','MCP-Protocol-Version':protocol},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'get_record',arguments:{id}}})
    });
    assert.equal(res.status,200,'Plugin HTTP error for '+id);
    const reply=await res.json();
    assert(!reply.error && !reply.result?.isError,'Plugin error for '+id);
    const value=reply.result?.structuredContent;
    assert.equal(value?.found,Boolean(file),'Plugin availability differs for '+id);
    if(file)assert.deepEqual(value.record,JSON.parse(file.toString('utf8')),'Plugin data differs for '+id);
    else assert.equal(value.id,id,'Plugin did not confirm the retired ID');
  }
  console.log(ids.size+' plugin record lookups matched the release.');
}
function recordLive(split=false) {
  const {checked,base}=approved();
  const hosts=Object.fromEntries([...parts(checked.files,split).keys()].map(k=>[k,hostname]));
  return inspect(checked,hosts,split).then(async()=>{
    execFileSync(process.execPath,['--use-system-ca','plugin/test/live.mjs'],{cwd:path.join(__dirname,'..'),stdio:'inherit'});
    await verifyPluginRecords(checked);
    const folder=path.join(base,'cloudflare');
    const tmp=path.join(folder,randomUUID()+'.tmp');
    fs.copyFileSync(path.join(folder,'checked.amr'),tmp,fs.constants.COPYFILE_EXCL);
    assert.equal(open(tmp).id,checked.id);
    fs.renameSync(tmp,path.join(folder,'live.amr'));
  });
}
if(require.main===module) (async()=>{
  const split=process.argv.includes('--split');
  switch(process.argv[2]){
    case 'check': return check();
    case 'manifest': return writeManifests(split);
    case 'stage': return directStage(split);
    case 'verify-live': return recordLive(split);
    default: throw Error('Expected check, manifest, stage or verify-live');
  }
})().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={verifyPluginRecords,deliveryFiles,mime,manifest,parts,groupFor,script,upload,approved,inspect,verifySource,mediaModule,uploadForm};
