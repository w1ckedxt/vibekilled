import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {runtime} from './runtime.mjs';
import {sealAddress,readAddress,validAddress} from '../worker/mail';

test('invitations · safe addresses and authenticated encryption bound to the individual record',async()=>{
  for(const candidate of [undefined,42,'','x','someone@host','two..dots@example.com','a@b.c','a@-b.com','a@b.com\r\nCc: test','a@b.com,other@b.com','<bob>@example.com','x'.repeat(65)+'@example.com']){
    assert.equal(validAddress(candidate),null);
  }
  assert.equal(validAddress(' Thomas+Vk@example.com '),'thomas+vk@example.com');
  const env={SESSION_KEY:'local-test'} as Env;
  const a=await sealAddress(env,'someone@example.com','contact');
  assert.ok(!new TextDecoder().decode(a).includes('someone'));
  assert.equal(await readAddress(env,a,'contact'),'someone@example.com');
  await assert.rejects(readAddress(env,a,'other'));
});

test('invitations · consent, expiry links, scope, overlapping incidents, deduplication and one-click opt-out',async t=>{
  const {mf,origin,get,emails,localKey}=await runtime();
  t.after(()=>mf.dispose());
  const tick=async(t:number,states='')=>(await get('/_sample?at='+t+'&'+states)).json();
  await tick(Date.now()-minute);
  const cookie=(await get('/')).headers.get('set-cookie')!.split(';')[0];
  const session=await get('/api/admin/login',{method:'POST',headers:{origin,'x-admin-token':localKey}});
  const signed=session.headers.get('set-cookie')!.split(';')[0];
  const stats=async()=>await (await get('/api/admin/stats',{headers:{cookie:signed}})).json();
  const signup=async (email:string,service:string)=>get('/api/invites',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},
    body:JSON.stringify({email,service})});
  const confirmation=(i:number)=>emails[i].text.match(/(\/invites\/confirm\?token=[a-f0-9]+)/)[0];
  const act=(path:string)=>get(path,{method:'POST',headers:{origin}});
  const post=async(i:number)=>{
    const path=confirmation(i);
    const preview=await get(path);
    assert.match(preview.headers.get('x-robots-tag')!,/noindex/);
    assert.equal(preview.headers.get('referrer-policy'),'origin');
    assert.doesNotMatch(await preview.text(),/@example|app\.js|api\/visit/);
    assert.equal((await get(path,{method:'POST',headers:{origin:'https://example.com'}})).status,403);
    assert.equal((await act(path)).status,200);
    assert.equal((await act(path)).status,400);
  };
  assert.equal((await signup('any@example.com','all')).status,202);
  assert.equal((await signup('any@example.com','all')).status,202);
  assert.equal((await signup('one@example.com','codex')).status,202);
  assert.equal((await signup('pending@example.com','all')).status,202);
  assert.equal(emails.length,3);
  assert.ok(emails.every((m:any)=>m.from.email==='Dead@VibeKilled.rip' && m.html.includes('/invites/confirm?token=')));
  await get(confirmation(2));
  assert.equal((await stats()).mail.active,0);
  await post(0);await post(1);
  assert.deepEqual((await stats()).mail,{active:2,pending:1,invited:0,failed:0});
  assert.doesNotMatch(JSON.stringify(await stats()),/example\.com|token=|address|nonce/i);
  const start=Date.now();
  const until=async(n:number)=>{
    for(let i=0;i<80&&emails.length<n;i++)await wait(25);
    assert.equal(emails.length,n);
  };
  await tick(start,'codex=unknown&claude=degraded');
  await get('/_rehearsal?partial=1&at='+(start+1));
  assert.equal(emails.length,3);
  await tick(start+2,'claude=partial');
  await until(4);
  assert.equal(emails[3].to,'any@example.com');
  assert.match(emails[3].text,/is-claude-down\?utm_source=invitation/);
  assert.equal(emails[3].headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');
  await Promise.all([tick(start+3,'claude=partial&codex=down'),tick(start+3,'claude=partial&codex=down')]);
  await until(5);
  assert.equal(emails[4].to,'one@example.com');
  assert.match(emails[4].subject,/Codex/);
  const stop=(i:number)=>emails[i].text.match(/(\/invites\/unsubscribe\?token=[a-f0-9]+)/)[0];
  await get(stop(3));
  assert.equal((await stats()).mail.active,2);
  assert.equal((await get(stop(3),{method:'POST',body:'not-an-opt-out'})).status,403);
  const unsubscribe=()=>get(stop(3),{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:'List-Unsubscribe=One-Click'});
  assert.equal((await unsubscribe()).status,200);
  assert.equal((await unsubscribe()).status,200);
  assert.equal((await stats()).mail.active,1);
  await tick(start+4);
  await tick(start+50000);
  await tick(start+55000,'codex=down');
  await until(6);
  assert.equal(emails[5].to,'one@example.com');
  assert.equal((await act(stop(5))).status,200);
  assert.equal((await stats()).mail.active,0);
  assert.equal(emails.filter((m:any)=>m.to==='pending@example.com').length,1);
});

