import { Hono } from 'hono';
import type { Bindings } from '../../types';
import { createDb } from '../../db';
import { tags } from '../../db/schema';
import { eq } from 'drizzle-orm';
import { authMiddleware } from '../../middleware/auth';
import { orgEq } from '../../lib/access';
import { demoTags } from '../../lib/guest-demo';

const tagsRoutes = new Hono<{ Bindings: Bindings }>();

// Apply middleware
tagsRoutes.use('*', authMiddleware);

// GET /api/tags - Get all tags
tagsRoutes.get('/', async (c) => {
  const db = createDb(c.env.DB);
  const user = c.get('user');
  
  try {
    const allTags = user ? await db.select().from(tags).where(orgEq(tags.orgId, user)) : demoTags;
    return c.json(allTags);
  } catch (error) {
    console.error('Get tags error:', error);
    return c.json({ error: 'Failed to fetch tags' }, 500);
  }
});

export { tagsRoutes };

