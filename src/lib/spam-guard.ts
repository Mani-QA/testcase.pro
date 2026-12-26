import { sha256Hex, timingSafeEqual } from './auth';

/**
 * Domains observed in spam signups on TestCase Pro plus well-known throwaway mail services.
 */
const BLOCKED_EMAIL_DOMAINS = new Set([
  // Observed spam domains in production D1
  'maxxspace.com',
  'web-library.net',
  'wshu.net',
  'euploading.com',
  'fldubai.com',
  'uberip.com',
  'emalupe.com',
  'checkyourform.xyz',
  'immenseignite.info',
  'warunkpedia.com',
  'wailo.cloudns.asia',
  'cloudns.asia',
  'twitch.work',
  'ship79.com',
  'pickmail.org',
  'onlinecmail.com',
  'mlgmail.top',
  'gxmail.top',
  'lvdskjn.store',
  'fuadd.me',
  'cloneiostrau.org',
  'automisly.org',
  'em1.thematinggrounds.com',
  'thematinggrounds.com',
  // Common disposable email services
  'mailinator.com',
  'guerrillamail.com',
  'guerrillamail.net',
  'tempmail.com',
  'temp-mail.org',
  '10minutemail.com',
  'yopmail.com',
  'trashmail.com',
  'sharklasers.com',
  'getnada.com',
  'dispostable.com',
  'maildrop.cc',
  'throwawaymail.com',
  'fakeinbox.com',
  'mintemail.com',
  'tempail.com',
]);

/**
 * High-signal URL, shortener, and crypto/casino spam patterns seen in bot payloads.
 */
const SPAM_CONTENT_PATTERNS: RegExp[] = [
  /https?:\/\//i,
  /\bwww\./i,
  /\b(telegra\.ph|graph\.org|yandex\.com\/poll|share\.google|search\.app|bit\.ly|tinyurl\.com|t\.me|newsecret\.vip)\b/i,
  /\b(casino|promocode|promo\s*code|free\s*bonus|claim\s*bonus|cloud\s*mining|withdraw\b|balance\s+has\s+been\s+credited|exchange\s+compensation|btc\b|bitcoin|eth\b)\b/i,
  /[\r\n]/,
  /\?hs=[a-f0-9]{16,}/i,
];

const CONSUMER_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'yahoo.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
  'zoho.com',
  'aol.com',
]);

export function emailDomain(email: string): string {
  const idx = email.lastIndexOf('@');
  if (idx === -1) return '';
  return email.slice(idx + 1).trim().toLowerCase();
}

export function isConsumerEmailDomain(domain: string): boolean {
  return CONSUMER_EMAIL_DOMAINS.has(domain.toLowerCase());
}

export function isSpamEmail(rawEmail: string): boolean {
  if (!rawEmail || /\s/.test(rawEmail)) return true;
  const domain = emailDomain(rawEmail);
  if (!domain || !domain.includes('.')) return true;
  if (BLOCKED_EMAIL_DOMAINS.has(domain)) return true;
  for (const blocked of BLOCKED_EMAIL_DOMAINS) {
    if (domain.endsWith(`.${blocked}`)) return true;
  }
  return false;
}

export function containsSpamContent(value: string | undefined | null): boolean {
  if (!value) return false;
  return SPAM_CONTENT_PATTERNS.some((pattern) => pattern.test(value));
}

export function looksLikeRandomGibberish(value: string | undefined | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  // Block single-word alphanumeric strings with 3+ digits mixed into letters (e.g. "q7ylh6", "0d31et")
  if (/^[a-z0-9]{5,12}$/i.test(trimmed) && /\d/.test(trimmed) && /[a-z]/i.test(trimmed)) {
    const digitCount = (trimmed.match(/\d/g) || []).length;
    if (digitCount >= 2 && trimmed.length <= 8) return true;
  }
  return false;
}

export async function signFormTimestamp(secret: string, nowMs = Date.now()): Promise<string> {
  const ts = String(nowMs);
  const sig = await sha256Hex(`signup-ts:${ts}:${secret}`);
  return `${ts}.${sig.slice(0, 32)}`;
}

export async function verifyFormTimestamp(
  token: string | undefined | null,
  secret: string,
  minAgeMs = 2000,
  maxAgeMs = 60 * 60 * 1000,
): Promise<boolean> {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [tsRaw, providedSig] = parts;
  if (!/^\d{10,16}$/.test(tsRaw) || !providedSig) return false;

  const expectedSig = (await sha256Hex(`signup-ts:${tsRaw}:${secret}`)).slice(0, 32);
  if (!timingSafeEqual(providedSig, expectedSig)) return false;

  const issuedAt = Number(tsRaw);
  const age = Date.now() - issuedAt;
  return Number.isFinite(age) && age >= minAgeMs && age <= maxAgeMs;
}

export async function verifyTurnstile(
  token: string | undefined | null,
  secret: string,
  remoteIp: string,
): Promise<boolean> {
  if (!token || typeof token !== 'string') return false;
  try {
    const body = new URLSearchParams();
    body.set('secret', secret);
    body.set('response', token);
    if (remoteIp && remoteIp !== 'unknown') body.set('remoteip', remoteIp);

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}
