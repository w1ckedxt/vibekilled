import type { GifPick } from '../shared/model';
import { api, byId } from './dom';
import { gifImage, attribution } from './gif-view';
import './gifs.css';

export function gifPicker(room:()=>number,send:(token:string)=>boolean) {
  const dialog=byId<HTMLDialogElement>('gifs');
  const open=byId<HTMLButtonElement>('gif-open');
  const search=byId<HTMLFormElement>('gif-search');
  const query=search.querySelector('input')!,submit=search.querySelector('button')!;
  const status=byId('gif-status'),hint=status.textContent,grid=byId('gif-results'),next=byId('gif-next');
  const picker=byId('gif-pick'),confirm=byId('gif-confirm'),preview=byId('gif-preview');
  const credit=byId('gif-credit'),post=byId<HTMLButtonElement>('gif-send'),back=byId('gif-back');
  let current:GifPick|undefined,chosen:HTMLButtonElement|undefined,request:AbortController|undefined;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function reset(){
    preview.replaceChildren();
    credit.textContent='';
    current=undefined;
    confirm.hidden=post.disabled=true;
    picker.hidden=false;
  }
  function show(pick:GifPick,button:HTMLButtonElement){
    chosen=button;
    current=pick;
    picker.hidden=post.disabled=true;
    confirm.hidden=false;
    const {gif}=pick;
    const img=gifImage(gif.url,gif.title);
    img.onload=()=>{if(current===pick)post.disabled=false;};
    img.onerror=()=>{
      if(current!==pick)return;
      credit.textContent='That GIF is unavailable. Try another one.';
      img.remove();
    };
    credit.textContent=gif.title+' · '+attribution(gif);
    preview.replaceChildren(img);
    back.focus();
  }
  function result(pick:GifPick){
    const button=document.createElement('button');
    const {gif}=pick;
    button.type='button';
    button.setAttribute('aria-label','Preview GIF · '+gif.title+' · '+attribution(gif));
    button.title=gif.title+' · '+attribution(gif);
    const poster=gif.still||(!reduced.matches?gif.url:null);
    button.textContent='▶ '+gif.title;
    if(poster){
      const img=gifImage(poster,gif.title);
      img.loading='lazy';
      img.onerror=()=>{button.textContent='▶ '+gif.title;};
      button.replaceChildren(img);
    }
    button.onclick=()=>show(pick,button);
    return button;
  }
  async function find(terms:string,page=1){
    request?.abort();
    const active=request=new AbortController();
    const timer=setTimeout(()=>active.abort(),11000);
    next.hidden=submit.disabled=true;
    grid.replaceChildren();
    status.textContent='Searching GifSnap…';
    try{
      const data=await api<{choices:GifPick[];more:boolean}>('gifs',{
        method:'POST',headers:{'content-type':'application/json'},signal:active.signal,
        body:JSON.stringify({query:terms,page,room:room()}),
      });
      if(request!==active||!dialog.open)return;
      status.textContent=data.choices.length?'Choose a GIF to preview it.':'No matches. Try another phrase.';
      grid.replaceChildren(...data.choices.map(result));
      next.hidden=!data.more;
      next.onclick=()=>void find(terms,page+1);
      dialog.scrollTop=0;
    }catch(e){
      if(request!==active)return;
      const code=e instanceof Error?e.message:'';
      status.textContent=code==='400'?'Try a short, friendly search without links.':
        code==='429'?'Lots of GIFs! Try again in a minute.':
        code==='403'||code==='409'?'Rejoin the room to search.':'GifSnap is unavailable. You can still chat.';
    }finally{
      clearTimeout(timer);
      if(request===active)submit.disabled=false;
    }
  }
  query.oninput=()=>{next.hidden=true;};
  search.onsubmit=e=>{
    e.preventDefault();
    if(!submit.disabled)void find(query.value.trim());
  };
  back.onclick=()=>{reset();chosen?.focus();};
  post.onclick=()=>{
    if(current&&!post.disabled&&send(current.token))dialog.close();
  };
  open.onclick=()=>{if(room())dialog.showModal();};
  dialog.onclose=()=>{
    request?.abort();
    request=chosen=undefined;
    reset();
    grid.replaceChildren();
    next.hidden=true;
    next.onclick=null;
    submit.disabled=false;
    query.value='';
    status.textContent=hint;
  };
  return (disabled=true)=>{
    open.disabled=disabled;
    if(disabled&&dialog.open)dialog.close();
  };
}
