import type { Gif } from '../shared/model';

export const attribution=(gif:Gif)=>gif.source+' via GifSnap';

export function gifImage(url:string,alt:string) {
  const img=new Image();
  img.referrerPolicy='no-referrer';
  img.decoding='async';
  img.alt=alt;
  img.src=url;
  return img;
}

// A message never starts animation or contacts the external CDN on arrival.
export function gifView(gif:Gif,dutch=false){
  const button=document.createElement('button');
  button.type='button';
  button.className='gif-view';
  const label=document.createElement('span'),credit=document.createElement('small');
  credit.textContent=gif.title+' · '+attribution(gif);
  button.append(label,credit);
  function toggle(open:boolean){
    button.setAttribute('aria-expanded',String(open));
    label.textContent=open?(dutch?'Verberg GIF':'Hide GIF'):(dutch?'▶ Toon GIF':'▶ Show GIF');
    button.querySelector('img')?.remove();
    if(!open)return;
    const image=gifImage(gif.url,gif.title);
    image.onerror=()=>{
      if(!button.contains(image))return;
      toggle(false);
      label.textContent=dutch?'GIF niet beschikbaar':'GIF unavailable';
    };
    button.append(image);
  }
  toggle(false);
  button.onclick=()=>toggle(!button.querySelector('img'));
  return button;
}
