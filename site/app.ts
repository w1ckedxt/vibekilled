import './app.css';
import './discovery.css';
import './radio/player.css';
import './tickets.css';
import { type Board, type Entry, type Archive, type Report, type RadioPresence, maxAge, services, roomTimeout } from '../shared/model';
import { activity, ago, clockTag, duration, elapsed, escape, icon, logo, plural, serviceList, serviceRows } from '../shared/view';
import { origin, serviceId, serviceUrl } from '../shared/services';
import { all, api, byId, dayTime, endpoint, rehearsal, toast } from './dom';
import { chat } from './chat';

let data: Board = JSON.parse(byId('initial').textContent!);
const focus=serviceId(document.body.dataset.service);
const invite=document.getElementById('invite');
const form=document.querySelector<HTMLFormElement>('#invite-form');
const guideAction=document.getElementById('guide-action');
if(form)form.onsubmit=async e=>{
  e.preventDefault();
  const submit=form.querySelector('button')!;
  const message=byId('invite-message');
  if(submit.disabled)return;
  submit.disabled=true;
  message.textContent='Sending a confirmation…';
  try{
    await api('invites',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
    form.hidden=true;
    byId<HTMLInputElement>('email').value='';
    message.textContent='Check your inbox for a confirmation from Dead@VibeKilled.rip. Already signed up? You’re all set.';
  }catch(error){
    const code=error instanceof Error?error.message:'';
    message.textContent=code==='429'?'Too many requests. Try again later.':code==='400'?'Check the email address and try again.':'Couldn’t send the confirmation. Please try again later.';
  }finally{submit.disabled=false;}
};
if(guideAction)guideAction.onclick=()=>{
  if(data.active)byId('join').click();
  else if(invite){
    invite.scrollIntoView({block:'center'});
    if(!form?.hidden)byId('email').focus({preventScroll:true});
  }
};
let busy = false, failed = false, timer=0, nextPage: number|null=null;
const audio:RadioPresence={tab:crypto.randomUUID(),seq:0,where:null};
const room = chat(refresh,where=>{
  audio.where=where;
  heartbeat(true);
});
const help=byId<HTMLDialogElement>('help');
const archive=byId<HTMLDialogElement>('archive');
const scene=byId<HTMLImageElement>('scene');
const check=byId<HTMLButtonElement>('check');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const channels = new Map([
  ['reddit.com','Reddit'],['redd.it','Reddit'],['x.com','X'],['t.co','X'],['twitter.com','X'],
  ['google.com','Google'],['lifthill.studio','Lifthill'],['webiswild.com','Web Is Wild'],
  ['bing.com','Bing'],['duckduckgo.com','DuckDuckGo'],['chatgpt.com','ChatGPT'],['chat.openai.com','ChatGPT'],
  ['claude.ai','Claude'],['gemini.google.com','Gemini'],['perplexity.ai','Perplexity'],['copilot.microsoft.com','Copilot'],
]);
function referrer() {
  const source=new URLSearchParams(location.search).get('utm_source')?.toLowerCase();
  if(source==='reddit')return 'Reddit';
  if(source==='x'||source==='twitter')return 'X';
  if(source==='chatgpt'||source==='chatgpt.com')return 'ChatGPT';
  if(source==='invitation')return 'Invitation';
  if(!document.referrer)return 'Direct';
  const host=new URL(document.referrer).hostname;
  if(host===location.hostname)return 'Direct';
  if(channels.has(host))return channels.get(host)!;
  for(const [domain,channel] of channels) if(host.endsWith('.'+domain)) return channel;
  if(/^google\.(?:[a-z]{2,3}|co\.[a-z]{2})$/.test(host.replace(/^www\./,'')))return 'Google';
  return 'Other';
}
const channel=referrer();
function track(action: string, radio?: RadioPresence) {
  if(rehearsal)return;
  void fetch(endpoint('visit'),{method:'POST',keepalive:true,body:JSON.stringify({action,channel,radio,landing:action==='view'?focus:undefined})}).catch(()=>undefined);
}
function heartbeat(changed=false){
  if(audio.where||changed){
    audio.seq++;
    track('heartbeat',audio);
  }else if(!document.hidden)track('heartbeat');
}
function row(entry:Entry) {
  const name=serviceList(entry);
  const end=entry.closed && (new Date(entry.closed).toDateString()===new Date(entry.opened).toDateString()?
    new Date(entry.closed).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):dayTime(entry.closed));
  return `<article class="entry">
    <div class="summary">${logo(entry.services[0])}<strong>${name}</strong><span>#${entry.number}</span></div>
    <p>${dayTime(entry.opened)}${entry.closed ? ' – '+end+' · '+duration(entry) : ' · '+clockTag(entry.opened)+' · '+('online' in entry ? entry.online : 0) + ' here now'}</p>
    <div class="counts"><span><b>${entry.guests}</b>Guests</span><span><b>${entry.countries}</b>Countries</span><span><b>${entry.messages}</b>Messages</span></div>
    ${entry.reason==='unconfirmed' ? '<small>Closed when the status feed went quiet.</small>' : ''}
  </article>`;
}
const empty = '<div class="empty"><img src="/art/logbook.svg" width="120" height="65" alt=""><h3>No gatherings yet</h3><p>The first outage gets page one.</p></div>';
function latest() {
  const entry=data.active ?? data.last;
  byId('latest').innerHTML='<div class="total"><span>'+(data.active?'Gathering now':data.last?'Last gathering':'Total gatherings')+'</span><strong>'
    +(entry?data.count.toLocaleString('en')+' total':data.count)+'</strong></div>'+(entry ? row(entry) : empty);
}
async function loadArchive(before?:number) {
  const older=byId<HTMLButtonElement>('older');
  older.hidden=true;
  const list=byId('entries');
  if(!before) {
    list.textContent='Opening the log…';
    byId('archive-count').textContent=plural(data.count,'gathering')+' since launch. Times are local to you.';
  }
  try {
    const {entries,next}=await api<Archive>('history'+(before?'?before='+before:''));
    if(!before)list.innerHTML=data.active ? row(data.active):'';
    for(const entry of entries)list.insertAdjacentHTML('beforeend',row(entry));
    if(!list.childElementCount)list.innerHTML=empty;
    nextPage=next;
    older.hidden=!next;
    older.textContent='Load older gatherings';
  }catch{
    if(!before)list.textContent='Couldn’t open the log.';
    nextPage=before??null;
    older.hidden=false;older.textContent='Try again';
  }
}
function showArchive() {
  track('history');
  archive.showModal();
  void loadArchive();
}
function showHelp(){track('help');help.showModal();}
function hookGate(){
  byId('join').onclick=()=>data.active ? room.join(data) : showHelp();
}
async function news() {
  try {
    const reports=await api<Report[]>('reports');
    if(!reports.length)return;
    byId('news').innerHTML=reports.slice(0,3).map(r=>
      `<a href="${escape(r.source)}" target="_blank" rel="noopener noreferrer">
        <div><small>${escape(r.provider)}<span>${r.resolved?'Resolved':r.monitoring?'Monitoring':'Reported'} · <time title="${dayTime(r.at)}" data-at="${r.at}">${ago(r.at)}</time></span></small>
        <span>${escape(r.title)}</span></div>${icon('out',16)}</a>`).join('');
    byId('reports').hidden=false;
  }catch{/* Historical context is optional. */}
}
function updateTime() {
  byId('last-check').textContent=busy?'Refreshing…':failed?'Retry':data.checkedAt?'Checked '+ago(data.checkedAt):'Checking…';
  all('time[data-at]').forEach(n=>n.textContent=ago(Number(n.dataset.at)));
  all('time[data-since]').forEach(n=>n.textContent=elapsed(Number(n.dataset.since)));
  if(data.active && data.services.every(s=>!s.since || Date.now()-(s.confirmedAt??0)>=roomTimeout)){
    render({...data, active:null, services:data.services.map(s=>({...s, state:'unknown',since:null,signals:s.signals.map(c=>({...c,state:'unknown'}))}))});
  }
  if(data.checkedAt && Date.now()-data.checkedAt>maxAge && data.services.some(s=>s.state!=='unknown')) {
    render({...data, services:data.services.map(s=>({...s, state:'unknown',signals:s.signals.map(c=>({...c,state:'unknown'}))}))});
  }
}
function render(next:Board) {
  const change=activity(data,focus)!==activity(next,focus)||!!data.active!==!!next.active;
  const old=data;
  data=next;
  if(change) {
    scene.src=data.active?'/art/open.webp':'/art/closed.webp';
    byId('hero-text').innerHTML=activity(data,focus);
    hookGate();
    if(invite)invite.hidden=!!data.active;
    if(guideAction)guideAction.textContent=data.active?'Join the chat room.':'Get an email when the room opens.';
    void news();
  }
  if(data.checkedAt!==old.checkedAt && data.checkedAt)byId('last-measurement').textContent='Latest check '+new Date(data.checkedAt).toUTCString();
  if(serviceRows(old,focus)!==serviceRows(data,focus)){
    const opened=all<HTMLDetailsElement>('details[open]').map(d=>d.id);
    const focused=document.activeElement?.closest('details')?.id;
    byId('list').innerHTML=serviceRows(data,focus);
    for(const id of opened)byId<HTMLDetailsElement>(id).open=true;
    if(focused)byId(focused).querySelector('summary')?.focus({preventScroll:true});
  }
  latest();
  room.update(data);
  if(archive.open && old.active?.number!==data.active?.number)void loadArchive();
}
async function refresh(manual=false) {
  if(busy)return;
  busy=check.disabled=true;
  updateTime();
  try{
    const next=await api<Board>('status');
    failed=false;
    render(next);
    if(manual)void news();
  } catch {
    failed=true;
    if(manual)toast('Can’t reach the status service. Trying again shortly.');
  } finally {
    busy=check.disabled=false;
    updateTime();
    schedule();
  }
}
function schedule(){
  clearTimeout(timer);
  // Follow the Worker’s actual minute boundary. Stagger active foreground tabs
  // slightly. If a scheduled update lags, check again without hammering the edge.
  const expected=(data.checkedAt??0)+62000-Date.now()+Math.random()*1800;
  const interval=data.active||rehearsal?10000:25000;
  const delay=!data.checkedAt?3000:document.hidden&&!data.active?60000:
    failed?15000:expected>0?Math.min(interval,Math.max(1500,expected)):Math.min(interval,8500);
  timer=window.setTimeout(()=>void refresh(),delay);
}

