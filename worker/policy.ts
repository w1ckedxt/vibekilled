import { isOutage, maxAge, minute, roomTimeout, titles, type Observation, type Reading } from '../shared/model';
import { serviceUrl } from '../shared/services';

export const nextObservation = (old: Observation | undefined, reading: Reading, time: number): Observation => {
  const unknown = reading.signals.some(signal => signal.state === 'unknown') || reading.state === 'unknown';
  const base = {
    ...reading,
    lastGood: unknown ? old?.lastGood ?? null : time,
    lastCompleteState: unknown ? old?.lastCompleteState : reading.state,
  };
  if (isOutage(reading.state)) return {
    ...base, since: old?.since ?? time, confirmedAt: time, recoveringAt: null,
  };
  if (old?.since && old.confirmedAt && time - old.confirmedAt < roomTimeout) {
    // A feed error cannot prove recovery. Two separate healthy rounds avoid flapping.
    if (unknown) return { ...base, since: old.since, confirmedAt: old.confirmedAt, recoveringAt: null };
    if (!old.recoveringAt || time - old.recoveringAt < 40_000) {
      return { ...base, since: old.since, confirmedAt: old.confirmedAt, recoveringAt: old.recoveringAt ?? time };
    }
  }
  return { ...base, since: null, confirmedAt: null, recoveringAt: null };
};

export function publicObservations(items: Observation[], checked: number, now: number): Observation[] {
  return items.map(item => {
    if (now - checked <= maxAge) return item;
    return {
      ...item, state: 'unknown',
      since: now - (item.confirmedAt ?? 0) >= roomTimeout ? null : item.since,
      signals: item.signals.map(s => ({ ...s, state: 'unknown' })), recoveringAt: null,
    };
  });
}

export const liveUntil = (items: Observation[]) =>
  Math.max(0, ...items.map(item => item.since && item.confirmedAt ? item.confirmedAt + roomTimeout : 0));

export function alertText(service: Observation) {
  const affected = service.signals.filter(s => isOutage(s.state));
  const scope = affected.map(s => s.name).join(', ');
  const severity = service.state === 'partial' ? 'Gedeeltelijke uitval' : 'Grote storing';
  return [
    titles[service.id] + ' is down, post!',
    severity + (scope ? ' · ' + scope : ''),
    serviceUrl(service.id),
    ...new Set(affected.map(s => s.source)),
  ].join('\n');
}

export const alertExpiry = 15 * minute;
