import {services, titles, type Service} from '../shared/model';
import {descriptionFor, guides, origin, servicePath, serviceUrl, titleFor} from '../shared/services';
import {brand, escape, icon} from '../shared/view';

const devTitle = 'Live AI status API and MCP server | VibeKilled.rip';
const devDescription = 'Read current AI service status, affected components, official sources and the outage chat link from the VibeKilled JSON API or remote MCP server.';

export function discoveryTags(page?:Service|'developers') {
  const title=page==='developers'?devTitle:titleFor(page);
  const description=page==='developers'?devDescription:descriptionFor(page);
  const url=page==='developers'?origin+'/developers':page?serviceUrl(page):origin+'/';
  const site={'@type':'WebSite','@id':origin+'/#site',name:'VibeKilled.rip',url:origin+'/',inLanguage:'en'};
  const webPage={
    '@type':'WebPage',name:title,description,url,inLanguage:'en',
    isPartOf:{'@id':site['@id']},
    ...(page && page!=='developers'?{about:{'@type':'Service',name:titles[page]}}:{}),
  };
  const graph:unknown[]=[site,webPage];
  if(page) graph.push({'@type':'BreadcrumbList',itemListElement:[
    {'@type':'ListItem',position:1,name:'AI service status',item:origin+'/'},
    {'@type':'ListItem',position:2,name:page==='developers'?'API and MCP':titles[page]+' status',item:url},
  ]});
  const schema=JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c');
  return `<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}"><link rel="icon" href="/ghost.svg">
<link rel="alternate" type="application/json" title="All service statuses" href="/api/status">
<link rel="sitemap" type="application/xml" href="/sitemap.xml">
<meta property="og:type" content="website"><meta property="og:site_name" content="VibeKilled.rip">
<meta property="og:url" content="${url}"><meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}"><meta property="og:image" content="${origin}/art/share.jpg">
<meta property="og:image:alt" content="A ghost with a laptop waits by the VibeKilled gates">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${schema}</script>`;
}

export function sitemap() {
  const urls=[origin+'/', ...services.map(serviceUrl),origin+'/developers'];
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    urls.map(url=>'  <url><loc>'+url+'</loc></url>').join('\n')+'\n</urlset>\n';
}

export function llms() {
  return [
    '# VibeKilled.rip', '',
    '> Independent AI status monitor. Official provider feeds are checked every minute. A partial or major outage opens one temporary chat room.',
    '', '## Service pages', '',
    ...services.map(id=>'- [Is '+titles[id]+' down?]('+serviceUrl(id)+'): '+guides[id].scope+'.'),
    '', '## Live sources', '',
    '- [Current status and gathering]('+origin+'/): Live outage timers and chat access.',
    '- [JSON]('+origin+'/api/status): Public board, Unix timestamps in milliseconds and per-component sources.',
    '- [MCP and API guide]('+origin+'/developers): Read-only Streamable HTTP endpoint at '+origin+'/mcp.',
    '', 'Unknown means incomplete or stale data. Degraded performance does not establish an outage. Detection times are first observations, not provider start times. A room can cover several services.', '',
  ].join('\n');
}

export function guide(id:Service, open:boolean) {
  const item=guides[id];
  const related:Partial<Record<Service,Service>>={chatgpt:'openai',openai:'chatgpt',codex:'openai',claude:'claudeCode',claudeCode:'claude'};
  const other=related[id];
  return `<section class="guide" aria-labelledby="tips">
    <h2 id="tips">What to do when ${titles[id]} goes down</h2>
    <p>${escape(item.advice)}${other?' <a href="'+servicePath(other)+'">'+titles[other]+' status '+icon('arrow',15)+'</a>':''}</p>
    <p>${escape(item.breakTime)}</p>
    <p><button type="button" class="guide-action" id="guide-action">${open?'Join the chat room.':'Get an email when the room opens.'}</button> <a href="#flamingo">Listen to Radio Flamingo</a> while you wait.</p>
  </section>`;
}

export function developers() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">${discoveryTags('developers')}
  <link rel="stylesheet" href="/app.css"></head><body>
  <header class="wrap">${brand}<a class="outside" href="/">All services ${icon('arrow',16)}</a></header>
  <main class="wrap docs">
    <h1>AI status for your tools</h1>
    <p>Check which part of a service is affected, when we first saw an outage and whether the chat is open. Anyone can read these public results. No account or API key required.</p>
    <h2>Connect with MCP</h2>
    <p>Add this address as a remote MCP server in a client that supports Streamable HTTP.</p>
    <pre>${origin}/mcp</pre>
    <p>Try asking “Is Codex down, and which parts are affected?”</p>
    <dl>
      <dt>get_status</dt><dd>Read the current status of one service by slug, or omit the service to see them all.</dd>
      <dt>search</dt><dd>Find status pages by service name, for example “Claude Code”.</dd>
      <dt>fetch</dt><dd>Read a result by ID, including its check time, source and link.</dd>
    </dl>
    <p>All three tools are read-only. They can’t see private chat messages or subscriber addresses, join a room, or change a status.</p>
    <h2>Use the JSON feed</h2>
    <p>Read <a href="/api/status">the public board</a> over HTTPS. One request per minute is enough.</p>
    <pre>curl ${origin}/api/status</pre>
    <p><code>checkedAt</code> and <code>since</code> are Unix milliseconds. The first is the last check. The second marks first detection and stays set while we verify recovery. Each signal links to the official source.</p>
    <p>Only <code>partial</code> and <code>down</code> indicate an outage. <code>unknown</code> means a check was incomplete or stale. <code>degraded</code> means reduced performance. <code>maintenance</code> and <code>up</code> describe scheduled work and normal operation.</p>
    <h2>Service directory</h2>
    <ul>${services.map(id=>'<li><a href="'+servicePath(id)+'">'+titles[id]+'</a> <code>'+guides[id].slug+'</code></li>').join('')}</ul>
    <p>VibeKilled is independent. A provider can report an incident after you first notice a problem.</p>
  </main></body></html>`;
}
