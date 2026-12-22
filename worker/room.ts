import { DurableObject } from 'cloudflare:workers';
import { type Gif, type GifPick, type Line, type Packet, type Totals, minute } from '../shared/model';
import { json, record } from './http';
import { moderate } from './moderation';
import { searchGifs } from './gifs';

type Guest = { key: string; name: string; country: string; radio: boolean; at: number; burst: number };
type Member = { name: string; country: string; last: number; muted: number; listened: number };
type Door = { number: number; untilTime: number; sealed: number };
const first = ['Sleepy','Pixel','Cozy','Lost','Lucky','Spooky','Mint','Quiet','Peach','Sunny','Fuzzy','Tiny','Retro','Brave','Cosmic','Wild'];
const second = ['Otter','Ghost','Badger','Moth','Fox','Bat','Raven','Gecko','Puffin','Owl','Cat','Lynx','Koala','Cub','Bunny','Panda'];
const alias = (id: number) => first[(id * 7) % 16] + ' ' + second[(Math.floor(id / 16) + id * 3) % 16]
  + (id >= 256 ? ' ' + (Math.floor(id / 256) + 1) : '');
const attachment = (ws: WebSocket): Guest => ws.deserializeAttachment();
function send(ws: WebSocket, packet: Packet) {
  try { ws.send(JSON.stringify(packet)); } catch { /* Peer left while we were writing. */ }
}

