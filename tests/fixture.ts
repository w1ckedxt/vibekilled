// Test entrypoint only. Wrangler deploys worker/index.ts and has no simulation route.
import service from '../worker/index';
import { monitor, roomName } from '../worker/monitor';
import { simulated } from './simulation';
import { interpret } from '../worker/sources';
import { type Health } from '../shared/model';
import { Invitations as Mailbox } from '../worker/invitations';
import { Visits as Counter, visits } from '../worker/visits';
export { Monitor, Gathering } from '../worker/index';
export class Visits extends Counter {
  // Let time pass for the visits of today.
  rewind(ms:number){
    if(this.env.TELEGRAM_BOT_TOKEN!=='unit-test-only')throw Error('Local test only');
    this.ctx.storage.sql.exec('UPDATE stays SET seen=seen-?',ms);
    this.ctx.storage.sql.exec('UPDATE visitors SET seen=seen-? WHERE seen>0',ms);
    this.ctx.storage.sql.exec('UPDATE activity SET time=time-?',ms);
  }
  // The activity table as it was before 23 December 2026, with one action in it.
  restoreOldActivity(){
    if(this.env.TELEGRAM_BOT_TOKEN!=='unit-test-only')throw Error('Local test only');
    this.ctx.storage.sql.exec(`DROP TABLE activity;
      CREATE TABLE activity(id INTEGER PRIMARY KEY, time INTEGER, action TEXT, country TEXT, channel TEXT);
      INSERT INTO activity(time,action,country,channel) VALUES(1766000000000,'view','NL','Direct')`);
    this.prepare();
    this.prepare();
  }
}
export class Invitations extends Mailbox {
  expireLocalRequests(){
    if(this.env.TELEGRAM_BOT_TOKEN!=='unit-test-only')throw Error('Local test only');
    this.ctx.storage.sql.exec('UPDATE pending SET created=?',Date.now()-86400_001);
  }
  // The list as it was before 23 December 2026, with one confirmed address on it.
  restoreOldList(){
    if(this.env.TELEGRAM_BOT_TOKEN!=='unit-test-only')throw Error('Local test only');
    this.ctx.storage.sql.exec(`DROP TABLE recipients;
      CREATE TABLE recipients(key TEXT PRIMARY KEY, address BLOB, choice TEXT, confirmed INTEGER, nonce TEXT UNIQUE, lastRoom INTEGER DEFAULT 0);
      INSERT INTO recipients(key,choice,confirmed,nonce) VALUES('earlier','claude',1766000000000,'n')`);
    this.prepare();
    this.prepare();
  }
  async wake(){
    if(this.env.TELEGRAM_BOT_TOKEN!=='unit-test-only')throw Error('Local test only');
    const planned=await this.ctx.storage.getAlarm();
    await this.alarm();
    return planned;
  }
  protected override async deliver(message:EmailMessageBuilder){
    if(this.env.TELEGRAM_BOT_TOKEN!=='unit-test-only')throw Error('Local test only');
    // Validate the actual local Cloudflare binding too, then make the message available to the tests.
    await super.deliver(message);
    const r=await fetch('https://mail.test/outbox',{method:'POST',body:JSON.stringify(message)});
    if(!r.ok)throw Object.assign(Error('Simulated mail failure'),{code:await r.text()});
  }
}
export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(req.url);
    if (url.pathname === '/_expire-confirmations') {
      await (env.INVITES as DurableObjectNamespace<Invitations>).getByName('opt-in-v1').expireLocalRequests();
      return Response.json({ok:true});
    }
    if (url.pathname === '/_pass') {
      const counter=visits(env,Date.now()) as DurableObjectStub<Visits>;
      if(url.searchParams.has('old'))await counter.restoreOldActivity();
      else await counter.rewind(Number(url.searchParams.get('ms')));
      return Response.json({ok:true});
    }
    if (url.pathname === '/_old-list') {
      await (env.INVITES as DurableObjectNamespace<Invitations>).getByName('opt-in-v1').restoreOldList();
      return Response.json({ok:true});
    }
    if (url.pathname === '/_wake-invitations') {
      return Response.json(await (env.INVITES as DurableObjectNamespace<Invitations>).getByName('opt-in-v1').wake());
    }
    if (url.pathname === '/_pause') {
      const m = monitor(env);
      const now = Number(url.searchParams.get('at'));
      if(now) await m.apply(simulated(now,false),now,{'https://status.mistral.ai':Number(url.searchParams.get('until'))});
      return Response.json(await m.feedPauses());
    }
    if (url.pathname === '/_rehearsal') {
      const now = Number(url.searchParams.get('at'));
      await monitor(env,true).apply(simulated(now, url.searchParams.has('partial')), now);
      return Response.json(await monitor(env,true).board());
    }
    if (url.pathname === '/_sample') {
      const t = Number(url.searchParams.get('at')) || Date.now();
      const readings = interpret({},t).map(({id,signals}) => {
        const state = (url.searchParams.get(id) || 'up') as Health;
        return {id,state,signals: signals.map(s => ({ ...s, state }))};
      });
      await monitor(env).apply(readings, t);
      return Response.json(await monitor(env).board());
    }
    if (url.pathname === '/_review') {
      const n = Number(url.searchParams.get('n'));
      return Response.json(await env.ROOM.getByName(roomName(n)).review());
    }
    return service.fetch(req,env,ctx);
  }
};
