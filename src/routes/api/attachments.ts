import { Hono } from 'hono';
import { and, eq } from 'drizzle-orm';
import type { Bindings, Role, User, UserStatus } from '../../types';
import { createDb } from '../../db';
import { organizations, users } from '../../db/schema';
import { authMiddleware, requireAuth } from '../../middleware/auth';
import { ServiceError, storeAttachment, attachmentInputSchema, decodeBase64 } from '../../services/catalog';

const attachmentRoutes = new Hono<{ Bindings: Bindings }>();

attachmentRoutes.put('/upload/:token', async (c) => {
  const token = c.req.param('token');
  if (!/^[a-f0-9]{48}$/.test(token)) return c.json({ error: 'Upload link is invalid' }, 400);
  const raw = await c.env.SESSIONS.get(`upload:${token}`);
  if (!raw) return c.json({ error: 'Upload link expired' }, 410);
  const meta = JSON.parse(raw) as {
    orgId: number;
    userId: number;
    resourceType: 'test_case' | 'test_suite' | 'test_plan' | 'test_run' | 'test_result';
    resourceId: number;
    filename: string;
    contentType: string;
  };
  const db = createDb(c.env.DB);
  const [row] = await db.select({
    id: users.id,
    email: users.email,
    fullName: users.fullName,
    orgId: users.orgId,
    role: users.role,
    status: users.status,
    orgName: organizations.name,
  }).from(users).innerJoin(organizations, eq(users.orgId, organizations.id)).where(and(eq(users.id, meta.userId), eq(users.orgId, meta.orgId))).limit(1);
  if (!row || row.status !== 'active') return c.json({ error: 'Upload link expired' }, 410);
  const user: User = {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    orgId: row.orgId,
    orgName: row.orgName,
    role: row.role as Role,
    status: row.status as UserStatus,
    authMethod: 'api_key',
    scopes: ['write'],
  };
  try {
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    const saved = await storeAttachment(db, c.env, user, meta, bytes);
    await c.env.SESSIONS.delete(`upload:${token}`);
    return c.json(saved, 201);
  } catch (error) {
    if (error instanceof ServiceError) return c.json({ error: error.message }, error.status as 400);
    console.error(error);
    return c.json({ error: 'Failed to store attachment' }, 500);
  }
});

attachmentRoutes.use('*', authMiddleware, requireAuth);

attachmentRoutes.post('/', async (c) => {
  const user = c.get('user')!;
  const parsed = attachmentInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid attachment', details: parsed.error.flatten() }, 400);
  const db = createDb(c.env.DB);
  try {
    if (!parsed.data.dataBase64) {
      const tokenBytes = new Uint8Array(24);
      crypto.getRandomValues(tokenBytes);
      const token = Array.from(tokenBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
      await c.env.SESSIONS.put(`upload:${token}`, JSON.stringify({
        orgId: user.orgId,
        userId: user.id,
        resourceType: parsed.data.resourceType,
        resourceId: parsed.data.resourceId,
        filename: parsed.data.filename,
        contentType: parsed.data.contentType,
      }), { expirationTtl: 600 });
      const origin = new URL(c.req.url).origin;
      return c.json({
        uploadUrl: `${origin}/api/attachments/upload/${token}`,
        method: 'PUT',
        expiresInSeconds: 600,
      }, 201);
    }
    const saved = await storeAttachment(db, c.env, user, parsed.data, decodeBase64(parsed.data.dataBase64));
    return c.json(saved, 201);
  } catch (error) {
    if (error instanceof ServiceError) return c.json({ error: error.message }, error.status as 400);
    console.error(error);
    return c.json({ error: 'Failed to store attachment' }, 500);
  }
});

export { attachmentRoutes };
