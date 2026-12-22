import {services, titles, states, isOutage, type Observation, type Service} from '../shared/model';
import {answer, guides, origin, serviceId, serviceUrl} from '../shared/services';
import {json, record, readJson} from './http';

// A stateless HTTP endpoint. The only application capability passed in is the public reading.
type Snapshot = {checkedAt:number|null; services:Observation[]; roomOpen:boolean};
const modern='2026-07-28';
const legacy=['2025-11-25','2025-06-18','2025-03-26'];
const supported=[modern,...legacy];
const serverInfo={name:'vibekilled',title:'VibeKilled AI status',version:'2.1.0',websiteUrl:origin+'/'};
const capabilities={tools:{}};
const instructions='Official provider feeds checked once a minute. Unknown is unconfirmed. Use the service URL for current status and the shared outage room.';
const slugs=services.map(id=>guides[id].slug);
const tools=[
  {name:'get_status',title:'Check AI service status',description:'Read the current outage status, components, source URLs, detection time and chat availability for one monitored AI service or all eight.',
    inputSchema:{type:'object',properties:{service:{type:'string',enum:slugs}},additionalProperties:false}},
  {name:'search',title:'Find an AI status page',description:'Find VibeKilled service pages, for example “Is Claude Code down?” Search supports names of the eight tracked services.',
    inputSchema:{type:'object',properties:{query:{type:'string',minLength:1,maxLength:240}},required:['query'],additionalProperties:false}},
  {name:'fetch',title:'Read an AI status page',description:'Get the current status, official sources and advice for a service ID returned by search.',
    inputSchema:{type:'object',properties:{id:{type:'string',enum:slugs}},required:['id'],additionalProperties:false}},
].map(tool=>({...tool,annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}}));
const iso=(time:number|null)=>time?new Date(time).toISOString():null;
const ref=(id:Service)=>({id:guides[id].slug,title:'Is '+titles[id]+' down? Live status and outage chat',url:serviceUrl(id)});

function search(query:string) {
  const q=query.normalize('NFKC').toLowerCase().replace(/[-_]/g,' ');
  const ids=new Set<Service>();
  if (/\bclaude\s*code\b/.test(q))ids.add('claudeCode');
  if (/\bclaude\b/.test(q.replace(/\bclaude\s*code\b/g,'')) || /\banthropic\b/.test(q))ids.add('claude');
  if (/\bchat\s*gpt\b/.test(q))ids.add('chatgpt');
  if (/\bcodex\b/.test(q))ids.add('codex');
  if (/\bopen\s*ai\s*api\b/.test(q)||!ids.size && /\bopen\s*ai\b/.test(q))ids.add('openai');
  if (/\b(gemini|vertex ai)\b/.test(q))ids.add('gemini');
  if (/\b(co\s*pilot|github)\b/.test(q))ids.add('copilot');
  if (/\bmistral\b/.test(q))ids.add('mistral');
  if (!ids.size && /\b(ai|outages?|all services|storingen)\b/.test(q))return services.map(ref);
  return [...ids].map(ref);
}

function reading(o:Observation) {
  return {...ref(o.id),service:titles[o.id],state:o.state,summary:answer(o),outageConfirmed:isOutage(o.state),
    detectedAt:iso(o.since),lastCompleteCheck:iso(o.lastGood),checkingRecovery:!!o.recoveringAt,
    components:o.signals.map(c=>({name:c.name,state:c.state,source:c.source}))};
}

function complete(value:object) {
  return {structuredContent:value,content:[{type:'text',text:JSON.stringify(value)}]};
}

