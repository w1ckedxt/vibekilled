import {DurableObject} from 'cloudflare:workers';
import {isOutage, maxAge, minute, services, type Choice, type Observation} from '../shared/model';
import {sign, equal} from './auth';
import {verification,invitation,ownerNotice,readAddress,sealAddress} from './mail';

const day=1440*minute;
export const invitations=(env:Env)=>env.INVITES.getByName('opt-in-v1');
type Recipient={key:string;address:ArrayBuffer;choice:Choice;nonce:string;confirmed:number;lastRoom:number};
type Pending={key:string;address:ArrayBuffer;choice:Choice;created:number;nonce:string};
type Outcome='accepted'|'limited'|'failed';
const nonce=()=>crypto.randomUUID().replaceAll('-','');
const batch=6;
const noticeRetry=30*minute;
const throttlePause=10_000;
// Cloudflare puts the reason of a refused email in `code`.
const refusal=(error:unknown)=>error instanceof Error&&'code' in error?error.code:undefined;

// Only the authenticated mailbox owner can replace the current choice. No relation
// to the identity used in the room, or to the daily traffic database.
export class Invitations extends DurableObject<Env> {
  private sql:SqlStorage;
  constructor(ctx:DurableObjectState,env:Env){
    super(ctx,env);
    this.sql=ctx.storage.sql;
    // Right after the upgrade the alarm reports anyone who joined in the last day.
    if(this.prepare())void ctx.blockConcurrencyWhile(()=>ctx.storage.setAlarm(Date.now()));
  }
  protected prepare(){
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS pending(key TEXT PRIMARY KEY, address BLOB, choice TEXT, token TEXT UNIQUE, created INTEGER, nonce TEXT);
      CREATE INDEX IF NOT EXISTS verifications_by_date ON pending(created);
      CREATE TABLE IF NOT EXISTS recipients(key TEXT PRIMARY KEY, address BLOB, choice TEXT, confirmed INTEGER,
        nonce TEXT UNIQUE, lastRoom INTEGER DEFAULT 0);
      CREATE INDEX IF NOT EXISTS by_invitation ON recipients(lastRoom,choice,confirmed);
      CREATE TABLE IF NOT EXISTS totals(day INTEGER PRIMARY KEY, requested INTEGER DEFAULT 0, confirmed INTEGER DEFAULT 0,
        invited INTEGER DEFAULT 0, failed INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS tally(choice TEXT PRIMARY KEY, invited INTEGER DEFAULT 0, gone INTEGER DEFAULT 0);
    `);
    // Added on 23 December 2026: the first confirmation, and whether Thomas heard about it.
    const upgrade=!this.sql.exec("SELECT 1 FROM pragma_table_info('recipients') WHERE name='joined'").toArray().length;
    if(upgrade){
      this.sql.exec('ALTER TABLE recipients ADD COLUMN joined INTEGER; ALTER TABLE recipients ADD COLUMN told INTEGER DEFAULT 0');
    }
    this.sql.exec('UPDATE recipients SET joined=confirmed WHERE joined IS NULL');
    return upgrade;
  }
  private cleanup(){
    this.sql.exec('DELETE FROM pending WHERE created<=?',Date.now()-day);
    this.sql.exec('DELETE FROM totals WHERE day<?',Math.floor(Date.now()/day)-7);
  }
  private count(field:'requested'|'confirmed'|'invited'|'failed'){
    this.sql.exec('INSERT INTO totals(day,'+field+') VALUES(?,1) ON CONFLICT(day) DO UPDATE SET '+field+'='+field+'+1',
      Math.floor(Date.now()/day));
  }
  // Kept for good, unlike the totals per day.
  private bump(choice:Choice,field:'invited'|'gone'){
    this.sql.exec('INSERT INTO tally(choice,'+field+') VALUES(?,1) ON CONFLICT(choice) DO UPDATE SET '+field+'='+field+'+1',choice);
  }
  private remove(id:string){
    for(const {choice} of this.sql.exec<{choice:Choice}>('DELETE FROM recipients WHERE nonce=? RETURNING choice',id))this.bump(choice,'gone');
  }
  private async schedule(when:number){
    const alarm=await this.ctx.storage.getAlarm();
    if(alarm===null||alarm>when)await this.ctx.storage.setAlarm(when);
  }
  private async armCleanup(){
    const next=this.sql.exec<{n:number|null}>('SELECT MIN(created) n FROM pending').one().n;
    if(next!==null)await this.schedule(next+day);
  }
  protected async deliver(message:EmailMessageBuilder){
    await this.env.EMAIL.send(message);
  }
  async request(email:string,choice:Choice):Promise<Outcome>{
    const key=await sign(this.env,'subscriber:'+email);
    const raw=nonce()+nonce();
    const [address,token]=await Promise.all([sealAddress(this.env,email,key),sign(this.env,'confirm:'+raw)]);
    const now=Date.now();
    this.cleanup();
    // Public responses do not disclose whether the address is on the list.
    if(this.sql.exec('SELECT 1 FROM pending WHERE key=? AND created>?',key,now-30*minute).toArray().length)return 'accepted';
    const existing=this.sql.exec<{choice:Choice;nonce:string}>('SELECT choice,nonce FROM recipients WHERE key=?',key).toArray()[0];
    if(existing?.choice===choice)return 'accepted';
    if(this.sql.exec('SELECT 1 FROM totals WHERE day=? AND requested>=100',Math.floor(now/day)).toArray().length)return 'limited';
    const id=existing?.nonce??nonce();
    this.sql.exec('INSERT OR REPLACE INTO pending(key,address,choice,token,created,nonce) VALUES(?,?,?,?,?,?)',key,address,choice,token,now,id);
    this.count('requested');
    await this.armCleanup();
    try{
      const unsubscribe=id+await sign(this.env,'leave:'+id);
      await this.deliver(verification(email,choice,raw,unsubscribe));
      return 'accepted';
    }catch{
      this.sql.exec('DELETE FROM pending WHERE token=?',token);
      this.count('failed');
      return 'failed';
    }
  }
  async confirm(raw:string) {
    const token=await sign(this.env,'confirm:'+raw);
    const accepted=this.ctx.storage.transactionSync(()=>{
      const now=Date.now();
      const p=this.sql.exec<Pending>('DELETE FROM pending WHERE token=? RETURNING key,address,choice,created,nonce',token).toArray()[0];
      if(!p||now-p.created>=day)return false;
      this.sql.exec(`INSERT INTO recipients(key,address,choice,confirmed,nonce,joined,told) VALUES(?,?,?,?,?,?,0)
        ON CONFLICT(key) DO UPDATE SET choice=excluded.choice,confirmed=excluded.confirmed,address=excluded.address`,
        p.key,p.address,p.choice,now,p.nonce,now);
      this.count('confirmed');
      return true;
    });
    // The alarm sends the notice, so a mail problem never reaches the subscriber's page.
    if(accepted&&this.untold().length)await this.schedule(Date.now());
    return accepted;
  }
  private untold(){
    return this.sql.exec<{key:string;time:number;choice:Choice}>(
      'SELECT key,joined time,choice FROM recipients WHERE told=0 AND joined>? ORDER BY joined',Date.now()-day).toArray();
  }
  private active(){
    return this.sql.exec<{n:number}>('SELECT COUNT(*) n FROM recipients').one().n;
  }
  // One email for everyone who joined since the last one. A failed send is tried again
  // for a day: a double notice to the owner beats a missing one.
  private async tellOwner(){
    const signups=this.untold();
    if(!signups.length||!this.env.OWNER_EMAIL)return;
    try{
      await this.deliver(ownerNotice(this.env.OWNER_EMAIL,signups,this.active()));
      for(const {key} of signups)this.sql.exec('UPDATE recipients SET told=1 WHERE key=?',key);
    }catch{
      this.count('failed');
      await this.schedule(Date.now()+noticeRetry);
    }
  }
  async unsubscribe(raw:string) {
    const id=raw.slice(0,32);
    if(!await equal(raw.slice(32),await sign(this.env,'leave:'+id)))return false;
    this.ctx.storage.transactionSync(()=>{
      this.sql.exec('DELETE FROM pending WHERE nonce=?',id);
      this.remove(id);
    });
    return true;
  }
  report(){
    const today=this.sql.exec<{requested:number;confirmed:number;invited:number;failed:number}>(
      'SELECT requested,confirmed,invited,failed FROM totals WHERE day=?',Math.floor(Date.now()/day)).toArray()[0];
    return {active:this.active(),
      pending:this.sql.exec<{n:number}>('SELECT COUNT(*) n FROM pending WHERE created>?',Date.now()-day).one().n,
      invited:today?.invited??0,failed:today?.failed??0,
      latest:this.sql.exec<{time:number;choice:Choice}>('SELECT joined time,choice FROM recipients ORDER BY joined DESC LIMIT 10').toArray(),
      groups:this.groups()};
  }
  private groups(){
    const active=new Map(this.sql.exec<{choice:Choice;n:number}>('SELECT choice,COUNT(*) n FROM recipients GROUP BY choice').toArray().map(r=>[r.choice,r.n]));
    const kept=new Map(this.sql.exec<{choice:Choice;invited:number;gone:number}>('SELECT choice,invited,gone FROM tally').toArray().map(r=>[r.choice,r]));
    return (['all',...services] as Choice[]).map(choice=>({choice,active:active.get(choice)??0,
      invited:kept.get(choice)?.invited??0,gone:kept.get(choice)?.gone??0}));
  }

  private candidates(number:number, affected:Observation[]) {
    const where=affected.map(()=>"((choice=? OR choice='all') AND confirmed<=?)").join(' OR ');
    return this.sql.exec<Recipient>(
      'SELECT key,address,choice,nonce,confirmed,lastRoom FROM recipients WHERE lastRoom<? AND ('+where+') ORDER BY confirmed LIMIT ?',
      number,...affected.flatMap(s=>[s.id,s.since!]),batch+1).toArray();
  }
  private async dispatch(recipient:Recipient,number:number,affected:Observation[]){
    const match=affected.find(s=>(recipient.choice==='all'||recipient.choice===s.id)&&recipient.confirmed<=s.since!);
    if(!match)return;
    try{
      const [email,signature]=await Promise.all([
        readAddress(this.env,recipient.address,recipient.key),sign(this.env,'leave:'+recipient.nonce),
      ]);
      // Claim once before delivery, rechecking subscription after the asynchronous work.
      // An uncertain send is never retried automatically. A rate limit is certain: nothing left.
      const claimed=this.sql.exec('UPDATE recipients SET lastRoom=? WHERE key=? AND nonce=? AND confirmed=? AND lastRoom<?',
        number,recipient.key,recipient.nonce,recipient.confirmed,number);
      if(!claimed.rowsWritten)return;
      await this.deliver(invitation(email,match,recipient.nonce+signature));
      this.count('invited');
      this.bump(recipient.choice,'invited');
    }catch(error){
      this.count('failed');
      const reason=refusal(error);
      if(reason==='E_RECIPIENT_SUPPRESSED')this.remove(recipient.nonce);
      if(reason==='E_RATE_LIMIT_EXCEEDED'){
        this.sql.exec('UPDATE recipients SET lastRoom=? WHERE nonce=? AND lastRoom=?',recipient.lastRoom,recipient.nonce,number);
        await this.schedule(Date.now()+throttlePause);
      }
    }
  }
  async notify(){
    if(!this.sql.exec('SELECT 1 FROM recipients LIMIT 1').toArray().length)return;
    const board=await this.env.MONITOR.getByName('provider-status-v1').snapshot();
    const now=Date.now();
    if(!board.room||!board.checkedAt||now-board.checkedAt>maxAge)return;
    const number=board.room;
    const affected=board.services.filter(s=>s.since && isOutage(s.state)&&now-s.since<10*minute);
    if(!affected.length)return;
    const rows=this.candidates(number,affected);
    if(rows.length>batch)await this.schedule(now+3000);
    await Promise.all(rows.slice(0,batch).map(row=>this.dispatch(row,number,affected)));
  }
  async alarm(){
    this.cleanup();
    await this.armCleanup();
    await this.tellOwner();
    await this.notify();
  }
}
