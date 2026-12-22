export const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const all = <T extends Element = HTMLElement>(selector: string) => Array.from(document.querySelectorAll<T>(selector));
export const rehearsal = document.body.hasAttribute('data-test');
export function endpoint(path: string) {
  const url = new URL('/api/' + path, location.origin);
  if (rehearsal) url.searchParams.set('drill','1');
  return url;
}
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(endpoint(path), { signal: AbortSignal.timeout(12000), ...init });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
export const post = <T>(path: string, data: object) => api<T>(path, {
  method:'POST', headers:{ 'content-type':'application/json' }, body: JSON.stringify(data),
});
export const flag = (code: string) => /^[A-Z]{2}$/.test(code)
  ? String.fromCodePoint(...[...code].map(c=>127397+c.charCodeAt(0))) : '';
export const dayTime = (time: number) => new Date(time).toLocaleString('en-GB',{
  day:'numeric', month:'short', hour:'2-digit', minute:'2-digit',
  ...(new Date(time).getFullYear()===new Date().getFullYear()?{}:{year:'numeric'}),
});
let lastToast = 0;
export function toast(message: string) {
  const box = byId('toast');
  box.textContent = message;
  box.hidden = false;
  window.clearTimeout(lastToast);
  lastToast = window.setTimeout(()=>box.hidden=true,5000);
}
