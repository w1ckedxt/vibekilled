import { services, type Health, type Reading, type Service, type Signal } from '../shared/model';
import { readJson, record } from './http';

// OpenAI's summary omits the Codex product group. The components endpoint lists it in full.
export const feeds = {
  openai: 'https://status.openai.com/api/v2/components.json',
  claude: 'https://status.claude.com/api/v2/summary.json',
  workspace: 'https://www.google.com/appsstatus/dashboard/incidents.json',
  cloud: 'https://status.cloud.google.com/incidents.json',
  github: 'https://www.githubstatus.com/api/v2/summary.json',
  mistral: 'https://status.mistral.ai/api/v2/summary.json',
} as const;
type Feed = keyof typeof feeds;
export type Feeds = Partial<Record<Feed, unknown>>;
type Component = [feed: Feed, id: string, name: string];
export const products: Record<Service, Component[]> = {
  chatgpt: [
    ['openai', '01JMXBNJXGV1T5GT2M9XA83XNG', 'Conversations'],
    ['openai', '01JMXBNJXG1S2D9V65P1ZZTD94', 'Login'],
    ['openai', '01KX45G1SH21AX5DT93D4HMF0P', 'ChatGPT Work'],
    ['openai', '01JMXBNJXGKKP51D4DEJ2HZJ8Q', 'Search'],
    ['openai', '01JMXBNJXG1YMQPPCPCQX3MPA2', 'File uploads'],
    ['openai', '01JMXBNJXGGT5SR5DB9J7GYY48', 'Voice mode'],
    ['openai', '01JQ7EKW990MSPSWVXC7VPV2ZJ', 'Image generation'],
    ['openai', '01JSYVYQSWMJ9QG35XHP08BHA7', 'Deep research'],
    ['openai', '01JSG1XMJ9RVJJQ0E85NVSJ2AZ', 'Agent'],
    ['openai', '01M3Q6NERHVE2WPPAQRHBAC6XB', 'Dots'],
    ['openai', '01M3Q6NERHS4BG0HQ85VAR1SRH', 'Space'],
    ['openai', '01KX45G1SHQQ9DTAX9S4W7FV8G', 'Sites'],
    ['openai', '01K6TVGGGDCP0PPGCHXAG3AQX8', 'Plugins'],
    ['openai', '01JNKS9D9S72PMP1938PVFFQN4', 'Compliance API'],
  ],
  codex: [
    ['openai', '01JVCV8YSWZFRSM1G5CVP253SK', 'Codex on Web'],
    ['openai', '01KMP3KP5MGE23B80K1EK4S8PV', 'Codex API'],
    ['openai', '01KMKFAMWKNQ84Z1766MV08ZDE', 'CLI'],
    ['openai', '01KMP3KP5M8X0EBTVW6KN327EE', 'VS Code extension'],
    ['openai', '01KMKFAMWKQ81YWSE1Z18R6VHR', 'Codex in ChatGPT Desktop'],
  ],
  openai: [
    ['openai', '01JMXBRMFE6N2NNT7DG6XZQ6PW', 'Chat completions'],
    ['openai', '01JP8CD9JR3HR6Y7G4Q75N4DVW', 'Responses'],
    ['openai', '01M3Q6W0264T1RJS1YEM47CAQJ', 'Agents'],
    ['openai', '01JSM5RTJWHRWDTS6Q604VEW3B', 'API login'],
    ['openai', '01JMXBRMFE4MAP2BHSJNZ787WX', 'Images'],
    ['openai', '01JMXBRMFEKVBWKK82B44QFMCE', 'Audio'],
    ['openai', '01JMXBRMFEQW613TFE89F45035', 'Realtime'],
    ['openai', '01JMXBRMFEV0AJ0VVS68N9CD6R', 'Embeddings'],
    ['openai', '01JMXBRMFESJCBGJR10PDD3WCQ', 'Files'],
    ['openai', '01JMXBRMFE5ESNNV8JDHVCGSRD', 'Batch'],
    ['openai', '01JMXBRMFEMZK0HPK19RYET250', 'Fine-tuning'],
    ['openai', '01JMXBRMFEVZ7E0X9GD9FWR9WX', 'Moderations'],
    ['openai', '01M3Q6W0262E8VW5DE1MJMMN0T', 'Decisions'],
    ['openai', '01M534EG9N1SYV22NNJPRGYESP', 'Live'],
  ],
  claude: [
    ['claude', 'rwppv331jlwc', 'Claude.ai'],
    ['claude', 'k8w3r06qmzrp', 'Claude API'],
    ['claude', 'bpp5gb3hpjcl', 'Claude Cowork'],
    ['claude', '0qbwn08sd68x', 'Claude Console'],
    ['claude', 'w14q5j51spbm', 'Claude on AWS'],
    ['claude', '69zh8pryjjgp', 'Claude in Microsoft Foundry'],
    ['claude', 'csth13wtqbd6', 'Claude on Google Cloud'],
    ['claude', '0scnb50nvy53', 'Claude for Government'],
  ],
  claudeCode: [['claude', 'yyzkbfz2thpt', 'Claude Code']],
  gemini: [
    ['workspace', 'npdyhgECDJ6tB66MxXyo', 'Gemini app'],
    ['cloud', 'Z0FZJAMvEB4j3NbCJs6B', 'Vertex Gemini API'],
    ['cloud', 'deUeOEPYanfJ9w8cpyBJ', 'Gemini Code Assist'],
  ],
  copilot: [
    ['github', 'pjmpxvq2cmr2', 'Copilot'],
    ['github', 'cnnb39dkkk82', 'Copilot AI model providers'],
  ],
  mistral: [
    ['mistral', '38c479d8-b68b-4259-8361-0f52c7cc5abd', 'Completion API'],
    ['mistral', '040448d1-a48a-46a2-b902-738630eb3dc0', 'Agents API'],
    ['mistral', '54557689-02de-44ef-93a0-b1623fd0e2d8', 'Conversations API'],
    ['mistral', '6d9b50b6-5eb3-4e0b-b84e-858077bb7817', 'Vibe'],
    ['mistral', 'ca6957e1-6702-46d6-a315-c5c2705ea904', 'Embedding API'],
    ['mistral', '02854346-5ace-4d07-8060-fbce92868dee', 'OCR API'],
    ['mistral', '1682e120-dca1-4fea-b344-e2f8dd12ebd9', 'Fine-tuning API'],
    ['mistral', '42f444f1-0899-4c61-8700-4deff117fbb9', 'Audio API'],
    ['mistral', 'f1e6b7cd-e1fc-44ab-8b7e-f3cfde127193', 'Integrations API'],
    ['mistral', 'dd45369c-fe82-4a81-b177-248cecec6fd8', 'Files API'],
    ['mistral', '9bee7300-775f-4cb7-b181-d4efa024c4ca', 'Batch API'],
    ['mistral', 'ba78005e-a0b7-498b-8688-dd3529e9780c', 'Workflows API'],
    ['mistral', 'e08a5be3-c333-4874-9a51-01c2683fe9dd', 'Console'],
    ['mistral', '5550b7f7-8d2b-4a86-89d7-d842c94f365a', 'Prompts API'],
    ['mistral', '5249fd86-918d-4e0f-8093-5a7cd3613f89', 'Responses API'],
    ['mistral', '9f221a35-eb8a-411d-8767-3686dbd7881d', 'Skills API'],
  ],
};

