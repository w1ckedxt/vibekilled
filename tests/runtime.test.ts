import { test } from 'node:test';
import assert from 'node:assert/strict';
import {runtime} from './runtime.mjs';
import {randomUUID} from 'node:crypto';

test('workerd · rate limits survive a new monitor call and a stale tick cannot shorten them',async t=>{
  const {mf,get}=await runtime();
  t.after(()=>mf.dispose());
  const at=Date.now();
  const pause=async(time:number,until:number)=>(await get('/_pause?at='+time+'&until='+until)).json();
  assert.deepEqual(await (await get('/_pause')).json(),{});
  await pause(at,at+120000);
  await pause(at-1000,at+60000);
  assert.deepEqual(await (await get('/_pause')).json(),{'https://status.mistral.ai':at+120000});
  const board=await (await get('/api/status')).json();
  assert.equal(board.checkedAt,at);
  assert.equal(board.active,null);
  assert.ok(!JSON.stringify(board).includes(String(at+120000)));
});

test('workerd · the key of the studio wall reads the totals and where visitors came from, and opens nothing else',async t=>{
  const {mf,origin,get,localKey,wallKey}=await runtime();
  t.after(()=>mf.dispose());
  await get('/_sample?at='+Date.now());
  const guest=(await get('/')).headers.get('set-cookie')!.split(';')[0];
  await get('/api/visit',{method:'POST',headers:{origin,cookie:guest},cf:{country:'NL',city:'Maastricht'},body:JSON.stringify({action:'view',channel:'Reddit'})});
  const ask=(key:string,path='/api/wall',init:RequestInit={})=>get(path,{...init,headers:{...init.headers,...(key?{authorization:'Bearer '+key}:{})}});
  for(const key of ['',localKey,'x'.repeat(50),wallKey+'a'])assert.equal((await ask(key)).status,401);
  const answer=await ask(wallKey);
  assert.equal(answer.status,200);
  assert.match(answer.headers.get('cache-control')!,/no-store/);
  assert.equal(answer.headers.get('set-cookie'),null);
  const wall=await answer.json() as any;
  assert.deepEqual(Object.keys(wall),['board','traffic','week','mail']);
  assert.deepEqual(Object.keys(wall.board),['checkedAt','count','active','services']);
  assert.ok(wall.board.services.length>0&&wall.board.services.every((s:object)=>Object.keys(s).every(k=>['id','state','recoveringAt'].includes(k))));
  assert.deepEqual(Object.keys(wall.mail),['active','pending','invited','latest','groups']);
  assert.equal(wall.week.length,7);
  assert.deepEqual(wall.traffic.recent.map((r:any)=>[r.action,r.channel,r.country,r.place]),[['view','Reddit','NL','Maastricht']]);
  assert.equal((await ask(wallKey,'/api/admin/stats')).status,401);
  assert.equal((await ask(wallKey,'/api/wall',{method:'POST',headers:{origin}})).status,404);
});

test('workerd · radio listeners are distinct per browser across tabs, places, duplicates and out-of-order updates',async t=>{
  const {mf,origin,get,localKey}=await runtime();
  t.after(()=>mf.dispose());
  await get('/_sample?at='+Date.now());
  const guest=async()=>(await get('/')).headers.get('set-cookie')!.split(';')[0];
  const a=await guest(),b=await guest();
  const tab1=randomUUID(),tab2=randomUUID();
  const login=await get('/api/admin/login',{method:'POST',headers:{origin,'x-admin-token':localKey}});
  const cookie=login.headers.get('set-cookie')!.split(';')[0];
  const stats=async()=>(await (await get('/api/admin/stats',{headers:{cookie}})).json()).traffic;
  const send=async(visitor:string,tab:string,seq:number,where:string|null,status=200)=>{
    const res=await get('/api/visit',{method:'POST',headers:{origin,cookie:visitor},cf:{country:visitor===a?'NL':'BE'},
      body:JSON.stringify({action:'heartbeat',channel:'Reddit',radio:{tab,seq,where}})});
    assert.equal(res.status,status);
    assert.equal((await res.json()).ok===true,status===200);
  };
  await send(a,'oops',1,'home',400);
  await send(a,tab1,0,'home',400);
  await send(a,tab1,1,'other',400);
  assert.equal((await stats()).visitors,0);
  await send(a,tab1,1,'home');
  await send(a,tab2,1,'home');
  await send(a,tab1,2,'home');
  await send(a,tab2,2,null);
  assert.deepEqual((await stats()).radio,{today:1,now:1,home:1,room:0,homeToday:1,roomToday:0,countries:[{country:'NL',count:1}]});
  await send(a,tab1,3,'room');
  await send(a,tab1,2,'home');
  await send(b,tab1,1,'home');
  const both=await stats();
  assert.deepEqual(both.radio,{today:2,now:2,home:1,room:1,homeToday:2,roomToday:1,countries:[{country:'BE',count:1},{country:'NL',count:1}]});
  assert.equal(both.recent.length,3);
  assert.equal(both.countries.length,2);
  assert.ok(both.countries.every((item:{online:number})=>item.online===1));
  assert.ok(!JSON.stringify(both).includes(tab1));
  await send(a,tab1,5,null);
  await send(a,tab1,4,'room');
  await send(b,tab1,2,null);
  assert.deepEqual((await stats()).radio,{today:2,now:0,home:0,room:0,homeToday:2,roomToday:1,countries:[]});
});