const minute=60000;
test('invitations · form bounds, guest and origin checks, rate limits and delivery failure',async t=>{
  const {mf,origin,get,emails}=await runtime();
  t.after(()=>mf.dispose());
  const cookie=(await get('/')).headers.get('set-cookie')!.split(';')[0];
  const post=(email:string,website='',who=cookie,source=origin)=>get('/api/invites',{method:'POST',
    headers:{origin:source,cookie:who,'content-type':'application/json'},body:JSON.stringify({email,website,service:'all'})});
  assert.equal((await post('no@example.com','','')).status,401);
  assert.equal((await post('no@example.com','',cookie,'https://different.example')).status,403);
  assert.equal((await post('broken')).status,400);
  assert.equal((await post('fake@example.com','bot')).status,202);
  assert.equal((await post('fail@example.com')).status,503);
  assert.equal(emails.length,0);
  assert.equal((await post('fine@example.com')).status,202);
  assert.equal((await post('limit@example.com')).status,429);
  assert.equal(emails.length,1);
});

test('invitations · 24 hour boundary, withdrawal before any outage and replacing a choice',async t=>{
  const {mf,origin,get,emails}=await runtime();
  t.after(()=>mf.dispose());
  const cookie=(await get('/')).headers.get('set-cookie')!.split(';')[0];
  const signup=async (email:string,service:string)=>get('/api/invites',{method:'POST',
    headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({email,service})});
  const link=(i:number,action='confirm')=>emails[i].text.match(new RegExp('/invites/'+action+'\\?token=[a-f0-9]+'))[0];
  const act=async(i:number,action?:string)=>(await get(link(i,action),{method:'POST',headers:{origin}})).status;
  assert.equal((await signup('expired@example.com','codex')).status,202);
  assert.ok((await get('/_expire-confirmations')).ok);
  assert.equal(await act(0),400);
  assert.equal((await signup('cancel@example.com','codex')).status,202);
  assert.equal(await act(1,'unsubscribe'),200);
  assert.equal(await act(1),400);
  assert.equal((await signup('change@example.com','claude')).status,202);
  assert.equal(await act(2),200);
  assert.equal((await signup('change@example.com','codex')).status,202);
  assert.equal(await act(3),200);
  assert.equal(link(2,'unsubscribe'),link(3,'unsubscribe'));
  await get('/_sample?at='+Date.now()+'&claude=down');
  await wait(100);
  assert.equal(emails.length,4);
  assert.equal(await act(2,'unsubscribe'),200);
  await get('/_sample?at='+(Date.now()+10)+'&claude=down&codex=down');
  await wait(100);
  assert.equal(emails.length,4);
});

test('invitations · batches continue on the alarm without duplicates or waiting for the next cron',async t=>{
  const {mf,origin,get,emails}=await runtime();
  t.after(()=>mf.dispose());
  const cookie=(await get('/')).headers.get('set-cookie')!.split(';')[0];
  const count=14;
  for(let i=0;i<count;i++){
    const r=await get('/api/invites',{method:'POST',
      headers:{origin,cookie,'cf-connecting-ip':'192.0.2.'+(i+1),'content-type':'application/json'},
      body:JSON.stringify({email:'batch'+i+'@example.com',service:i%2?'codex':'all'})});
    assert.equal(r.status,202);
    const link=emails[i].text.match(/\/invites\/confirm\?token=[a-f0-9]+/)[0];
    assert.equal((await get(link,{method:'POST',headers:{origin}})).status,200);
  }
  const start=Date.now();
  await get('/_sample?at='+start+'&codex=partial');
  for(let i=0;i<100&&emails.length<count*2;i++)await wait(100);
  const invites=emails.slice(count);
  assert.equal(invites.length,count);
  assert.equal(new Set(invites.map(m=>m.to)).size,count);
  assert.ok(invites.every(m=>m.subject.includes('Codex')&&m.headers['List-Unsubscribe-Post']));
  await get('/_sample?at='+(start+6000)+'&codex=down');
  await wait(80);
  assert.equal(emails.length,count*2);
});
