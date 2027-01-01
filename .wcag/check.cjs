// WCAG 2.2 Level AA release check. Node 22+, see REVIEW.md.
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {gzipSync}=require('node:zlib');
const {shard,batches,probesFor,buildKey,checkpoint}=require('./batches.cjs');
const modules=[__dirname,path.join(require('node:os').homedir(),'Codex Projects','Tools','WCAG-2.2-AA','.wcag')]; const dependency=name=>require(require.resolve(name,{paths:modules}));
const {chromium}=dependency('playwright'),axe=dependency('axe-core'),{parse,serialize}=dependency('parse5');
const {verifyArchiveJourney,verifyEnhancedRecord,verifyMobileCard,verifyExtremeZoomReflow,verifyPluginWalkthrough}=require('./archive-journeys.cjs');
const pack=require('../scripts/site-pack.cjs').current();
const config=JSON.parse(fs.readFileSync(process.env.WCAG_CONFIG||path.join(__dirname,'config.json'),'utf8'));
const setup=pack ? require('../scripts/impact.cjs').settings(config,pack.meta.plan,pack.files) : config;
const scoped=pack && !pack.meta.plan.full;
const root=pack ? path.dirname(process.env.AMR_CANDIDATE) : fs.realpathSync(process.argv[2]||setup.root);
const readHTML=pack ? pack.read : file=>fs.readFileSync(path.join(root,file),'utf8');
const report={version:axe.version,html:0,images:0,documents:0,media:0,checks:[],errors:[],warnings:[],findings:{},samples:[]};
const files=[],families=new Map();
const tags=['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'];
const mime={html:'text/html',htm:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',webmanifest:'application/manifest+json',json:'application/json',svg:'image/svg+xml',png:'image/png',webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',woff:'font/woff',woff2:'font/woff2',avif:'image/avif',mp3:'audio/mpeg',mp4:'video/mp4',webm:'video/webm',vtt:'text/vtt',wasm:'application/wasm',ico:'image/x-icon'};
function walk(dir=''){
 for(const x of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
  if(x.name.startsWith('.')||x.isSymbolicLink()||['node_modules','vendor','test-results','playwright-report'].includes(x.name))continue;
  const rel=dir+x.name;
  if(x.isDirectory())walk(rel+'/');
  else if(/\.html?$/i.test(x.name))files.push(rel);
  else if(/\.(pdf|docx?|xlsx?|pptx?|epub)$/i.test(x.name))report.documents++;
  else if(/\.(mp[34]|ogg|webm|m4a|wav|mov)$/i.test(x.name))report.media++;
 }
}
function fault(rule,file){
 report.findings[rule]=(report.findings[rule]||0)+1;
 if(report.samples.length<30)report.samples.push([rule,file]);
}
function structure(file){
 const doc=parse(readHTML(file));report.html++;
 let hasTitle=false,outline=[],hasH1=false;
 function visit(n){
  const t=n.tagName,a=Object.fromEntries((n.attrs||[]).map(x=>[x.name,x.value]));
  if(t==='html'&&!a.lang?.trim())fault('html-lang',file);
  if(t==='title'&&n.namespaceURI?.endsWith('xhtml')&&n.childNodes.some(c=>c.value?.trim()))hasTitle=true;
  if(t==='h1')hasH1=true;
  if(t==='img'){report.images++;if(a.alt===undefined&&!a['aria-label']&&!a['aria-labelledby']&&!a.title&&!['none','presentation'].includes(a.role)&&a['aria-hidden']!=='true')fault('image-alternative',file)}
  if(t==='meta'&&a.name?.toLowerCase()==='viewport'&&/(?:user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*(?:0(?:\.\d+)?|1(?:\.\d+)?)(?:\s*[,;]|\s*$))/i.test(a.content))fault('zoom-disabled',file);
  if(t==='input'&&a.type==='image'&&!a.alt&&!a['aria-label']&&!a['aria-labelledby']&&!a.title)fault('image-button-name',file);
  if(['main','h1','nav','form','header','footer','body','article','dialog'].includes(t)&&outline.length<14)outline.push(t+':'+(a.class||'').split(' ')[0]);
  for(const child of n.childNodes||[])if(child.tagName||child.nodeName==='#document')visit(child);
 }
 visit(doc); if(!hasTitle)fault('page-title',file);
 if(!hasH1&&report.warnings.length<40)report.warnings.push(['Review primary heading',file]);
 const parts=file.split('/');
 let section=parts.length===1?'root':parts.slice(0,-1).slice(0,2).map(s=>s.replace(/[0-9]+/g,'#')).join('/');
 if(setup.staticArchive&&parts[0]==='records'&&parts.length===3)section='record';
 if(setup.staticArchive&&parts[0]==='years')section=parts.length>3?'year pagination':'year index';
 const key=section+'|'+outline.join('|');
 if(!families.has(key))families.set(key,file);
}
// Axe needs script execution. Audit the HTML parsed with scripting off and the
// same CSS in a fresh context. The archive journeys use Chromium's actual
// JavaScript-disabled mode for navigation, readability and focus verification.
function noScriptLayout(file){
 const doc=parse(readHTML(file),{scriptingEnabled:false});
 function stripExecutable(node){
  if(!node.childNodes)return;
  node.childNodes=node.childNodes.flatMap(child=>{
   if(child.tagName==='script'&&!child.attrs?.some(a=>a.name==='type'&&a.value==='application/ld+json'))return [];
   if(child.attrs)child.attrs=child.attrs.filter(a=>!a.name.startsWith('on'));
   stripExecutable(child);
   return child.tagName==='noscript'?child.childNodes||[]:[child];
  });
 }
 stripExecutable(doc);
 return serialize(doc);
}
async function withinTime(promise,label){
 let timer;
 try{
  return await Promise.race([promise,new Promise((_,reject)=>{
   timer=setTimeout(()=>reject(new Error(label)),15000);
  })]);
 }finally{clearTimeout(timer)}
}
// Serve the actual build's large indexes with HTTP compression. Thousands of
// fresh browser contexts request both files during a single release check.
const compressedIndexes=new Map();
const server=http.createServer((req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost'),segments=decodeURIComponent(u.pathname).split('/').filter(Boolean);
  if(segments.some(s=>s.startsWith('.')||s.includes('\\')||s.includes(':')))throw Error();
  let file=path.join(root,...segments),relative;
  if(pack){
   relative=segments.join('/');
   if(!pack.files.has(relative))relative=(relative?relative+'/':'')+'index.html';
   if(!pack.files.has(relative))throw Error();
   file=relative;
  }else{
   if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');
   relative=path.relative(root,fs.realpathSync(file));
   if(relative.startsWith('..')||path.isAbsolute(relative)||!fs.statSync(file).isFile())throw Error();
  }
  const ext=path.extname(file).slice(1).toLowerCase();
  res.setHeader('Content-Type',(mime[ext]||'application/octet-stream')+(/^(html?|js|mjs|css|json)$/.test(ext)?'; charset=utf-8':''));
  if(relative==='events.json'||relative==='research.json'){
   res.setHeader('Vary','Accept-Encoding');
   if((req.headers['accept-encoding']||'').split(',').some(token=>token.trim()==='gzip')){
    if(!compressedIndexes.has(relative)){
     compressedIndexes.set(relative,gzipSync(pack ? pack.files.get(relative) : fs.readFileSync(file),{level:1}));
    }
    res.setHeader('Content-Encoding','gzip');
    return res.end(compressedIndexes.get(relative));
   }
  }
  if(pack)return res.end(pack.files.get(relative));
  fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
 }catch{res.writeHead(404);res.end()}
});
async function test(){
 if(pack){
  files.push(...pack.meta.plan.html);
  report.scope=scoped?'affected':'full';
  report.package=pack.id;
  console.log('Checking '+files.length+' '+report.scope+' HTML routes, '+setup.variants.length+' interactive views.');
 }else walk();
 if(!files.length)throw Error('No HTML in output');
 if(!files.includes('index.html')&&!setup.entry)throw Error('Missing entry page');
 for(const f of files)structure(f);
 const pages=new Set([setup.entry||'index.html',...(setup.paths||[]),...process.argv.slice(3)]);
 if(files.length<=12)files.forEach(f=>pages.add(f));
 else {
  const sample=[...families.values()];
  for(const file of sample.slice(0,setup.sampleLimit||18))pages.add(file);
  if(sample.length>pages.size)report.warnings.push(['Additional layout groups require review',sample.length]);
 }
 report.layouts=families.size;report.selected=pages.size;
 await new Promise((resolve,reject)=>server.on('error',reject).listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/';
 const edge=path.join(process.env['ProgramFiles(x86)']||'','Microsoft','Edge','Application','msedge.exe');
 const launch=()=>chromium.launch({executablePath:process.env.WCAG_BROWSER||(process.platform==='win32'&&fs.existsSync(edge)?edge:undefined)});
 let browser=await launch();
 report.browser=browser.version();
 try{
  const cases=[...pages].map(file=>({file,javaScriptEnabled:true}));
  for(const variant of setup.variants||[])cases.push({file:variant.file,javaScriptEnabled:true,hash:variant.hash,variant:variant.name});
  for(const file of setup.noScriptPaths||[])cases.push({file,javaScriptEnabled:false});
  const part=process.env.WCAG_SHARD;
  if(part!==undefined&&process.env.GITHUB_ACTIONS!=='true')throw Error('Only GitHub Actions can run a partial release matrix');
  const matrix=shard(cases,part).flatMap(test=>[1366,320,768].map(width=>({...test,width})));
  if(part)console.log('GitHub partition '+part+': '+matrix.length+' of '+(3*cases.length)+' browser cases');
  const local=!process.env.CI&&!process.env.GITHUB_ACTIONS&&!process.env.WCAG_CONFIG&&process.argv.length===3;
  const folder=pack?(process.env.AMR_BATCHES||path.join(root,'wcag-batches')):path.resolve(__dirname,'..','.build','wcag-batches');
  const versions=[process.platform,process.arch,process.version,report.browser,report.version,dependency('playwright/package.json').version];
  const build=local?(pack?JSON.stringify([pack.id,...versions]):buildKey(root,versions)):null;
  report.resumed=0;
  async function verifyPage({file,width,javaScriptEnabled,hash,variant}){
   const page=await browser.newPage({viewport:{width,height:850},hasTouch:width<1024,serviceWorkers:'block',reducedMotion:'reduce'});
   page.setDefaultTimeout(12000);
   page.setDefaultNavigationTimeout(25000);
   const rec={file,width,javaScriptEnabled,variant:variant||null,states:[],violations:[],review:[],runtime:0};report.checks.push(rec);
   page.on('pageerror',e=>{rec.runtime++; if(process.env.WCAG_DEBUG)console.error(file,e.message.slice(0,120),e.stack?.split('\n')[1])});
   try{
    const pageUrl=base+file.replace(/(^|\/)index\.html$/i,'$1')+(hash||'');
    await page.route('**/*',r=>{
     const request=r.request();
     if(!request.url().startsWith(base))return r.abort();
     if(!javaScriptEnabled&&request.resourceType()==='script')return r.abort();
     if(!javaScriptEnabled&&request.url()===pageUrl&&request.resourceType()==='document'){
      return r.fulfill({contentType:'text/html; charset=utf-8',body:noScriptLayout(file)});
     }
     if(setup.redirect&&request.url()===base+'redirect.js'){
      return r.fulfill({contentType:'application/javascript',body:'/* inspect redirect fallback */'});
     }
     return r.continue();
    });
    const response=await page.goto(pageUrl,{waitUntil:'domcontentloaded',timeout:25000});
    if(!response?.ok())throw Error('Page load failed');
    await page.waitForLoadState('load'); if(javaScriptEnabled && setup.ready && file==='index.html') await page.locator(pack ? setup.ready+', #record-list .empty-state' : setup.ready).first().waitFor({state:'attached'}); await page.waitForTimeout(setup.settle||400);
    if(!await page.locator('body').innerText().then(t=>t.trim()))throw Error('No readable page content');
    await page.evaluate(axe.source);
    async function scan(state){
     const result=await withinTime(page.evaluate(async tags=>{
      const a=await window.axe.run(document,{runOnly:{type:'tag',values:tags},resultTypes:['violations','incomplete']});
      return {violations:a.violations.map(v=>({id:v.id,count:v.nodes.length,sc:v.tags.filter(t=>/^wcag\d{3,}$/.test(t)),nodes:v.nodes.slice(0,5).map(n=>({target:n.target,reason:n.failureSummary?.slice(-250)}))})),review:a.incomplete.map(i=>[i.id,i.nodes.length]),passes:a.passes.length,overflow:document.documentElement.scrollWidth-window.innerWidth,dialogOverflow:Math.max(0,...[...document.querySelectorAll('dialog[open]')].map(d=>d.scrollWidth-d.clientWidth))};
     },tags),'Accessibility engine timed out');
     rec.states.push(state);rec.violations.push(...result.violations.map(v=>({...v,state})));
     rec.review.push(...result.review);rec.passes=result.passes;rec.overflow=Math.max(rec.overflow||0,result.overflow);
     if(result.overflow>1)rec.violations.push({state,id:'horizontal-overflow-review',count:1});
     if(result.dialogOverflow>1)rec.violations.push({state,id:'horizontal-dialog-overflow',count:1});
    }
    await scan('initial');
    await page.keyboard.press('Tab');
    rec.focus=await page.evaluate(()=>{const el=document.activeElement;return el&&el!==document.body?el.tagName:null});
    if(!rec.focus&&await page.locator('a[href]:visible, button:visible:enabled, input:visible:enabled, select:visible:enabled, summary:visible').count())throw Error('First Tab did not reach an interactive element');
    for(const probe of probesFor(setup,{file,width,javaScriptEnabled,hash})){
     const control=page.locator(probe.selector).first();
     if(pack && probe.selector==='#record-list a[data-entry]' &&
        await page.locator('#record-list .empty-state').isVisible()) {
      if(await page.locator('#record-list a[data-entry]').count())throw Error('Cards conflict with empty state');
      await scan(probe.name);
      continue;
     }
     // Empty years initially expand the research panel. Close it first so
     // the normal open-and-inspect probe exercises the same keyboard action.
     if(pack && probe.selector==='#year-research > details > summary' &&
        await page.locator('#year-research > details[open]').isVisible()){
      await control.press('Enter');
      if(await page.locator('#year-research > details[open]').count())throw Error('Research panel did not close');
     }
     await control.focus();
     if(probe.selectValue)await control.selectOption({value:probe.selectValue});
     if(probe.text)await page.keyboard.type(probe.text);
     if(probe.key)await page.keyboard.press(probe.key);
     await page.waitForTimeout(350);
     // Directory controls update synchronously. Require the expected element
     // on the first visibility check after settling, without polling for it.
     if(probe.expect){
      const visible=await withinTime(page.locator(probe.expect).first().isVisible(),probe.name+' visibility query timed out');
      if(!visible)throw Error(probe.name+' did not show '+probe.expect);
     }
     if(probe.text&&await control.inputValue()!==probe.text)throw Error(probe.name+' input did not match');
     await scan(probe.name);
     if(probe.dismiss){
      await page.keyboard.press(probe.dismiss);
      if(probe.hashExact){
       await page.locator('#entry-dialog[open]').waitFor({state:'hidden'});
       if(!await control.evaluate(el=>document.activeElement===el))throw Error('Dialog did not restore focus');
      }
     }
    }
    if(rec.runtime)throw Error('Uncaught page error. Check required services and scripts.');
   }catch(e){report.errors.push([file+(hash||''),width,javaScriptEnabled,e.message.split('\n')[0].slice(0,300)])}
   finally{await page.close()}
  }
  const workerCount=Number(process.env.WCAG_WORKERS||3);
  if(!Number.isInteger(workerCount)||workerCount<1||workerCount>12)throw Error('WCAG_WORKERS must be an integer from 1 to 12');
  // Each enhanced directory loads the entire archive. Running too many of
  // these expensive states together can prevent a ready page from rendering
  // before the unchanged 12-second readiness deadline. Keep all cases and
  // probes, but limit this workload separately from ordinary record pages.
  const directoryWorkers=Math.min(workerCount,process.platform==='win32'?2:4);
  const isInteractiveDirectory=test=>Boolean(setup.ready&&test.javaScriptEnabled&&test.file==='index.html');
  const ordinaryCases=matrix.filter(test=>!isInteractiveDirectory(test));
  const interactiveCases=matrix.filter(isInteractiveDirectory);
  if(ordinaryCases.length+interactiveCases.length!==matrix.length)throw Error('Accessibility browser matrix partition failed');
  let completed=0,used=false;
  async function freshBrowser(){
   if(used){
    await browser.close();
    browser=await launch();
    if(browser.version()!==report.browser)throw Error('Browser version changed during the release check');
   }
   used=true;
  }
  async function runCases(cases,limit){
   let nextCase=0;
   await Promise.all(Array.from({length:Math.min(limit,cases.length)},async()=>{
    while(nextCase<cases.length){
     const test=cases[nextCase++];
     await verifyPage(test);
     completed++;
     if(completed%250===0||completed===matrix.length)console.log('Completed '+completed+' / '+matrix.length+' accessibility browser cases.');
    }
   }));
  }
  console.log('Running '+matrix.length+' accessibility browser cases with '+workerCount+' workers ('+directoryWorkers+' for interactive directories).');
  for(const [list,interactive,limit] of [[ordinaryCases,false,workerCount],[interactiveCases,true,directoryWorkers]]){
   const groups=batches(list,interactive);
   for(const [index,group] of groups.entries()){
    const label=(interactive?'Directory':'Page')+' batch '+(index+1)+'/'+groups.length;
    const saved=local?checkpoint(folder,build,setup,group):null;
    const previous=saved?.load();
    if(previous){
     report.checks.push(...previous);
     completed+=previous.length;
     report.resumed+=previous.length;
     console.log(label+' verified from matching build ('+completed+'/'+matrix.length+').');
     continue;
    }
    console.log(label+' starting ('+group.length+' cases).');
    await freshBrowser();
    const start=report.checks.length;
    await runCases(group,limit);
    const results=report.checks.slice(start);
    if(report.errors.length||results.some(c=>c.violations.length))throw Error(label+' failed. Recheck this batch before publication.');
    if(results.length!==group.length)throw Error(label+' did not complete');
    if(saved)saved.save(results);
   }
  }
  if(completed!==matrix.length||report.checks.length!==matrix.length)throw Error('Accessibility browser matrix did not complete');
  console.log('Completed '+matrix.length+' accessibility browser cases.');
  await freshBrowser();
  if(scoped && (!part||part.startsWith('1/'))){
   const {verifyAffected}=require('./affected-journeys.cjs');
   await verifyAffected(browser,base,pack);
  }
  if(setup.staticArchive&&(!scoped||pack.meta.plan.migration||pack.meta.plan.directory)){
   for(const [width,touch] of [[1366,false],[320,false],[768,true]]){
    try{
     await verifyArchiveJourney(browser,base,width,touch);
     console.log('Passed no-script record and source journey at '+width+' CSS pixels with '+(touch?'touch.':'keyboard.'));
    }catch(e){report.errors.push(['no-script record journey',width,e.message.slice(0,600)])}
   }
   for(const [width,touch] of [[1366,false],[320,false],[768,true]]){
    try{
     await verifyEnhancedRecord(browser,base,width,touch);
     console.log('Passed directory cards, filters, dialog, export, focus and permanent link at '+width+' CSS pixels with '+(touch?'touch.':'keyboard.'));
    }catch(e){report.errors.push(['enhanced record journey',width,e.message.slice(0,600)])}
   }
   try{
    await verifyMobileCard(browser,base);
    console.log('Passed emulated Android touch on card titles, descriptions and arrows.');
   }catch(e){report.errors.push(['mobile card touch journey',e.message.slice(0,600)])}
   try{
    await verifyExtremeZoomReflow(browser,base);
    console.log('Passed directory and dialog reflow and banner contrast at 220, 234, 240, 280, 320 and 375 CSS pixels.');
   }catch(e){report.errors.push(['high zoom reflow journey',e.message.slice(0,600)])}
  }
  if(setup.pluginWalkthrough&&(!scoped||files.some(f=>f.startsWith('plugin/')))){
   for(const width of [1366,768,320]){
    try{
     await verifyPluginWalkthrough(browser,base,width);
     console.log('Passed keyboard playback and no-script transcript journey at '+width+' CSS pixels.');
    }catch(e){report.errors.push(['plugin walkthrough journey',width,e.message.slice(0,600)])}
   }
  }
 }finally{await browser.close()}
}
test().catch(e=>report.errors.push([e.message.split('\n')[0]])).finally(()=>{
 server.close();
 const issues=report.checks.flatMap(c=>c.violations.map(v=>[c.file,c.width,v.state,v.id,v.count]));
 console.log(report.html+' HTML files, '+report.checks.length+' browser cases, '+issues.length+' rule/state findings, '+report.errors.length+' test errors');
 if(process.env.WCAG_REPORT)fs.writeFileSync(process.env.WCAG_REPORT,JSON.stringify(report,null,2));
 if(issues.length||report.errors.length||Object.keys(report.findings).length||!report.checks.length){
  console.error(report.findings,report.samples.slice(0,6),issues.slice(0,40),report.errors.slice(0,8));process.exitCode=1
 }
 console.log('Review axe incomplete results, visual and assistive technology behavior before release. A passing scan cannot establish conformance.');
})
