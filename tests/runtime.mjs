import { Miniflare, Response, convertV4MiniflareOptions } from 'miniflare';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

// An ordinary browser name: without one a request is taken for a program.
export const person='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
export async function runtime(browser=false,gifSearch=undefined) {
  const localKey = randomUUID(), wallKey = randomUUID()+randomUUID();
  // What the simulated mail service still turns down: notices to the owner, and per address the error codes to give.
  const refusals={left:0,codes:{}};
  const config = JSON.parse(readFileSync('wrangler.jsonc','utf8'));
  const output = await build({entryPoints:['tests/fixture.ts'],bundle:true,external:['cloudflare:*'],
    format:'esm',write:false,platform:'browser',target:'es2022'});
  const alerts=[],emails=[],notices=[];
  const owner='owner@example.com';
  const mf = new Miniflare(convertV4MiniflareOptions({
    host: '127.0.0.1', port:0, script: output.outputFiles[0].text, modules: true, cf:{country:'NL'},
    compatibilityDate:config.compatibility_date,compatibilityFlags:config.compatibility_flags,
    email:{send_email:config.send_email},
    durableObjects: Object.fromEntries(config.durable_objects.bindings.map(b=>[b.name,{className:b.class_name,useSQLite:true}])),
    ratelimits: Object.fromEntries(config.ratelimits.map(({name,...limit})=>[name,limit])),
    bindings: { ADMIN_TOKEN: localKey, WALL_KEY: wallKey, REHEARSAL_AT:'1', SESSION_KEY: randomUUID(), TELEGRAM_BOT_TOKEN: 'unit-test-only', TELEGRAM_CHAT_ID:'123456789',INDEXNOW_KEY:'a'.repeat(40),OWNER_EMAIL:owner },
    ...(browser ? { assets:{directory:'./dist',binding:'ASSETS',routerConfig:{has_user_worker:true},run_worker_first:[...config.assets.run_worker_first,'/_*'],assetConfig:{html_handling:'none'}} } : {}),
    outboundService: async req => {
      if(gifSearch&&new URL(req.url).origin==='https://gifsnap.com'){
        const result=await gifSearch(new URL(req.url),req.headers);
        return result?Response.json(result):new Response(null,{status:503});
      }
      if(req.url==='https://mail.test/outbox'){
        const mail=await req.json();
        if(mail.to==='fail@example.com')return new Response(null,{status:503});
        if(refusals.codes[mail.to]?.length)return new Response(refusals.codes[mail.to].shift(),{status:503});
        if(mail.to===owner){
          if(refusals.left>0){refusals.left--;return new Response(null,{status:503});}
          notices.push(mail);
          return Response.json({ok:true});
        }
        emails.push(mail);
        return Response.json({ok:true});
      }
      if (new URL(req.url).hostname === 'api.telegram.org') {
        if (new URL(req.url).pathname.endsWith('/getChat'))return Response.json({ok:true,result:{type:'private',id:123456789}});
        alerts.push(await req.json());
        return Response.json({ok:true});
      }
      if (browser && req.url === 'https://webiswild.com/api/station') {
        const response = await fetch(req.url,{signal:AbortSignal.timeout(7000)});
        return new Response(await response.arrayBuffer(),{headers:{'content-type':'application/json'},status:response.status});
      }
      return new Response(null,{status:503});
    },
  }));
  const origin=(await mf.ready).origin;
  const get=(path,init)=>mf.dispatchFetch(origin+path,{...init,headers:{'user-agent':person,...init?.headers}});
  return {mf,origin,get,localKey,wallKey,alerts,emails,notices,refusals};
}