test('workerd · a browser that opened the dashboard stays out of every visit count',async t=>{
  const {mf,origin,get,localKey}=await runtime();
  t.after(()=>mf.dispose());
  await get('/_sample?at='+Date.now());
  const first=(res:{headers:{get(name:string):string|null}})=>res.headers.get('set-cookie')!.split(';')[0];
  const guest=async()=>first(await get('/'));
  const login=await get('/api/admin/login',{method:'POST',headers:{origin,'x-admin-token':localKey}});
  assert.match(login.headers.get('set-cookie')!,/^vkg_admin=[^,]+$/);
  const admin=first(login);
  const stats=(cookie=admin)=>get('/api/admin/stats',{headers:{cookie}});
  const opened=await stats();
  assert.match(opened.headers.get('set-cookie')!,/^vkg_own=.+; HttpOnly; SameSite=Lax; Max-Age=31536000$/);
  const own=first(opened);
  assert.equal((await stats(admin+'; '+own)).headers.get('set-cookie'),null);
  assert.equal((await stats(own)).status,401);
  assert.equal((await stats(own.replace('vkg_own','vkg_admin'))).status,401);
  const send=async(cookie:string,data:object)=>{
    const res=await get('/api/visit',{method:'POST',headers:{origin,cookie},body:JSON.stringify({channel:'Direct',...data})});
    assert.deepEqual(await res.json(),{ok:true});
  };
  const mine=await guest()+'; '+own;
  await send(mine,{action:'view'});
  await send(mine,{action:'click/oooh'});
  await send(mine,{action:'heartbeat',radio:{tab:randomUUID(),seq:1,where:'home'}});
  const quiet=(await (await stats()).json()).traffic;
  assert.deepEqual([quiet.visitors,quiet.views,quiet.online,quiet.radio.today],[0,0,0,0]);
  assert.deepEqual([quiet.recent,quiet.actions,quiet.countries],[[],[],[]]);
  // A visitor, and anyone who makes up the mark, still counts.
  await send(await guest(),{action:'heartbeat',radio:{tab:randomUUID(),seq:1,where:'home'}});
  await send(await guest()+'; '+own.slice(0,-4)+'0000',{action:'heartbeat',radio:{tab:randomUUID(),seq:1,where:'home'}});
  assert.equal((await (await stats()).json()).traffic.visitors,2);
});