export class Gathering extends DurableObject<Env> {
  private readonly sql: SqlStorage;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS door(number INTEGER PRIMARY KEY, untilTime INTEGER, sealed INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS counts(id INTEGER PRIMARY KEY, guests INTEGER DEFAULT 0,
          countries INTEGER DEFAULT 0, peak INTEGER DEFAULT 0, messages INTEGER DEFAULT 0,
          listeners INTEGER DEFAULT 0, blocked INTEGER DEFAULT 0, removed INTEGER DEFAULT 0);
        INSERT OR IGNORE INTO counts(id) VALUES(1);
        CREATE TABLE IF NOT EXISTS members(key TEXT PRIMARY KEY, name TEXT, country TEXT,
          last INTEGER DEFAULT 0, muted INTEGER DEFAULT 0, listened INTEGER DEFAULT 0);
        CREATE INDEX IF NOT EXISTS by_country ON members(country);
        CREATE TABLE IF NOT EXISTS lines(id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT, name TEXT, country TEXT, text TEXT, time INTEGER, gif TEXT);
        CREATE TABLE IF NOT EXISTS picks(key TEXT PRIMARY KEY, expires INTEGER NOT NULL, choices TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS picks_expiry ON picks(expires);
      `);
      if(!this.sql.exec("SELECT 1 FROM pragma_table_info('lines') WHERE name='gif'").toArray().length)
        this.sql.exec('ALTER TABLE lines ADD COLUMN gif TEXT');
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    });
  }
  private open() {
    const door = this.sql.exec<Door>('SELECT * FROM door').toArray()[0];
    return door && !door.sealed && Date.now() < door.untilTime ? door : null;
  }
  private totals(): Totals {
    return this.sql.exec<Totals>('SELECT guests,countries,peak,messages,listeners,blocked,removed FROM counts').one();
  }
  private connections(except?: WebSocket) {
    return this.ctx.getWebSockets().filter(ws => ws !== except && ws.readyState === WebSocket.OPEN);
  }
  private online(except?: WebSocket, radioOnly = false) {
    const guests = this.connections(except).map(attachment);
    return new Set(guests.filter(g => !radioOnly || g.radio).map(g => g.key)).size;
  }
  private broadcast(packet: Packet, except?: WebSocket) {
    const encoded = JSON.stringify(packet);
    for (const ws of this.connections(except)) {
      try { ws.send(encoded); } catch { /* Another peer disconnected. */ }
    }
  }
  private lines() {
    type Stored = Omit<Line,'gif'> & { gif:string|null };
    return this.sql.exec<Stored>('SELECT id, name, country, text, time, gif FROM lines ORDER BY id DESC LIMIT 80')
      .toArray().reverse().map(({gif,...line}):Line=>gif?{...line,gif:JSON.parse(gif)}:line);
  }
  private canSearch(key:string) {
    const member=this.member(key);
    return !!this.open() && !!member && !member.muted && this.ctx.getWebSockets(key).some(ws=>ws.readyState===WebSocket.OPEN);
  }
  async gifs(key:string,query:string,page:number) {
    if(!this.canSearch(key))return null;
    const results=await searchGifs(query,page);
    if(!this.canSearch(key))return null;
    this.sql.exec('DELETE FROM picks WHERE expires<=?',Date.now());
    this.sql.exec('INSERT OR REPLACE INTO picks(key,expires,choices) VALUES(?,?,?)',key,
      Date.now()+3*minute,JSON.stringify(results.choices));
    return results;
  }
  private selection(key:string,token:unknown) {
    if(typeof token!=='string'||token.length!==36)return;
    const row=this.sql.exec<{choices:string}>('SELECT choices FROM picks WHERE key=? AND expires>?',key,Date.now()).toArray()[0];
    if(!row)return;
    const choices:GifPick[]=JSON.parse(row.choices);
    return choices.find(c=>c.token===token)?.gif;
  }
  private presence(except?: WebSocket) {
    const { guests, countries, messages, peak } = this.totals();
    return { guests, countries, messages, peak, online: this.online(except) };
  }
  stats() {
    return { ...this.totals(), online: this.online() };
  }
  review() {
    return {
      ...this.totals(), lines: this.lines(), listening: this.online(undefined, true),
      locations: this.sql.exec<{country: string; guests: number}>(
        "SELECT country,COUNT(*) guests FROM members WHERE country<>'' GROUP BY country ORDER BY guests DESC").toArray(),
    };
  }
  async renew(number: number, until: number) {
    const door = this.sql.exec<Door>('SELECT * FROM door').toArray()[0];
    if (door?.sealed || (door && door.untilTime >= until) || until <= Date.now()) return;
    this.sql.exec('INSERT OR REPLACE INTO door(number,untilTime,sealed) VALUES(?,?,0)', number, until);
    await this.ctx.storage.setAlarm(until);
  }
  async alarm() {
    const door = this.open();
    if (door) await this.ctx.storage.setAlarm(door.untilTime);
    else this.seal();
  }
  seal() {
    // The alarm is the fail-safe if the monitor stops running. Only aggregate counters survive.
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('UPDATE door SET sealed=1; DELETE FROM lines; DELETE FROM members; DELETE FROM picks;');
    });
    for (const ws of this.connections()) {
      send(ws, { type: 'closed' });
      ws.close(1000, 'Gathering finished');
    }
    return this.totals();
  }

  // This fetch endpoint is reachable only from the Worker, with freshly constructed trusted headers.
  fetch(req: Request): Response {
    const door = this.open();
    const key = req.headers.get('x-guest');
    const country = req.headers.get('x-country') ?? '';
    if (!door || !key || req.headers.get('upgrade') !== 'websocket') return json({ error: 'Closed' }, 409);
    let member = this.member(key);
    if (member?.muted) return json({ error: 'Muted' }, 403);
    if (this.ctx.getWebSockets(key).length >= 5) return json({ error: 'Too many tabs' }, 429);
    if (!member) {
      const name = alias(this.totals().guests);
      const newCountry = country && !this.sql.exec('SELECT 1 FROM members WHERE country=? LIMIT 1', country).toArray().length;
      this.sql.exec('INSERT INTO members(key,name,country) VALUES(?,?,?)', key, name, country);
      this.sql.exec('UPDATE counts SET guests=guests+1,countries=countries+?', newCountry ? 1 : 0);
      member = this.member(key)!;
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [key]);
    server.serializeAttachment({ key, name: member.name, country: member.country, radio: false, at: 0, burst: 0 } satisfies Guest);
    const presence = this.presence();
    if (presence.online > presence.peak) {
      presence.peak = presence.online;
      this.sql.exec('UPDATE counts SET peak=?', presence.peak);
    }
    send(server, { type: 'hello', room: door.number, name: member.name, lines: this.lines(), presence });
    this.broadcast({ type: 'presence', presence }, server);
    return new Response(null, { status: 101, webSocket: client });
  }
  private member(key: string) {
    return this.sql.exec<Member>('SELECT name,country,last,muted,listened FROM members WHERE key=?', key).toArray()[0];
  }
  private reject(ws: WebSocket, message: string) {
    this.sql.exec('UPDATE counts SET blocked=blocked+1');
    send(ws, { type: 'error', message });
  }
  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (!this.open()) return void this.seal();
    if (typeof raw !== 'string' || raw.length > 1250) return ws.close(1009, 'Invalid message size');
    const guest = attachment(ws), now = Date.now();
    if (now - guest.at >= 5000) { guest.at = now; guest.burst = 0; }
    if (++guest.burst > 9) return ws.close(1008, 'Slow down');
    ws.serializeAttachment(guest);
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { return ws.close(1008, 'Invalid message'); }
    const member = this.member(guest.key);
    if (!record(payload) || !member || member.muted) return ws.close(1008, 'Unavailable');
    if (payload.type === 'radio' && typeof payload.playing === 'boolean') {
      guest.radio = payload.playing;
      ws.serializeAttachment(guest);
      if (guest.radio && !member.listened) {
        this.sql.exec('UPDATE members SET listened=1 WHERE key=?', guest.key);
        this.sql.exec('UPDATE counts SET listeners=listeners+1');
      }
      return;
    }
    if (payload.type !== 'say' && payload.type !== 'gif') return ws.close(1008, 'Invalid action');
    if (now - member.last < 2500) return this.reject(ws, 'Wait a moment between messages.');
    this.sql.exec('UPDATE members SET last=? WHERE key=?', now, guest.key);
    let text:string, gif:Gif|undefined;
    if(payload.type==='gif'){
      gif=this.selection(guest.key,payload.token);
      if(!gif)return this.reject(ws,'Please pick a GIF from a fresh search.');
      text='GIF · '+gif.title+' · '+gif.source+' via GifSnap';
    }else{
      const result = moderate(payload.text);
      if ('error' in result) return this.reject(ws, result.error);
      text=result.text;
    }
    const duplicate = this.sql.exec('SELECT 1 FROM lines WHERE key=? AND text=? COLLATE NOCASE AND time>? LIMIT 1',
      guest.key, text, now - minute).toArray().length;
    if (duplicate) return this.reject(ws, 'You already said that a moment ago.');
    const line:Line = this.sql.exec<Omit<Line,'gif'>>(`INSERT INTO lines(key,name,country,text,time,gif) VALUES(?,?,?,?,?,?)
      RETURNING id,name,country,text,time`, guest.key, guest.name, guest.country, text, now, gif?JSON.stringify(gif):null).one();
    if(gif){
      line.gif=gif;
      this.sql.exec('DELETE FROM picks WHERE key=?',guest.key);
    }
    this.sql.exec('UPDATE counts SET messages=messages+1');
    this.sql.exec('DELETE FROM lines WHERE id<=?', line.id - 80);
    this.broadcast({ type: 'line', line });
  }
  webSocketClose(ws: WebSocket) {
    try { ws.close(1000); } catch { /* Already closed. */ }
    if (this.open()) this.broadcast({ type: 'presence', presence: this.presence(ws) }, ws);
  }
  webSocketError(ws: WebSocket) { this.webSocketClose(ws); }

  moderateLine(id: number, mute: boolean) {
    const author = this.sql.exec<{ key: string }>('SELECT key FROM lines WHERE id=?', id).toArray()[0];
    if (!author || !this.open()) return false;
    const ids = (mute
      ? this.sql.exec<{id: number}>('DELETE FROM lines WHERE key=? RETURNING id', author.key)
      : this.sql.exec<{id: number}>('DELETE FROM lines WHERE id=? RETURNING id', id)
    ).toArray().map(row => row.id);
    this.sql.exec('UPDATE counts SET removed=removed+?', ids.length);
    this.broadcast({ type: 'removed', ids });
    if (mute) {
      this.sql.exec('UPDATE members SET muted=1 WHERE key=?', author.key);
      this.sql.exec('DELETE FROM picks WHERE key=?',author.key);
      for (const ws of this.ctx.getWebSockets(author.key)) {
        send(ws, {type: 'muted'});
        ws.close(1008, 'Muted for this gathering');
      }
    }
    return true;
  }
}
