import { equal } from './auth';
import { json } from './http';
import { monitor } from './monitor';
import { lastWeek, visits } from './visits';
import { invitations } from './invitations';

// The studio wall reads the totals with a key of its own that opens nothing else and changes nothing.
// No conversation, guest, address, report or incident text leaves here.
export async function wall(req: Request, env: Env) {
  const key = /^Bearer ([A-Za-z0-9_-]{43,128})$/.exec(req.headers.get('authorization') ?? '')?.[1] ?? '';
  if (!await equal(key, env.WALL_KEY)) return json({error: 'Access denied.'}, 401);
  const now = Date.now();
  const [{checkedAt, count, services, active}, traffic, {latest, groups, ...mail}, week] = await Promise.all([
    monitor(env).board(), visits(env, now).report(), invitations(env).report(), lastWeek(env, now),
  ]);
  return json({
    board: {checkedAt, count, active: active && {opened: active.opened, online: active.online},
      services: services.map(({id, state, recoveringAt}) => ({id, state, recoveringAt}))},
    traffic, week, mail: {active: mail.active, pending: mail.pending, invited: mail.invited, latest, groups},
  });
}
