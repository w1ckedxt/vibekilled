import { DurableObject } from 'cloudflare:workers';
import { type Traffic, type RadioPresence, type Service, minute } from '../shared/model';
import { projects } from '../shared/projects';

export const day = 86_400_000;
export const dateOf = (time: number) => new Date(time).toISOString().slice(0, 10);
export const visits = (env: Env, time: number) => env.VISITS.getByName('day/' + dateOf(time));
export const lastWeek = (env: Env, now: number) => Promise.all(Array.from({length: 7}, async (_, i) => {
  const t = now - (6-i)*day;
  return {date: dateOf(t), ...await visits(env,t).summary()};
}));
export const actions = new Set<string>([
  'view', 'inspect', 'history', 'help', 'share', 'heartbeat', 'leave', 'touch',
  ...projects.flatMap(p => ['seen/' + p.id, 'click/' + p.id]),
]);
// The page reports every 45 seconds while it is visible or plays music, and once more when it is hidden.
const quiet = 1.5 * minute;
// After half an hour away the same browser starts a new visit.
const pause = 30 * minute;
export type Origin = { country: string; place: string };
// Opened the page but not counted: nothing shows a person yet, or it looks like a program.
export type Waiting = 'unsure'|'program';
const channels = new Set(['Reddit','X','Google','Lifthill','Web Is Wild','Direct','Other',
  'Bing','DuckDuckGo','ChatGPT','Claude','Gemini','Perplexity','Copilot','Invitation']);