test('workerd · a visit shows its nearest town and, once it ended, how long the page was in use',async t=>{
  const {mf,origin,get,localKey}=await runtime();
  t.after(()=>mf.dispose());
  await get('/_sample?at='+Date.now());
  const guest=async()=>(await get('/')).headers.get('set-cookie')!.split(';')[0];
  const login=await get('/api/admin/login',{method:'POST',headers:{origin,'x-admin-token':localKey}});
  const cookie=login.headers.get('set-cookie')!.split(';')[0];
  type Action={action:string;country:string;place:string;stay?:{end:number;seconds:number}};
  const recent=async():Promise<Action[]>=>(await (await get('/api/admin/stats',{headers:{cookie}})).json()).traffic.recent;
  const send=async(visitor:string,action:string,cf:object={country:'NL',city:'Maastricht',region:'Limburg'})=>{
    const res=await get('/api/visit',{method:'POST',headers:{origin,cookie:visitor},cf,body:JSON.stringify({action,channel:'Direct'})});
    assert.deepEqual(await res.json(),{ok:true});
  };
  const pass=(seconds:number)=>get('/_pass?ms='+seconds*1000);
  const near=(value:number|undefined,wanted:number)=>assert.ok(value!==undefined&&value>=wanted&&value<=wanted+3,value+' ≠ '+wanted);
  const a=await guest(),b=await guest(),c=await guest(),d=await guest();
  await send(a,'view');
  await pass(45);await send(a,'heartbeat');
  await pass(10);await send(a,'inspect');
  await pass(20);await send(a,'leave');
  // Just hidden: the visitor may be right back.
  assert.ok((await recent()).every(entry=>!entry.stay));
  await pass(300);
  const ended=await recent();
  assert.deepEqual(ended.map(e=>[e.action,e.place,!!e.stay]),[['inspect','Maastricht',true],['view','Maastricht',false]]);
  near(ended[0].stay!.seconds,75);
  assert.ok(!JSON.stringify(ended).includes('Limburg'));
  // Back within half an hour: the same visit goes on, and the time away does not count.
  await send(a,'heartbeat');
  assert.ok((await recent()).every(entry=>!entry.stay));
  await pass(30);await send(a,'leave');await send(a,'leave');await pass(100);
  near((await recent())[0].stay!.seconds,105);
  // Much later it is a new visit, and a browser that vanished without a word stops at its last signal.
  await pass(3600);await send(a,'view');await pass(45);await send(a,'heartbeat');await pass(600);
  const later=await recent();
  assert.deepEqual(later.map(e=>[e.action,!!e.stay]),[['view',true],['inspect',true],['view',false]]);
  near(later[0].stay!.seconds,45);
  near(later[1].stay!.seconds,105);
  // A region stands in for an unknown town. Odd text and a place without a country stay out.
  await send(b,'view',{country:'NL',city:'',region:'Limburg'});
  await send(c,'view',{country:'BE',city:'<b>Gent</b>',region:''});
  await send(d,'view',{country:'T1',city:'Nowhere'});
  await send(d,'help',{country:'NL',city:'\'s-Hertogenbosch'});
  assert.deepEqual((await recent()).slice(0,4).map(e=>[e.country,e.place]),[['NL','\'s-Hertogenbosch'],['',''],['BE',''],['NL','Limburg']]);
  // The object of the current day keeps its earlier actions after the update.
  await get('/_pass?old');
  assert.deepEqual((await recent()).map(e=>[e.action,e.country,e.place,e.stay]),[['view','NL','',undefined]]);
  await send(a,'help');
  assert.equal((await recent())[0].place,'Maastricht');
});

