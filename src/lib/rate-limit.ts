import type { KVNamespace } from '@cloudflare/workers-types';

export async function rateLimit(
  kv: KVNamespace,
  bucket: string,
  limit: number,
  windowSec: number,
): Promise<{ allowed: boolean; retryAfter: number }> {
  const key = `rl:${bucket}`;
  const now = Date.now();
  const windowMs = windowSec * 1000;
  let hits: number[] = [];
  try {
    const raw = await kv.get(key);
    if (raw) hits = JSON.parse(raw) as number[];
  } catch {
    return { allowed: false, retryAfter: windowSec };
  }
  hits = hits.filter((stamp) => now - stamp < windowMs);
  if (hits.length >= limit) {
    const retryAfter = Math.max(1, Math.ceil((windowMs - (now - hits[0])) / 1000));
    return { allowed: false, retryAfter };
  }
  hits.push(now);
  await kv.put(key, JSON.stringify(hits), { expirationTtl: windowSec });
  return { allowed: true, retryAfter: 0 };
}

export function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'unknown';
}
