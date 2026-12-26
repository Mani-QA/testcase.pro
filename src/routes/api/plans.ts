import { Hono } from 'hono';
import type { Bindings } from '../../types';
import { createDb } from '../../db';
import { authMiddleware, requireAuth } from '../../middleware/auth';
import { ServiceError, planInputSchema, createPlan, deletePlan, getPlan, listPlans, updatePlan } from '../../services/catalog';
import { demoPlans } from '../../lib/guest-demo';

const planRoutes = new Hono<{ Bindings: Bindings }>();
planRoutes.use('*', authMiddleware);

function fail(c: { json: (b: unknown, s: 400 | 403 | 404 | 500) => Response }, error: unknown) {
  if (error instanceof ServiceError) return c.json({ error: error.message }, error.status as 400);
  console.error(error);
  return c.json({ error: 'Request failed' }, 500);
}

planRoutes.get('/', async (c) => {
  const user = c.get('user');
  if (!user) return c.json(demoPlans);
  return c.json(await listPlans(createDb(c.env.DB), user));
});

planRoutes.get('/:id', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required' }, 401);
  try {
    return c.json(await getPlan(createDb(c.env.DB), user, parseInt(c.req.param('id'), 10)));
  } catch (error) {
    return fail(c, error);
  }
});

planRoutes.post('/', requireAuth, async (c) => {
  const parsed = planInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid plan', details: parsed.error.flatten() }, 400);
  try {
    return c.json(await createPlan(createDb(c.env.DB), c.get('user')!, parsed.data), 201);
  } catch (error) {
    return fail(c, error);
  }
});

planRoutes.put('/:id', requireAuth, async (c) => {
  const parsed = planInputSchema.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid plan', details: parsed.error.flatten() }, 400);
  try {
    return c.json(await updatePlan(createDb(c.env.DB), c.get('user')!, parseInt(c.req.param('id'), 10), parsed.data));
  } catch (error) {
    return fail(c, error);
  }
});

planRoutes.delete('/:id', requireAuth, async (c) => {
  try {
    return c.json(await deletePlan(createDb(c.env.DB), c.get('user')!, parseInt(c.req.param('id'), 10)));
  } catch (error) {
    return fail(c, error);
  }
});

export { planRoutes };
