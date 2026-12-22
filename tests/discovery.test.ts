import {test} from 'node:test';
import assert from 'node:assert/strict';
import {services, titles} from '../shared/model';
import {serviceUrl, servicePath, titleFor, guides} from '../shared/services';
import {runtime} from './runtime.mjs';

test('discovery · all eight canonical pages provide distinct, server-rendered guidance and current status',async t=>{
  const {get,mf}=await runtime(true);
  t.after(()=>mf.dispose());
  const now=Date.now();
  await get('/_sample?at='+now+'&codex=partial&chatgpt=degraded&mistral=unknown');
  const home=await (await get('/')).text();
  const map=await (await get('/sitemap.xml')).text();
  const llms=await (await get('/llms.txt')).text();
  const robots=await (await get('/robots.txt')).text();
  assert.match(robots,/Sitemap: https:\/\/vibekilled\.rip\/sitemap.xml/);
  assert.equal((map.match(/<loc>/g)??[]).length,10);
  const proof=await get('/'+'a'.repeat(40)+'.txt');
  assert.equal(proof.status,200);
  assert.equal(await proof.text(),'a'.repeat(40));
  assert.equal(proof.headers.get('x-robots-tag'),'noindex');
  assert.equal((await get('/'+'b'.repeat(40)+'.txt')).status,404);
  assert.ok(![home,map,llms,robots].join('').includes('a'.repeat(40)));
  assert.doesNotMatch(map,/admin|drill|invites|service=/);
  for(const id of services){
    const path=servicePath(id),url=serviceUrl(id);
    assert.ok(home.includes('href="'+path+'"'));
    assert.ok(map.includes('<loc>'+url+'</loc>')&&llms.includes(url));
    const page=await get(path+'?utm_source=reddit');
    assert.equal(page.status,200);
    assert.match(page.headers.get('cache-control')! ,/no-store/);
    const html=await page.text();
    assert.ok(html.includes('rel="canonical" href="'+url+'"'));
    assert.ok(html.includes('property="og:url" content="'+url+'"'));
    assert.ok(html.includes('<h1>Is '+titles[id]+' down?</h1>'));
    assert.ok(html.includes('What to do when '+titles[id]+' goes down'));
    assert.ok(html.includes('<details class="service" id="'+id+'" open>'));
    assert.ok(html.includes('id="invite" aria-labelledby="invite-title" hidden'));
    assert.ok(html.includes(guides[id].breakTime));
    const schema=JSON.parse(html.match(/application\/ld\+json">([^<]+)<\/script>/)![1]);
    assert.equal(schema['@graph'][1].name,titleFor(id));
    assert.equal(schema['@graph'][1].url,url);
    const hero=html.split('id="hero-text">')[1].split('</section>')[0];
    if(id==='codex')assert.match(hero,/Partial outage reported for/);
    else assert.match(hero,/Room open for Codex/);
    if(id==='chatgpt')assert.match(hero,/Reduced performance/);
    if(id==='mistral')assert.match(hero,/can’t confirm/);
    const old=await get('/?service='+id+'&utm_source=reddit',{redirect:'manual'});
    assert.equal(old.status,308);
    assert.ok(old.headers.get('location')!.endsWith(path+'?utm_source=reddit'));
  }
  assert.equal((await get('/is-madeup-down')).status,404);
  assert.ok((await (await get('/developers')).text()).includes('https://vibekilled.rip/mcp'));
  assert.equal((await get('/is-codex-down',{method:'HEAD'})).status,200);
});

test('MCP · modern and legacy clients get the same public data, no write tools or arbitrary URL fetching',async t=>{
  const {get,mf}=await runtime();
  t.after(()=>mf.dispose());
  await get('/_sample?at='+Date.now()+'&claudeCode=down');
  const version='2026-07-28';
  const base={'content-type':'application/json',accept:'application/json, text/event-stream'};
  const send=(body:unknown,headers={})=>get('/mcp',{method:'POST',headers:{...base,...headers},body:JSON.stringify(body)});
  const call=async(method:string,params:Record<string,unknown>={},extra={})=>{
    const _meta={'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientInfo':{name:'test',version:'1'},'io.modelcontextprotocol/clientCapabilities':{}};
    return send({jsonrpc:'2.0',id:42,method,params:{...params,_meta}},{'Mcp-Method':method,'MCP-Protocol-Version':version,...(params.name?{'Mcp-Name':params.name}:{}),...extra});
  };
  const exec=async(name:string,args:unknown)=> (await (await call('tools/call',{name,arguments:args})).json()).result;
  const init=await (await send({jsonrpc:'2.0',id:0,method:'initialize',params:{protocolVersion:'2025-11-25'}})).json();
  assert.equal(init.result.protocolVersion,'2025-11-25');
  assert.equal((await send({jsonrpc:'2.0',method:'notifications/initialized'})).status,202);
  assert.equal((await get('/mcp')).status,405);
  const discovered=await (await call('server/discover')).json();
  assert.equal(discovered.result.supportedVersions[0],version);
  assert.equal(discovered.result._meta['io.modelcontextprotocol/serverInfo'].name,'vibekilled');
  const listed=await (await call('tools/list')).json();
  assert.equal(listed.result.resultType,'complete');
  assert.equal(listed.result.tools.length,3);
  assert.ok(listed.result.tools.every((t:any)=>t.annotations.readOnlyHint && !t.annotations.destructiveHint));
  const result=await exec('search',{query:'Is Claude Code down?'});
  assert.deepEqual(result.structuredContent.results.map((r:any)=>r.id),['claude-code']);
  assert.deepEqual(JSON.parse(result.content[0].text),result.structuredContent);
  assert.equal((await exec('fetch',{id:'claude-code'})).structuredContent.metadata.state,'down');
  assert.deepEqual((await exec('search',{query:'Does not exist'})).structuredContent,{results:[]});
  const all=await exec('get_status',{});
  assert.equal(all.structuredContent.services.length,8);
  assert.equal(all.structuredContent.roomOpen,true);
  assert.doesNotMatch(JSON.stringify(all),/telegram|admin|guest|member|cookie|email@|token/i);
  assert.equal((await exec('get_status',{service:'claude'})).structuredContent.services[0].state,'up');
  for(const params of [{name:'fetch',arguments:{id:'https://example.com'}},{name:'get_status',arguments:{extra:1}},{name:'delete',arguments:{}}]){
    assert.equal((await (await call('tools/call',params)).json()).error.code,-32602);
  }
  assert.equal((await call('tools/list',{},{origin:'https://example.com'})).status,403);
  assert.equal((await (await call('tools/list',{}, {'Mcp-Method':'other'})).json()).error.code,-32020);
  assert.equal((await (await call('tools/list',{}, {'MCP-Protocol-Version':'2099-01-01'})).json()).error.code,-32022);
  assert.equal((await call('set_status')).status,404);
  assert.equal((await send([])).status,400);
  assert.equal((await send({a:'x'.repeat(17000)})).status,400);
});
