// Who counts, in a real browser: the page as it is built, the real clock and the local Worker.
import { runtime } from './runtime.mjs';
import { inChrome, asPerson } from './chrome.mjs';
import assert from 'node:assert/strict';

const {mf,get,origin,localKey}=await runtime(true);
const login=await get('/api/admin/login',{method:'POST',headers:{origin,'x-admin-token':localKey}});
const cookie=login.headers.get('set-cookie').split(';')[0];
const counts=async()=>{
  const {traffic}=await (await get('/api/admin/stats',{headers:{cookie}})).json();
  return {visitors:traffic.visitors,unsure:traffic.unsure,programs:traffic.programs};
};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const expect=async(wanted,what)=>{
  await pause(400);
  assert.deepEqual(await counts(),wanted,what);
  console.log(what,JSON.stringify(wanted));
};
try {
  await get('/_sample?at='+Date.now());
  await inChrome(async browser=>{
    const person=()=>asPerson(browser,{viewport:{width:1366,height:900}});
    const leaves=await person();
    await leaves.goto(origin);
    await pause(8000);
    await leaves.close();
    await expect({visitors:0,unsure:1,programs:0},'Gone after eight seconds stays unsure');
    const reads=await person();
    await reads.goto(origin);
    await pause(8000);
    await expect({visitors:0,unsure:2,programs:0},'Not counted yet at eight seconds');
    await pause(3000);
    await expect({visitors:1,unsure:1,programs:0},'A quiet reader counts after ten seconds');
    const touches=await person();
    await touches.goto(origin);
    await touches.mouse.click(5,5);
    await expect({visitors:2,unsure:1,programs:0},'A touch counts at once');
    const sent=await person();
    await sent.goto(origin,{referer:'https://www.reddit.com/'});
    await expect({visitors:3,unsure:1,programs:0},'A visit with a source counts at once');
    // The headless Chrome as it is: steered, and named so.
    const driven=await browser.newPage();
    await driven.goto(origin,{referer:'https://www.reddit.com/'});
    await driven.mouse.click(5,5);
    await expect({visitors:3,unsure:1,programs:1},'A steered browser never counts');
  });
}finally{await mf.dispose();}