async function call(name:unknown,args:Record<string,unknown>,snapshot:()=>Promise<Snapshot>) {
  const keys=Object.keys(args);
  if(name==='search'){
    if(keys.length!==1||typeof args.query!=='string'||!args.query.trim()||args.query.length>240)return;
    return complete({results:search(args.query)});
  }
  if(name==='fetch'){
    const id=serviceId(args.id);
    if(!id||keys.length!==1)return;
    const board=await snapshot();
    const item=board.services.find(s=>s.id===id)!;
    const text=[answer(item),'Checked '+(iso(board.checkedAt)??'time unavailable')+'.',
      ...(item.since?['First detected '+iso(item.since)+'.']:[]),
      ...item.signals.map(c=>c.name+' — '+states[c.state]+' ('+c.source+')'),
      guides[id].advice,guides[id].breakTime,
      board.roomOpen?'The shared outage room is open.':'The shared room is closed. Email invitations are optional.'].join('\n');
    return complete({...ref(id),text,metadata:{state:item.state,checkedAt:iso(board.checkedAt),roomOpen:board.roomOpen}});
  }
  if(name==='get_status'){
    const id=serviceId(args.service);
    if(keys.length>1||keys.length===1&&!id)return;
    const board=await snapshot();
    return complete({checkedAt:iso(board.checkedAt),roomOpen:board.roomOpen,
      roomUrl:board.roomOpen?(id?serviceUrl(id):origin+'/'):null,
      services:board.services.filter(s=>!id||id===s.id).map(reading)});
  }
}

export async function mcp(req:Request,snapshot:()=>Promise<Snapshot>) {
  const headers=req.headers;
  const from=headers.get('origin');
  if(from!==null&&from!==new URL(req.url).origin)return json({error:'Origin refused'},403);
  if(req.method!=='POST')return json({guide:origin+'/developers'},405,{Allow:'POST'});
  if(headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'Use application/json'},415);
  if(!/application\/json|\*\/\*/i.test(headers.get('accept')??'*/*'))return json({error:'Accept application/json'},406);
  let id:string|number|null=null;
  const fail=(code:number,message:string,status=400,data?:object)=>json({jsonrpc:'2.0',id,error:{code,message,data}},status);
  let body:unknown;
  try {body=await readJson(req,16_384);} catch {return fail(-32700,'Parse error');}
  if(!record(body)||body.jsonrpc!=='2.0'||typeof body.method!=='string')return fail(-32600,'Invalid Request');
  if(typeof body.id==='string' && body.id.length<=256||typeof body.id==='number' && Number.isSafeInteger(body.id))id=body.id;
  else if(body.id!==undefined || !body.method.startsWith('notifications/'))return fail(-32600,'Invalid Request');
  const method=body.method, params=body.params??{};
  if(!record(params))return fail(-32602,'Invalid params');
  const meta=record(params._meta)?params._meta:{};
  const version=headers.get('mcp-protocol-version');
  const inBody=meta['io.modelcontextprotocol/protocolVersion'];
  const headerMethod=headers.get('mcp-method');
  const headerName=headers.get('mcp-name');
  const current=version===modern||inBody===modern;
  if(version!==null&&!supported.includes(version))
    return fail(-32022,'Unsupported protocol version',400,{supported,requested:version.slice(0,40)});
  if((current && (!version || !inBody || !headerMethod || method==='tools/call' && !headerName)) ||
    (inBody!==undefined && version!==inBody) || (headerMethod!==null && headerMethod!==method) ||
    (headerName!==null && headerName!==params.name))return fail(-32020,'Header mismatch');
  if(id===null)return new Response(null,{status:202,headers:{'cache-control':'no-store','x-robots-tag':'noindex'}});
  const result=(data:object)=>json({jsonrpc:'2.0',id,result:current
    ? {...data,resultType:'complete',_meta:{'io.modelcontextprotocol/serverInfo':serverInfo}}:data});
  if(method==='server/discover')return result({supportedVersions:supported,capabilities,instructions,
    resultType:'complete',_meta:{'io.modelcontextprotocol/serverInfo':serverInfo}});
  if(method==='initialize'&&!current){
    if(typeof params.protocolVersion!=='string')return fail(-32602,'Invalid params');
    const protocolVersion=legacy.includes(params.protocolVersion)?params.protocolVersion:legacy[0];
    return result({protocolVersion,capabilities,serverInfo,instructions});
  }
  if(method==='ping')return result({});
  if(method==='tools/list')return result({tools});
  if(method==='tools/call'){
    const args=params.arguments??{};
    if(!record(args))return fail(-32602,'Invalid tool arguments',200);
    try {
      const out=await call(params.name,args,snapshot);
      return out?result(out):fail(-32602,'Unknown tool or invalid tool arguments',200);
    } catch {return fail(-32603,'Status temporarily unavailable',503);}
  }
  return fail(-32601,'Method not found',current?404:200);
}
