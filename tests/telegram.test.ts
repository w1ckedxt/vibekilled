import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkChannel, configured, notify } from '../worker/telegram';
const privateConfig={TELEGRAM_CHAT_ID:'123456789',TELEGRAM_BOT_TOKEN:'test-only'};
test('Telegram · only a private target is valid, including in connectivity checks',async t=>{
  let count=0;
  t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
    count++;
    assert.ok(url.endsWith('/getChat'));
    assert.equal(init.redirect,'manual');
    return Response.json({ok:true,result:{id:123456789,type:count===1?'private':'group'}});
  });
  for (const id of ['-1234567','0','','@example']) {
    const config={...privateConfig,TELEGRAM_CHAT_ID:id};
    assert.equal(configured(config),false);
    assert.equal(await checkChannel(config),false);
    assert.equal((await notify(config,'never')).status,'unconfigured');
  }
  assert.equal(count,0);
  assert.ok(await checkChannel(privateConfig));
  assert.equal(await checkChannel(privateConfig),false);
  assert.equal(count,2);
});
test('Telegram · private payload, rate limits, rejected request, server failure and lost acknowledgement', async t=>{
  const deliveries=[
    Response.json({ok:true}),
    Response.json({ok:false,parameters:{retry_after:84}},{status:429}),
    Response.json({ok:false},{status:403}),
    new Response(null,{status:503}),
  ];
  const payloads:unknown[]=[];
  t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
    assert.ok(url.endsWith('/sendMessage'));
    payloads.push(JSON.parse(String(init.body)));
    const next=deliveries.shift();
    if(!next)throw Error('Timeout');
    return next;
  });
  const send=()=>notify(privateConfig,'Example is down, post!');
  assert.equal((await send()).status,'sent');
  assert.deepEqual(payloads[0],{chat_id:privateConfig.TELEGRAM_CHAT_ID,text:'Example is down, post!',link_preview_options:{is_disabled:true}});
  assert.deepEqual(await send(),{status:'retry',after:84_000});
  assert.equal((await send()).status,'rejected');
  assert.deepEqual(await send(),{status:'retry',after:60_000});
  assert.equal((await send()).status,'uncertain');
  assert.equal(payloads.length,5);
});
