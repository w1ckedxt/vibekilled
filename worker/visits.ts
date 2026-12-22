import { DurableObject } from 'cloudflare:workers';
import { type Traffic, type RadioPresence, type Service, minute } from '../shared/model';
import { projects } from '../shared/projects';

export const day = 86_400_000;
export const dateOf = (time: number) => new Date(time).toISOString().slice(0, 10);
export const visits = (env: Env, time: number) => env.VISITS.getByName('day/' + dateOf(time));
export const actions = new Set<string>([
  'view', 'inspect', 'history', 'help', 'share', 'heartbeat', 'leave',
  ...projects.flatMap(p => ['seen/' + p.id, 'click/' + p.id]),
]);
const channels = new Set(['Reddit','X','Google','Lifthill','Web Is Wild','Direct','Other',
  'Bing','DuckDuckGo','ChatGPT','Claude','Gemini','Perplexity','Copilot','Invitation']);

// Each day has its own salted identities. The admin receives aggregates and an anonymous event feed.
export class Visits extends DurableObject<Env> {
  private readonly sql: SqlStorage;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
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
      `);
    });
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

  async record(key: string, country: string, channel: string, action: string, radio?: RadioPresence, landing?:Service) {
    if (!actions.has(action)) return;
    if (!channels.has(channel)) channel = 'Other';
    const now = Date.now();
    const before = this.sql.exec<{seen:number;channel:string}>('SELECT seen,channel FROM visitors WHERE key=?', key).toArray()[0];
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
      const {id} = this.sql.exec<{id:number}>('INSERT INTO activity(time,action,country,channel) VALUES(?,?,?,?) RETURNING id',
        now, listening ?? action, country, before?.channel ?? channel).one();
      this.sql.exec('DELETE FROM activity WHERE id<=?', id - 40);
    }
    if (!before && (await this.ctx.storage.getAlarm()) === null) {
      await this.ctx.storage.setAlarm((Math.floor(now / day) + 8) * day);
    }
  }

  summary() {
    return this.sql.exec<{visitors: number;views: number}>(
      'SELECT COUNT(*) visitors, COALESCE(SUM(views),0) views FROM visitors').one();
  }
  report(): Traffic {
    const cutoff=Date.now()-1.5*minute;
    return {
      date: dateOf(Date.now()), ...this.summary(),
      online: this.sql.exec<{n:number}>('SELECT COUNT(*) n FROM visitors WHERE seen>?',cutoff).one().n,
      radio: this.sql.exec<Traffic['radio']>(`SELECT
        COUNT(DISTINCT key) FILTER (WHERE home OR room) AS today,
        COUNT(DISTINCT key) FILTER (WHERE seen>? AND place IS NOT NULL) AS now,
        COUNT(DISTINCT key) FILTER (WHERE seen>? AND place='home') AS home,
        COUNT(DISTINCT key) FILTER (WHERE seen>? AND place='room') AS room,
        COUNT(DISTINCT key) FILTER (WHERE home) AS homeToday,
        COUNT(DISTINCT key) FILTER (WHERE room) AS roomToday
        FROM radio`,cutoff,cutoff,cutoff).one(),
      countries: this.sql.exec<Traffic['countries'][number]>(
        'SELECT country,COUNT(*) visitors,SUM(seen>?) online FROM visitors GROUP BY country ORDER BY visitors DESC',cutoff).toArray(),
      referrals: this.sql.exec<Traffic['referrals'][number]>(
        'SELECT channel,COUNT(*) visitors FROM visitors GROUP BY channel ORDER BY visitors DESC').toArray(),
      hours: this.sql.exec<Traffic['hours'][number]>(
        'SELECT hour,SUM(views) views,COUNT(*) visitors FROM hours GROUP BY hour ORDER BY hour').toArray(),
      actions: this.sql.exec<Traffic['actions'][number]>('SELECT * FROM metrics ORDER BY count DESC').toArray(),
      recent: this.sql.exec<Traffic['recent'][number]>(
        'SELECT time,action,country,channel FROM activity ORDER BY id DESC LIMIT 25').toArray(),
    };
  }
  async alarm() { await this.ctx.storage.deleteAll(); }
}