for(const dialog of all<HTMLDialogElement>('dialog')){
  dialog.querySelector<HTMLButtonElement>('.close')!.onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const rect=dialog.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dialog.close();
  });
  dialog.addEventListener('close',()=>{
    if(dialog===archive && location.pathname.startsWith('/gatherings'))history.replaceState(null,'','/'+location.search);
  });
}
all('[data-history]').forEach(button=>button.onclick=showArchive);
all('[data-help]').forEach(button=>button.onclick=showHelp);
byId('older').onclick=()=>void loadArchive(nextPage??undefined);
check.onclick=()=>void refresh(true);
byId('list').addEventListener('click',e=>{
  if(e.target instanceof Element && e.target.closest('summary') && !e.target.closest('details')?.open)track('inspect');
});
byId('share').onclick=async()=>{
  if(rehearsal)return toast('Private rehearsals can’t be shared.');
  const url=focus?serviceUrl(focus):origin+'/';
  try {
    if(navigator.share)await navigator.share({title:'VibeKilled.rip',url});
    else{await navigator.clipboard.writeText(url);toast('Link copied.');}
    track('share');
  }catch(e){if(!(e instanceof DOMException && e.name==='AbortError'))toast('Share '+url);}
};
const seen=new IntersectionObserver(items=>{
  for(const item of items)if(item.intersectionRatio>=0.5){
    track('seen/'+(item.target as HTMLElement).dataset.ticket);
    seen.unobserve(item.target);
  }
},{threshold:0.5});
all<HTMLAnchorElement>('[data-ticket]').forEach(ticket=>{
  seen.observe(ticket);
  ticket.onclick=()=>track('click/'+ticket.dataset.ticket);
  ticket.onpointermove=e=>{
    if(e.pointerType!=='mouse'||reduced.matches)return;
    const b=ticket.getBoundingClientRect();
    ticket.style.setProperty('--x',((e.clientX-b.left)/b.width).toFixed(3));
    ticket.style.setProperty('--y',((e.clientY-b.top)/b.height).toFixed(3));
  };
  ticket.onpointerleave=()=>{ticket.style.removeProperty('--x');ticket.style.removeProperty('--y');};
});
track('view');
window.setInterval(()=>heartbeat(),45000);
window.setInterval(()=>{if(!document.hidden)void news();},300000);
window.setInterval(updateTime,1000);
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden){heartbeat();void refresh();}
  else if(!audio.where)track('leave');
});
window.addEventListener('pageshow',e=>{if(e.persisted)void refresh();});
window.addEventListener('online',()=>void refresh());
hookGate();
latest();
updateTime();
void news();
schedule();
if(location.pathname.startsWith('/gatherings'))showArchive();
const selected=new URLSearchParams(location.search).get('service');
for(const id of services)if(location.hash==='#'+id||selected===id)byId<HTMLDetailsElement>(id).open=true;
