import { runtime } from './runtime.mjs';
import { inChrome, asPerson, observe, checkRadio, checkStopped } from './chrome.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const shots=process.env.RADIO_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const shot=async(page,file,fullPage=false)=>{
  if(!shots)return;
  await page.evaluate(async()=>{await document.fonts.ready;});
  await page.screenshot({path:shots+'/'+file+'.jpg',type:'jpeg',quality:92,fullPage,animations:'disabled'});
};
async function change(page,where,act) {
  const saved=page.waitForResponse(r=>r.url().endsWith('/api/visit')&&r.request().postDataJSON().radio?.where===where);
  const [response]=await Promise.all([saved,act()]);
  assert.equal(response.status(),200);
}
const {mf,get,origin,localKey}=await runtime(true);
try {
  const time=Date.now()-62000;
  const sample=async(at,states='')=>{
    const r=await get('/_sample?at='+(time+at)+'&'+states);
    assert.equal(r.status,200);
  };
  await sample(0);
  await inChrome(async browser=>{
    const home=await asPerson(browser,{viewport:{width:1366,height:900},reducedMotion:'reduce'});
    const phone=await asPerson(browser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const dashboard=await browser.newPage({viewport:{width:1350,height:940}});
    const errors=[];
    const a=await observe(home,errors),b=await observe(phone,errors);
    await observe(dashboard,errors);
    await Promise.all([home.goto(origin),phone.goto(origin),dashboard.goto(origin+'/admin')]);
    await dashboard.locator('#key').fill(localKey);
    await dashboard.locator('#login button').click();
    await dashboard.locator('#dashboard').waitFor();
    const stats=async()=>(await (await dashboard.request.get(origin+'/api/admin/stats')).json()).traffic.radio;
    for(const page of [home,phone]){
      await page.locator('#join:not(.open)').waitFor();
      await page.getByRole('button',{name:'Play Radio Flamingo'}).waitFor();
      const box=await page.locator('#flamingo').boundingBox();
      assert.ok(box.y>0&&box.y+box.height<page.viewportSize().height);
    }
    assert.deepEqual(a,{station:0,mp3:0});
    assert.deepEqual(b,{station:0,mp3:0});
    assert.equal((await stats()).now,0);
    await shot(phone,'idle-phone');
    await change(home,'home',()=>home.locator('#radio-power').click());
    await checkRadio(home);
    assert.ok(a.station===1&&a.mp3>0);
    assert.equal((await stats()).home,1);
    await home.locator('#radio-volume').fill('26');
    assert.equal(await home.locator('#volume').inputValue(),'26');
    await change(home,null,()=>home.locator('#radio-mute').click());
    assert.equal((await stats()).now,0);
    assert.ok(await home.evaluate(()=>window.testChannels.every(c=>c.muted)));
    await change(home,'home',()=>home.locator('#radio-mute').click());
    await checkRadio(home);
    assert.equal(await home.locator('#radio-volume').inputValue(),'26');
    await shot(home,'playing');
    for(const width of [320,360,374,375,390,412,540,541,690,760,768,981,1024,1366]){
      await home.setViewportSize({width,height:900});
      assert.equal(await home.locator('#flamingo').evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'Radio overflow at '+width);
    }
    await phone.route('**/api/station',route=>route.fulfill({json:{songs:[]}}),{times:1});
    await phone.locator('#radio-power').click();
    await phone.getByRole('button',{name:'Retry Radio Flamingo'}).waitFor();
    await checkStopped(phone);
    assert.equal((await stats()).today,1);
    await change(phone,'home',()=>phone.locator('#radio-power').click());
    await checkRadio(phone);
    await shot(phone,'playing-phone');
    await change(phone,null,()=>phone.locator('#radio-power').click());
    await checkStopped(phone);
    assert.deepEqual(await stats(),{today:2,now:1,room:0,home:1,homeToday:2,roomToday:0});
    console.log('Homepage playback, room closed, volume, mute, retry and real listener counts passed');

    await home.evaluate(()=>{
      window.restarts=0;
      for(const audio of window.testChannels){
        const play=audio.play.bind(audio);
        audio.play=()=>{if(audio.src.startsWith('data:'))window.restarts++;return play();};
      }
    });
    await sample(5000,'claude=partial');
    for(const page of [home,phone]){
      await page.locator('#check').click();
      await page.locator('#join.open').waitFor();
    }
    const join=async page=>{
      await page.locator('#join.open').click();
      await page.locator('.intro').waitFor();
    };
    await change(home,'room',()=>join(home));
    await join(phone);
    await checkStopped(phone);
    assert.equal(await phone.locator('#power').getAttribute('aria-label'),'Play Radio Flamingo');
    await checkRadio(home);
    assert.equal(await home.locator('#volume').inputValue(),'26');
    await home.locator('#volume').fill('34');
    assert.equal(await home.locator('#radio-volume').inputValue(),'34');
    await change(phone,'room',()=>phone.locator('#power').click());
    await checkRadio(phone);
    await change(home,'home',()=>home.locator('#room .exit').click());
    await checkRadio(home);
    assert.deepEqual(await stats(),{today:2,now:2,home:1,room:1,homeToday:2,roomToday:2});
    await dashboard.locator('#refresh').click();
    await dashboard.locator('#live').waitFor();
    assert.deepEqual(await dashboard.locator('#radio-stats tbody tr').last().locator('td').allTextContents(),['Totaal uniek','2','2']);
    await shot(dashboard,'example-dashboard',true);
    await dashboard.setViewportSize({width:360,height:800});
    assert.equal(await dashboard.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await change(home,'room',()=>join(home));
    await sample(10000);
    await Promise.all([
      change(home,'home',()=>sample(61000)),
      change(phone,null,()=>Promise.resolve()),
    ]);
    await home.locator('#room').waitFor({state:'hidden'});
    await checkRadio(home);
    await checkStopped(phone);
    assert.equal(a.station,1);
    assert.deepEqual(await home.evaluate(()=>[window.restarts,window.testChannels.length]),[0,2]);
    assert.deepEqual(await stats(),{today:2,now:1,home:1,room:0,homeToday:2,roomToday:2});
    await change(home,null,()=>home.locator('#radio-power').click());
    await checkStopped(home);
    assert.equal((await stats()).now,0);
    assert.deepEqual(errors,[]);
    console.log('One continuous programme through joining, leaving, rejoining and recovery. Manual pause respected. Chat-only music stopped.');
  });
} finally {
  await mf.dispose();
}
