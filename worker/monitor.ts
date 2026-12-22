import { DurableObject } from 'cloudflare:workers';
import {
  emptyTotals, isOutage, minute, type Archive, type Board, type Entry, type Observation,
  type Reading, type Report, type Service, type Totals,
} from '../shared/model';
import { alertExpiry, alertText, liveUntil, nextObservation, publicObservations } from './policy';
import { interpret, sample, type FeedPauses } from './sources';
import { fetchReports } from './reports';
import { configured, notify } from './telegram';
import { invitations } from './invitations';

type Session = Totals & {
  number: number; opened: number; closed: number | null;
  services: string; reason: Entry['reason']; sealed: number;
};
type Current = { time: number; observations: Observation[] };
type Pending = { service: Service; time: number; attempts: number };

function summary(row: Session, stats: Totals = row): Entry {
  return {
    number: row.number, services: JSON.parse(row.services), opened: row.opened,
    closed: row.closed, reason: row.reason,
    guests: stats.guests, countries: stats.countries, peak: stats.peak, messages: stats.messages,
  };
}

const rehearsal = 'private-rehearsal';
const backupDelay = 100_000;
export const roomName = (number: number, test = false) => (test ? 'rehearsal-' : 'gathering-') + number;
export const monitor = (env: Env, test = false) => env.MONITOR.getByName(test ? rehearsal : 'provider-status-v1');

