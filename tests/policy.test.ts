import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type Health, type Reading, minute, roomTimeout, isOutage } from '../shared/model';
import { elapsed, activity, headline, serviceRows, timerList } from '../shared/view';
import { moderate } from '../worker/moderation';
import { alertText, nextObservation, publicObservations, liveUntil } from '../worker/policy';
import { interpret, products } from '../worker/sources';
import { simulated } from './simulation';

const start = Date.UTC(2026,11,18,14,30);
const fake=(state:Health):Reading=>({
  id:'codex',state,signals:[{state,name:'Codex CLI',source:'https://status.openai.com/'}],
});
test('policy · only a partial or major outage opens a room',()=>{
  for(const s of ['up','maintenance','unknown','degraded','partial','down'] as const) {
    const next=nextObservation(undefined,fake(s),start);
    assert.equal(!!next.since,isOutage(s));
    assert.equal(!!next.confirmedAt,isOutage(s));
    assert.equal(liveUntil([next]),isOutage(s)?start+roomTimeout:0);
  }
  assert.equal(alertText(nextObservation(undefined,fake('partial'),start)),
    'Codex is down, post!\nGedeeltelijke uitval · Codex CLI\nhttps://vibekilled.rip/is-codex-down\nhttps://status.openai.com/');
});
test('policy · uncertainty breaks the two-sample recovery and never extends a room',()=>{
  const outage=nextObservation(undefined,fake('down'),start);
  const once=nextObservation(outage,fake('up'),start+minute);
  assert.equal(once.since,start);
  const closeTogether=nextObservation(once,fake('up'),start+minute+1000);
  assert.equal(closeTogether.since,start);
  const gap=nextObservation(once,fake('unknown'),start+2*minute);
  assert.equal(gap.recoveringAt,null);
  assert.equal(liveUntil([gap]),start+roomTimeout);
  const again=nextObservation(gap,fake('up'),start+3*minute);
  assert.equal(again.since,start);
  assert.equal(nextObservation(again,fake('up'),start+4*minute).since,null);
  assert.equal(nextObservation(gap,fake('unknown'),start+roomTimeout).since,null);
  assert.equal(publicObservations([outage],start,start+4*minute)[0].state,'unknown');
  assert.equal(liveUntil(publicObservations([outage],start,start+roomTimeout)),0);
});
test('feeds · an incomplete, malformed or missing feed cannot open a room',()=>{
  for(const raw of [{},{workspace:[],cloud:'unavailable',claude:{components:[{}]}},{openai:{error:'bad gateway'}}]){
    const results=interpret(raw,start);
    assert.ok(results.every(item=>item.state==='unknown'));
    assert.ok(results.every(item=>!isOutage(item.state)));
  }
  const healthy=simulated(start,false);
  assert.ok(healthy.every(item=>item.state==='up'));
  assert.deepEqual(simulated(start,true).filter(item=>isOutage(item.state)).map(item=>item.id),['claude']);
});
test('a missed reading shows the last complete check as history and cannot confirm the current status',()=>{
  const first=nextObservation(undefined,fake('up'),start);
  const lost=nextObservation(first,fake('unknown'),start+minute);
  const lostAgain=nextObservation(lost,fake('unknown'),start+2*minute);
  const rows=(s:typeof first)=>serviceRows({checkedAt:start+2*minute,services:[s],count:0,last:null,active:null});
  assert.equal(lostAgain.lastGood,start);
  assert.equal(lostAgain.lastCompleteState,'up');
  assert.equal(lostAgain.since,null);
  assert.equal(lostAgain.state,'unknown');
  assert.match(rows(lostAgain),/Unconfirmed/);
  assert.match(rows(lostAgain),new RegExp('Last full check <time data-at="'+start+'".* · Operational'));
  assert.doesNotMatch(rows(lostAgain),/health up|data-since/);
  const blank=nextObservation(undefined,fake('unknown'),start);
  assert.doesNotMatch(rows(blank),/Last full check|Operational/);
  const partial=nextObservation(lostAgain,{...fake('partial'),signals:[...fake('partial').signals,...fake('unknown').signals]},start+3*minute);
  assert.equal(partial.since,start+3*minute);
  assert.equal(partial.lastGood,start);
  assert.match(rows(partial),/health partial/);
  const restored=nextObservation(partial,fake('degraded'),start+4*minute);
  assert.equal(restored.lastCompleteState,'degraded');
  assert.doesNotMatch(rows(restored),/feed-gap/);
});
test('feeds · Codex component IDs are independent of ChatGPT and OpenAI API status',()=>{
  for(const [feed,id] of products.codex){
    const results=interpret({[feed]:{components:[{id,status:'major_outage'}]}},start);
    assert.deepEqual(results.filter(item=>item.state==='down').map(item=>item.id),['codex']);
  }
  const results=interpret({github:{components:[{id:'8l4ygp009s5s',status:'major_outage'}]}},start);
  assert.ok(results.every(item=>!isOutage(item.state)));
});
test('feeds · Gemini tracks active, relevant Google products, including regional disruptions',()=>{
  const incident={
    begin:new Date(start-minute).toISOString(),
    affected_products:[{id:products.gemini[1][1]}],status_impact:'SERVICE_OUTAGE',
    most_recent_update:{status:'SERVICE_DISRUPTION'},
  };
  const lookup=(i:unknown)=>interpret({cloud:[i]},start).find(s=>s.id==='gemini')!.signals[1].state;
  assert.equal(lookup(incident),'partial');
  assert.equal(lookup({...incident,affected_products:[{id:'other'}]}),'up');
  assert.equal(lookup({...incident,end:new Date(start).toISOString()}),'up');
  assert.equal(lookup({...incident,begin:new Date(start+minute).toISOString()}),'up');
  assert.equal(lookup({...incident,most_recent_update:{status:'AVAILABLE'}}),'up');
  assert.equal(lookup({...incident,most_recent_update:null}),'down');
});
test('moderation · domains, obfuscations, contact details, abuse and flooding',()=>{
  for(const input of ['example.com','https://example.com','h t t p s : / / link','example . com','example (.) net',
    'example [dot] org','example (dot) cc','example [d0t] com','example dot com','example punt nl',
    'example . b e','example . be','example. be','example [.] be','example(dot)xyz','example punt b e',
    'example . c o m','x.node.js','Node.js.example.net','node.js/somewhere','node.js.example',
    'example。dev','example․xyz','foo@bar','@me','192.168.10.1','+31 6 22 33 44 00','<img>',
    'join my server','f u c k','f*ck','fÜçK','s h i t','SH1T','bullshit','klootzak','k4nk3r','kutzooi',
    'stupid','you are trash','go die','k u t','k3nker','k0tz00i','rot op','💀\u200b','\u202ehello','','     ','a'.repeat(201),'hi'.repeat(12),null,12]){
    assert.ok('error' in moderate(input),'blocked '+input);
  }
});
test('moderation · ordinary conversation in Dutch, English and other languages survives',()=>{
  for(const text of ['Hoe lang duurt dit?', 'Ik was mijn app aan het maken!', 'Push it!', 'I tried to finish it',
    'Same. AI is down','I get HTTP 500','Claude 5.2 is back for me!','Where is everybody from?',
    'I am using Node.js','React.js ligt niet plat','Ik heb wel een punt hoor','Welk punt bedoel je?',
    'I like polka dot dresses','Can we talk about TypeScript?','This hit hard.',
    'Let’s ship it 🚀','I was coding C#','Almost finished!','This is a classic','Hallo België!',
    '❤️','ごきげんよう','Hola desde México','We’re back!']){
    assert.deepEqual(moderate(text),{text});
  }
});

