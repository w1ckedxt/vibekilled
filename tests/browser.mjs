import { runtime } from './runtime.mjs';
import { inChrome, asPerson, observe, checkRadio, checkStopped } from './chrome.mjs';
import { makeShare } from './share.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const shots = process.env.SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const shot = async (page,name,fullPage=true)=>{
  if(!shots)return;
  await page.evaluate(async()=>{
    document.querySelectorAll('img[loading]').forEach(i=>i.loading='eager');
    await Promise.all([document.fonts.ready,...Array.from(document.images,i=>i.decode())]);
  });
  await page.screenshot({path:shots+'/'+name+'.jpg',quality:92,fullPage,animations:'disabled'});
};
const errors=[];
const {mf,get,origin,localKey,alerts}=await runtime(true);
const time=Date.now()-55000;
const sample=async(at,states='')=>{
  const result=await get('/_sample?at='+at+'&'+states);
  assert.equal(result.status,200);return result.json();
};
async function layout(page,width,height=900){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>document.fonts.ready);
  const sizes=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
  assert.ok(sizes[0]<=sizes[1],'Overflow '+sizes);
}
async function say(page, text){
  await page.locator('#say input').fill(text);
  await page.locator('#say button').click();
}
try{
  await sample(time);
  await inChrome(async browser=>{
    const a=await asPerson(browser,{viewport:{width:1440,height:960},reducedMotion:'reduce'});
    const b=await asPerson(browser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const admin=await browser.newPage({viewport:{width:1400,height:900}});
    const ar=await observe(a,errors), br=await observe(b,errors);
    await observe(admin,errors);
    await a.goto(origin+'/',{referer:'https://www.reddit.com/'});
    await a.locator('#latest .empty').waitFor();
    assert.equal(await a.locator('details').count(),8);
    assert.equal(await a.locator('[data-ticket]').count(),5);
    await shot(a,'desktop');await layout(a,768);await shot(a,'tablet',false);
    for(const w of [320,360,375,390,525,650,760,768,820,960,1024,1060,1280,1440])await layout(a,w);
    await b.goto(origin+'/?service=claude&utm_source=reddit');
    await b.locator('#latest .empty').waitFor();
    assert.ok(await b.locator('#claude .parts').isVisible());
    assert.equal(await b.evaluate(()=>window.scrollY),0);
    await b.locator('#claude summary').click();
    await b.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await shot(b,'mobile');
    await a.locator('#join').click();
    await a.locator('#help[open]').waitFor();
    await a.keyboard.press('Escape');
    await a.locator('nav [data-history]').click();
    await a.locator('#archive[open] .empty').waitFor();
    await a.keyboard.press('Escape');
    await a.locator('#codex summary').click();
    assert.ok(await a.locator('#codex .parts').isVisible());
    await a.locator('[data-ticket="webiswild"]').scrollIntoViewIfNeeded();
    await a.locator('[data-ticket="oooh"]').hover();
    await a.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    assert.deepEqual(ar,{station:0,mp3:0});
    assert.deepEqual(br,{station:0,mp3:0});
    console.log('Status, responsive layout, log, tips and silent landing passed');
    await admin.goto(origin+'/admin');
    await admin.locator('#key').fill('wrong');
    await admin.locator('#login button').click();
    await admin.locator('#login-error:not(:empty)').waitFor();
    await admin.locator('#key').fill(localKey);
    await admin.locator('#login button').click();
    await admin.locator('#dashboard').waitFor();
    assert.equal(await admin.locator('#kpis b').nth(1).textContent(),'2');
    assert.match(await admin.locator('#referrals').innerText(),/Reddit/);
    assert.equal(await admin.locator('#referrals b').first().textContent(),'2');
    await admin.locator('#check-channel').click();
    await admin.locator('#channel-result').filter({hasText:'toegang'}).waitFor();
    await admin.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    assert.equal(alerts.length,0);
    await shot(admin,'dashboard');
    await layout(admin,360);
    await sample(time+2500,'mistral=unknown');
    await a.locator('#check').click();
    await a.locator('#mistral .product-state .unknown').waitFor();
    await a.locator('#mistral summary').click();
    assert.match(await a.locator('#mistral .feed-gap').innerText(),/Last full check .* · Operational/);
    assert.equal(await a.locator('#mistral summary time').getAttribute('data-at'),String(time));
    assert.equal(await a.locator('#join.open').count(),0);
    await layout(a,320);
    await a.locator('#mistral summary').click();
    await layout(a,1440,960);
    await admin.locator('#refresh').click();
    await admin.locator('#sensors small').filter({hasText:'Laatste volledige meting'}).waitFor();
    await layout(admin,320);
    assert.equal(alerts.length,0);
    console.log('Missing status data shows last confirmed time on public and admin pages without opening the gate');
    await layout(admin,1400);
    await sample(time+5000,'claude=partial');
    for(const page of [a,b]){
      await page.locator('#check').click();
      await page.locator('#join.open').waitFor();
      await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    }
    assert.match(await a.locator('#claude .product-state small').innerText(),/For /);
    assert.equal(await a.locator('#mistral .feed-gap').count(),0);
    assert.equal(await a.locator('.service').first().getAttribute('id'),'claude');
    await shot(a,'open',false);
    await shot(b,'open-phone',false);
    assert.deepEqual(ar,{station:0,mp3:0});
    assert.deepEqual(br,{station:0,mp3:0});
    await a.locator('#join').click();
    await a.locator('.intro').waitFor();
    await b.locator('#join').click();
    await b.locator('.intro').waitFor();
    await a.locator('#population').filter({hasText:'2 here now'}).waitFor();
    const [alias,title]=(await a.locator('.intro strong').innerText()).split(', ');
    assert.ok(alias && title);
    await say(a,'Did anyone else lose their chat?');
    await b.getByText('Did anyone else lose their chat?').waitFor();
    assert.equal(await b.locator('#lines article strong').first().getAttribute('title'),title);
    await say(b,'example.com');
    await b.locator('#feedback').filter({hasText:'links'}).waitFor();
    await checkRadio(a);
    await checkRadio(b);
    const paused=b.waitForResponse(r=>r.url().endsWith('/api/visit')&&r.request().postDataJSON().radio?.where===null);
    await b.locator('#power').click();
    await checkStopped(b);
    assert.equal((await paused).status(),200);
    await admin.locator('#refresh').click();
    await admin.locator('.review').waitFor();
    assert.equal(await admin.locator('#live-info .outage time').getAttribute('data-since'),
      await a.locator('#room-timers time').getAttribute('data-since'));
    assert.match(await admin.locator('#live-info .outage').innerText(),/Claude\.ai/);
    assert.equal(await admin.locator('#post-links button').getAttribute('data-url'),'https://vibekilled.rip/is-claude-down?utm_source=reddit');
    assert.equal(await admin.locator('#kpis b').nth(4).textContent(),'1');
    assert.deepEqual(await admin.locator('#radio-stats tbody tr').last().locator('td').allTextContents(),['Totaal uniek','1','2']);
    assert.match(await a.locator('#room-timers').innerText(),/Claude/);
    await shot(a,'chat',false);
    await shot(b,'chat-phone',false);
    await shot(admin,'moderation',false);
    admin.on('dialog',d=>d.accept());
    await admin.locator('#moderation .review button').first().click();
    await b.locator('#lines article').waitFor({state:'detached'});
    await sample(time+9000);
    await a.locator('#check').evaluate(el=>el.click());
    await a.locator('h1').filter({hasText:'Coming back'}).waitFor({state:'attached'});
    assert.ok(await a.locator('#room').isVisible());
    const closed=await sample(time+69000);
    assert.equal(closed.active,null);
    assert.equal(closed.last.guests,2);
    assert.equal(alerts.length,1);
    for(const page of [a,b]){
      await page.locator('#room').waitFor({state:'hidden'});
      await page.locator('#latest .entry').waitFor();
      await page.locator('#join.open').waitFor({state:'detached'});
      await checkStopped(page);
    }
    assert.equal(await a.locator('#lines article').count(),0);
    await a.locator('[data-history]').first().click();
    await a.locator('#archive .entry').waitFor();
    await shot(a,'log',false);
    await admin.locator('#logout').click();
    await admin.locator('#key').waitFor();
    assert.equal((await admin.request.get(origin+'/api/admin/stats')).status(),401);
    console.log('Real WebSockets, music, moderation, automatic close, history, dashboard sign-out passed');
    let tick=time+70000;
    for (const outage of [
      'copilot=partial',
      'copilot=partial&openai=down',
      'copilot=partial&openai=down&codex=down&chatgpt=partial',
      'copilot=partial&openai=down&codex=down&chatgpt=partial&claude=down&claudeCode=down&gemini=down&mistral=partial',
    ]){
      await sample(tick++,outage);
      await a.goto(origin+'/');
      await a.locator('#join.open').waitFor();
      assert.equal(await a.locator('#hero-text time[data-since]').count(),outage.split('&').length);
      for (const width of [320,390,761,768,820,980,1024,1051,1280,1440]){
        await layout(a,width);
        const clipped=await a.locator('.hero').evaluate(hero=>{
          const box=hero.getBoundingClientRect();
          return Array.from(hero.querySelectorAll('.beacon,.with-radio,#join,.timers')).some(el=>{
            const rect=el.getBoundingClientRect();
            return rect.bottom>box.bottom||rect.top<box.top||rect.left<box.left||rect.right>box.right;
          });
        });
        assert.equal(clipped,false,'Status or entry clipped at '+width+'px for '+outage);
      }
    }
    console.log('Long service names and 1, 2, 4 and 8 simultaneous outages fit on phones, tablets and desktop');
    if(process.env.MAKE_SHARE)await makeShare(a);
    assert.deepEqual(errors,[]);
  });
}finally{await mf.dispose();}
