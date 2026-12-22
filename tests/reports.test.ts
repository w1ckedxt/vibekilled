import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sample,feeds,products,retryAt} from '../worker/sources';
import {fetchReports} from '../worker/reports';

test('one Mistral request provides both status and incident context, including on a throttled tick',async t=>{
  const calls:string[]=[];
  let throttled=false;
  const warning=t.mock.method(console,'warn',()=>{});
  t.mock.method(globalThis,'fetch',async(url:string)=>{
    const host=new URL(url).hostname;
    if(host==='status.mistral.ai'){
      calls.push(url);
      if(throttled)return new Response(null,{status:429});
      return Response.json({
        components:products.mistral.map(([,id])=>({id,status:'operational'})),
        incidents:[{id:'m-test',name:'Mistral API delay',created_at:'2026-12-18T16:30:00Z',status:'monitoring'}],
      });
    }
    return Response.json({components:[{id:'other',status:'operational'}],incidents:[]});
  });
  const tick=async()=>{
    const {readings,mistralSummary,pauses}=await sample();
    const reports=await fetchReports(mistralSummary,pauses);
    return {state:readings.find(r=>r.id==='mistral')?.state,reports};
  };
  const first=await tick();
  assert.equal(first.state,'up');
  assert.equal(first.reports.length,1);
  assert.equal(first.reports[0].source,'https://status.mistral.ai/incidents/m-test');
  assert.ok(first.reports[0].monitoring);
  assert.deepEqual(calls,[feeds.mistral]);
  throttled=true;
  const second=await tick();
  assert.equal(second.state,'unknown');
  assert.deepEqual(second.reports,[]);
  assert.deepEqual(calls,[feeds.mistral,feeds.mistral]);
  assert.equal(warning.mock.callCount(),1);
});

test('Retry-After pauses a provider across ticks, including its news, without pausing other providers',async t=>{
  const now=Date.UTC(2026,11,18,17);
  assert.equal(retryAt(null,now),now);
  assert.equal(retryAt('123',now),now+123000);
  assert.equal(retryAt(new Date(now+150000).toUTCString(),now),now+150000);
  for(const invalid of ['-2','unknown','1e9','9'.repeat(50),new Date(now-60000).toUTCString()]){
    assert.equal(retryAt(invalid,now),now);
  }
  const calls:string[]=[];
  t.mock.method(console,'warn',()=>{});
  t.mock.method(globalThis,'fetch',async(url:string)=>{
    calls.push(url);
    if(url===feeds.github && calls.filter(s=>s===url).length===1) {
      return new Response(null,{status:429,headers:{'Retry-After':'150'}});
    }
    return Response.json({components:products.copilot.map(([,id])=>({id,status:'operational'})),incidents:[]});
  });
  const host=new URL(feeds.github).origin;
  const tick=async(previous={})=>{
    const {readings,mistralSummary,pauses}=await sample(previous);
    await fetchReports(mistralSummary,pauses);
    return {pauses,state:readings.find(r=>r.id==='copilot')?.state};
  };
  const before=Date.now();
  const first=await tick();
  assert.equal(first.state,'unknown');
  assert.ok(first.pauses[host]>=before+150000);
  assert.deepEqual(await tick(first.pauses),first);
  assert.deepEqual(calls.filter(s=>s.startsWith(host)),[feeds.github]);
  assert.equal(calls.filter(s=>s===feeds.mistral).length,2);
  assert.deepEqual(await tick({[host]:Date.now()-1}),{state:'up',pauses:{}});
  assert.deepEqual(calls.filter(s=>s.startsWith(host)),[feeds.github,feeds.github,host+'/api/v2/incidents.json']);
});
