import { isOutage, states, titles, type Board, type Entry, type Health, type Service } from './model';
import { answer, roomCause, servicePath } from './services';

const paths = {
  status: 'M2 12h5l3-9 4 18 3-9h5',
  book: 'M12 6C9 4 6 4 2 4v15q6-1 10 1 4-2 10-1V4c-4 0-7 0-10 2v14',
  help: 'M9 9a3 3 0 1 1 4 2.8c-1 .4-1 1-1 2.2m0 3h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  clock: 'M12 6v6l4 2m6-2a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  refresh: 'M3 11a9 9 0 0 1 16-5l2 3m0-6v6h-6M21 13A9 9 0 0 1 5 18l-2-3m0 6v-6h6',
  close: 'M5 5l14 14m0-14L5 19',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  down: 'M6 9l6 6 6-6',
  out: 'M6 18 18 6M6 6h12v12',
  radio: 'M3 8l15-6M4 8h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2v-9q0-2 2-2M6 12h5m-5 4h2m9-4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5',
  chat: 'M4 4h16v13H9l-5 4zm4 6h.01m4 0h.01m4 0h.01',
  send: 'M22 2 2 10l9 3 3 9zM11 13 22 2',
  reports: 'M4 4h16v16H4zm4 4h4m-4 4h8m-8 4h8',
  share: 'M12 3v12M7 8l5-5 5 5M5 12H3v9h18v-9h-2',
  lock: 'M6 10V7h2V4h2V3h4v1h2v3h2v3M4 10h16v11H4zm8 4v3',
  people: 'M2 20v-1a6 6 0 0 1 12 0v1M8 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8m8 1a3 3 0 1 1 0 6m1 3q5 1 5 6',
};
export function icon(name: keyof typeof paths, size = 20) {
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
}
export const escape = (s: string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export const brand = '<a class="brand" href="/" aria-label="VibeKilled.rip home"><img src="/ghost.svg" width="36" height="36" alt="">VibeKilled<span>.rip</span></a>';
const logos: Record<Service,string> = {
  chatgpt:'openai', claude:'claude-color', gemini:'gemini-color', codex:'codex-color',
  copilot:'githubcopilot', mistral:'mistral-color', openai:'openai', claudeCode:'claude-color',
};
export const logo = (id: Service) => '<img class="logo '+id+'" src="/icons/'+logos[id]+'.svg" alt="" width="26" height="26">';
export function ago(at: number, now=Date.now()) {
  const seconds = Math.max(0, Math.floor((now - at)/1000));
  if (seconds < 10) return 'just now';
  if (seconds < 60) return seconds+'s ago';
  if (seconds < 3600) return Math.floor(seconds/60)+'m ago';
  if (seconds < 86400) return Math.floor(seconds/3600)+'h ago';
  return Math.floor(seconds/86400)+'d ago';
}
export function elapsed(since: number, now=Date.now()) {
  const s = Math.max(0, Math.floor((now-since)/1000));
  const two = (n:number) => String(n).padStart(2,'0');
  if (s >= 86400) return Math.floor(s/86400)+'d '+Math.floor(s/3600)%24+'h '+two(Math.floor(s/60)%60)+'m';
  return (s >= 3600 ? Math.floor(s/3600)+'h ' : '') +
    (s >= 60 ? (s >= 3600 ? two(Math.floor(s/60)%60) : Math.floor(s/60))+'m ' : '') + two(s%60)+'s';
}
export function clockTag(since: number) {
  const date=new Date(since);
  return '<time aria-live="off" data-since="'+since+'" datetime="'+date.toISOString()+'" title="First detected '+date.toUTCString()+'">'+elapsed(since)+'</time>';
}
export function activeNames(data:Board) {
  return data.services.filter(s=>s.since!==null).sort((a,b)=>a.since!-b.since!);
}
export const timerList=(data:Board) => activeNames(data).map(s =>
  '<span>'+titles[s.id]+' '+(isOutage(s.state)?'':s.state==='unknown'?'· Unconfirmed ':'· Checking recovery ')+clockTag(s.since!)+'</span>'
).join('');
export function headline(data: Board) {
  if (!data.checkedAt) return {state:'unknown', title:'Checking in…', label:'Checking services'};
  const outages = data.services.filter(s => isOutage(s.state));
  const unknown = data.services.filter(s => s.state === 'unknown');
  const slower = data.services.filter(s => s.state === 'degraded' || s.state === 'maintenance');
  if (outages.length) {
    const label = outages.length === 1 ? states[outages[0].state] : 'Multiple outages';
    const title = outages.length === 1 ? titles[outages[0].id] + ' outage' : outages.length + ' services hit';
    return {state:'down', title, label};
  }
  if (data.active) {
    const active=activeNames(data);
    const unconfirmed=active.some(s=>s.state==='unknown');
    const product=active.length===1 ? titles[active[0].id]+' · ' : '';
    return {
      state:'degraded', title:unconfirmed ? 'Signal lost' : 'Coming back',
      label:product+(unconfirmed?'Waiting for confirmation':'Checking recovery'),
    };
  }
  if (slower.length===1) {
    const item=slower[0];
    return item.state==='maintenance' ?
      {state:'maintenance',title:titles[item.id],label:'Maintenance in progress'} :
      {state:'degraded',title:titles[item.id]+' issues',label:'Degraded performance'};
  }
  if (slower.length) return { state:'degraded', title:'Some issues', label:slower.length + ' service' + (slower.length > 1 ? 's' : '') + ' affected' };
  if (unknown.length) return { state:'unknown', title:'Checking in…', label:unknown.length + ' unconfirmed' };
  return {state:'up', title:'All systems up', label: data.services.length + ' services online'};
}
export function activity(data: Board, focus?:Service) {
  const { state, title, label } = headline(data);
  const active=activeNames(data);
  const timer=active.length===1 ? ' · '+clockTag(active[0].since!) : '';
  const cta = data.active ? icon('chat') + 'Enter chat room' + icon('arrow',18) : icon('lock',18) + 'Chat room closed';
  const selected = data.services.find(s=>s.id===focus);
  if (selected) {
    const state = selected.state;
    const ownClock = selected.since ? ' · '+clockTag(selected.since) : '';
    const health = selected.since && !isOutage(state) && state!=='unknown' ? 'Checking recovery' : states[state];
    const reason = data.active && !selected.since ? ' Room open for '+escape(roomCause(data))+'.' : '';
    return `<div class="beacon ${health==='Checking recovery'?'degraded':state}"><i></i><span>${health}${ownClock}</span></div>
      <h1>Is ${titles[selected.id]} down?</h1>
      <p>${escape(answer(selected)+reason)}</p>
      <div class="entrance">
        <button class="gate-button ${data.active?'open':''}" id="join" ${data.active?'':'aria-label="Chat room closed. How does it open?"'}>${cta}</button>
        ${data.active ? '<span class="with-radio">'+icon('radio',16)+' Radio on entry</span>' :
          '<a class="invite-jump" href="#invite">Email me next time</a>'}
      </div>`;
  }
  const desc = data.active
    ? 'Hear ye, hear ye! The gates are open. Join the chat and listen to Radio Flamingo until service is back.'
    : 'When AI goes down, the gates open. Come chat and listen to Radio Flamingo until it’s back.';
  return `<div class="beacon ${state}"><i></i><span>${label}${timer}</span></div><h1>${title}</h1>
    ${active.length>1 ? '<div class="timers">'+timerList(data)+'</div>':''}
    <p>${desc}</p><div class="entrance">
      <button class="gate-button ${data.active ? 'open' : ''}" id="join" ${data.active ? '' : 'aria-label="Chat room closed. How does it open?"'}>${cta}</button>
      ${data.active ? '<span class="with-radio">'+icon('radio',16)+' Radio on entry</span>' : ''}
    </div>`;
}
export const statusLabel = (state: Health) => '<span class="health '+state+'"><i></i>'+states[state]+'</span>';
export function serviceRows(data: Board, focus?:Service, initial=false) {
  const priority=(s:Board['services'][number])=>s.id===focus?4:isOutage(s.state)?3:s.since?2:s.state!=='up'?1:0;
  return [...data.services].sort((a,b)=>priority(b)-priority(a)).map(s => {
    const sources = [...new Set(s.signals.map(c => c.source))].map(url =>
      '<a class="outside" rel="noopener noreferrer" target="_blank" href="'+escape(url)+'">'+new URL(url).hostname.replace('www.google.com','Google Workspace')+icon('out',15)+'</a>').join('');
    const incomplete = s.signals.some(c => c.state === 'unknown');
    const last = incomplete && s.lastGood
      ? '<time data-at="'+s.lastGood+'" datetime="'+new Date(s.lastGood).toISOString()+'" title="'+new Date(s.lastGood).toUTCString()+'">'+ago(s.lastGood)+'</time>'
      : '';
    const note = incomplete ? '<p class="feed-gap">Waiting for complete status data.'+
      (last ? ' Last full check '+last+(s.lastCompleteState?' · '+states[s.lastCompleteState]:'') : '')+'</p>' : '';
    const link=s.id===focus?'':'<a class="outside" href="'+servicePath(s.id)+'">'+titles[s.id]+' status '+icon('arrow',15)+'</a>';
    return `<details class="service" id="${s.id}"${initial && focus===s.id?' open':''}>
      <summary>${logo(s.id)}<span class="product">${titles[s.id]}</span><span class="product-state">${statusLabel(s.state)}
        ${s.since ? '<small>'+(isOutage(s.state)?'For ':s.state==='unknown'?'Signal lost · ':'Checking · ')+clockTag(s.since)+'</small>' :
          last && s.state==='unknown' ? '<small>Last data '+last+'</small>' : ''}
      </span>${icon('down',17)}</summary>
      <div class="parts">${note}${s.signals.map(c=>'<div><span>'+escape(c.name)+'</span>'+statusLabel(c.state)+'</div>').join('')}
      <div class="sources">${link}${sources}</div></div></details>`;
  }).join('');
}
export const plural = (n: number, noun: string, multiple = noun+'s') => n.toLocaleString('en') + ' ' + (n===1 ? noun : multiple);
export const serviceList = (entry: Entry) => entry.services.map(id=>titles[id]).join(', ');
export const duration = (entry: Entry, now = Date.now()) => {
  const minutes = Math.max(0, Math.round(((entry.closed ?? now)-entry.opened)/60000));
  return minutes >= 60 ? Math.floor(minutes/60)+'h '+minutes%60+'m' : minutes ? minutes+' min' : 'Under a minute';
};
