import { localClockSeconds, tuneIn } from './schedule';
import { onAir } from './program';
import { followStation, type StationSource } from './stationLine';
import type { RadioSong, Station } from './types';
import { api, byId } from '../dom';

// Same two channels, programme, talk-over and live line as Web Is Wild.
// Neither audio nor a station request is started from a status-only page load.
const silence = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
const audioSource = (src: string) => {
  const url = new URL(src);
  if (url.origin !== 'https://leonidaguesser.com' || !url.pathname.startsWith('/media/')) throw Error('Unexpected radio host');
  return url.href;
};
const validSong = (track: RadioSong) => Number.isFinite(track.duration) && track.duration >= 5
  && Array.isArray(track.lines) && track.lines.every(line => Number.isFinite(line.duration))
  && (!track.interview || (Number.isFinite(track.interview.duration) && track.interview.duration > 0));
const validAir = ({ list, at, lead, from }: NonNullable<Station['air']>) => [list,at,from].every(Number.isFinite)
  && Array.isArray(lead) && lead.length <= 100 && lead.every(validSong);
function validStation(s: Station) {
  if (!s || !Array.isArray(s.songs) || !s.songs.length || s.songs.length > 500) return false;
  return s.songs.every(validSong)
    && (!s.ads || s.ads.every(ad => Number.isFinite(ad.duration) && ad.duration > 0))
    && (!s.air || validAir(s.air));
}
const source: StationSource = {
  load: list => api<Station>('station' + (list === undefined ? '' : '?list=' + list)).then(s => validStation(s) ? s : null, () => null),
  air: '/api/station/air', live: '/api/station/live',
};

