import { createMiddleware } from 'hono/factory';
import { and, eq, isNull } from 'drizzle-orm';
import type { Bindings, Role, User, UserStatus } from '../types';
import { getTokenFromCookie, sha256Hex, timingSafeEqual, verifyToken } from '../lib/auth';
import { createDb } from '../db';
import { apiKeys, organizations, users } from '../db/schema';

declare module 'hono' {
  interface ContextVariableMap {
    user: User | null;
    isAuthenticated: boolean;
  }
}

const DUMMY_HASH = '0'.repeat(64);

async function loadUser(db: ReturnType<typeof createDb>, userId: number, authMethod: User['authMethod'], scopes: string[]): Promise<User | null> {
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      orgId: users.orgId,
      role: users.role,
      status: users.status,
      orgName: organizations.name,
    })
    .from(users)
    .innerJoin(organizations, eq(users.orgId, organizations.id))
    .where(eq(users.id, userId))
    .limit(1);

  if (!row || row.status === 'disabled') return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    orgId: row.orgId,
    orgName: row.orgName,
    role: row.role as Role,
    status: row.status as UserStatus,
    authMethod,
    scopes,
  };
}

async function userFromJwt(token: string, secret: string, db: ReturnType<typeof createDb>): Promise<User | null> {
  const payload = await verifyToken(token, secret);
  if (!payload) return null;
  const userId = parseInt(payload.sub, 10);
  if (!Number.isFinite(userId)) return null;
  return loadUser(db, userId, 'session', ['*']);
}

async function userFromApiKey(rawKey: string, db: ReturnType<typeof createDb>, waitUntil: (p: Promise<unknown>) => void): Promise<User | null> {
  if (!rawKey.startsWith('tcm_live_')) return null;
  const prefix = rawKey.slice(0, 18);
  const hash = await sha256Hex(rawKey);
  const candidates = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.keyPrefix, prefix), isNull(apiKeys.revokedAt)));

  let matched: typeof candidates[number] | undefined;
  if (candidates.length === 0) {
    timingSafeEqual(hash, DUMMY_HASH);
  } else {
    for (const candidate of candidates) {
      if (timingSafeEqual(hash, candidate.keyHash)) matched = candidate;
    }
  }
  if (!matched) return null;
  if (matched.expiresAt && Date.parse(matched.expiresAt) <= Date.now()) return null;

  let scopes: string[] = ['read'];
  try {
    const parsed = JSON.parse(matched.scopes);
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) scopes = parsed;
  } catch {
    scopes = ['read'];
  }

  const user = await loadUser(db, matched.userId, 'api_key', scopes);
  if (!user || user.orgId !== matched.orgId) return null;

  waitUntil(
    db.update(apiKeys)
      .set({ lastUsedAt: new Date().toISOString() })
      .where(eq(apiKeys.id, matched.id))
      .then(() => undefined),
  );
  return user;
}

export const authMiddleware = createMiddleware<{ Bindings: Bindings }>(async (c, next) => {
  const db = createDb(c.env.DB);
  const header = c.req.header('Authorization');
  let user: User | null = null;

  if (header?.toLowerCase().startsWith('bearer ')) {
    const token = header.slice(7).trim();
    if (token.startsWith('tcm_live_')) {
      user = await userFromApiKey(token, db, (promise) => c.executionCtx.waitUntil(promise));
    } else {
      user = await userFromJwt(token, c.env.JWT_SECRET, db);
    }
  } else {
    const cookieToken = getTokenFromCookie(c.req.header('Cookie'));
    if (cookieToken) user = await userFromJwt(cookieToken, c.env.JWT_SECRET, db);
  }

  c.set('user', user);
  c.set('isAuthenticated', !!user);

  if (user?.authMethod === 'api_key' && c.req.path.startsWith('/api')) {
    const method = c.req.method.toUpperCase();
    if ((method === 'GET' || method === 'HEAD') && !scopeAllows(user, 'read')) {
      return c.json({ error: 'API key is missing the read scope' }, 403);
    }
  }
  return next();
});

function scopeAllows(user: User, needed: 'read' | 'write' | 'admin'): boolean {
  if (user.scopes.includes('*') || user.scopes.includes(needed)) return true;
  if (needed === 'read' && (user.scopes.includes('write') || user.scopes.includes('admin'))) return true;
  if (needed === 'write' && user.scopes.includes('admin')) return true;
  return false;
}

export const requireAuth = createMiddleware<{ Bindings: Bindings }>(async (c, next) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required' }, 401);

  const method = c.req.method.toUpperCase();
  const writing = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
  if (writing && user.role === 'viewer') {
    return c.json({ error: 'Viewers cannot modify resources' }, 403);
  }
  if (method === 'DELETE' && user.role === 'tester') {
    return c.json({ error: 'Testers cannot delete resources' }, 403);
  }
  if (writing && !scopeAllows(user, 'write')) {
    return c.json({ error: 'API key is missing the write scope' }, 403);
  }
  if (!writing && !scopeAllows(user, 'read')) {
    return c.json({ error: 'API key is missing the read scope' }, 403);
  }
  return next();
});

export const requireAdmin = createMiddleware<{ Bindings: Bindings }>(async (c, next) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required' }, 401);
  if (user.role !== 'admin') return c.json({ error: 'Admin role required' }, 403);
  if (!scopeAllows(user, 'admin')) return c.json({ error: 'API key is missing the admin scope' }, 403);
  return next();
});

export const requireAuthForMutations = createMiddleware<{ Bindings: Bindings }>(async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD') return next();
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required' }, 401);
  if (user.role === 'viewer') return c.json({ error: 'Viewers cannot modify resources' }, 403);
  if (method === 'DELETE' && user.role === 'tester') {
    return c.json({ error: 'Testers cannot delete resources' }, 403);
  }
  if (!scopeAllows(user, 'write')) return c.json({ error: 'API key is missing the write scope' }, 403);
  return next();
});
