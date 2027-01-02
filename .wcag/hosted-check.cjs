'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(require.resolve('playwright',{paths:[__dirname,path.join(require('node:os').homedir(),'Codex Projects/Tools/WCAG-2.2-AA/.wcag')]}));
const {verifyArchiveJourney,verifyEnhancedRecord,verifyMobileCard}=require('./archive-journeys.cjs');

// No-script pages may never run a second animation-frame callback. Poll
// the real media state from Node while retaining the 12-second limit.
async function waitForMedia(player,condition,label) {
  const deadline=Date.now()+12000;
  let state;
  do{
    state=await player.evaluate(v=>({playing:!v.paused,time:v.currentTime,duration:v.duration,
      end:v.seekable.length?v.seekable.end(0):0,seeking:v.seeking,error:v.error?.code}));
    assert(!state.error,'Playback error '+state.error);
    if(condition(state))return state;
    await new Promise(resolve=>setTimeout(resolve,120));
  }while(Date.now()<deadline);
  assert.fail(label+' timed out at '+JSON.stringify(state));
}

async function walkthrough(browser,base,width){
  const page=await browser.newPage({viewport:{width,height:850},javaScriptEnabled:false,
    hasTouch:width===768,reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(12000);
  try{
    await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    const response=await page.goto(base+'plugin/',{waitUntil:'domcontentloaded'});
    assert(response.ok());
    await page.getByRole('link',{name:'Watch the Codex walkthrough or read its transcript'}).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(base+'plugin/demo/');
    const video=page.locator('video[controls][aria-label]');
    await video.focus();
    await page.keyboard.press('Space');
    await waitForMedia(video,v=>v.playing && v.time>0,'Playback');
    await page.keyboard.press('Space');
    const start=await waitForMedia(video,v=>!v.playing && v.end>0 && v.end>=v.duration-0.1,'Pause and seek range');
    await page.keyboard.press('ArrowRight');
    await waitForMedia(video,v=>!v.seeking && v.time>start.time,'Keyboard seek');
    const point=await video.evaluate(v=>{v.currentTime=v.duration*0.6;return v.duration*0.6;});
    await waitForMedia(video,v=>!v.seeking && Math.abs(v.time-point)<0.2,'Seek to 60%');
    await page.keyboard.press('Space');
    await waitForMedia(video,v=>v.playing && v.time>point+0.2,'Resume');
    await page.keyboard.press('Space');
    await waitForMedia(video,v=>!v.playing,'Pause after seek');
    await page.getByRole('link',{name:'Read the complete transcript'}).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(/#walkthrough-transcript$/);
    assert.match(page.url(),/#walkthrough-transcript$/);
    assert.equal(await page.getByRole('heading',{level:3}).count(),8);
    assert(await page.getByRole('link',{name:'PDF page 277'}).isVisible());
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log('Passed hosted keyboard playback, seeking, pause, resume and transcript at '+width);
  }finally{await page.close()}
}

async function verify(host,mediaOnly=false){
  assert(host==='americanmilitaryrecord.com'||/^([0-9a-f]{8}-)?american-military-record-site\.[a-z0-9-]+\.workers\.dev$/.test(host));
  const base='https://'+host+'/';
  const browser=await chromium.launch({executablePath:process.env.WCAG_BROWSER});
  try{
    for(const width of [1366,768,320]) await walkthrough(browser,base,width);
    if(!mediaOnly){
      await verifyArchiveJourney(browser,base,1366,false);
      console.log('Hosted no-script records and citations passed.');
      await verifyEnhancedRecord(browser,base,320,false);
      console.log('Hosted directory, search, export, focus, sources and links passed.');
      await verifyMobileCard(browser,base);
      console.log('Hosted card taps passed.');
    }
  }finally{await browser.close()}
}
if(require.main===module)verify(process.argv[2],process.argv.includes('--media-only')).catch(e=>{
 console.error(e.stack.slice(0,750));process.exitCode=1;
});
module.exports={verify};