const health = new Map<string, Health>([
  ['operational', 'up'], ['degraded_performance', 'degraded'],
  ['partial_outage', 'partial'], ['major_outage', 'down'], ['full_outage', 'down'],
  ['under_maintenance', 'maintenance'],
  ['AVAILABLE', 'up'], ['SERVICE_INFORMATION', 'up'],
  ['SERVICE_DISRUPTION', 'partial'], ['SERVICE_OUTAGE', 'down'],
]);
const severity: Health[] = ['up', 'maintenance', 'unknown', 'degraded', 'partial', 'down'];
const worse = (a: Health, b: Health) => severity.indexOf(a) >= severity.indexOf(b) ? a : b;

function componentStatus(data: unknown, id: string): Health {
  if (!record(data) || !Array.isArray(data.components)) return 'unknown';
  const component = data.components.find(c => record(c) && c.id === id);
  return health.get(component?.status) ?? 'unknown';
}

function googleStatus(data: unknown, id: string, now: number): Health {
  if (!Array.isArray(data) || !data.length) return 'unknown';
  let state: Health = 'up';
  for (const item of data) {
    if (!record(item) || typeof item.begin !== 'string' || !Number.isFinite(Date.parse(item.begin))) {
      state = worse(state, 'unknown');
      continue;
    }
    if (Date.parse(item.begin) > now) continue;
    if (typeof item.end === 'string' && Date.parse(item.end) <= now) continue;
    if (!Array.isArray(item.affected_products) && typeof item.service_key !== 'string') {
      state = worse(state, 'unknown');
      continue;
    }
    if (item.service_key !== id && !(Array.isArray(item.affected_products)
      && item.affected_products.some(product => record(product) && product.id === id))) continue;
    // The highest historical impact may outlast recovery. Prefer the current update.
    const impact = (record(item.most_recent_update) ? item.most_recent_update.status : null) ?? item.status_impact;
    state = worse(state, typeof impact === 'string' ? health.get(impact) ?? 'unknown' : 'unknown');
  }
  return state;
}