// One timeline coordinates overlapping outages. Message traffic never flows through this object.
export class Monitor extends DurableObject<Env> {
  private readonly sql: SqlStorage;
  private readonly test: boolean;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.test = ctx.id.equals(env.MONITOR.idFromName(rehearsal));
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS timeline (id INTEGER PRIMARY KEY, time INTEGER, observations TEXT);
        CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY, data TEXT);
        CREATE TABLE IF NOT EXISTS sessions (
          number INTEGER PRIMARY KEY, opened INTEGER NOT NULL, closed INTEGER,
          services TEXT NOT NULL, reason TEXT, sealed INTEGER NOT NULL DEFAULT 0,
          guests INTEGER DEFAULT 0, countries INTEGER DEFAULT 0, peak INTEGER DEFAULT 0,
          messages INTEGER DEFAULT 0, listeners INTEGER DEFAULT 0,
          blocked INTEGER DEFAULT 0, removed INTEGER DEFAULT 0
        );
        CREATE UNIQUE INDEX IF NOT EXISTS one_room ON sessions((1)) WHERE closed IS NULL;
        CREATE TABLE IF NOT EXISTS alerts (
          service TEXT, time INTEGER, status TEXT, attempts INTEGER DEFAULT 0, due INTEGER,
          PRIMARY KEY (service,time)
        );
        CREATE INDEX IF NOT EXISTS by_due ON alerts(status,due);
      `);
    });
  }

  private current(): Current {
    const row = this.sql.exec<{time: number; observations: string}>('SELECT time,observations FROM timeline WHERE id=1').toArray()[0];
    if (row) return { time: row.time, observations: JSON.parse(row.observations) };
    return { time: 0, observations: interpret({}, 0).map(r => nextObservation(undefined, r, 0)) };
  }

  private active(): Session | undefined {
    return this.sql.exec<Session>('SELECT * FROM sessions WHERE closed IS NULL LIMIT 1').toArray()[0];
  }

  // This method is synchronous up to the end of the transaction. Stale cron retries cannot roll time back.
  private commit(readings: Reading[], time: number) {
    const old = this.current();
    if (time <= old.time) return;
    let active = this.active();
    const previousDeadline = liveUntil(old.observations);
    const expired = active && previousDeadline <= time;
    if (expired) {
      this.sql.exec("UPDATE sessions SET closed=?,reason='unconfirmed' WHERE closed IS NULL", previousDeadline);
      active = undefined;
    }
    const observations = readings.map(reading => {
      const previous = expired ? undefined : old.observations.find(s => s.id === reading.id);
      const next = nextObservation(previous, reading, time);
      if (!this.test && next.since && !previous?.since) {
        this.sql.exec("INSERT OR IGNORE INTO alerts(service,time,status,due) VALUES(?,?,'pending',?)", next.id, time, time);
      }
      return next;
    });
    this.sql.exec('INSERT OR REPLACE INTO timeline VALUES (1,?,?)', time, JSON.stringify(observations));
    const impacted = observations.filter(s => s.since).map(s => s.id);
    if (impacted.length) {
      const prior: Service[] = active ? JSON.parse(active.services) : [];
      const names = JSON.stringify([...new Set([...prior, ...impacted])]);
      if (!active) this.sql.exec('INSERT INTO sessions(opened, services) VALUES(?,?)', time, names);
      else if (active.services !== names) this.sql.exec('UPDATE sessions SET services=? WHERE number=?', names, active.number);
    } else if (active) {
      this.sql.exec("UPDATE sessions SET closed=?,reason='restored' WHERE number=?", time, active.number);
    }
  }

  private async reconcile() {
    // Closing an unreachable room can be retried on the next tick. seal() returns the same final counters.
    const pending = this.sql.exec<Session>('SELECT * FROM sessions WHERE closed IS NOT NULL AND sealed=0 LIMIT 8').toArray();
    const tasks = pending.map(async row => {
      const totals = await this.env.ROOM.getByName(roomName(row.number, this.test)).seal();
      this.sql.exec(`UPDATE sessions SET sealed=1, guests=?,countries=?,peak=?,messages=?,listeners=?,blocked=?,removed=?
        WHERE number=?`, totals.guests, totals.countries, totals.peak, totals.messages,
        totals.listeners, totals.blocked, totals.removed, row.number);
    });
    const room = this.active();
    if (room) tasks.push(this.env.ROOM.getByName(roomName(room.number, this.test)).renew(room.number, liveUntil(this.current().observations)));
    await Promise.all(tasks);
  }

  private async sendPending() {
    // Claim before I/O, retain a short private audit trail, never store the token or request URL.
    this.sql.exec("UPDATE alerts SET status='uncertain' WHERE status='sending' AND due<?", Date.now() - 2 * minute);
    const alerts = this.sql.exec<Pending>("SELECT service,time,attempts FROM alerts WHERE status='pending' AND due<=? ORDER BY time LIMIT 12", Date.now()).toArray();
    for (const alert of alerts) {
      const now = Date.now();
      const service = this.current().observations.find(s => s.id === alert.service);
      if (!service || service.since !== alert.time || now - alert.time > alertExpiry) {
        this.sql.exec("UPDATE alerts SET status='expired' WHERE service=? AND time=? AND status='pending'", alert.service, alert.time);
        continue;
      }
      if (!isOutage(service.state)) continue;
      const claimed = this.sql.exec(`UPDATE alerts SET status='sending',attempts=attempts+1,due=?
        WHERE service=? AND time=? AND status='pending' AND due<=?`, now, alert.service, alert.time, now);
      if (!claimed.rowsWritten) continue;
      const result = await notify(this.env, alertText(service));
      const status = result.status === 'retry' ? (alert.attempts < 4 ? 'pending' : 'failed') : result.status;
      const due = result.status === 'retry' ? now + result.after : 0;
      this.sql.exec('UPDATE alerts SET status=?,due=? WHERE service=? AND time=?', status, due, alert.service, alert.time);
    }
  }

  feedPauses(): FeedPauses {
    return this.ctx.storage.kv.get<FeedPauses>('feed-pauses') ?? {};
  }

  async apply(readings: Reading[], time: number, pauses:FeedPauses = {}) {
    this.ctx.storage.transactionSync(() => {
      this.commit(readings, time);
      // Cron and the backup alarm share the same deadlines, even after eviction.
      // A late tick cannot shorten a provider's wait.
      const current = this.feedPauses();
      let changed = false;
      for (const [host,until] of Object.entries(pauses)) {
        if (until <= Date.now() || until <= (current[host] ?? 0)) continue;
        current[host] = until;
        changed = true;
      }
      if (changed) this.ctx.storage.kv.put('feed-pauses', current);
    });
    await Promise.all([
      this.reconcile(), this.test ? undefined : this.sendPending(),
      this.test ? undefined : this.armBackup(),
    ]);
    if(!this.test && readings.some(s=>isOutage(s.state)) && this.gate()){
      this.ctx.waitUntil(invitations(this.env).notify().catch(()=>console.warn('invitation_check_failed')));
    }
  }

  // One alarm per public timeline. Every cron check pushes it back, so a missed
  // cron or delayed trigger registration can never depend on someone loading a page.
  private async armBackup() {
    if (this.test) return;
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, this.current().time + backupDelay));
  }

  async alarm() {
    if (this.test) return;
    const now = Date.now();
    if (now - this.current().time < backupDelay) return this.armBackup();
    // Re-arm before I/O, even if an upstream call or a subsequent RPC fails.
    await this.ctx.storage.setAlarm(now + backupDelay);
    const {readings,mistralSummary,pauses}=await sample(this.feedPauses());
    await Promise.all([
      this.apply(readings,now,pauses),
      fetchReports(mistralSummary,pauses).then(rows => this.storeReports(rows)),
    ]);
  }

  storeReports(reports: Report[]) {
    if (reports.length) this.sql.exec('INSERT OR REPLACE INTO reports VALUES (1,?)', JSON.stringify(reports));
  }

  reports(): Report[] {
    const row = this.sql.exec<{data: string}>('SELECT data FROM reports WHERE id=1').toArray()[0];
    return row ? JSON.parse(row.data) : [];
  }

  gate() {
    const active = this.active();
    if (!active) return null;
    const until = liveUntil(this.current().observations);
    return until > Date.now() ? { number: active.number, until } : null;
  }

  // Used by MCP. No guest lookup, statistics, backup scheduling or writes.
  snapshot() {
    const {time,observations}=this.current();
    const now=Date.now();
    const room=liveUntil(observations)>now?this.active()?.number??null:null;
    return {checkedAt:time||null,services:publicObservations(observations,time,now),room,roomOpen:!!room};
  }

  async board(): Promise<Board> {
    const current = this.current();
    if (!this.test && Date.now() - current.time > backupDelay && await this.ctx.storage.getAlarm() === null) {
      await this.armBackup();
    }
    const services = publicObservations(current.observations, current.time, Date.now());
    const row = this.active();
    const last = this.sql.exec<Session>('SELECT * FROM sessions WHERE closed IS NOT NULL ORDER BY number DESC LIMIT 1').toArray()[0];
    const count = this.sql.exec<{n:number}>('SELECT COALESCE(MAX(number),0) AS n FROM sessions').one().n;
    let active: Board['active'] = null;
    if (row && liveUntil(services) > Date.now()) {
      const stats = await this.env.ROOM.getByName(roomName(row.number, this.test)).stats();
      active = { ...summary(row, stats), online: stats.online };
    }
    return { checkedAt: current.time || null, services, count, active, last: last ? summary(last) : null };
  }

  history(before: number): Archive {
    const rows = this.sql.exec<Session>('SELECT * FROM sessions WHERE number<? AND closed IS NOT NULL ORDER BY number DESC LIMIT 21', before).toArray();
    return { entries: rows.slice(0,20).map(row => summary(row)), next: rows.length > 20 ? rows[19].number : null };
  }

  report() {
    const totals = this.sql.exec<Totals>(`SELECT SUM(guests) guests,MAX(peak) peak,SUM(messages) messages,
      SUM(listeners) listeners,SUM(blocked) blocked,SUM(removed) removed,MAX(countries) countries
      FROM sessions WHERE closed IS NOT NULL HAVING COUNT(*)>0`).toArray()[0] ?? emptyTotals();
    const events = this.sql.exec<Pending & {status: string}>('SELECT service,time,attempts,status FROM alerts ORDER BY time DESC LIMIT 16').toArray();
    return { totals, telegram: { configured: configured(this.env), events } };
  }
}
