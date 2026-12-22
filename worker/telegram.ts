import { readJson, record } from './http';
import { minute } from '../shared/model';

type Config = Pick<Env, 'TELEGRAM_BOT_TOKEN' | 'TELEGRAM_CHAT_ID'>;
export function configured(env: Config) {
  // OutreachEngine has a group too. This integration is private, never a group or channel.
  return Boolean(env.TELEGRAM_BOT_TOKEN && /^[1-9]\d+$/.test(env.TELEGRAM_CHAT_ID));
}

// Privileged read-only check. Never expose a chat profile, bot name or credential.
export async function checkChannel(env: Config) {
  if (!configured(env)) return false;
  try {
    const res = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/getChat', {
      method:'POST', redirect:'manual', signal:AbortSignal.timeout(6000),
      headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:env.TELEGRAM_CHAT_ID}),
    });
    const data=await readJson(res,65_536);
    return res.ok && record(data) && data.ok===true && record(data.result)
      && data.result.type==='private' && String(data.result.id)===env.TELEGRAM_CHAT_ID;
  } catch {
    return false;
  }
}

export type Delivery = { status: 'sent' | 'unconfigured' | 'rejected' | 'uncertain' } |
  { status: 'retry'; after: number };

export async function notify(env: Config, text: string): Promise<Delivery> {
  if (!configured(env)) return { status: 'unconfigured' };
  try {
    const res = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(7000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, link_preview_options: { is_disabled: true } }),
    });
    if (res.status >= 500) {
      await res.body?.cancel();
      return { status: 'retry', after: minute };
    }
    const body = await readJson(res, 65_536);
    if (res.ok && record(body) && body.ok === true) return { status: 'sent' };
    if (res.status === 429) {
      const seconds = record(body) && record(body.parameters) ? Number(body.parameters.retry_after) : 0;
      return { status: 'retry', after: Math.max(minute, Number.isFinite(seconds) ? seconds * 1000 : 0) };
    }
    return { status: 'rejected' };
  } catch {
    // There is no idempotency key on sendMessage. A lost acknowledgement mustn't spam the chat.
    return { status: 'uncertain' };
  }
}
