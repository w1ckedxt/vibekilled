import { monitor, roomName } from './monitor';
import { sample } from './sources';
import { fetchReports } from './reports';
import { cookie, country, network, place, session, sign } from './auth';
import { actions, dateOf, visits } from './visits';
import { json, readJson, record } from './http';
import { admin } from './admin';
import { looksLikeProgram } from './robots';
import { wall } from './wall';
import { minute, type RadioPresence } from '../shared/model';
import { landing } from './page';
import { serviceFromPath, serviceId, servicePath } from '../shared/services';
import { developers, llms, sitemap } from './discovery';
import { mcp } from './mcp';
import { manage, signup } from './subscriptions';
import { searchTerms } from './gifs';
export { Invitations } from './invitations';
export { Monitor } from './monitor';
export { Gathering } from './room';
export { Visits } from './visits';

async function refresh(env: Env, scheduled: number, withReports: boolean) {
  const m = monitor(env);
  const {readings,mistralSummary,pauses}=await sample(await m.feedPauses());
  await Promise.all([
    m.apply(readings, scheduled, pauses),
    withReports ? fetchReports(mistralSummary,pauses).then(rows => m.storeReports(rows)) : undefined,
  ]);
}

const safeOrigin = (req: Request, url: URL) => req.headers.get('origin') === url.origin;
async function handle(req: Request, env: Env, ctx: ExecutionContext) {
  const url = new URL(req.url);
  if (url.hostname === 'www.vibekilled.rip' || url.hostname === 'vibekilled.rip' && url.protocol === 'http:') {
    url.protocol = 'https:';
    url.hostname = 'vibekilled.rip';
    return Response.redirect(url.href, 308);
  }
  const path = url.pathname, post = req.method === 'POST';
  // IndexNow only reads a proof at the exact random root filename. Do not list it in robots or the sitemap.
  if((req.method==='GET'||req.method==='HEAD')&&/^\/[0-9a-f]{40}\.txt$/.test(path)&&path==='/'+env.INDEXNOW_KEY+'.txt'){
    return new Response(req.method==='HEAD'?null:env.INDEXNOW_KEY,{headers:{
      'content-type':'text/plain; charset=utf-8','x-robots-tag':'noindex','cache-control':'public, max-age=300',
    }});
  }
  if(path==='/invites/confirm'||path==='/invites/unsubscribe')return manage(req,env,url);
  if(path==='/mcp'){
    if(post&&!(await env.MCP_LIMIT.limit({key:network(req)})).success)return json({error:'Try later'},429,{'retry-after':'60'});
    return mcp(req,()=>monitor(env).snapshot());
  }
  if ((post || req.headers.has('upgrade')) && !safeOrigin(req,url)) return json({error: 'Origin refused'},403);
  if (!post && req.method !== 'GET' && req.method !== 'HEAD') return json({error:'Invalid method'},405);
  if (path.startsWith('/api/admin/')) return admin(req,env,url);
  if (path === '/api/wall' && req.method === 'GET') return wall(req,env);
  const test = url.searchParams.get('drill') === '1';
  if (test && (!('REHEARSAL_AT' in env) || !await session(req,env,'admin'))) return json({error:'Private rehearsal'},403);
  if(!post && !test){
    if(path==='/sitemap.xml'||path==='/llms.txt'||path==='/developers'){
      const [type,body]=path==='/sitemap.xml'?['application/xml',sitemap()]:
        path==='/llms.txt'?['text/plain',llms()]:['text/html',developers()];
      return new Response(req.method==='HEAD'?null:body,{headers:{
        'content-type':type+'; charset=utf-8','cache-control':'public, max-age=300',
      }});
    }
    const alias=path==='/' ? serviceId(url.searchParams.get('service')) : undefined;
    if(alias || path.endsWith('/') && (serviceFromPath(path.slice(0,-1))||path==='/developers/')){
      url.pathname=alias?servicePath(alias):path.slice(0,-1);
      url.searchParams.delete('service');
      return Response.redirect(url.href,308);
    }
  }
  const m = monitor(env,test);
  if(path==='/api/invites'&&post&&!test)return signup(req,env);
  if(path==='/api/gifs'&&post){
    const user=await session(req,env,'guest');
    if(!user)return json({error:'Session required'},401);
    if(!(await env.GIF_LIMIT.limit({key:network(req)})).success)return json({error:'Slow down'},429);
    const body=await readJson(req,512);
    if(!record(body)||typeof body.page!=='number'||!Number.isInteger(body.page)||body.page<1||body.page>10)
      return json({error:'Invalid search'},400);
    const terms=searchTerms(body.query);
    if(!terms)return json({error:'Use a short, friendly search.'},400);
    const gate=await m.gate();
    if(!gate||gate.number!==body.room)return json({error:'Room closed'},409);
    const name=roomName(gate.number,test);
    const key=await sign(env,name+':'+user);
    try{
      const results=await env.ROOM.getByName(name).gifs(key,terms,body.page);
      return results?json(results):json({error:'Join the room first'},403);
    }catch{return json({error:'Search unavailable'},503);}
  }
  if (path === '/api/visit' && post) {
    if (test) return json({ok:true});
    const user = await session(req,env,'guest');
    if (!user) return json({error:'Session required'},401);
    if (await session(req,env,'own')) return json({ok:true});
    if (!(await env.VISIT_LIMIT.limit({ key: network(req) })).success) return json({error:'Too many visits'},429);
    const body = await readJson(req, 256);
    if (!record(body) || typeof body.action !== 'string' || !actions.has(body.action)) return json({error:'Invalid action'},400);
    const now = Date.now();
    const key = await sign(env, dateOf(now) + ':' + user);
    let radio: RadioPresence|undefined;
    if(body.radio!==undefined){
      const state=body.radio;
      if(body.action!=='heartbeat'||!record(state)||typeof state.tab!=='string'||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(state.tab)||
        typeof state.seq!=='number'||!Number.isSafeInteger(state.seq)||state.seq<=0||
        (state.where!=='home'&&state.where!=='room'&&state.where!==null))return json({error:'Invalid radio status'},400);
      radio={tab:await sign(env,key+':radio:'+state.tab),seq:state.seq,where:state.where};
    }
    const view=body.action==='view', channel=typeof body.channel==='string'?body.channel:'Direct';
    const landing=view?serviceId(body.landing):undefined;
    // A steered browser never counts; a program by name or network only once it is really touched.
    const program=body.steered===true || body.touched!==true && looksLikeProgram(req);
    const counter=visits(env,now);
    if(program || view && body.wait===true){
      if(view)ctx.waitUntil(counter.wait(key,program?'program':'unsure',channel,landing));
      return json({ok:true});
    }
    const waited=typeof body.waited==='number'&&Number.isFinite(body.waited)?body.waited:0;
    const saved=counter.record(key,{country:country(req),place:place(req)},channel,body.action,radio,landing,waited);
    if(radio)await saved;
    else ctx.waitUntil(saved);
    return json({ok:true});
  }
  if (post) return json({error:'Not found'},404);
  if (path === '/api/room') {
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json({error:'WebSocket required'},426);
    if (!(await env.JOIN_LIMIT.limit({key:network(req)})).success) return json({error:'Slow down'},429);
    const user = await session(req,env,'guest');
    if (!user) return json({error:'Open the status page first'},401);
    const gate = await m.gate();
    if (!gate || String(gate.number) !== url.searchParams.get('room')) return json({error:'Room closed'},409);
    const name = roomName(gate.number,test);
    const key = await sign(env,name + ':' + user);
    return env.ROOM.getByName(name).fetch(new Request('https://room.internal/', {
      headers: { upgrade: 'websocket', 'x-guest': key, 'x-country': country(req) },
    }));
  }
  if (path === '/api/history') {
    const before = Number(url.searchParams.get('before') ?? Number.MAX_SAFE_INTEGER);
    if (!Number.isSafeInteger(before) || before < 1) return json({error:'Invalid page'},400);
    return json(await m.history(before));
  }
  if (path === '/api/status') return json(await m.board());
  if (path === '/api/reports') return json(await monitor(env).reports());
  if (path === '/api/station/live') {
    // The station's live line, passed straight on from Leonida. It only ever says that something changed.
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json({error:'WebSocket required'},426);
    const line = await fetch('https://leonidaguesser.com/api/stations/flamingo/live', { headers:{upgrade:'websocket'}, redirect:'manual' }).catch(()=>null);
    return line?.webSocket ? line : json({error:'Station offline'},503);
  }
  if (path === '/api/station/air') {
    // Where the station is this moment. Web Is Wild gives the audio its whole addresses, as it does for the station.
    const upstream = await fetch('https://webiswild.com/api/station/air', {
      headers: {accept:'application/json'}, redirect:'manual', signal: AbortSignal.timeout(7000),
    }).catch(()=>null);
    if (!upstream?.ok) {
      await upstream?.body?.cancel();
      return json({error:'Station offline'},503);
    }
    return new Response(upstream.body, { headers: {'content-type':'application/json', 'cache-control':'no-store', 'x-robots-tag':'noindex'} });
  }
  if (path === '/api/station') {
    // A page that heard of another playlist names its number, so the answer kept here is never the one before it.
    const list = /^\d{1,9}$/.exec(url.searchParams.get('list') ?? '')?.[0];
    const upstream = await fetch('https://webiswild.com/api/station' + (list ? '?list=' + list : ''), {
      headers: {accept:'application/json'}, redirect:'manual', signal: AbortSignal.timeout(7000),
      cf: { cacheEverything: true, cacheTtl: 120 },
    });
    if (!upstream.ok || !upstream.headers.get('content-type')?.includes('application/json')) {
      await upstream.body?.cancel();
      return json({error:'Station offline'},503);
    }
    return new Response(upstream.body, { headers: {
      'content-type':'application/json', 'cache-control':'public, max-age=120',
      'x-content-type-options':'nosniff', 'x-robots-tag':'noindex',
    }});
  }
  if (path === '/admin' || path === '/admin/') {
    const res = await env.ASSETS.fetch(new URL('/admin.html',url));
    return new Response(res.body, {status:res.status, headers:res.headers});
  }
  const focus=serviceFromPath(path);
  if (path === '/' || path === '/gatherings' || path === '/gatherings/' || focus) {
    const board = await m.board();
    const headers = new Headers({'Content-Type': 'text/html; charset=utf-8', 'Cache-Control':'private, no-store'});
    if (test) headers.set('x-robots-tag','noindex');
    if (req.method === 'GET' && !await session(req,env,'guest')) headers.set('set-cookie', await cookie(req,env,'guest', 86400));
    return new Response(req.method === 'HEAD' ? null : landing(board,test,focus), {headers});
  }
  return new Response('Not found', { status: 404 });
}

