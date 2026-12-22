import type { Gif, GifPick } from '../shared/model';
import { readJson, record } from './http';
import { moderate } from './moderation';

// GifSnap's public endpoint has no per-result age rating. Exclude user uploads,
// screen the query and metadata, and keep incoming media hidden until requested.
const sensitive = /\b(?:nsfw|xxx|adult|naked|nudity|nudes?|erotic|sexy|sex\w*|porn\w*|onlyfans|kink\w*|fetish\w*|lingerie|underwear|boobs?|breasts?|butt\w*|dildo|vagina|bikini|hentai|nackt|naakt\w*|tieten|pik|porno\w*|geil\w*|gore|blood\w*|murder\w*|torture|suicid\w*|violence|guns?|shooting|stab\w*|behead\w*|killing|dead body|middle finger|flip\w* off|nazi\w*|hitler|racis\w*|drugs?|cocaine|weed|qr code|casino|crypto)\b/i;
function sensitiveText(value:string){
  const words=value.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[-_]/g,' ');
  return sensitive.test(words)||sensitive.test(words.replace(/[^\p{L}]/gu,''));
}
export function searchTerms(value:unknown){
  const checked=moderate(value);
  if('error' in checked||checked.text.length>48||!/^(\p{L}|\p{N})[\p{L}\p{N} '!?-]{1,47}$/u.test(checked.text)
    ||sensitiveText(checked.text))return null;
  return checked.text;
}
const media='https://media.gifsnap.com/';
export function safeGif(raw:unknown):Gif|null {
  if(!record(raw)||raw.type!=='gif'||typeof raw.id!=='string'||typeof raw.title!=='string'||
    typeof raw.source!=='string'||typeof raw.url!=='string')return null;
  const {id,url,source}=raw;
  if(!/^[A-Za-z0-9_-]{1,140}$/.test(id)||/^ugc_/i.test(id)||!/^(tenor|giphy|klipy|gifsnap)$/i.test(source)
    ||raw.rating!=null&&raw.rating!=='g'||raw.nsfw||raw.explicit||raw.ad)return null;
  // Accept only exact provider paths. No arbitrary hosts, query strings, SVGs or embeds.
  if(url!==media+'gifs/'+id+'.gif'&&url!==media+'gifs/'+id+'.webp')return null;
  if(![raw.width,raw.height].every(n=>typeof n==='number'&&Number.isInteger(n)&&n>=24&&n<=1080))return null;
  const title=moderate(raw.title);
  if('error' in title||title.text.length>100||sensitiveText(title.text)||sensitiveText(id))return null;
  if(!/^(?:klipy|giphy)_\w+$/i.test(id)&&'error' in moderate(id.replace(/[-_]/g,' ')))return null;
  const poster=media+'thumbnails/'+id+'.webp';
  return {id,title:title.text,source,url,...(raw.preview_url===poster?{still:poster}:{})};
}

export async function searchGifs(query:string,page:number) {
  const url=new URL('https://gifsnap.com/api/v1/gifs/search');
  url.search=new URLSearchParams({q:query,page:String(page),limit:'18'}).toString();
  const response=await fetch(url,{headers:{accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(7000)});
  if(!response.ok||!response.headers.get('content-type')?.includes('application/json')){
    await response.body?.cancel();
    throw Error('Search unavailable');
  }
  const result=await readJson(response,128*1024);
  if(!record(result)||!Array.isArray(result.data))throw Error('Invalid search response');
  const choices:GifPick[]=[];
  const seen=new Set<string>();
  for(const entry of result.data.slice(0,18)){
    const gif=safeGif(entry);
    if(!gif||seen.has(gif.id)||seen.has(gif.title.toLowerCase()))continue;
    seen.add(gif.id);
    seen.add(gif.title.toLowerCase());
    choices.push({token:crypto.randomUUID(),gif});
    if(choices.length===9)break;
  }
  return {choices,more:page<10&&record(result.pagination)&&result.pagination.has_next===true};
}
