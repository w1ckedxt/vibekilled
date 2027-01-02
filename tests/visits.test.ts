import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import {runtime} from './runtime.mjs';

test('workerd · programs and unsure visits are counted apart from people',async t=>{
  const {mf,origin,get,localKey}=await runtime();
  t.after(()=>mf.dispose());
  await get('/_sample?at='+Date.now());
  const guest=async()=>(await get('/')).headers.get('set-cookie')!.split(';')[0];
  const login=await get('/api/admin/login',{method:'POST',headers:{origin,'x-admin-token':localKey}});
  const admin=login.headers.get('set-cookie')!.split(';')[0];
  const traffic=async()=>(await (await get('/api/admin/stats',{headers:{cookie:admin}})).json()).traffic;
  const counts=async()=>{const t=await traffic();return [t.visitors,t.views,t.unsure,t.programs];};
  const send=async(cookie:string,data:object,headers:Record<string,string>={},cf:object={country:'NL'})=>{
    const res=await get('/api/visit',{method:'POST',headers:{origin,cookie,...headers},cf,body:JSON.stringify({channel:'Direct',...data})});
    assert.deepEqual(await res.json(),{ok:true});
    // Counting runs after the answer.
    await new Promise(resolve=>setTimeout(resolve,50));
  };
  // Waiting is all there is from a page without a source that nobody touched.
  const a=await guest();
  await send(a,{action:'view',wait:true});
  assert.deepEqual(await counts(),[0,0,1,0]);
  await send(a,{action:'view',waited:10000});
  assert.deepEqual(await counts(),[1,1,0,0]);
  // A known visitor who opens another page is not unsure again.
  await send(a,{action:'view',wait:true});
  assert.deepEqual(await counts(),[1,1,0,0]);
  // With a source it counts at once.
  await send(await guest(),{action:'view',channel:'Reddit'});
  assert.deepEqual(await counts(),[2,2,0,0]);
  // A program by name or by rented network stays out, whatever it does without a touch.
  const named=await guest(), rented=await guest(), driven=await guest();
  await send(named,{action:'view',channel:'Reddit'},{'user-agent':'Mozilla/5.0 (compatible; Googlebot/2.1)'});
  await send(rented,{action:'view',wait:true},{},{country:'US',asn:32934});
  await send(rented,{action:'view',waited:10000},{},{country:'US',asn:32934});
  await send(rented,{action:'heartbeat'},{},{country:'US',asn:32934});
  await send(driven,{action:'view',steered:true,touched:true});
  await send(driven,{action:'click/oooh',steered:true,touched:true});
  await send(driven,{action:'touch',steered:true,touched:true});
  assert.deepEqual(await counts(),[2,2,0,3]);
  assert.deepEqual((await traffic()).actions.filter((row:{action:string})=>row.action.startsWith('click/')),[]);
  // A real touch outweighs the network: the view counts at that moment, with the source it came with.
  const vpn=await guest(), cloud={country:'BE',city:'Gent',asn:16509};
  await send(vpn,{action:'view',channel:'X'},{},cloud);
  await send(vpn,{action:'touch',touched:true,channel:'X'},{},cloud);
  await send(vpn,{action:'touch',touched:true,channel:'X'},{},cloud);
  assert.deepEqual(await counts(),[3,3,0,3]);
  const [last]=(await traffic()).recent;
  assert.deepEqual([last.action,last.channel,last.place],['view','X','Gent']);
  // An ordinary visitor's touch is no second view.
  await send(a,{action:'touch',touched:true});
  assert.deepEqual(await counts(),[3,3,0,3]);
});

test('page · a visit without a source waits for a touch or ten seconds in sight',async t=>{
  const sent:any[]=[], listeners=new Map<string,Set<(e:object)=>void>>();
  const on=(type:string,fn:(e:object)=>void)=>(listeners.get(type)??listeners.set(type,new Set()).get(type)!).add(fn);
  const off=(type:string,fn:(e:object)=>void)=>listeners.get(type)?.delete(fn);
  const emit=(type:string,event:object={})=>[...listeners.get(type)??[]].forEach(fn=>fn({type,isTrusted:true,...event}));
  mock.timers.enable({apis:['setTimeout','Date'],now:1_000_000});
  t.after(()=>mock.timers.reset());
  const page={hidden:false,body:{hasAttribute:()=>false},addEventListener:on};
  const browser={webdriver:false};
  Object.defineProperty(globalThis,'navigator',{value:browser,configurable:true});
  Object.assign(globalThis,{document:page,location:{origin:'https://vibekilled.rip'},window:{setTimeout},addEventListener:on,removeEventListener:off,
    fetch:async(_:URL,init:{body:string})=>void sent.push(JSON.parse(init.body))});
  const {visitCounter}=await import('../site/visit');
  const open=(channel:string)=>{sent.length=0;listeners.clear();page.hidden=false;const track=visitCounter(channel);track('view');return track;};
  const what=()=>sent.map(s=>s.wait?'wait':s.action);
  // Gone after eight seconds: only waiting was reported.
  let track=open('Direct');
  track('seen/oooh');mock.timers.tick(8000);track('heartbeat');
  page.hidden=true;emit('visibilitychange');track('leave');mock.timers.tick(60000);
  assert.deepEqual(what(),['wait']);
  // Back in sight, two more seconds make ten. What happened before follows the view.
  page.hidden=false;emit('visibilitychange');mock.timers.tick(1999);
  assert.deepEqual(what(),['wait']);
  mock.timers.tick(1);
  assert.deepEqual(what(),['wait','view','seen/oooh']);
  assert.equal(sent[1].waited,10000);
  assert.equal(sent[1].touched,undefined);
  // A touch counts at once; a resting mouse and a made-up event are none.
  open('Direct');
  emit('pointermove',{movementX:0,movementY:0});emit('keydown',{isTrusted:false});
  assert.deepEqual(what(),['wait']);
  emit('touchstart');emit('wheel');
  assert.deepEqual(what(),['wait','view']);
  assert.equal(sent[1].touched,true);
  // With a source the view goes at once, and the first touch is told once.
  open('Reddit');
  assert.deepEqual(what(),['view']);
  emit('pointerdown');emit('pointerdown');mock.timers.tick(20000);
  assert.deepEqual(what(),['view','touch']);
  // A steered browser says so with everything it sends.
  browser.webdriver=true;
  open('Reddit');
  assert.equal(sent[0].steered,true);
});
