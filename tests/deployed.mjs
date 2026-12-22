// Run only during the limited scheduled simulation on this project's own hostnames.
// No test messages can be sent to a public room. We never synthesize an outage on the main board.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { inChrome, observe, checkRadio, checkStopped } from './chrome.mjs';
const origin=process.argv.includes('--apex')?'https://vibekilled.rip':'https://vibekilled.thomasgeelens.workers.dev';
const report=(...items)=>console.log(new Date().toISOString(),...items);
const shots=process.env.SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const errors=[];
const auth=new WeakMap();
const request=(page,path,method='GET')=>fetch(origin+path,{
  method,redirect:'error',headers:{origin,cookie:auth.get(page)||''},
});
async function shot(page,id){
  if(shots)await page.screenshot({path:shots+'/'+id+'.jpg',quality:92,animations:'disabled'});
}
const status=async(page,drill=true)=>{
  const res=await request(page,'/api/status'+(drill?'?drill=1':''));
  assert.ok(res.ok,'Status '+res.status);
  return res.json();
};
async function signin(page) {
  const logged=await fetch(origin+'/api/admin/login',{method:'POST',redirect:'error',
    headers:{origin,'x-admin-token':parseEnv(readFileSync('.env.local','utf8')).ADMIN_TOKEN}});
  assert.equal(logged.status,200,'Admin login');
  const [name,value]=logged.headers.get('set-cookie').split(';')[0].split('=');
  assert.equal(name,'__Host-vkg_admin');
  auth.set(page,name+'='+value);
  await page.context().addCookies([{url:origin+'/',name,value,secure:true,httpOnly:true,sameSite:'Strict'}]);
  await page.goto(origin+'/admin');
  const res=await page.goto(origin+'/?drill=1');
  assert.equal(res.status(),200);
  assert.equal(await page.locator('body[data-test]').count(),1);
  assert.equal(await page.locator('#stop-test').count(),0);
  await page.locator('.rehearsal').waitFor();
}
await inChrome(async browser=>{
  const a=await browser.newPage({viewport:{width:1366,height:930}});
  const b=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const ar=await observe(a,errors), br=await observe(b,errors);
  const admin=async()=>(await request(a,'/api/admin/stats')).json();
  const ready=await request(a,'/api/status');
  assert.ok(ready.ok && ready.headers.get('server')==='cloudflare' && (await ready.json()).services?.length===8,'Wait for the Worker and DNS');
  assert.equal((await request(a,'/api/status?drill=1')).status,403);
  await Promise.all([signin(a),signin(b)]);
  const publicBefore=await status(a,false);
  const start=await status(a);
  const before=await admin();
  report('Isolated page, public count',publicBefore.count,'bot ready',before.telegram.configured,'simulated active',!!start.active);
  assert.equal(before.telegram.configured,true);
  const channel=await request(a,'/api/admin/check-telegram','POST');
  assert.ok(channel.ok && (await channel.json()).ok,'Check private Telegram chat');
  assert.equal(start.active,null);
  await a.waitForFunction(()=>document.querySelector('.beacon.up'),null,{timeout:145000});
  report('Healthy scheduled reading',new Date((await status(a)).checkedAt).toISOString());
  await shot(a,'closed');
  await Promise.all([a,b].map(page=>page.locator('#join.open').waitFor({timeout:145000})));
  const active=await status(a);
  assert.deepEqual(active.active.services,['claude']);
  const since=String(active.services.find(s=>s.id==='claude').since);
  assert.equal(await a.locator('.beacon time').getAttribute('data-since'),since);
  assert.equal(await b.locator('.service').first().getAttribute('id'),'claude');
  assert.equal(await b.locator('#claude .product-state time').getAttribute('data-since'),since);
  report('Automatic opening, zero audio requests before entry',ar,br);
  assert.deepEqual(ar,{station:0,mp3:0});
  assert.deepEqual(br,{station:0,mp3:0});
  await shot(a,'open');
  await shot(b,'mobile');
  for(const page of [a,b]){
    assert.equal(await page.locator('body[data-test] #join.open').count(),1);
    await page.locator('#join.open').click();
    await page.locator('.intro').waitFor();
    assert.equal(await page.locator('#room-timers time').getAttribute('data-since'),since);
  }
  await a.locator('#population').filter({hasText:'2 here now'}).waitFor();
  const say=async(page,text)=>{
    await page.locator('#say input').fill(text);
    await page.locator('#say button').click();
  };
  await say(a,'Is the radio on for you too?');
  await b.getByText('Is the radio on for you too?').waitFor();
  await say(b,'I can hear it too!');
  await a.getByText('I can hear it too!').waitFor();
  await Promise.all([checkRadio(a),checkRadio(b)]);
  await shot(a,'chat');
  await b.locator('#power').click();
  await checkStopped(b);
  await a.waitForFunction(()=>document.querySelector('#latest .counts b')?.textContent==='2',null,{timeout:25000});
  await say(b,'example.com');
  await b.locator('#feedback').filter({hasText:'links'}).waitFor();
  report('Chat verified, link blocked, guests',(await status(a)).active.guests);
  await b.locator('#power').click();
  await checkRadio(b);
  await a.waitForFunction(()=>document.querySelector('h1')?.textContent==='Coming back',null,{timeout:200000});
  assert.ok(await a.locator('#room').isVisible());
  report('First recovery observed, room remains open');
  for(const page of [a,b]){
    await page.locator('#room').waitFor({state:'hidden',timeout:145000});
    await page.locator('#join.open').waitFor({state:'detached'});
    await checkStopped(page);
    assert.equal(await page.locator('#lines article').count(),0);
  }
  const done=await status(a), shown=await status(a,false), after=await admin();
  report('Automatic close, aggregate',done.last,'public count',shown.count,'delivery events',after.telegram.events.length);
  assert.equal(done.active,null);
  assert.equal(done.last.guests,2);
  assert.equal(done.last.messages,2);
  assert.equal(done.last.reason,'restored');
  assert.equal(shown.count,publicBefore.count);
  assert.deepEqual(after.telegram.events,before.telegram.events);
  await shot(a,'recovered');
  assert.deepEqual(errors,[]);
});
