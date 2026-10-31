import { Hono } from 'hono';
import { z } from 'zod';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Bindings, Role, UserStatus } from '../../types';
import { createDb } from '../../db';
import { apiKeys, users } from '../../db/schema';
import { authMiddleware, requireAdmin, requireAuth } from '../../middleware/auth';
import { clientIp, rateLimit } from '../../lib/rate-limit';
import { generateApiKey, hashPassword } from '../../lib/auth';

const adminRoutes = new Hono<{ Bindings: Bindings }>();
adminRoutes.use('*', authMiddleware, requireAdmin);

const inviteSchema = z.object({
  email: z.string().email().max(200),
  fullName: z.string().min(1).max(120),
  role: z.enum(['admin', 'manager', 'tester', 'viewer']),
  password: z.string().min(8).max(128),
});

const updateUserSchema = z.object({
  fullName: z.string().min(1).max(120).optional(),
  role: z.enum(['admin', 'manager', 'tester', 'viewer']).optional(),
  status: z.enum(['active', 'invited', 'disabled']).optional(),
});

const keySchema = z.object({
  name: z.string().min(1).max(80),
  scopes: z.array(z.enum(['read', 'write', 'admin'])).min(1).max(3),
  expiresAt: z.string().datetime().nullable().optional(),
});

function publicUser(row: { id: number; email: string; fullName: string | null; role: string; status: string; createdAt: string | null }) {
  return {
    id: row.id,
    email: row.email,
    name: row.fullName,
    role: row.role,
    status: row.status,
    createdAt: row.createdAt,
  };
}

adminRoutes.get('/users', async (c) => {
  const actor = c.get('user')!;
  const db = createDb(c.env.DB);
  const rows = await db.select({
    id: users.id,
    email: users.email,
    fullName: users.fullName,
    role: users.role,
    status: users.status,
    createdAt: users.createdAt,
  }).from(users).where(eq(users.orgId, actor.orgId)).orderBy(users.email);
  return c.json(rows.map(publicUser));
});

adminRoutes.post('/users', async (c) => {
  const actor = c.get('user')!;
  const parsed = inviteSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid user details', details: parsed.error.flatten() }, 400);
  const db = createDb(c.env.DB);
  const email = parsed.data.email.toLowerCase();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) return c.json({ error: 'Email already registered' }, 409);
  const passwordHash = await hashPassword(parsed.data.password);
  const [created] = await db.insert(users).values({
    orgId: actor.orgId,
    email,
    passwordHash,
    fullName: parsed.data.fullName,
    role: parsed.data.role,
    status: 'active',
  }).returning();
  return c.json(publicUser(created), 201);
});

adminRoutes.put('/users/:id', async (c) => {
  const actor = c.get('user')!;
  const id = parseInt(c.req.param('id'), 10);
  const parsed = updateUserSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success || !Number.isFinite(id)) return c.json({ error: 'Invalid user update' }, 400);
  const db = createDb(c.env.DB);
  const [current] = await db.select().from(users).where(and(eq(users.id, id), eq(users.orgId, actor.orgId))).limit(1);
  if (!current) return c.json({ error: 'User not found' }, 404);
  const nextRole = (parsed.data.role ?? current.role) as Role;
  const nextStatus = (parsed.data.status ?? current.status) as UserStatus;
  if (current.role === 'admin' && (nextRole !== 'admin' || nextStatus !== 'active')) {
    const [admins] = await db.select({ count: sql<number>`count(*)` }).from(users).where(and(
      eq(users.orgId, actor.orgId),
      eq(users.role, 'admin'),
      eq(users.status, 'active'),
    ));
    if (Number(admins?.count || 0) <= 1) return c.json({ error: 'The organization must keep one active admin' }, 400);
  }
  const [updated] = await db.update(users).set({
    fullName: parsed.data.fullName ?? current.fullName,
    role: nextRole,
    status: nextStatus,
  }).where(and(eq(users.id, id), eq(users.orgId, actor.orgId))).returning();
  return c.json(publicUser(updated));
});

adminRoutes.delete('/users/:id', async (c) => {
  const actor = c.get('user')!;
  const id = parseInt(c.req.param('id'), 10);
  if (id === actor.id) return c.json({ error: 'You cannot revoke your own access' }, 400);
  const db = createDb(c.env.DB);
  const [updated] = await db.update(users).set({ status: 'disabled' }).where(and(eq(users.id, id), eq(users.orgId, actor.orgId))).returning();
  if (!updated) return c.json({ error: 'User not found' }, 404);
  return c.json(publicUser(updated));
});

adminRoutes.get('/api-keys', async (c) => {
  const actor = c.get('user')!;
  const db = createDb(c.env.DB);
  const rows = await db.select({
    id: apiKeys.id,
    name: apiKeys.name,
    keyPrefix: apiKeys.keyPrefix,
    scopes: apiKeys.scopes,
    expiresAt: apiKeys.expiresAt,
    lastUsedAt: apiKeys.lastUsedAt,
    createdAt: apiKeys.createdAt,
    userId: apiKeys.userId,
  }).from(apiKeys).where(and(eq(apiKeys.orgId, actor.orgId), isNull(apiKeys.revokedAt))).orderBy(desc(apiKeys.createdAt));
  return c.json(rows.map((row) => ({ ...row, scopes: JSON.parse(row.scopes) })));
});

adminRoutes.post('/api-keys', async (c) => {
  const actor = c.get('user')!;
  const limit = await rateLimit(c.env.SESSIONS, `apikey:${actor.id}:${clientIp(c.req.raw)}`, 20, 3600);
  if (!limit.allowed) return c.json({ error: 'Too many API keys created. Try again later.' }, 429);
  const parsed = keySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid API key request', details: parsed.error.flatten() }, 400);
  const db = createDb(c.env.DB);
  const generated = await generateApiKey();
  const [created] = await db.insert(apiKeys).values({
    orgId: actor.orgId,
    userId: actor.id,
    name: parsed.data.name,
    keyPrefix: generated.prefix,
    keyHash: generated.hash,
    scopes: JSON.stringify(parsed.data.scopes),
    expiresAt: parsed.data.expiresAt ?? null,
  }).returning();
  return c.json({
    id: created.id,
    name: created.name,
    keyPrefix: created.keyPrefix,
    scopes: parsed.data.scopes,
    expiresAt: created.expiresAt,
    secret: generated.raw,
  }, 201);
});

adminRoutes.delete('/api-keys/:id', async (c) => {
  const actor = c.get('user')!;
  const id = parseInt(c.req.param('id'), 10);
  const db = createDb(c.env.DB);
  const [revoked] = await db.update(apiKeys).set({ revokedAt: new Date().toISOString() }).where(and(
    eq(apiKeys.id, id),
    eq(apiKeys.orgId, actor.orgId),
    isNull(apiKeys.revokedAt),
  )).returning({ id: apiKeys.id });
  if (!revoked) return c.json({ error: 'API key not found' }, 404);
  return c.json({ success: true });
});

const orgRoutes = new Hono<{ Bindings: Bindings }>();
orgRoutes.use('*', authMiddleware, requireAuth);
orgRoutes.get('/members', async (c) => {
  const actor = c.get('user')!;
  const db = createDb(c.env.DB);
  const rows = await db.select({
    id: users.id,
    email: users.email,
    fullName: users.fullName,
    role: users.role,
  }).from(users).where(and(eq(users.orgId, actor.orgId), eq(users.status, 'active'))).orderBy(users.email);
  return c.json(rows);
});

export { adminRoutes, orgRoutes };