test('workerd · one room, one notification per outage, real guests, moderation, recovery and cleanup', {timeout: 30000}, async t=>{
  const {mf,origin,get,localKey,alerts}=await runtime();
  t.after(()=>mf.dispose());
  const sample=async(at:number,query='')=>{
    const r=await get('/_sample?at='+at+'&'+query);
    assert.equal(r.status,200,await r.clone().text());
    return r.json();
  };
  const time=Date.now()-80000;
  await sample(time);
  const guest=async()=>(await get('/')).headers.get('set-cookie')!.split(';')[0];
  const a=await guest(), b=await guest();
  const join=(cookie:string,room=1,locale='NL',host=origin)=>get('/api/room?room='+room,
    {headers:{origin:host,cookie,upgrade:'websocket'},cf:{country:locale}});
  assert.equal((await join(a)).status,409);
  assert.equal((await get('/api/admin/stats')).status,401);
  assert.equal((await get('/api/status?drill=1')).status,403);
  assert.equal((await get('/api/admin/login',{method:'POST',headers:{origin:'https://example.com','x-admin-token':localKey}})).status,403);
  const login=await get('/api/admin/login',{method:'POST',headers:{origin,'x-admin-token':localKey}});
  const signed=login.headers.get('set-cookie')!.split(';')[0];
  const admin=(path='stats',data?:Record<string,unknown>)=>get('/api/admin/'+path,{
    method:data?'POST':'GET',headers:{origin,cookie:signed},body:data?JSON.stringify(data):undefined});
  assert.equal((await admin()).status,200);
  assert.equal((await get('/api/admin/check-telegram',{method:'POST',headers:{origin}})).status,401);
  assert.deepEqual(await (await admin('check-telegram',{})).json(),{ok:true});
  assert.equal(alerts.length,0);
  const post=await get('/api/visit',{method:'POST',headers:{origin,cookie:a},body:JSON.stringify({action:'view',channel:'Reddit'})});
  assert.equal(post.status,200);
  const [first,repeat]=await Promise.all([sample(time+1000,'claude=partial'),sample(time+1000,'claude=partial')]);
  assert.equal(first.active.number,1);
  assert.equal(repeat.count,1);
  assert.equal(alerts.length,1,JSON.stringify((await (await admin()).json()).telegram));
  assert.match(alerts[0].text,/^Claude is down, post!/);
  assert.equal((await join(a,1,'NL','https://example.com')).status,403);
  assert.equal((await join(a+'1')).status,401);
  const sockets=[];
  for(const [key,country] of [[a,'NL'],[a,'NL'],[b,'BE']]){
    const res=await join(key,1,country);
    assert.equal(res.status,101);
    const ws=res.webSocket!;
    const packets=[];
    ws.addEventListener('message',ev=>packets.push(JSON.parse(String(ev.data))));
    ws.accept();
    sockets.push({ws,packets});
  }
  const until=async (check:()=>boolean)=>{
    for(let i=0;i<120;i++){
      if(check())return;
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    assert.fail('Timed out waiting for a WebSocket packet');
  };
  const [one,duplicate,other]=sockets;
  await until(()=>other.packets.length>0);
  assert.equal(one.packets[0].name,duplicate.packets[0].name);
  assert.equal(other.packets[0].presence.online,2);
  assert.equal(other.packets[0].presence.guests,2);
  assert.equal(other.packets[0].presence.countries,2);
  one.ws.send(JSON.stringify({type:'radio',playing:true}));
  one.ws.send(JSON.stringify({type:'say',text:'Anyone else here?',name:'Admin'}));
  await until(()=>other.packets.some(p=>p.type==='line'));
  const line=other.packets.find(p=>p.type==='line').line;
  assert.equal(line.name,one.packets[0].name);
  assert.equal(line.country,'NL');
  other.ws.send(JSON.stringify({type:'say',text:'example.com'}));
  await until(()=>other.packets.some(p=>p.type==='error'));
  assert.ok(!one.packets.some(p=>p.line?.text==='example.com'));
  const panel=await (await admin()).json();
  assert.equal(panel.current.listeners,1);
  assert.equal(panel.current.blocked,1);
  assert.equal(panel.traffic.visitors,1);
  assert.equal((await admin('moderate',{room:1,id:line.id,mute:true})).status,200);
  await until(()=>other.packets.some(p=>p.type==='removed'));
  assert.equal((await join(a)).status,403);
  let both=await sample(time+3000,'claude=partial&codex=down');
  assert.equal(both.count,1);
  assert.deepEqual(both.active.services,['claude','codex']);
  assert.equal(alerts.length,2);
  await sample(time+2000);
  assert.equal((await sample(time+4000,'claude=unknown&codex=down')).active.number,1);
  assert.equal((await sample(time+5000)).active.number,1);
  const result=await sample(time+65000);
  assert.equal(result.active,null);
  assert.equal(result.last.guests,2);
  assert.equal(result.last.messages,1);
  assert.equal(result.last.countries,2);
  assert.equal(result.last.peak,2);
  await until(()=>other.packets.some(p=>p.type==='closed'));
  assert.equal((await join(b)).status,409);
  const old=await (await get('/_review?n=1')).json();
  assert.deepEqual(old.lines,[]);
  assert.deepEqual(old.locations,[]);
  assert.equal((await (await get('/api/history')).json()).entries.length,1);
  assert.equal((await sample(time+70000,'claude=down')).active.number,2);
  assert.equal(alerts.length,3);
  assert.equal((await join(b,1)).status,409);
  assert.equal((await admin('drill',{start:true})).status,404);
  const simulate=async (t:number,partial=false)=>(await get('/_rehearsal?at='+t+(partial?'&partial':''))).json();
  assert.equal((await simulate(time)).active,null);
  assert.deepEqual((await simulate(time+1000,true)).active.services,['claude']);
  assert.ok((await simulate(time+5000)).active);
  assert.equal((await simulate(time+65000)).active,null);
  assert.equal((await (await get('/api/status')).json()).count,2);
  assert.equal(alerts.length,3);
  for (const {ws} of sockets) {try{ws.close()}catch{}}
});
