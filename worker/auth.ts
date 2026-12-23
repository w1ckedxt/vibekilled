const bytes = new TextEncoder();
const digest = (s: string) => crypto.subtle.digest('SHA-256', bytes.encode(s));
export async function equal(input: string, expected: string) {
  if (!input || input.length > 512 || !expected) return false;
  return crypto.subtle.timingSafeEqual(await digest(input), await digest(expected));
}

export async function sign(env: Env, text: string) {
  if (!env.SESSION_KEY) throw Error('Missing signing key');
  const key = await crypto.subtle.importKey('raw', bytes.encode(env.SESSION_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const result = await crypto.subtle.sign('HMAC', key, bytes.encode(text));
  return Array.from(new Uint8Array(result).slice(0,20), b => b.toString(16).padStart(2,'0')).join('');
}

// 'own' marks a browser that opened the dashboard, so its visits stay out of the counts. It grants no access.
type Kind = 'guest' | 'admin' | 'own';

function cookieName(req: Request, kind: Kind) {
  return (req.url.startsWith('https:') ? '__Host-' : '') + 'vkg_' + kind;
}

export async function cookie(req: Request, env: Env, kind: Kind, seconds: number) {
  const value = (Date.now() + seconds * 1000) + '.' + crypto.randomUUID();
  const signature = await sign(env, kind + ':' + value);
  return cookieName(req, kind) + '=' + value + '.' + signature + '; Path=/; HttpOnly; SameSite='
    + (kind === 'admin' ? 'Strict' : 'Lax') + '; Max-Age=' + seconds + (req.url.startsWith('https:') ? '; Secure' : '');
}

export async function session(req: Request, env: Env, kind: Kind) {
  const name = cookieName(req, kind) + '=';
  const raw = req.headers.get('cookie')?.split(';').map(s => s.trim()).find(s => s.startsWith(name))?.slice(name.length);
  if (!raw || raw.length > 120) return null;
  const [expires, id, signature, ...rest] = raw.split('.');
  if (rest.length || !/^\d{13}$/.test(expires) || +expires <= Date.now() || !id || !signature) return null;
  return (await equal(signature, await sign(env, kind + ':' + expires + '.' + id))) ? id : null;
}

export const network = (req: Request) => req.headers.get('CF-Connecting-IP') || 'local';
export function country(req: Request) {
  const code = req.cf?.country;
  return typeof code === 'string' && /^[A-Z]{2}$/.test(code) && code !== 'XX' ? code : '';
}
// The town that Cloudflare estimates from the connection, or else its region. Never an address or coordinates.
export function place(req: Request) {
  if (!country(req)) return '';
  const names = [req.cf?.city, req.cf?.region].map(name => typeof name === 'string' ? name.normalize('NFC').trim() : '');
  return names.find(name => /^['’]?\p{L}[\p{L}\p{M}\p{N} .,'’()/-]{0,59}$/u.test(name)) ?? '';
}
