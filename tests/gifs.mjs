import assert from 'node:assert/strict';
import { runtime } from './runtime.mjs';
import { inChrome, observe } from './chrome.mjs';
import { mkdir } from 'node:fs/promises';

const real=process.env.VK_REAL_GIFS==='1';
const shots=process.env.GIF_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const errors=[],searches=[];
const mock={id:'cat-waits',type:'gif',title:'Cat waiting',source:'tenor',width:320,height:320,
  url:'https://media.gifsnap.com/gifs/cat-waits.gif',preview_url:'https://media.gifsnap.com/thumbnails/cat-waits.webp'};
const {origin,get,mf,alerts,localKey}=await runtime(true,async url=>{
  searches.push(url.searchParams.get('q'));
  if(real){
    assert.equal(url.origin,'https://gifsnap.com');
    assert.equal(url.pathname,'/api/v1/gifs/search');
    const r=await fetch(url,{signal:AbortSignal.timeout(6000)});
    assert.ok(r.ok);
    return r.json();
  }
  if(url.searchParams.get('q')==='oops')return null;
  if(url.searchParams.get('q')==='empty')return {data:[]};
  return {data:[mock],pagination:{has_next:url.searchParams.get('page')==='1'}};
});
try{
  const time=Date.now()-62000;
  const sample=async(at,query='')=>(await get('/_sample?at='+at+'&'+query)).json();
  await sample(time);
  assert.equal((await sample(time+250,'claude=down')).active.number,1);
  await inChrome(async browser=>{
    const a=await browser.newPage({viewport:{width:360,height:740},reducedMotion:'reduce'});
    const b=await browser.newPage({viewport:{width:320,height:650},reducedMotion:'reduce'});
    const mod=await browser.newPage({viewport:{width:1024,height:850},reducedMotion:'reduce'});
    const cdn=[0,0,0];
    for(const [i,page] of [a,b,mod].entries()){
      await observe(page,errors);
      await page.route('https://media.gifsnap.com/**',r=>{
        cdn[i]++;
        if(r.request().headers().referer)errors.push('Sent media referrer');
        if(real)return r.continue();
        return r.fulfill({status:200,contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=','base64')});
      });
      if(page===mod){
        await mod.goto(origin+'/admin');
        await mod.locator('#key').fill(localKey);
        await mod.locator('#login button').click();
        await mod.locator('#dashboard').waitFor();
      }else{
        await page.goto(origin+'/is-claude-down');
        await page.locator('#join').click();
        await page.locator('.intro strong').waitFor();
        assert.match(await page.locator('.intro').innerText(),/Say it with a GIF/);
        assert.ok(await page.locator('#room').evaluate(e=>e.scrollWidth<=e.clientWidth));
      }
    }
    await a.locator('#say input').fill('Still typing');
    await a.locator('#gif-open').click();
    assert.deepEqual(cdn,[0,0,0]);
    assert.deepEqual(searches,[]);
    const query=async value=>{
      await a.locator('#gif-search input').fill(value);
      await a.locator('#gif-search button').click();
      await a.locator('#gif-search button:enabled').waitFor();
    };
    if(!real){
      await query('oops');
      assert.match(await a.locator('#gif-status').innerText(),/unavailable/);
      await query('empty');
      assert.match(await a.locator('#gif-status').innerText(),/No matches/);
    }
    await query('cat typing');
    const results=a.locator('#gif-results button');
    assert.ok(await results.count()>0,await a.locator('#gif-status').innerText());
    assert.ok(await a.locator('#gifs').evaluate(e=>e.scrollWidth<=e.clientWidth));
    if(!real){
      await a.locator('#gif-next').click();
      await a.locator('#gif-next').waitFor({state:'hidden'});
      await a.locator('#gif-search button:enabled').waitFor();
      assert.equal(searches.at(-1),'cat typing');
    }
    assert.ok(await results.count()<=9);
    console.log(real?'Real GifSnap search':'Stubbed GIF search',await results.count(),'safe results, no external traffic from recipients');
    if(shots)await a.screenshot({path:shots+'/picker.jpg',quality:85});
    await results.first().click();
    await a.locator('#gif-send:enabled').waitFor();
    assert.equal(await b.locator('#lines article').count(),0);
    await a.locator('#gif-back').click();
    await results.first().click();
    await a.locator('#gif-send:enabled').click();
    await a.locator('#gifs').waitFor({state:'hidden'});
    assert.equal(await a.locator('#say input').inputValue(),'Still typing');
    const gif=b.locator('#lines .gif-view');
    await gif.waitFor();
    assert.match(await gif.textContent(),/via GifSnap/);
    assert.equal(await gif.locator('img').count(),0);
    assert.equal(cdn[1],0);
    await gif.click();
    await b.waitForFunction(()=>document.querySelector('#lines .gif-view img')?.naturalWidth>0);
    assert.equal(cdn[1],1);
    assert.ok(await b.locator('#room').evaluate(e=>e.scrollWidth<=e.clientWidth));
    await gif.click();
    assert.equal(await gif.locator('img').count(),0);
    if(shots)await b.screenshot({path:shots+'/received.jpg',quality:85});
    await mod.locator('#refresh').click();
    const adminGif=mod.locator('.review .gif-view');
    await adminGif.waitFor();
    assert.equal(cdn[2],0);
    await adminGif.click();
    await mod.waitForFunction(()=>document.querySelector('.review img')?.naturalWidth>0);
    mod.on('dialog',d=>d.accept());
    await mod.locator('.review button[data-id]:not(.mute)').click();
    await gif.waitFor({state:'detached'});
    await a.locator('#lines .gif-view').waitFor({state:'detached'});
    await b.locator('#gif-open').click();
    await b.locator('#gif-search input').fill('draft');
    await sample(time+500);
    assert.equal((await sample(time+61000)).active,null);
    await b.locator('#room').waitFor({state:'hidden'});
    await b.locator('#gifs').waitFor({state:'hidden'});
    assert.equal(await b.locator('#gif-search input').inputValue(),'');
    assert.equal(alerts.length,1);
    assert.deepEqual(errors,[]);
    console.log('Private preview, send, reveal/hide, moderation, automatic close and search cleanup passed');
  });
}finally{await mf.dispose();}
