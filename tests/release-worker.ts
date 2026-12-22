// Temporary release-check entrypoint only. Production is worker/index.ts.
// The normal monitor keeps running in parallel. No control endpoint, no public events.
import handler from '../worker/index';
import { monitor } from '../worker/monitor';
import { minute } from '../shared/model';
import { simulated } from './simulation';
export { Monitor, Gathering, Visits, Invitations } from '../worker/index';

export default {
  fetch: handler.fetch,
  async scheduled(controller: ScheduledController, env: Env & {REHEARSAL_AT:string}) {
    const time = controller.scheduledTime;
    const turn = Math.floor((time - Number(env.REHEARSAL_AT)) / minute);
    await Promise.all([
      handler.scheduled(controller,env),
      turn >= 0 && turn < 8
        ? monitor(env, true).apply(simulated(time, turn === 1 || turn === 2), time)
        : undefined,
    ]);
  },
};
