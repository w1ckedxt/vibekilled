import {serviceId} from '../shared/services';
import {brand,escape} from '../shared/view';
import {invitations} from './invitations';
import {validAddress} from './mail';
import {network,session} from './auth';
import {json,readJson,readText,record} from './http';
import {monitor} from './monitor';

const mailPage=(heading:string,explanation:string,button?:string,status=200)=>{
  // No analytics, scripts, or external requests on pages bearing mail credentials.
  const body=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex,nofollow"><meta name="referrer" content="origin">
    <title>${escape(heading)} · VibeKilled.rip</title><link rel="icon" href="/ghost.svg">
    <link rel="stylesheet" href="/app.css"></head><body><header class="wrap">${brand}</header>
    <main class="wrap docs"><h1>${escape(heading)}</h1><p>${escape(explanation)}</p>
    ${button?'<form method="post"><button class="gate-button open" type="submit">'+escape(button)+'</button></form>':''}
    <p><a href="/">Check live status</a></p></main></body></html>`;
  return new Response(body,{status,headers:{
    'content-type':'text/html; charset=utf-8','cache-control':'private, no-store','x-robots-tag':'noindex, nofollow',
  }});
};

export async function signup(req:Request,env:Env) {
  const valid=await session(req,env,'guest');
  if(!valid)return json({error:'Start on the status page'},401);
  if(!(await env.INVITE_LIMIT.limit({key:'signup:'+network(req)})).success)return json({error:'Try later'},429);
  const type=req.headers.get('content-type')?.split(';')[0];
  const native=type==='application/x-www-form-urlencoded';
  if(!native&&type!=='application/json')return json({error:'Unsupported content type'},415);
  const input=native?Object.fromEntries(new URLSearchParams(await readText(req,1100))):await readJson(req,1100);
  const response=(status:number,title:string,msg:string)=>native?
    mailPage(title,msg,undefined,status):json({ok:status===202},status);
  const accepted=()=>response(202,'Check your inbox','Look for a confirmation from Dead@VibeKilled.rip. If you already confirmed this choice, you’re all set.');
  if(!record(input))return json({error:'Invalid form'},400);
  if(input.website)return accepted();
  const email=validAddress(input.email);
  const choice=input.service==='all'?'all':serviceId(input.service);
  if(!email||!choice)return response(400,'Check your details','Enter a valid address and service.');
  if(await monitor(env).gate())return response(409,'The room is open','Join now and come back after the gathering to sign up.');
  const result=await invitations(env).request(email,choice);
  if(result==='limited')return response(429,'Try again later','We’ve reached today’s confirmation limit.');
  if(result==='failed')return response(503,'The pigeon is resting','We couldn’t send the confirmation. Please try again later.');
  return accepted();
}

export async function manage(req:Request,env:Env,url:URL){
  const confirm=url.pathname==='/invites/confirm';
  const token=url.searchParams.get('token')??'';
  const invalid=()=>mailPage('This link has expired','You can request a fresh invitation on the status page.',undefined,400);
  if(!(confirm?/^[a-f0-9]{64}$/:/^[a-f0-9]{72}$/).test(token))return invalid();
  // Link scanners may GET either URL. Only POST consumes a token.
  if(req.method==='GET'||req.method==='HEAD')return confirm?
    mailPage('One last click','Confirm your service choice. You’ll get at most one invitation per gathering. You can unsubscribe from any invitation.','Confirm invitations'):
    mailPage('Leave the guest list?','You’ll still be welcome in every gathering.','Unsubscribe');
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  const origin=req.headers.get('origin');
  if(origin!==url.origin){
    if(confirm||origin!==null)return json({error:'Origin refused'},403);
    const type=req.headers.get('content-type')??'';
    const body=await readText(req,2048);
    const oneClick=type.startsWith('application/x-www-form-urlencoded')?
      new URLSearchParams(body).get('List-Unsubscribe')==='One-Click':
      type.startsWith('multipart/form-data;') && /name="List-Unsubscribe"\r?\n\r?\nOne-Click\r?\n/.test(body);
    if(!oneClick)return json({error:'Invalid request'},403);
  }
  if(confirm){
    if(!await invitations(env).confirm(token))return invalid();
    return mailPage('You’re on the list','We’ll invite you when a matching outage opens the room. Until then, the laundry is still there.');
  }
  if(!await invitations(env).unsubscribe(token))return invalid();
  return mailPage('You’re off the list','We’ve removed this address from outage invitations.');
}
