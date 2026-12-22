import { type Board, type Line, type Packet, type Presence } from '../shared/model';
import { plural, timerList } from '../shared/view';
import { honour } from '../shared/honours';
import { byId, endpoint, flag, toast } from './dom';
import { radio, type Listening } from './radio/player';
import { gifPicker } from './gifs';
import { gifView } from './gif-view';

export function chat(refresh: ()=>Promise<void>, listen:(where:Listening)=>void) {
  const dialog=byId<HTMLDialogElement>('room'), form=byId<HTMLFormElement>('say');
  const input=form.querySelector('input')!, send=form.querySelector('button')!;
  const log=byId('lines'), feedback=byId('feedback');
  let socket:WebSocket|null=null, room=0, me='', draft='', retries=0, reconnect=0, heartbeat=0;
  const transmit=(body: object)=>{
    if (socket?.readyState!==WebSocket.OPEN) return false;
    socket.send(JSON.stringify(body));
    return true;
  };
  const station=radio(where=>{
    transmit({type:'radio',playing:where==='room'});
    listen(where);
  });
  const disableGifs=gifPicker(()=>room,token=>{
    feedback.textContent='';
    return transmit({type:'gif',token});
  });
  function disable(disabled=true){input.disabled=send.disabled=disabled;disableGifs(disabled);}
  function population(p: Presence) {
    byId('population').textContent = p.online+' here now · '+plural(p.countries,'country','countries');
  }
  function line(l: Line) {
    const pinned=log.scrollHeight-log.scrollTop-log.clientHeight<54;
    const item=document.createElement('article');
    item.dataset.line=String(l.id);
    const who=document.createElement('strong');
    who.textContent=(l.country ? flag(l.country)+' ' : '') + l.name + (l.name===me ? ' (you)' : '');
    who.title=honour(room,l.name);
    if(l.name===me)item.className='mine';
    const when=document.createElement('time');
    when.dateTime=new Date(l.time).toISOString();
    when.textContent=new Date(l.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
    const message=document.createElement('p');
    message.textContent=l.text;
    item.append(who,when,l.gif?gifView(l.gif):message);
    log.append(item);
    if(log.childElementCount>81)log.querySelector('article')?.remove();
    if(pinned || l.name===me)log.scrollTop=log.scrollHeight;
  }
  function leave(message?:string) {
    room=0;
    window.clearTimeout(reconnect);
    window.clearInterval(heartbeat);
    station.leave();
    socket?.close(1000);
    socket=null;
    disable();
    log.replaceChildren();
    input.value=feedback.textContent=me=draft='';
    if(dialog.open)dialog.close();
    if(message)toast(message);
  }
  dialog.onclose=()=>{ if(room)leave(); };
  function connect() {
    if(!room || !dialog.open)return;
    const url=endpoint('room?room='+room);
    url.protocol=location.protocol==='https:'?'wss:':'ws:';
    const ws=socket=new WebSocket(url);
    ws.onmessage=e=>{
      if(ws!==socket || e.data==='pong')return;
      const packet:Packet=JSON.parse(e.data);
      switch(packet.type) {
        case 'hello': {
          if(packet.room!==room)return leave('That gathering has finished.');
          retries=0;
          me=packet.name;
          disable(false);
          feedback.textContent='';
          const intro = document.createElement('div');
          intro.className='intro';
          const title=document.createElement('strong');
          title.textContent=me+', '+honour(room,me);
          intro.append('Hear ye, hear ye! You’re ',title,'. How’s your build holding up? Say it with a GIF.');
          log.replaceChildren(intro);
          packet.lines.forEach(line);
          log.scrollTop=log.scrollHeight;
          population(packet.presence);
          if(station.listening()==='room')transmit({type:'radio',playing:true});
          window.clearInterval(heartbeat);
          heartbeat=window.setInterval(()=>{ if(ws.readyState===WebSocket.OPEN)ws.send('ping'); },30000);
          return;
        }
        case 'line':
          if(packet.line.name===me)draft=feedback.textContent='';
          line(packet.line);return;
        case 'error':
          if(!input.value)input.value=draft;
          feedback.textContent=packet.message;return;
        case 'presence':return population(packet.presence);
        case 'removed':
          for(const id of packet.ids) log.querySelector('[data-line="'+id+'"]')?.remove();
          return;
        case 'closed':leave('The gathering has ended. See you at the next one!');void refresh();return;
        case 'muted':return leave('You’ve been muted for this gathering.');
      }
    };
    ws.onclose=e=>{
      if(ws!==socket || !room)return;
      disable();
      window.clearInterval(heartbeat);
      if(e.code===1008 || retries>=4) return leave('Couldn’t rejoin the room. Check your connection and cookies.');
      if(draft&&!input.value)input.value=draft;
      feedback.textContent='Reconnecting…';
      reconnect=window.setTimeout(connect,1000*2**retries++);
      void refresh();
    };
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const text=input.value.trim();
    if(!text)return;
    if(transmit({type:'say',text})){
      draft=input.value;
      input.value='';
      feedback.textContent='';
      input.focus();
    }
  };
  window.addEventListener('pagehide',()=>{
    station.dispose();
    if(room)leave();
  });
  return {
    join(data: Board) {
      if(room||!data.active)return;
      retries=0;
      room=data.active.number;
      byId('room-title').textContent='Gathering #'+room;
      byId('room-timers').innerHTML=timerList(data);
      byId('population').textContent='Joining…';
      dialog.showModal();
      station.enter();
      connect();
    },
    update(data: Board) {
      if(!room)return;
      if(data.active?.number!==room)leave('The gathering has ended. See you at the next one!');
      else byId('room-timers').innerHTML=timerList(data);
    },
  };
}