// Each day has its own salted identities. The admin receives aggregates and an anonymous event feed.
export class Visits extends DurableObject<Env> {
  private readonly sql: SqlStorage;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.prepare();
  }
  protected prepare() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS visitors (key TEXT PRIMARY KEY, country TEXT, channel TEXT, seen INTEGER, views INTEGER);
      CREATE INDEX IF NOT EXISTS by_seen ON visitors(seen);
      CREATE TABLE IF NOT EXISTS hours(hour INTEGER,key TEXT,views INTEGER,PRIMARY KEY(hour,key));
      CREATE TABLE IF NOT EXISTS metrics(action TEXT PRIMARY KEY, count INTEGER);
      CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY, time INTEGER, action TEXT, country TEXT, channel TEXT);
      CREATE TABLE IF NOT EXISTS radio(
        key TEXT, tab TEXT, seq INTEGER, place TEXT, seen INTEGER, home INTEGER, room INTEGER,
        PRIMARY KEY(key,tab)
      );
      CREATE TABLE IF NOT EXISTS stays(id INTEGER PRIMARY KEY, key TEXT, seen INTEGER, away INTEGER, used INTEGER);
      CREATE INDEX IF NOT EXISTS by_visitor ON stays(key,id);
      CREATE TABLE IF NOT EXISTS waiting(key TEXT PRIMARY KEY, why TEXT, channel TEXT, landing TEXT);
    `);
    // Added on 23 December 2026: where an action came from and the visit it belongs to.
    if (!this.sql.exec("SELECT 1 FROM pragma_table_info('activity') WHERE name='stay'").toArray().length) {
      this.sql.exec("ALTER TABLE activity ADD COLUMN place TEXT NOT NULL DEFAULT ''; ALTER TABLE activity ADD COLUMN stay INTEGER");
    }
  }

  // One short-lived marker per tab. A late playing event cannot undo a later pause.
  // Multiple tabs and moving in and out of a gathering still count as one browser.
  private listen(key:string, state:RadioPresence, now:number) {
    const {tab, where, seq}=state;
    const previous=this.sql.exec<{seq:number;home:number;room:number}>(
      'SELECT seq,home,room FROM radio WHERE key=? AND tab=?',key,tab).toArray()[0];
    if(previous && previous.seq>=seq)return;
    const first=where && !previous?.[where] && !this.sql.exec(
      'SELECT 1 FROM radio WHERE key=? AND ((?=\'home\' AND home=1) OR (?=\'room\' AND room=1)) LIMIT 1',key,where,where
    ).toArray().length;
    this.sql.exec('INSERT OR REPLACE INTO radio VALUES(?,?,?,?,?,?,?)',
      key,tab,seq,where,now,Number(where==='home'||!!previous?.home),Number(where==='room'||!!previous?.room));
    if(first)return 'radio/'+where;
  }

  // Add up the time a browser really uses the page. A hidden page or a missing signal adds nothing.
  private stay(key: string, now: number, leaving: boolean, waited: number) {
    const last=this.sql.exec<{id:number;seen:number;away:number}>(
      'SELECT id,seen,away FROM stays WHERE key=? ORDER BY id DESC LIMIT 1',key).toArray()[0];
    if(last && now-last.seen<pause){
      const passed=now-last.seen;
      this.sql.exec('UPDATE stays SET seen=?,away=?,used=used+? WHERE id=?',
        leaving && last.away ? last.seen : now,Number(leaving),last.away || passed>quiet ? 0 : passed,last.id);
      return last.id;
    }
    if(leaving)return null;
    // The time the page was already in sight before the visit counted belongs to it.
    return this.sql.exec<{id:number}>('INSERT INTO stays(key,seen,away,used) VALUES(?,?,0,?) RETURNING id',
      key,now,Math.round(Math.min(Math.max(waited,0),quiet))).one().id;
  }

  private visitor(key: string) {
    return this.sql.exec<{seen:number;channel:string}>('SELECT seen,channel FROM visitors WHERE key=?', key).toArray()[0];
  }
  // The day's data leaves a week later, whether anyone counted or only waited.
  private async expire(now: number) {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm((Math.floor(now / day) + 8) * day);
  }

  async wait(key: string, why: Waiting, channel: string, landing?: Service) {
    if (this.visitor(key)) return;
    this.sql.exec('INSERT OR REPLACE INTO waiting VALUES(?,?,?,?)', key, why, channel, landing ?? null);
    await this.expire(Date.now());
  }

  async record(key: string, origin: Origin, channel: string, action: string, radio?: RadioPresence, landing?:Service, waited=0) {
    if (!actions.has(action)) return;
    const held = this.sql.exec<{why:Waiting;channel:string;landing:Service|null}>(
      'DELETE FROM waiting WHERE key=? RETURNING why,channel,landing', key).toArray()[0];
    // What looked like a program turned out to be a person: its view counts now, at this moment.
    if (held?.why === 'program' && action !== 'view') await this.count(key, origin, held.channel, 'view', undefined, held.landing ?? undefined);
    if (action !== 'touch') await this.count(key, origin, channel, action, radio, landing, waited);
  }

  private async count(key: string, {country, place}: Origin, channel: string, action: string, radio?: RadioPresence, landing?:Service, waited=0) {
    if (!channels.has(channel)) channel = 'Other';
    const now = Date.now();
    const before = this.visitor(key);
    const stay = this.stay(key, now, action === 'leave', waited);
    if (action === 'leave') {
      this.sql.exec('UPDATE visitors SET seen=0 WHERE key=?', key);
      return;
    }
    const view = action === 'view' ? 1 : 0;
    const listening=radio ? this.listen(key,radio,now) : undefined;
    if (before && action === 'heartbeat' && !radio && now - before.seen < 25_000) return;
    this.sql.exec(`INSERT INTO visitors VALUES(?,?,?,?,?) ON CONFLICT(key)
      DO UPDATE SET seen=excluded.seen,views=views+excluded.views`, key, country, channel, now, view);
    this.sql.exec(`INSERT INTO hours VALUES(?,?,?) ON CONFLICT(hour,key)
      DO UPDATE SET views=views+excluded.views`, new Date(now).getUTCHours(), key, view);
    if (action !== 'heartbeat') {
      this.sql.exec('INSERT INTO metrics VALUES(?,1) ON CONFLICT(action) DO UPDATE SET count=count+1', action);
      if (landing) this.sql.exec('INSERT INTO metrics VALUES(?,1) ON CONFLICT(action) DO UPDATE SET count=count+1','page/'+landing);
    }
    if (listening || (action!=='heartbeat' && !action.startsWith('seen/'))) {
      const {id} = this.sql.exec<{id:number}>('INSERT INTO activity(time,action,country,place,channel,stay) VALUES(?,?,?,?,?,?) RETURNING id',
        now, listening ?? action, country, place, before?.channel ?? channel, stay).one();
      this.sql.exec('DELETE FROM activity WHERE id<=?', id - 40);
    }
    if (!before) await this.expire(now);
  }

  summary() {
    return this.sql.exec<{visitors: number;views: number}>(
      'SELECT COUNT(*) visitors, COALESCE(SUM(views),0) views FROM visitors').one();
  }
  // A listener without a country still counts. Only the counts leave this object.
  listeners() {
    const cutoff = Date.now()-quiet;
    const rows = this.sql.exec<Traffic['radio']['countries'][number]>(`SELECT COALESCE(v.country,'') AS country,COUNT(DISTINCT r.key) AS count
      FROM radio r LEFT JOIN visitors v ON v.key=r.key WHERE r.seen>? AND r.place IS NOT NULL
      GROUP BY v.country ORDER BY count DESC,v.country`,cutoff).toArray();
    return {ears:rows.filter(row=>/^[A-Z]{2}$/.test(row.country)), total:rows.reduce((n,row)=>n+row.count,0)};
  }
  report(): Traffic {
    const cutoff=Date.now()-quiet;
    const {ears:countries,total:now}=this.listeners();
    return {
      date: dateOf(Date.now()), ...this.summary(),
      online: this.sql.exec<{n:number}>('SELECT COUNT(*) n FROM visitors WHERE seen>?',cutoff).one().n,
      ...this.sql.exec<{unsure:number;programs:number}>(`SELECT COUNT(*) FILTER (WHERE why='unsure') AS unsure,
        COUNT(*) FILTER (WHERE why='program') AS programs FROM waiting`).one(),
      radio: {...this.sql.exec<Omit<Traffic['radio'],'countries'|'now'>>(`SELECT
        COUNT(DISTINCT key) FILTER (WHERE home OR room) AS today,
        COUNT(DISTINCT key) FILTER (WHERE seen>? AND place='home') AS home,
        COUNT(DISTINCT key) FILTER (WHERE seen>? AND place='room') AS room,
        COUNT(DISTINCT key) FILTER (WHERE home) AS homeToday,
        COUNT(DISTINCT key) FILTER (WHERE room) AS roomToday
        FROM radio`,cutoff,cutoff).one(), now, countries},
      countries: this.sql.exec<Traffic['countries'][number]>(
        'SELECT country,COUNT(*) visitors,SUM(seen>?) online FROM visitors GROUP BY country ORDER BY visitors DESC',cutoff).toArray(),
      referrals: this.sql.exec<Traffic['referrals'][number]>(
        'SELECT channel,COUNT(*) visitors FROM visitors GROUP BY channel ORDER BY visitors DESC').toArray(),
      hours: this.sql.exec<Traffic['hours'][number]>(
        'SELECT hour,SUM(views) views,COUNT(*) visitors FROM hours GROUP BY hour ORDER BY hour').toArray(),
      actions: this.sql.exec<Traffic['actions'][number]>('SELECT * FROM metrics ORDER BY count DESC').toArray(),
      recent: this.sql.exec<Omit<Traffic['recent'][number],'stay'> & {left:number|null;used:number|null}>(`
        SELECT a.time,a.action,a.country,a.place,a.channel,s.seen AS left,s.used FROM activity a
        LEFT JOIN stays s ON s.id=a.stay AND s.seen<=? AND a.id=(SELECT MAX(id) FROM activity WHERE stay=a.stay)
        ORDER BY a.id DESC LIMIT 25`,cutoff).toArray()
        .map(({left,used,...action})=>left===null?action:{...action,stay:{end:left,seconds:Math.round((used??0)/1000)}}),
    };
  }
  async alarm() { await this.ctx.storage.deleteAll(); }
}
