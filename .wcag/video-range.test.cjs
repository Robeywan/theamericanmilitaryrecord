'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const http=require('node:http');
const path=require('node:path');
const pk=require('../scripts/site-pack.cjs');
const {mime}=require('../scripts/cloudflare.cjs');
const {chromium}=require(require.resolve('playwright',{paths:[__dirname,path.join(require('node:os').homedir(),'Codex Projects/Tools/WCAG-2.2-AA/.wcag')]}));
const media=import('../scripts/video-range.mjs');
const candidate=pk.current();
assert(candidate,'Run with the exact checked AMR_CANDIDATE package');

async function serve(req) {
  const {default:worker}=await media;
  return worker.fetch(req,{ASSETS:{fetch:async r=>{
    let name=new URL(r.url).pathname.slice(1);
    if (!name || name.endsWith('/')) name+='index.html';
    const bytes=candidate.files.get(name);
    if(!bytes) return new Response(null,{status:404});
    return new Response(r.method==='HEAD'?null:bytes,{
      headers:{'Content-Length':String(bytes.length),'Content-Type':mime(name),'ETag':'"example"'}
    });
  }}});
}
test('range responses preserve exact bytes, full responses and errors',async()=>{
  const {recording}=await media;
  const url='https://example.org'+recording;
  const data=candidate.files.get(recording.slice(1));
  const size=data.length;
  for(const [range,start,end] of [['bytes=0-0',0,0],['bytes=913-1345',913,1345],
    ['bytes=-1024',size-1024,size-1],['bytes=1999-',1999,size-1],['bytes=1-'+(size+2),1,size-1]]) {
    const r=await serve(new Request(url,{headers:{range}}));
    assert.equal(r.status,206);
    assert.equal(r.headers.get('content-range'),'bytes '+start+'-'+end+'/'+size);
    assert.equal(r.headers.get('content-type'),'video/webm');
    assert.equal(r.headers.get('content-length'),String(end-start+1));
    assert(data.subarray(start,end+1).equals(Buffer.from(await r.arrayBuffer())));
  }
  for(const range of ['bytes=-0','bytes=91-12','bytes='+size+'-']){
    const r=await serve(new Request(url,{headers:{range}}));
    assert.equal(r.status,416);
    assert.equal(r.headers.get('content-range'),'bytes */'+size);
  }
  for(const headers of [{},{range:'bytes=0-1,5-8'},{range:'bytes=2-6','if-range':'"old"'}]){
    const r=await serve(new Request(url,{headers}));
    assert.equal(r.status,200);
    assert(data.equals(Buffer.from(await r.arrayBuffer())));
  }
  const head=await serve(new Request(url,{method:'HEAD'}));
  assert.equal(head.headers.get('accept-ranges'),'bytes');
  assert.equal(head.headers.get('content-length'),String(size));
  assert.equal((await serve(new Request('https://example.org/unknown'))).status,404);
});
test('walkthrough supports keyboard seeking, play and pause without JavaScript',async t=>{
  const server=http.createServer(async(req,res)=>{
    try{
      const r=await serve(new Request('http://localhost'+req.url,{headers:req.headers,method:req.method}));
      res.writeHead(r.status,Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
    }catch{res.writeHead(500);res.end()}
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port+'/';
  const browser=await chromium.launch({executablePath:process.env.WCAG_BROWSER});
  t.after(()=>browser.close());
  // Poll from Node because animation-frame callbacks can stall on no-script pages.
  async function until(video,test,label){
    const start=Date.now();
    let state;
    do {
      state=await video.evaluate(v=>({ready:v.readyState,paused:v.paused,seeking:v.seeking,
        end:v.seekable.length?v.seekable.end(0):0,duration:v.duration,time:v.currentTime,error:v.error?.code}));
      if (test(state)) return state;
      await new Promise(resolve=>setTimeout(resolve,150));
    } while (!state.error && Date.now()-start<30000);
    assert.fail(label+' failed '+JSON.stringify(state));
  }
  for(const width of [1366,768,320]){
    const page=await browser.newPage({viewport:{width,height:850},javaScriptEnabled:false,hasTouch:width===768,serviceWorkers:'block'});
    await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await page.goto(base+'plugin/demo/');
    const video=page.locator('video[controls][aria-label]');
    await video.focus();
    await until(video,v=>v.ready>0 && v.end>0 && v.end>=v.duration-0.1,'Seekable duration');
    await page.keyboard.press('ArrowRight');
    await until(video,v=>!v.seeking && v.time>0,'Keyboard seek');
    const target=await video.evaluate(v=>{v.currentTime=v.duration*0.6;return v.duration*0.6;});
    await until(video,v=>!v.seeking && Math.abs(v.time-target)<0.2,'Seek to 60%');
    await page.keyboard.press('Space');
    await until(video,v=>!v.paused && v.time>target+0.2,'Resume after seek');
    await page.keyboard.press('Space');
    await until(video,v=>v.paused,'Pause');
    assert(await page.getByRole('link',{name:'Read the complete transcript'}).isVisible());
    await page.close();
    console.log('Passed video seek, playback and pause at '+width+' pixels');
  }
});
