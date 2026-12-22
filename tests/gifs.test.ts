import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { searchTerms, safeGif } from '../worker/gifs';
import { honour } from '../shared/honours';
import { runtime } from './runtime.mjs';

const item={id:'cat-waits',type:'gif',title:'Cat waiting',source:'tenor',width:320,height:320,
  url:'https://media.gifsnap.com/gifs/cat-waits.gif',preview_url:'https://media.gifsnap.com/thumbnails/cat-waits.webp'};
test('honours · temporary titles agree across clients for the same room',()=>{
  assert.equal(honour(1,'Sleepy Otter'),honour(1,'Sleepy Otter'));
  assert.notEqual(honour(1,'Sleepy Otter'),honour(2,'Sleepy Otter'));
});
test('GIFs · validate query, provider, item, safety metadata, thumbnail and source',()=>{
  for(const q of ['waiting','server on fire','klaar met de was','please work!','cat typing','かんぱい'])assert.equal(searchTerms(q),q);
  for(const q of ['',null,'too@personal.com','xxx','n s f w','porn','👋','go die','buy followers','f u c k','<a>','gore','hi https://a.com','0123456789','m'.repeat(49)])
    assert.equal(searchTerms(q),null,String(q));
  assert.equal(safeGif(item)?.still,item.preview_url);
  assert.equal(safeGif({...item,preview_url:'https://evil.example/visit'})?.still,undefined);
  for(const change of [{title:'test.example.com'},{source:'ugc:abc'},{title:'Middle finger'},{title:'stupid'},
    {title:'<script>'},{title:'NsFw'},{rating:'r'},{nsfw:true},{explicit:true},{type:'sticker'},
    {source:'https://evil.example'},{url:item.url+'?redirect=x'},{id:'cat'},{url:item.url+'.svg'},
    {id:'ugc_1',url:'https://media.gifsnap.com/gifs/ugc_1.gif'},{id:'../test'},{width:1},{height:9000},
    {url:'https://media.gifsnap.com.evil.example/gifs/cat-waits.gif'},{id:'www.bad.com'},{title:''}])
    assert.equal(safeGif({...item,...change}),null,JSON.stringify(change));
});
test('GIFs · room and origin checks, private search, single-use guest choices, replay, mute and cleanup',async t=>{
  const calls:string[]=[];
  const {mf,origin,get,localKey}=await runtime(false,(url:URL,headers:Headers)=>{
    assert.equal(url.pathname,'/api/v1/gifs/search');
    assert.deepEqual([...url.searchParams.keys()],['q','page','limit']);
    for(const key of ['cookie','authorization','x-guest','x-country','referer'])assert.equal(headers.get(key),null);
    const q=url.searchParams.get('q')!;
    calls.push(q);
    if(q==='fail')return null;
    return {data:q==='empty'?[]:[item,{...item,url:'https://example.com'},{...item,title:'fuck'},item],pagination:{has_next:true}};
  });
  t.after(()=>mf.dispose());
  const tick=async(at:number,query='')=>(await get('/_sample?at='+at+'&'+query)).json();
  const when=Date.now()-62000;
  await tick(when);
  const guest=async()=>(await get('/')).headers.get('set-cookie')!.split(';')[0];
  const a=await guest(),b=await guest(),c=await guest();
  const search=(cookie:string,query='cat',room=1,host=origin)=>get('/api/gifs',{method:'POST',
    headers:{origin:host,cookie},body:JSON.stringify({query,room,page:1})});
  assert.equal((await search(a)).status,409);
  await tick(when+500,'codex=down');
  assert.equal((await search('')).status,401);
  assert.equal((await search(a,'cat',1,'https://example.com')).status,403);
  assert.equal((await search(a)).status,403);
  assert.equal((await search(a,'cat',2)).status,409);
  async function connect(cookie:string){
    const r=await get('/api/room?room=1',{headers:{cookie,origin,upgrade:'websocket'}});
    assert.equal(r.status,101);
    const ws=r.webSocket!;
    const packets:any[]=[];
    ws.addEventListener('message',e=>packets.push(JSON.parse(String(e.data))));
    ws.accept();
    return {ws,packets,send:(token:string)=>ws.send(JSON.stringify({type:'gif',token,url:'https://bad.example/',name:'Boss',text:'LINK'}))};
  }
  async function until(f:()=>boolean){
    for(let i=0;i<100;i++){if(f())return;await wait(20);}
    assert.fail('Timed out waiting for packet');
  }
  const one=await connect(a),two=await connect(b);
  assert.equal((await search(a,'example.com')).status,400);
  assert.equal((await search(a,'nsfw')).status,400);
  assert.deepEqual(calls,[]);
  assert.equal((await search(a,'fail')).status,503);
  assert.deepEqual((await (await search(a,'empty')).json()).choices,[]);
  const result=await (await search(a)).json();
  assert.equal(result.choices.length,1);
  assert.ok(result.more);
  assert.deepEqual(calls,['fail','empty','cat']);
  const token=result.choices[0].token;
  two.send(token);
  await until(()=>two.packets.some(p=>p.type==='error'&&p.message.includes('fresh search')));
  one.send(token);
  await until(()=>two.packets.some(p=>p.type==='line'));
  const line=two.packets.find(p=>p.type==='line').line;
  assert.equal(line.gif.url,item.url);
  assert.equal(line.gif.id,item.id);
  assert.equal(line.name,one.packets[0].name);
  assert.doesNotMatch(JSON.stringify(two.packets),new RegExp(token+'|bad.example|LINK|Boss'));
  one.send(token);
  await until(()=>one.packets.some(p=>p.type==='error'&&p.message.includes('Wait')));
  const three=await connect(c);
  await until(()=>!!three.packets.length);
  assert.deepEqual(three.packets[0].lines,[line]);
  assert.equal((await (await get('/_review?n=1')).json()).lines[0].gif.url,item.url);
  await wait(2550);
  one.send(token);
  await until(()=>one.packets.some(p=>p.type==='error'&&p.message.includes('fresh search')));
  const login=await get('/api/admin/login',{method:'POST',headers:{origin,'x-admin-token':localKey}});
  const signed=login.headers.get('set-cookie')!.split(';')[0];
  assert.equal((await get('/api/admin/moderate',{method:'POST',headers:{origin,cookie:signed},
    body:JSON.stringify({room:1,id:line.id,mute:true})})).status,200);
  await until(()=>three.packets.some(p=>p.type==='removed'));
  assert.equal((await search(a)).status,403);
  assert.deepEqual((await (await get('/_review?n=1')).json()).lines,[]);
  await tick(when+1000);
  assert.equal((await tick(when+61000)).active,null);
  assert.equal((await search(c)).status,409);
  for(const {ws} of [one,two,three])try{ws.close();}catch{}
});
