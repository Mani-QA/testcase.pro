import { sign, verify } from 'hono/jwt';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import type { JWTPayload, Role } from '../types';

const SALT_LENGTH = 16;
const ITERATIONS = 100000;

// Generate a random salt
function generateSalt(): string {
  const array = new Uint8Array(SALT_LENGTH);
  crypto.getRandomValues(array);
  return bytesToHex(array);
}

// Hash password with salt using PBKDF2-like approach with SHA-256
export async function hashPassword(password: string): Promise<string> {
  const salt = generateSalt();
  const hash = await deriveKey(password, salt);
  return `${salt}:${hash}`;
}

// Derive key from password and salt
async function deriveKey(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const passwordBytes = encoder.encode(password);
  const saltBytes = hexToBytes(salt);
  
  // Use Web Crypto API for PBKDF2
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passwordBytes,
    'PBKDF2',
    false,
    ['deriveBits']
  );
  
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  
  return bytesToHex(new Uint8Array(derivedBits));
}

// Verify password against stored hash
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, hash] = storedHash.split(':');
  if (!salt || !hash) return false;
  
  const derivedHash = await deriveKey(password, salt);
  return derivedHash === hash;
}

// Create JWT token
export async function createToken(
  userId: number,
  email: string,
  name: string | null,
  secret: string,
  orgId?: number,
  role?: Role,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: userId.toString(),
    email,
    name,
    orgId,
    role,
    iat: now,
    exp: now + 30 * 24 * 60 * 60, // 30 days
  };
  
  return await sign(payload, secret);
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}

export function timingSafeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  const length = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < length; i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export async function generateApiKey(): Promise<{ raw: string; prefix: string; hash: string }> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const raw = `tcm_live_${toBase64Url(bytes)}`;
  const prefix = raw.slice(0, 18);
  const hash = await sha256Hex(raw);
  return { raw, prefix, hash };
}

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'org';
}

// Verify JWT token
export async function verifyToken(token: string, secret: string): Promise<JWTPayload | null> {
  try {
    const payload = (await verify(token, secret)) as unknown as JWTPayload;
    return payload;
  } catch {
    return null;
  }
}

// Parse JWT from cookie header
export function getTokenFromCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  
  const cookies = cookieHeader.split(';').map(c => c.trim());
  const authCookie = cookies.find(c => c.startsWith('auth_token='));
  
  if (!authCookie) return null;
  
  return authCookie.split('=')[1] || null;
}

export function requestIsSecure(url: string, forwardedProto: string | undefined): boolean {
  const proto = forwardedProto?.split(',')[0]?.trim();
  if (proto) return proto === 'https';
  return new URL(url).protocol === 'https:';
}

// Create auth cookie string. Secure is set only on HTTPS so local HTTP dev can store the session.
export function createAuthCookie(token: string, maxAge: number = 30 * 24 * 60 * 60, secure = true): string {
  const secureFlag = secure ? '; Secure' : '';
  return `auth_token=${token}; Path=/; HttpOnly${secureFlag}; SameSite=Strict; Max-Age=${maxAge}`;
}

export function createLogoutCookie(secure = true): string {
  const secureFlag = secure ? '; Secure' : '';
  return `auth_token=; Path=/; HttpOnly${secureFlag}; SameSite=Strict; Max-Age=0`;
}

