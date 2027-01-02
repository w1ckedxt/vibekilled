import {mkdir} from 'node:fs/promises';
import {inChrome,asPerson,observe} from './chrome.mjs';
import {runtime} from './runtime.mjs';
import assert from 'node:assert/strict';

const shots=process.env.DISCOVERY_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const shot=async(page,name)=>{
  if(!shots)return;
  await page.evaluate(async()=>{
    for(const img of document.images)img.loading='eager';
    await Promise.all([document.fonts.ready,...Array.from(document.images,i=>i.decode())]);
  });
  await page.screenshot({path:shots+'/'+name+'.jpg',quality:90,fullPage:true,animations:'disabled'});
};
const {get,mf,origin,emails,localKey}=await runtime(true);
const start=Date.now()-40000;
const tick=async(t,state='')=>(await get('/_sample?at='+t+'&'+state)).json();
const sizes=async(page,width,height=900)=>{
  await page.setViewportSize({width,height});
  await page.evaluate(()=>document.fonts.ready);
  const clipped=await page.evaluate(()=>{
    if(document.documentElement.scrollWidth>innerWidth)return 'body';
    for(const element of document.querySelectorAll('#hero-text h1,.beacon,.entrance,#invite-form:not([hidden]),.guide h2,#list details:first-child summary')){
      const r=element.getBoundingClientRect();
      if(r.right>innerWidth+1||r.left<0||element.scrollWidth>element.clientWidth+1)return element.outerHTML.slice(0,90);
    }
    return '';
  });
  assert.equal(clipped,'','Clipped at '+width+'px on '+new URL(page.url()).pathname+' · '+clipped);
};
try {
  await tick(start);
  await inChrome(async browser=>{
    const p=await asPerson(browser,{viewport:{width:1440,height:960},reducedMotion:'reduce'});
    const errors=[];
    const media=await observe(p,errors);
    await p.goto(origin+'/',{referer:'https://chatgpt.com/'});
    await p.locator('#invite').waitFor();
    await shot(p,'home');
    const paths=await p.locator('#list .sources a[href^="/is-"]').evaluateAll(links=>links.map(a=>a.pathname));
    assert.equal(new Set(paths).size,8);
    for(const path of paths){
      await p.goto(origin+path);
      await p.locator('#list details:first-child[open]').waitFor();
      assert.equal(await p.locator('#invite select').inputValue(),await p.locator('body').getAttribute('data-service'));
      assert.ok((await p.locator('h1').innerText()).startsWith('Is '));
      for(const width of [320,375,525,555,560,760,768,944,1070,1120,1440])await sizes(p,width);
      if(path==='/is-codex-down'){
        await shot(p,'codex-desktop');
        await sizes(p,390,844);
        await shot(p,'codex-phone');
        // A page opened without a source counts once somebody touches it.
        await p.locator('h1').click();
      }
    }
    assert.deepEqual(media,{station:0,mp3:0});
    await p.goto(origin+'/developers');
    await sizes(p,320);
    await p.goto(origin+'/?service=codex&utm_source=reddit');
    assert.equal(p.url(),origin+'/is-codex-down?utm_source=reddit');
    await sizes(p,390,844);
    await p.locator('#guide-action').click();
    assert.equal(await p.evaluate(()=>document.activeElement?.id),'email');
    await p.locator('#email').fill('reader@example.com');
    await p.locator('#invite-form button').click();
    await p.locator('#invite-message').filter({hasText:'Check your inbox'}).waitFor();
    assert.equal(emails.length,1);
    const mail=await browser.newPage({viewport:{width:375,height:790},reducedMotion:'reduce'});
    await observe(mail,errors);
    const manage=async(message,action)=>{
      const result=new URL(message.text.match(/https:\/\/vibekilled\.rip\/invites\/\w+\?token=[\da-f]+/)[0]);
      await mail.goto(origin+result.pathname+result.search);
      assert.equal(await mail.locator('script').count(),0);
      await mail.getByRole('button',{name:action}).click();
    };
    await manage(emails[0],'Confirm invitations');
    await mail.locator('h1').filter({hasText:'on the list'}).waitFor();
    const t=Date.now()+100;
    await tick(t,'claude=partial');
    await p.locator('#check').click();
    await p.locator('#join.open').waitFor();
    assert.equal(await p.locator('#invite').isVisible(),false);
    assert.match(await p.locator('#hero-text').innerText(),/Room open for Claude/);
    assert.equal(emails.length,1);
    await tick(t+100,'claude=partial&codex=down');
    await p.locator('#check').click();
    await p.locator('#hero-text .down').waitFor();
    await p.evaluate(()=>window.scrollTo(0,0));
    await shot(p,'codex-outage-phone');
    assert.equal(emails.length,2);
    assert.match(emails[1].text,/is-codex-down/);
    await manage(emails[1],'Unsubscribe');
    await mail.locator('h1').filter({hasText:'off the list'}).waitFor();
    await p.locator('#radio-mute').click();
    await p.locator('#guide-action').click();
    await p.locator('#room .intro').waitFor();
    await tick(t+1000);await tick(t+51000);
    await p.locator('#room').waitFor({state:'hidden'});
    await p.locator('#invite').waitFor();
    assert.deepEqual(media,{station:0,mp3:0});
    await p.goto(origin+'/admin');
    await p.locator('#key').fill(localKey);
    await p.locator('#login button').click();
    await p.locator('#invitations .pair').first().waitFor();
    assert.deepEqual(await p.locator('#invitations b').allTextContents(),['0','0','–','1','0']);
    assert.match(await p.locator('#referrals').innerText(),/ChatGPT/);
    // Leaving the page for the dashboard was reported, so the time spent there is known.
    await get('/_pass?ms=120000');
    await p.locator('#refresh').click();
    await p.locator('#events .stay').first().waitFor();
    assert.match(await p.locator('#events .stay').first().innerText(),/^Weer weg om [\d:]+ · \d+ (s|min \d+ s) gebleven$/);
    assert.equal(await p.locator('#pages .pair').filter({hasText:'Codex'}).locator('b').textContent(),'2');
    assert.doesNotMatch(await p.locator('#dashboard').innerText(),/reader@example/);
    await sizes(p,320);
    assert.deepEqual(errors,[]);
    console.log('Eight responsive service pages, canonical links, focused status, consent, invitations, unsubscribe, room, referral and privacy passed');
  });
} finally {await mf.dispose();}