export default {
  async fetch(req,env,ctx) {
    try {
      const res = await handle(req,env,ctx);
      if (res.status === 101 || res.status === 308) return res;
      const headers = new Headers(res.headers);
      headers.set('X-Content-Type-Options','nosniff');
      headers.set('X-Frame-Options','DENY');
      headers.set('Referrer-Policy', new URL(req.url).pathname.startsWith('/invites/')?'origin':'strict-origin-when-cross-origin');
      headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
      headers.set('Content-Security-Policy', "default-src 'self'; connect-src 'self' " + new URL(req.url).origin.replace(/^http/,'ws') +
        "; media-src 'self' data: https://leonidaguesser.com; img-src 'self' data: https://media.gifsnap.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; object-src 'none'; base-uri 'none'");
      return new Response(res.body, { status:res.status, headers });
    } catch (e) {
      if (e instanceof SyntaxError || (e instanceof Error && e.message.startsWith('Body '))) return json({error:'Invalid input'},400);
      console.warn(JSON.stringify({event:'request_failed',kind:e instanceof Error ? e.name : 'unknown'}));
      return json({error:'Temporarily unavailable'},503);
    }
  },
  async scheduled(controller, env) {
    const time = controller.scheduledTime;
    await refresh(env, time, Math.floor(time / minute) % 5 === 0);
  },
} satisfies ExportedHandler<Env>;
