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
  const {latest,groups,...counts}=(await stats()).mail;
  assert.deepEqual(counts,{active:2,pending:1,invited:0,failed:0});
  assert.deepEqual(latest.map((s:any)=>s.choice).sort(),['all','codex']);
  assert.deepEqual(groups.filter((g:any)=>g.active).map((g:any)=>g.choice),['all','codex']);
  assert.equal(groups.length,9);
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
  // 'all' got one email, 'codex' two, and both left. Leaving twice counts once.
  assert.deepEqual((await stats()).mail.groups.filter((g:any)=>g.invited||g.gone),[
    {choice:'all',active:0,invited:1,gone:1},{choice:'codex',active:0,invited:2,gone:1}]);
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

test('invitations · the owner hears once about each new subscriber, never the address, also after a mail failure',async t=>{
  const {mf,origin,get,emails,notices,refusals,localKey}=await runtime();
  t.after(()=>mf.dispose());
  const cookie=(await get('/')).headers.get('set-cookie')!.split(';')[0];
  const session=await get('/api/admin/login',{method:'POST',headers:{origin,'x-admin-token':localKey}});
  const signed=session.headers.get('set-cookie')!.split(';')[0];
  const mail=async()=>(await (await get('/api/admin/stats',{headers:{cookie:signed}})).json()).mail;
  const request=async(email:string,service:string)=>{
    assert.equal((await get('/api/invites',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},
      body:JSON.stringify({email,service})})).status,202);
    return emails.at(-1).text.match(/\/invites\/confirm\?token=[a-f0-9]+/)[0];
  };
  const confirm=async(link:string)=>assert.equal((await get(link,{method:'POST',headers:{origin}})).status,200);
  const until=async(n:number)=>{
    for(let i=0;i<80&&notices.length<n;i++)await wait(25);
    assert.equal(notices.length,n);
  };

  assert.ok((await get('/_old-list')).ok);
  assert.deepEqual((await mail()).latest,[{time:1766000000000,choice:'claude'}]);

  const link=await request('new@example.com','codex');
  await get('/_wake-invitations');
  assert.equal(notices.length,0,'A request alone, or someone from before, is no news');
  const before=Date.now();
  await confirm(link);
  await until(1);
  assert.equal(notices[0].to,'owner@example.com');
  assert.equal(notices[0].from.email,'Dead@VibeKilled.rip');
  assert.match(notices[0].subject,/^Nieuwe aanmelding voor Codex$/);
  assert.match(notices[0].text,/Er staan nu 2 adressen op de lijst/);
  assert.match(notices[0].html,/lang="nl"/);
  assert.doesNotMatch(JSON.stringify(notices[0]),/new@example|token=|unsubscribe/i);
  const [newest]=(await mail()).latest;
  assert.ok(newest.choice==='codex'&&newest.time>=before&&newest.time<=Date.now());

  await confirm(await request('new@example.com','all'));
  await get('/_wake-invitations');
  assert.equal(notices.length,1,'Another service is a change, not a new subscriber');
  assert.equal((await mail()).latest[0].time,newest.time);

  refusals.left=1;
  await confirm(await request('second@example.com','all'));
  for(let i=0;i<80&&refusals.left;i++)await wait(25);
  await wait(50);
  assert.equal(notices.length,1);
  assert.equal((await mail()).failed,1);
  const planned=await (await get('/_wake-invitations')).json();
  assert.ok(planned>Date.now()+25*minute&&planned<=Date.now()+30*minute);
  await until(2);
  assert.match(notices[1].subject,/alle diensten/);
  await get('/_wake-invitations');
  assert.equal(notices.length,2);
});

test('invitations · every service reaches exactly who chose it, a rate limit is retried and a suppressed address leaves the list',async t=>{
  const {mf,origin,get,emails,refusals,localKey}=await runtime();
  t.after(()=>mf.dispose());
  const cookie=(await get('/')).headers.get('set-cookie')!.split(';')[0];
  const services=['chatgpt','claude','gemini','codex','copilot','mistral','claudeCode','openai'];
  for(const [i,choice] of [...services,'all','all'].entries()){
    const email=(i<services.length?choice.toLowerCase():i===8?'everything':'gone')+'@example.com';
    assert.equal((await get('/api/invites',{method:'POST',
      headers:{origin,cookie,'cf-connecting-ip':'192.0.2.'+(i+1),'content-type':'application/json'},
      body:JSON.stringify({email,service:choice})})).status,202);
    const link=emails.at(-1).text.match(/\/invites\/confirm\?token=[a-f0-9]+/)[0];
    assert.equal((await get(link,{method:'POST',headers:{origin}})).status,200);
  }
  const signups=emails.length;
  const invited=()=>emails.slice(signups).map((m:any)=>m.to);
  const settle=async(n:number)=>{
    for(let i=0;i<80&&invited().length<n;i++)await wait(25);
    await wait(60);
  };
  refusals.codes={'everything@example.com':['E_RATE_LIMIT_EXCEEDED'],'gone@example.com':['E_RECIPIENT_SUPPRESSED']};
  let clock=Date.now();
  await get('/_sample?at='+clock+'&'+services[0]+'=partial');
  await settle(1);
  assert.deepEqual(invited(),['chatgpt@example.com']);
  // The refusal itself may still be on its way, so keep waking until the second attempt got through.
  for(let i=0;i<60&&invited().length<2;i++){await get('/_wake-invitations');await wait(50);}
  assert.deepEqual(invited().slice(1),['everything@example.com'],'Refused for speed, so sent a moment later');
  for(const [i,service] of services.entries()){
    if(!i)continue;
    clock+=10;
    await get('/_sample?at='+clock+'&'+services.slice(0,i+1).map(s=>s+'=down').join('&'));
    await settle(2+i);
    assert.deepEqual(invited().slice(1+i),[service.toLowerCase()+'@example.com']);
  }
  await get('/_wake-invitations');
  await settle(signups);
  assert.equal(invited().length,signups-1,'Nobody twice, and the suppressed address is gone');
  const session=await get('/api/admin/login',{method:'POST',headers:{origin,'x-admin-token':localKey}});
  const {mail}=await (await get('/api/admin/stats',{headers:{cookie:session.headers.get('set-cookie')!.split(';')[0]}})).json();
  assert.deepEqual(mail.groups[0],{choice:'all',active:1,invited:1,gone:1});
  assert.ok(mail.groups.slice(1).every((g:any)=>g.active===1&&g.invited===1&&g.gone===0));
});
