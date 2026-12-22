import { isOutage, services, states, titles, type Board, type Observation, type Service } from './model';

export const origin = 'https://vibekilled.rip';
export const guides: Record<Service, {slug:string; scope:string; advice:string; breakTime:string}> = {
  chatgpt: {
    slug:'chatgpt', scope:'conversations, login, file uploads, voice and image generation',
    advice:'Copy your unsent prompt before refreshing. If only file uploads are affected, keep the draft and try a short text question in a new chat.',
    breakTime:'Go outside. The sky has a surprisingly large context window.',
  },
  codex: {
    slug:'codex', scope:'Codex on the web, the CLI, API and editor extensions',
    advice:'Check the task history before starting a second run. Review the local diff and run your tests while the remote task catches up.',
    breakTime:'Finally do the laundry. You’ve had a load pending since Tuesday.',
  },
  claude: {
    slug:'claude', scope:'Claude.ai, the Anthropic API, Cowork and Console',
    advice:'Save any unsent text. Check Claude.ai and the Claude API separately. If your terminal is stuck, check the dedicated Claude Code status too.',
    breakTime:'Water the plant next to your desk. It’s been waiting for a response since March.',
  },
  claudeCode: {
    slug:'claude-code', scope:'Claude Code sessions and coding tasks',
    advice:'Check your working tree for changes the last turn already made. Save the terminal output before retrying a command that might still be running.',
    breakTime:'Take a walk around the block. You can review the pavement on the way back.',
  },
  gemini: {
    slug:'gemini', scope:'the Gemini app, Vertex Gemini API and Gemini Code Assist',
    advice:'Compare the Gemini app with the Google Cloud services below. For an API problem, check whether the report covers the region your project uses.',
    breakTime:'Open a window. An actual window. Give it a minute.',
  },
  copilot: {
    slug:'github-copilot', scope:'GitHub Copilot and its AI model providers',
    advice:'Save your changes and check which model is affected before switching. If completions alone are missing, check the extension status in your editor.',
    breakTime:'Finish a line of code by hand. Tell the grandchildren.',
  },
  openai: {
    slug:'openai-api', scope:'the Responses API, Chat Completions, embeddings, images and audio',
    advice:'Keep the request ID and HTTP status. Check which endpoint is affected. Before retrying a job, see whether it already completed.',
    breakTime:'Apply exponential backoff to your coffee intake.',
  },
  mistral: {
    slug:'mistral', scope:'Mistral Vibe, the Completion API, agents, OCR and other developer services',
    advice:'Check the component you are calling. A delayed batch or OCR job may still be queued. Look up its job ID before submitting another copy.',
    breakTime:'Make a sandwich. No API key required.',
  },
};
export const servicePath = (id:Service) => '/is-'+guides[id].slug+'-down';
export const serviceUrl = (id:Service) => origin+servicePath(id);
export const serviceFromPath = (path:string) => services.find(id=>servicePath(id)===path);
export const serviceId = (value:unknown) => services.find(id=>value===id||value===guides[id].slug);
export const titleFor = (id?:Service) => id ? 'Is '+titles[id]+' down? Live status & outage chat | VibeKilled.rip' :
  'AI status & outage chat for ChatGPT, Claude, Codex and more | VibeKilled.rip';
export const descriptionFor = (id?:Service) => id ?
  'Check '+titles[id]+' status for '+guides[id].scope+'. See what’s affected, what to do next and when the chat room opens.' :
  'Check live AI outages across ChatGPT, Claude, Codex, Gemini, GitHub Copilot and more. Join the temporary chat and listen to Radio Flamingo when AI goes down.';

export function answer(s:Observation):string {
  const name=titles[s.id];
  const affected=s.signals.filter(c=>c.state===s.state).map(c=>c.name);
  const scope=affected.slice(0,2).join(affected.length===2?' and ':', ')+(affected.length>2?' and '+(affected.length-2)+' more':'');
  if (s.state==='unknown') return 'We can’t confirm '+name+' status right now. The latest check is incomplete.';
  if (s.since && !isOutage(s.state)) return 'The latest check shows improvement. We’re waiting for a second reading.';
  if (s.state==='up') return 'No outage reported for '+(s.signals.length===1 ? name : 'the '+s.signals.length+' '+name+' components we track')+'.';
  if (!scope) return name+' reports '+states[s.state].toLowerCase()+'.';
  if (s.state==='maintenance') return 'Maintenance is in progress on '+scope+'.';
  if (s.state==='degraded') return 'Reduced performance reported for '+scope+'.';
  return states[s.state]+' reported for '+scope+'.';
}
export const roomCause=(board:Board) => board.services.filter(s=>s.since).map(s=>titles[s.id]).join(', ');
