import { type Feeds, interpret, products } from '../worker/sources';

// Exercise the real parsers using Statuspage and Google payloads. The only anomaly
// is one component of the Claude feed. No room, counter or Telegram call is forced.
export function simulated(time: number, partial: boolean) {
  const sources: Feeds = {};
  for (const [feed,id] of Object.values(products).flat()) {
    if (feed === 'workspace' || feed === 'cloud') {
      sources[feed] = [{begin:'2025-01-01T00:00:00Z',end:'2025-01-01T01:00:00Z',service_key:id}];
    } else {
      const data = (sources[feed] ??= {components:[]}) as {components: unknown[]};
      data.components.push({id,status:partial && id==='rwppv331jlwc' ? 'partial_outage' : 'operational'});
    }
  }
  return interpret(sources,time);
}
