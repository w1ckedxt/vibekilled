import './app.css';
import './admin.css';
import { type AdminData, type Health, titles, isOutage } from '../shared/model';
import { projects } from '../shared/projects';
import { serviceUrl } from '../shared/services';
import { activeNames, elapsed, serviceList, escape } from '../shared/view';
import { api, byId, flag, post, toast } from './dom';
import { gifView } from './gif-view';

let visibleLines='';
function clearLines(){
  visibleLines='';
  byId('moderation').replaceChildren();
}

const login = byId<HTMLFormElement>('login');
const password = byId<HTMLInputElement>('key');
const dashboard = byId('dashboard');
const logout = byId('logout');
const keyError = byId('login-error');
const refresh = byId<HTMLButtonElement>('refresh');
const format = (n: number) => n.toLocaleString('nl-NL');
const label = (code: string) => code ? flag(code)+' '+escape(code) : 'Onbekend';
const clock = (at: number) => new Date(at).toLocaleTimeString('nl-NL', {timeZone:'UTC'});
const spent = (seconds: number) => seconds<60?seconds+' s':seconds<3600?Math.floor(seconds/60)+' min '+seconds%60+' s':
  Math.floor(seconds/3600)+' u '+Math.floor(seconds/60)%60+' min';
const stamp = (at: number) => new Date(at).toLocaleString('nl-NL', {
  timeZone:'UTC',day:'numeric', month:'short',hour:'2-digit', minute:'2-digit',
});
const empty = (s: string) => '<p class="empty-note">'+s+'</p>';
function fill(id:string, content:string) {
  const box=byId(id);
  if(box.innerHTML!==content)box.innerHTML=content;
}
function rows(items:[string, number|string][]) {
  return items.map(([name,value])=>'<div class="pair"><span>'+name+'</span><b>'+
    (typeof value==='number'?format(value):value)+'</b></div>').join('') || empty('Nog geen bezoeken.');
}
function table(headers:string[], data:(string|number)[][]) {
  const head=headers.map(h=>'<th scope="col">'+h+'</th>').join('');
  return '<table><thead><tr>'+head+'</tr></thead><tbody>'+data.map(row=>'<tr>'+row.map(value=>
    '<td>'+(typeof value==='number'?format(value):value)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
const verbs: Record<string,string> = {
  inspect:'Dienst bekeken', history:'Logboek geopend', help:'Uitleg gelezen', share:'Gedeeld', view:'Pagina bekeken',
  'radio/home':'Radio op de homepage', 'radio/room':'Radio in de chat',
};
function actionName(action:string) {
  const project=projects.find(p=>'click/'+p.id===action);
  return project?'Klik op '+project.name:verbs[action] ?? escape(action);
}
const delivery: Record<string,string>={
  sent:'Verstuurd',rejected:'Geweigerd',uncertain:'Onbevestigd',pending:'In wachtrij',
  sending:'Bezig',unconfigured:'Niet ingesteld',expired:'Verlopen',failed:'Mislukt',
};
const health: Record<Health,string> = {
  up:'Operationeel', maintenance:'Onderhoud', unknown:'Onbevestigd',
  degraded:'Verminderde prestaties', partial:'Gedeeltelijke uitval', down:'Grote storing',
};
function render({board,traffic,week,totals,current,telegram,mail}:AdminData) {
  const action = (name:string)=>traffic.actions.find(a=>a.action===name)?.count ?? 0;
  const cards: [string,number][] = [
    ['Nu online',traffic.online],['Bezoekers vandaag',traffic.visitors],['Weergaven vandaag',traffic.views],
    ['Nu in de kamer',board.active?.online??0],['Radio aan',traffic.radio.now],['Gatherings',board.count],
    ['Nog onzeker',traffic.unsure],['Programma’s',traffic.programs],
  ];
  fill('kpis',cards.map(([name,n])=>'<div class="panel"><span>'+name+'</span><b>'+format(n)+'</b></div>').join(''));
  const weeklyMax=Math.max(1,...week.map(d=>d.visitors));
  fill('week',week.map(d=>{
    const day = new Date(d.date+'T00:00:00Z').toLocaleDateString('nl-NL',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'});
    return '<div class="bar" title="'+format(d.views)+' weergaven"><span>'+day+'</span><meter min="0" max="'+weeklyMax+'" value="'+d.visitors+'"></meter><b>'+format(d.visitors)+'</b></div>';
  }).join(''));
  const hourlyMax=Math.max(1,...traffic.hours.map(d=>d.visitors));
  fill('hours',Array.from({length:24},(_,i)=>{
    const count=traffic.hours.find(h=>h.hour===i)?.visitors??0;
    const hint=i+' uur · '+count+' bezoekers';
    return '<div title="'+hint+'" aria-label="'+hint+'"><i style="height:'+count*100/hourlyMax+'%"></i><span>'+(i%4?'':i)+'</span></div>';
  }).join(''));
  fill('events',traffic.recent.length ? traffic.recent.map(event=>
    '<div class="event"><time>'+clock(event.time)+'</time><span>'+flag(event.country)+'</span><span>'+actionName(event.action)+'</span><small>'+[event.place,event.channel].filter(Boolean).map(escape).join(' · ')+'</small></div>'+
    (event.stay?'<p class="stay">Weer weg om '+clock(event.stay.end)+' · '+(event.stay.seconds?spent(event.stay.seconds):'kort')+' gebleven</p>':'')
  ).join('') : empty('Hier verschijnen de laatste 25 acties zodra iemand de site bezoekt.'));
  fill('countries',traffic.countries.length?table(['Land','Nu','Dag'],traffic.countries.map(row=>
    [label(row.country),row.online,row.visitors])):empty('Nog geen bezoeken.'));
  fill('referrals',rows(traffic.referrals.map(row=>[escape(row.channel),row.visitors])));
  fill('pages',rows(board.services.map(s=>[titles[s.id],action('page/'+s.id)])));
  const newest=mail?.latest?.[0];
  if(mail)fill('invitations',rows([
    ['Ingeschreven',mail.active],['Wacht op bevestiging',mail.pending],
    ['Laatste aanmelding',newest?(newest.choice==='all'?'Alle diensten':titles[newest.choice])+' · '+stamp(newest.time)+' UTC':'–'],
    ['Uitnodigingen vandaag',mail.invited],['Verzendfouten vandaag',mail.failed],
  ]));
  if(mail?.groups)fill('invitation-groups',table(['Dienst','Op de lijst','Verstuurd','Afgemeld'],mail.groups.map(g=>
    [g.choice==='all'?'Alle diensten':titles[g.choice],g.active,g.invited,g.gone])));
  fill('projects',table(['Project','Gezien','Kliks','%'], projects.map(p=>{
    const seen=action('seen/'+p.id), clicks=action('click/'+p.id);
    return [p.name,seen,clicks,seen?(clicks*100/seen).toLocaleString('nl-NL',{maximumFractionDigits:1}):'–'];
  })));
  fill('actions', rows(['inspect','history','help','share'].map(k=>[verbs[k],action(k)])));
  const audience=traffic.radio;
  fill('radio-stats',table(['Luisteraars','Nu','Vandaag'],[
    ['Homepage',audience.home,audience.homeToday],
    ['Chatkamer',audience.room,audience.roomToday],
    ['Totaal uniek',audience.now,audience.today],
  ]));
  fill('totals',rows([
    ['Gasten',totals.guests],['Hoogste aantal tegelijk',totals.peak],['Meeste landen in één kamer',totals.countries],
    ['Radioluisteraars',totals.listeners],['Berichten',totals.messages],['Geblokkeerd',totals.blocked],['Verwijderd',totals.removed],
  ]));
  byId('last-check').textContent=board.checkedAt?'Laatste controle '+stamp(board.checkedAt)+' UTC':'Eerste controle loopt…';
  fill('sensors',rows(board.services.map(s=>{
    const last = s.lastGood && s.signals.some(c=>c.state==='unknown')
      ? '<small>Laatste volledige meting '+stamp(s.lastGood)+' UTC'+(s.lastCompleteState?' · '+health[s.lastCompleteState]:'')+'</small>'
      : '';
    return [titles[s.id],'<span class="'+s.state+'">'+health[s.state]+'</span>'+last];
  })));
  fill('telegram',!telegram.configured?empty('Telegram is niet ingesteld.'):telegram.events.length?
    rows(telegram.events.map(e=>[stamp(e.time)+' · '+titles[e.service],delivery[e.status]??escape(e.status)])):
    '<p class="up">Ingesteld. Nog geen uitval gemeld.</p>');
  const active=board.active;
  byId('live').hidden=!active||!current;
  if(active && current) {
    const timings=activeNames(board).map(s=>{
      const parts=s.signals.filter(part=>isOutage(part.state)).map(part=>escape(part.name)).join(', ');
      const detail=parts || (s.state==='unknown'?'Onbevestigd':'Herstel controleren');
      return '<div class="outage"><b>'+titles[s.id]+'</b> <time data-since="'+s.since+'" datetime="'+new Date(s.since!).toISOString()+'">'+
        elapsed(s.since!)+'</time><span>'+detail+'</span></div>';
    }).join('');
    fill('post-links',board.services.filter(s=>isOutage(s.state)).map(s=>
      '<button class="more" data-url="'+serviceUrl(s.id)+'?utm_source=reddit">Kopieer Reddit-link voor '+titles[s.id]+'</button>'
    ).join(''));
    fill('live-info','<p>#'+active.number+' · '+serviceList(active)+' · sinds '+stamp(active.opened)+' UTC</p>'+timings+
      '<p>'+current.guests+(current.guests===1?' gast':' gasten')+' · '+current.listening+(current.listening===1?' luisteraar':' luisteraars')+
      ' · '+current.messages+(current.messages===1?' bericht':' berichten')+' · '+current.blocked+' geblokkeerd · '+current.removed+' verwijderd</p>'+
      '<p>'+current.locations.map(l=>label(l.country)+' '+format(l.guests)).join(' · ')+'</p>');
    const key=active.number+'|'+current.lines.map(l=>l.id).join(',');
    if(key!==visibleLines){
      visibleLines=key;
      fill('moderation', current.lines.slice().reverse().map(l=>'<div class="review">'+
        '<div><strong>'+flag(l.country)+' '+escape(l.name)+'</strong> <time>'+clock(l.time)+'</time>'+
        (l.gif?'<span id="gif-'+l.id+'"></span>':'<p>'+escape(l.text)+'</p>')+'</div>'+
        '<button data-id="'+l.id+'" data-room="'+active.number+'">Verwijder</button>'+
        '<button class="mute" data-id="'+l.id+'" data-room="'+active.number+'">Demp gast</button></div>').join('') || empty('Nog geen berichten.'));
      for(const line of current.lines)if(line.gif)byId('gif-'+line.id).append(gifView(line.gif,true));
    }
  } else {
    clearLines();fill('live-info','');fill('post-links','');
  }
  byId('sync').textContent='Bijgewerkt om '+clock(Date.now())+' UTC';
}
let epoch=0, timer=0, fast=false;
window.setInterval(()=>{
  if(document.hidden||dashboard.hidden||!fast)return;
  for(const time of document.querySelectorAll<HTMLTimeElement>('#live-info time[data-since]')){
    time.textContent=elapsed(Number(time.dataset.since));
  }
},1000);
function signIn() {
  epoch++;
  clearTimeout(timer);
  login.hidden=false;
  dashboard.hidden=logout.hidden=byId('loading').hidden=true;
  clearLines();
  password.value='';
  password.focus();
}
async function load() {
  const version=++epoch;
  clearTimeout(timer);
  refresh.disabled=true;
  try {
    const data=await api<AdminData>('admin/stats');
    if(version!==epoch)return;
    fast=!!data.current;
    render(data);
    login.hidden=byId('loading').hidden=true;
    dashboard.hidden=logout.hidden=false;
  }catch(error){
    if(version!==epoch)return;
    if(error instanceof Error && error.message==='401')return signIn();
    const message='Geen verbinding. We proberen het opnieuw.';
    byId('sync').textContent=byId('loading').textContent=message;
    if(!login.hidden)keyError.textContent=message;
  } finally{
    if(version===epoch)timer=window.setTimeout(()=>void load(),document.hidden?60000:fast?5000:15000);
    refresh.disabled=false;
  }
}
login.onsubmit=async e=>{
  e.preventDefault();
  const token=password.value.trim();
  password.value=keyError.textContent='';
  const submit=login.querySelector('button')!;
  submit.disabled=true;
  try {
    await api('admin/login',{method:'POST',headers:{'x-admin-token':token}});
    await load();
  } catch(error) {
    const status=error instanceof Error?error.message:'';
    keyError.textContent=status==='429'?'Wacht een minuut en probeer opnieuw.':status==='401'?'Ongeldige sleutel.':'Inloggen mislukt. Probeer het opnieuw.';
    password.focus();
  } finally {submit.disabled=false;}
};
logout.onclick=async()=>{
  try {await post('admin/logout',{});signIn();location.replace('/admin');}
  catch {toast('Uitloggen mislukt. Probeer opnieuw.');}
};
byId('moderation').onclick=async e=>{
  if(!(e.target instanceof HTMLButtonElement)||!e.target.dataset.id)return;
  const {room,id}=e.target.dataset;
  const mute=e.target.classList.contains('mute');
  if(!confirm(mute?'Deze gast dempen en alle berichten van die gast verwijderen?':'Dit bericht verwijderen?'))return;
  try {
    await post('admin/moderate',{room:Number(room),id:Number(id),mute});
    toast(mute?'Gedempt voor deze gathering.':'Bericht verwijderd.');
  } catch {toast('Deze actie is niet meer beschikbaar.');}
  await load();
};
byId('post-links').onclick=async e=>{
  if(!(e.target instanceof HTMLButtonElement) || !e.target.dataset.url)return;
  try { await navigator.clipboard.writeText(e.target.dataset.url);toast('Reddit-link gekopieerd.'); }
  catch { toast(e.target.dataset.url); }
};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!dashboard.hidden)void load();});
window.addEventListener('pageshow',e=>{if(e.persisted)void load();});
refresh.onclick=()=>void load();
const channelCheck=byId<HTMLButtonElement>('check-channel');
channelCheck.onclick=async()=>{
  const result=byId('channel-result');
  channelCheck.disabled=true;
  result.textContent='Privéchat controleren…';
  try {
    const {ok}=await post<{ok:boolean}>('admin/check-telegram',{});
    result.textContent=ok?'De bot heeft toegang tot je privéchat. Gecontroleerd om '+clock(Date.now())+' UTC.':
      'De privéchat kon niet worden bevestigd. Controleer de bot en ontvanger.';
  } catch { result.textContent='Controle mislukt. Probeer het over een minuut nog eens.'; }
  finally { channelCheck.disabled=false; }
};
void load();
