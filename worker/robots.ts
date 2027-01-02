// Who is probably no visitor but a program: counted apart, never blocked. One real touch outweighs all of it.

// They say so themselves: search engines, the programs that make the preview of a link, and browsers without a screen. A Cubot is a telephone.
const named = /(?<!cu)bot\b|bot[/;_-]|crawl|spider|slurp|preview|scan|fetch|monitor|googleother|facebookexternalhit|meta-external|whatsapp\/|pinterest\/|embedly|quora link|lighthouse|headless|phantom|puppeteer|playwright|selenium|python|curl\/|wget|java\/|go-http|okhttp|axios|node-fetch|undici|httpclient|libwww/i;
// Networks of companies that rent out computers, and the own networks of Google and Meta. An ordinary browser that
// calls from there is seldom a person at home. Cloudflare, Akamai and Fastly are left out: real people come through those.
const rented = new Set([
  16509, 14618, 8987,       // Amazon
  15169, 396982,            // Google and Google Cloud
  32934,                    // Meta
  8075,                     // Microsoft
  14061,                    // DigitalOcean
  24940,                    // Hetzner
  16276,                    // OVH
  20473,                    // Vultr
  31898,                    // Oracle
  12876,                    // Scaleway
  51167,                    // Contabo
  45102, 37963,             // Alibaba
  132203, 45090,            // Tencent
  136907, 55990,            // Huawei Cloud
]);

export function looksLikeProgram(req: Request) {
  const agent = req.headers.get('user-agent') ?? '';
  return !agent || named.test(agent) || rented.has(Number(req.cf?.asn));
}
