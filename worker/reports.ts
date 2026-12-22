import { type Report } from '../shared/model';
import { readJson, record } from './http';
import type { FeedPauses } from './sources';

// Vendor incident history is informative only. It cannot change the gate or guest counts.
const vendors = [
  ['OpenAI', 'https://status.openai.com', /chatgpt|codex|conversations|responses api|chat completions|agents api/i],
  ['Claude', 'https://status.claude.com', /claude|anthropic|models/i],
  ['GitHub Copilot', 'https://www.githubstatus.com', /copilot/i],
  ['Mistral', 'https://status.mistral.ai', /vibe|api|le chat|mistral/i],
] as const;

export async function fetchReports(mistralSummary:unknown, pauses:FeedPauses = {}): Promise<Report[]> {
  const sources = await Promise.all(vendors.map(async ([provider, host, filter]) => {
    const reports: Report[] = [];
    if (host in pauses) return reports;
    try {
      // Reuse current incidents so a reporting tick adds no load to this rate-limited feed.
      let body=mistralSummary;
      if(provider!=='Mistral'){
        const res = await fetch(host + '/api/v2/incidents.json', { signal: AbortSignal.timeout(6000), redirect: 'manual' });
        if (!res.ok) { await res.body?.cancel(); return reports; }
        body = await readJson(res, 1_000_000);
      }
      if (!record(body) || !Array.isArray(body.incidents)) return reports;
      for (const i of body.incidents) {
        if (!record(i) || typeof i.id !== 'string' || !/^[a-zA-Z0-9-]+$/.test(i.id)
          || typeof i.name !== 'string' || !filter.test(i.name) || typeof i.created_at !== 'string') continue;
        const at = Date.parse(i.created_at);
        if (!Number.isFinite(at)) continue;
        reports.push({
          provider, title: i.name.slice(0, 155), at, source: host + '/incidents/' + i.id,
          resolved: typeof i.resolved_at === 'string' ? Date.parse(i.resolved_at) || null : null,
          monitoring: i.status === 'monitoring',
        });
        if (reports.length >= 4) break;
      }
    } catch { /* Optional context, never a status signal. */ }
    return reports;
  }));
  return sources.flat().sort((a,b) => b.at - a.at).slice(0,8);
}
