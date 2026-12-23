import {titles, type Choice, type Observation} from '../shared/model';
import {origin, serviceUrl, answer} from '../shared/services';
import {escape} from '../shared/view';

export const sender = {email:'Dead@VibeKilled.rip', name:'VibeKilled'};
export const choiceLabel = (choice:Choice)=>choice==='all'?'any of the eight AI services':titles[choice];
export const validAddress=(value:unknown):string|null=>{
  if(typeof value!=='string')return null;
  const text=value.trim().toLowerCase();
  if(text.length>254||text.includes('..')||/[\r\n]/.test(value))return null;
  const [user,host,...extra]=text.split('@');
  if(extra.length||!user||user.length>64||user.startsWith('.')||user.endsWith('.')||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(user)||!host||!/\.[a-z]{2,63}$/.test(host))return null;
  return host.split('.').every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))?text:null;
};
const encoder = new TextEncoder();
const mailKey = async (env:Env) => {
  if(!env.SESSION_KEY)throw Error('Missing encryption key');
  const bytes=await crypto.subtle.digest('SHA-256',encoder.encode('vk/invitations/1\0'+env.SESSION_KEY));
  return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
};
// Email addresses are kept apart from the guest cookie and chat history.
export async function sealAddress(env:Env,email:string,key:string) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(key)},await mailKey(env),encoder.encode(email));
  const output=new Uint8Array(12+body.byteLength);
  output.set(iv);output.set(new Uint8Array(body),12);
  return output.buffer;
}
export async function readAddress(env:Env,sealed:ArrayBuffer,key:string) {
  const body=await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.slice(0,12),additionalData:encoder.encode(key)},
    await mailKey(env),sealed.slice(12));
  return new TextDecoder().decode(body);
}

function compose(to:string,subject:string,lines:string[],cta:string,url:string,footer:string,unsubscribe?:string,lang='en'):EmailMessageBuilder {
  const text=[...lines,cta+' — '+url,footer,...(unsubscribe?['Unsubscribe — '+unsubscribe]:[])].join('\n\n');
  const html=`<!doctype html><html lang="${lang}"><body style="background:#100f20;color:#f7f5ff;padding:24px;font:16px/1.6 Arial,sans-serif">
    <div style="max-width:500px;margin:auto;padding:28px;background:#19182d;border-radius:16px">
    <strong style="color:#bea6ff;font-size:21px">VibeKilled.rip</strong>
    <h1 style="font-size:26px;line-height:1.15">${escape(subject)}</h1>
    ${lines.map(line=>'<p>'+escape(line)+'</p>').join('')}
    <a style="display:inline-block;background:#ffd287;color:#20102c;font-weight:bold;padding:10px 18px;border-radius:8px" href="${escape(url)}">${escape(cta)}</a>
    <p style="color:#cdc6de;font-size:13px;margin-top:24px">${escape(footer)}
    ${unsubscribe?'<a style="color:#dbcbff" href="'+escape(unsubscribe)+'">Unsubscribe</a>':''}</p>
    </div></body></html>`;
  return {to,from:sender,subject,text,html,...(unsubscribe?{headers:{
    'List-Unsubscribe':'<'+unsubscribe+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click',
  }}:{})};
}

export function verification(email:string,choice:Choice,token:string,unsubscribe:string) {
  return compose(email,'Confirm your VibeKilled invitations',[
    'Someone asked us to send this address an invitation when '+choiceLabel(choice)+' goes down.',
    'Confirm to get at most one email per gathering. This replaces any previous service choice. Your chat name stays separate.',
  ],'Review and confirm',origin+'/invites/confirm?token='+token,
  'This link expires in 24 hours. If you didn’t ask for it, ignore this email and nothing will change. To cancel this request and stop any current invitations, use the link below.',
  origin+'/invites/unsubscribe?token='+unsubscribe);
}

export function invitation(email:string,service:Observation,token:string) {
  const subject=titles[service.id]+(service.state==='partial'?' has a partial outage':' has a major outage')+'. The room is open.';
  return compose(email,subject,[
    answer(service)+' First detected '+new Date(service.since!).toUTCString()+'.',
    'You could go outside. Or come in and tell us what you were building. Radio Flamingo is on.',
  ],'Check status and join',serviceUrl(service.id)+'?utm_source=invitation',
  'You signed up for outage invitations from VibeKilled.rip. The room closes automatically when the outage ends.',
  origin+'/invites/unsubscribe?token='+token);
}

// Thomas reads this one. The address of the subscriber stays sealed, here too.
const moment=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
export function ownerNotice(to:string,signups:{time:number;choice:Choice}[],active:number) {
  const name=(choice:Choice)=>choice==='all'?'alle diensten':titles[choice];
  const one=signups.length===1;
  return compose(to,one?'Nieuwe aanmelding voor '+name(signups[0].choice):signups.length+' nieuwe aanmeldingen',[
    ...signups.map(s=>'Uitnodiging bij uitval van '+name(s.choice)+'. Bevestigd op '+moment.format(s.time)+'.'),
    active===1?'Er staat nu 1 adres op de lijst.':'Er staan nu '+active+' adressen op de lijst.',
  ],'Open het dashboard',origin+'/admin',
  'Je krijgt deze mail bij elke nieuwe bevestigde aanmelding. Het adres zelf blijft versleuteld bewaard en staat hier daarom niet bij.',undefined,'nl');
}
