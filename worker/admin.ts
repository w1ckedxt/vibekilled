import { cookie, equal, network, session } from './auth';
import { json, readJson, record } from './http';
import { monitor, roomName } from './monitor';
import { dateOf, day, visits } from './visits';
import { checkChannel } from './telegram';
import { invitations } from './invitations';
import type { AdminData } from '../shared/model';

const ownSeconds = 365 * day / 1000;

export async function admin(req: Request, env: Env, url: URL) {
  const post = req.method === 'POST';
  const path = url.pathname;
  if (post && path === '/api/admin/login') {
    if (!(await env.LOGIN_LIMIT.limit({ key: network(req) })).success) return json({error: 'Try again in a minute.'}, 429);
    if (!await equal(req.headers.get('x-admin-token') ?? '', env.ADMIN_TOKEN)) return json({error: 'Access denied.'},401);
    return json({ok: true}, 200, { 'set-cookie': await cookie(req, env, 'admin', 8 * 3600) });
  }
  if (post && path === '/api/admin/logout') return json({ok: true}, 200, { 'set-cookie': await cookie(req, env, 'admin', 0) });
  if (!await session(req, env, 'admin')) return json({error: 'Sign in.'},401);
  if (post && path === '/api/admin/check-telegram') {
    if (!(await env.LOGIN_LIMIT.limit({key:'channel/'+network(req)})).success) return json({error:'Try later'},429);
    return json({ok:await checkChannel(env)});
  }
  if (post && path === '/api/admin/moderate') {
    const body = await readJson(req, 256);
    if (!record(body) || typeof body.id !== 'number' || typeof body.mute !== 'boolean') return json({error:'Invalid request.'},400);
    const gate = await monitor(env).gate();
    if (!gate || body.room !== gate.number) return json({error:'Room closed.'},409);
    const ok = await env.ROOM.getByName(roomName(gate.number)).moderateLine(body.id, body.mute);
    return json({ok}, ok ? 200 : 404);
  }
  if (req.method !== 'GET' || path !== '/api/admin/stats') return json({ error: 'Not found' },404);
  const now = Date.now(), m = monitor(env);
  const [board, report, traffic, mail, week] = await Promise.all([
    m.board(), m.report(), visits(env,now).report(), invitations(env).report(),
    Promise.all(Array.from({length: 7}, async (_, i) => {
      const t = now - (6-i)*day;
      return {date: dateOf(t), ...await visits(env,t).summary()};
    })),
  ]);
  const current = board.active ? await env.ROOM.getByName(roomName(board.active.number)).review() : null;
  const data: AdminData = { board, current, ...report, traffic, mail, week };
  // Not set at sign-in: the studio dashboard reads the admin cookie from that response.
  const mark = await session(req,env,'own') ? undefined : {'set-cookie': await cookie(req,env,'own',ownSeconds)};
  return json(data,200,mark);
}