export function interpret(data: Feeds, now: number): Reading[] {
  return services.map(id => {
    const signals = products[id].map(([feed, key, name]): Signal => {
      const google = feed === 'cloud' || feed === 'workspace';
      const source = feed === 'workspace' ? 'https://www.google.com/appsstatus/dashboard/' : new URL(feeds[feed]).origin + '/';
      const state = google ? googleStatus(data[feed], key, now) : componentStatus(data[feed], key);
      return { name, state, source };
    });
    return { id, signals, state: signals.map(s => s.state).reduce(worse) };
  });
}

// A provider may specify an HTTP date or a delay in seconds. Never retain raw header text.
export type FeedPauses = Record<string,number>;
export function retryAt(header:string|null, now:number) {
  if (!header) return now;
  const until = /^\d+$/.test(header) ? now + Number(header)*1000 :
    header.endsWith('GMT') ? Date.parse(header) : NaN;
  return Number.isSafeInteger(until) && until > now ? until : now;
}

// A failed status page is never evidence of a product outage.
export async function sample(previous:FeedPauses = {}) {
  const data: Feeds = {};
  const pauses:FeedPauses = {};
  await Promise.all((Object.keys(feeds) as Feed[]).map(async feed => {
    const url = feeds[feed];
    const host = new URL(url).origin;
    if (previous[host] > Date.now()) {
      pauses[host] = previous[host];
      return;
    }
    const urls = url.endsWith('/summary.json') ? [url, url.replace('summary.json','components.json')] : [url];
    let status = 0;
    for (const endpoint of urls) {
      try {
        const res = await fetch(endpoint, {
          headers: { Accept: 'application/json', 'User-Agent': 'VibeKilled/2.0 (+https://vibekilled.rip)' },
          signal: AbortSignal.timeout(urls.length > 1 ? 5000 : 8500), redirect: 'manual', cache: 'no-store',
        });
        status = res.status;
        if (!res.ok) {
          if (res.status === 429) {
            const now = Date.now();
            pauses[host] = retryAt(res.headers.get('retry-after'),now);
            await res.body?.cancel().catch(()=>undefined);
            console.warn(JSON.stringify({event:'status_unavailable',feed,status,retryMs:pauses[host]-now}));
            return;
          }
          await res.body?.cancel();
          continue;
        }
        const payload = await readJson(res, 2_000_000);
        if (urls.length > 1 && (!record(payload) || !Array.isArray(payload.components) || !payload.components.length)) continue;
        data[feed] = payload;
        return;
      } catch {
        // A provider with a separate components endpoint can still give us its live state.
      }
    }
    console.warn(JSON.stringify({ event: 'status_unavailable', feed, status }));
  }));
  return {readings:interpret(data, Date.now()),mistralSummary:data.mistral,pauses};
}
