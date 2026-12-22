// The same bounds apply to chunked and compressed responses.
export async function readJson(input: Request | Response, limit: number): Promise<unknown> {
  return JSON.parse(await readText(input,limit));
}
export async function readText(input: Request | Response, limit: number): Promise<string> {
  const size = Number(input.headers.get('content-length'));
  if (!input.body || size > limit) throw Error('Body missing or too large');
  const reader = input.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, text = '';
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > limit) throw Error('Body too large');
      text += decoder.decode(part.value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const json = (body: unknown, status = 200, headers?: Record<string, string>) =>
  Response.json(body, { status, headers: {
    'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'same-origin', 'x-robots-tag': 'noindex', ...headers,
  } });