test('each affected service keeps its own clock and appears at the top',()=>{
  const readings=simulated(start,false);
  const items=readings.map(r=>nextObservation(undefined,
    r.id==='claude'||r.id==='codex'?{...r,state:'partial'}:r, r.id==='codex'?start+minute:start));
  const board={checkedAt:start+minute,count:1,services:items,active:null,last:null};
  assert.equal(elapsed(start,start-20),'00s');
  assert.equal(elapsed(start,start+61502),'1m 01s');
  assert.equal(elapsed(start,start+3680000),'1h 01m 20s');
  assert.equal(elapsed(start,start+90900000),'1d 1h 15m');
  assert.match(activity(board),/2 services hit/);
  assert.match(timerList(board),new RegExp('Claude .*data-since="'+start+'".*Codex .*data-since="'+(start+minute)+'"'));
  assert.ok(serviceRows(board).indexOf('id="claude"')<serviceRows(board).indexOf('id="chatgpt"'));
});

test('a missing feed only changes recovery copy for the service that lost confirmation',()=>{
  const outage=nextObservation(undefined,fake('down'),start);
  const unrelated=nextObservation(undefined,{...fake('unknown'),id:'mistral'},start+minute);
  const get=(state:Health)=>headline({
    checkedAt:start+minute,count:1,last:null,
    active:{number:1,opened:start,closed:null,reason:null,services:['codex'],guests:0,countries:0,messages:0,peak:0,online:0},
    services:[nextObservation(outage,fake(state),start+minute),unrelated],
  });
  assert.equal(get('up').title,'Coming back');
  assert.equal(get('up').label,'Codex · Checking recovery');
  assert.equal(get('unknown').title,'Signal lost');
  assert.equal(get('unknown').label,'Codex · Waiting for confirmation');
});