export type Listening = 'home'|'room'|null;
export function radio(notify: (location: Listening)=>void) {
  const music = new Audio(), voice = new Audio();
  const receiver = byId('flamingo');
  const volumes = ['volume','radio-volume'].map(id=>byId<HTMLInputElement>(id));
  const power = byId<HTMLButtonElement>('power'), homePower = byId<HTMLButtonElement>('radio-power');
  const mute = byId<HTMLButtonElement>('radio-mute');
  const display = byId('radio-track');
  const track = byId('playing');
  let station: Station | null = null, clockLead = 0, fetched = 0, running = false, audible = false;
  let leave = () => {};
  let inside = false, fromHome = false, paused = false, failed = false;
  let volume = 48, previous = 48, title = '';
  let generation = 0, tick = 0, timeout = 0;
  music.volume = 0.48;
  const fixed = Math.abs(music.volume - .48)>.001;
  receiver.toggleAttribute('data-fixed',fixed);
  for(const slider of volumes)slider.hidden=fixed;

  const location = ():Listening=>audible ? (inside?'room':'home') : null;
  function controls() {
    const active = running && volume>0;
    receiver.toggleAttribute('data-active',active);
    receiver.toggleAttribute('data-audible',audible);
    receiver.toggleAttribute('data-muted',volume===0);
    document.body.toggleAttribute('data-radio-choice',paused||fromHome||volume===0);
    const label=(failed?'Retry':active?'Pause':'Play')+' Radio Flamingo';
    power.textContent=active?'Ⅱ':'▶';
    for (const key of [power,homePower]) {
      key.setAttribute('aria-label',label);
      key.title=label;
    }
    mute.title=volume===0?'Unmute radio':'Mute radio';
    mute.setAttribute('aria-label',mute.title);
    const message = failed?'Couldn’t tune in. Tap to retry.':volume===0?'Muted':
      running ? title || 'Tuning in…' : paused?'Paused · Play live':'Listen live';
    if(track.textContent!==message)track.textContent=message;
    if(display.firstChild?.textContent!==message){
      display.textContent=message;
      if(!running&&!failed&&!paused&&volume>0){
        const byline=document.createElement('span');
        byline.textContent=' · Music by Thomas Geelens';
        display.append(byline);
      }
    }
  }
  const reflect = (isPlaying:boolean) => {
    if(audible===isPlaying)return;
    audible=isPlaying;
    controls();
    notify(location());
  };
  function mediaSession(song:string,artist:string) {
    if(!('mediaSession' in navigator))return;
    try {
      const session=navigator.mediaSession;
      session.metadata=new MediaMetadata({title:song,artist,album:'Radio Flamingo',
        artwork:[{src:'/art/flamingo.webp',type:'image/webp'}]});
      session.setActionHandler('play',play);
      session.setActionHandler('pause',pause);
      session.setActionHandler('stop',pause);
      session.playbackState='playing';
    }catch{ /* The on-page controls also work without hardware media keys. */ }
  }
  const reset = (audio: HTMLAudioElement) => {
    audio.pause();
    audio.removeAttribute('src');
    delete audio.dataset.source;
    audio.load();
  };
  function stop(error=false) {
    generation++;
    running=fromHome=false;
    failed=error;
    title='';
    reflect(false);
    clearInterval(tick);
    clearTimeout(timeout);
    leave();
    reset(music);
    reset(voice);
    if('mediaSession' in navigator){
      const session=navigator.mediaSession;
      try{
        session.playbackState=paused?'paused':'none';
        if(!paused){
          session.metadata=null;
          for(const action of ['play','pause','stop'] as const)session.setActionHandler(action,null);
        }
      }catch{ /* Optional browser integration. */ }
    }
    controls();
  }
  function pause() {
    paused=true;
    stop();
  }
  music.addEventListener('playing',()=>{
    if (!running || !music.dataset.source) return;
    clearTimeout(timeout);
    reflect(volume>0);
  });
  music.addEventListener('error',()=>{ if (running && music.dataset.source) stop(true); });
  music.addEventListener('waiting',()=>{if (running) reflect(false);});
  function follow(audio: HTMLAudioElement, src: string, offset: number, loudness: number) {
    const source = audioSource(src);
    const changed = audio.dataset.source !== source;
    if (changed) {
      audio.dataset.source=source;
      audio.src=source;
    }
    if (changed || Math.abs(audio.currentTime - offset) > 3) audio.currentTime=offset;
    if(!fixed)audio.volume = Math.max(0,Math.min(1,loudness * volume/100));
    if (audio.paused && !audio.ended) {
      const expected = generation;
      void audio.play().catch(e=>{
        if (audio===music && running && expected===generation && e.name!=='AbortError') stop(true);
      });
    }
  }
  function sync() {
    if (!running || !station) return;
    try {
      const tuned = tuneIn(station,localClockSeconds()+clockLead);
      const {song,songOffset,ad,interview,talk} = onAir(tuned.program,tuned.position);
      const item = ad ? ad.spot : interview ? interview.piece : song;
      const next = ad ? ad.spot.product : interview ? 'Behind the song · '+song.title : song.title + ' · ' + song.artist;
      if (title!==next) {
        title=next;
        controls();
        mediaSession(ad||interview?next:song.title,ad?'Radio Flamingo':song.artist);
      }
      const talking = !!talk || (!voice.paused && !voice.ended && !!voice.dataset.source);
      follow(music,item.audio,ad?.offset ?? interview?.offset ?? songOffset, talking ? 0.29 : 1);
      const take = talk?.take;
      if (take) follow(voice, take.audio, take.offset<0.6 ? 0 : take.offset, 1);
      else if (!talking && voice.dataset.source) reset(voice);
    } catch { stop(true); }
  }
  async function start() {
    if(running)return;
    const expected = ++generation;
    fromHome=!inside;
    failed=paused=false;
    running=true;
    controls();
    // Keep this inside the click. iOS permits playback on these elements after the station arrives.
    for (const channel of [music,voice]) {
      channel.src=silence;
      void channel.play().catch(()=>undefined);
    }
    timeout=window.setTimeout(()=>{if(running && (!music.dataset.source||music.readyState<2))stop(true);},15000);
    try {
      if (!station || Date.now()-fetched>300000) {
        const response = await source.load();
        if (expected !== generation) return;
        if (!response) throw Error('Station offline');
        station = response;
        fetched=Date.now();
      }
      sync();
      if (!running) return;
      tick=window.setInterval(sync,350);
      // While it plays it follows the station: what Thomas puts on goes on here at the same moment.
      leave=followStation(source,station,followed=>{
        if (!validStation(followed.station)) return;
        ({station,clockLead}=followed);
        sync();
      });
    } catch { if(expected===generation)stop(true); }
  }
  function setVolume(value:number) {
    if(value>0)previous=value;
    volume=value;
    for(const slider of volumes)slider.value=String(value);
    for(const channel of [music,voice])channel.muted=volume===0;
    if(running && music.dataset.source) {
      sync();
      reflect(!!music.dataset.source&&!music.paused&&music.readyState>=2&&volume>0);
    }
    controls();
  }
  function play() {
    if(!volume)setVolume(previous);
    if(!running)void start();
  }
  for(const slider of volumes)slider.oninput=()=>setVolume(Number(slider.value));
  mute.onclick=()=>setVolume(volume===0?previous:0);
  homePower.onclick=power.onclick=()=>running&&volume>0 ? pause() : play();
  controls();
  return {
    enter(){
      inside=true;
      if(audible)notify(location());
      if(!running&&!paused&&volume>0)void start();
    },
    leave(){
      inside=false;
      if(!fromHome&&running)stop();
      else if(audible)notify(location());
    },
    dispose(){inside=false;stop();},
    listening:location,
  };
}
