import { Hono } from 'hono';
import type { Bindings } from '../../types';
import { createDb } from '../../db';
import { authMiddleware, requireAuth } from '../../middleware/auth';
import {
  ServiceError,
  createRun,
  deleteRun,
  getRun,
  listRuns,
  recordResult,
  resultInputSchema,
  runInputSchema,
  updateRun,
} from '../../services/catalog';
import { demoFormalRuns } from '../../lib/guest-demo';

const executionRunRoutes = new Hono<{ Bindings: Bindings }>();
executionRunRoutes.use('*', authMiddleware);

function fail(c: { json: (b: unknown, s: 400 | 403 | 404 | 500) => Response }, error: unknown) {
  if (error instanceof ServiceError) return c.json({ error: error.message }, error.status as 400);
  console.error(error);
  return c.json({ error: 'Request failed' }, 500);
}

executionRunRoutes.get('/', async (c) => {
  const user = c.get('user');
  if (!user) return c.json(demoFormalRuns);
  return c.json(await listRuns(createDb(c.env.DB), user));
});

executionRunRoutes.post('/results', requireAuth, async (c) => {
  const parsed = resultInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid result', details: parsed.error.flatten() }, 400);
  try {
    return c.json(await recordResult(createDb(c.env.DB), c.get('user')!, parsed.data));
  } catch (error) {
    return fail(c, error);
  }
});

executionRunRoutes.get('/:id', async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required' }, 401);
  try {
    return c.json(await getRun(createDb(c.env.DB), user, parseInt(c.req.param('id'), 10)));
  } catch (error) {
    return fail(c, error);
  }
});

executionRunRoutes.post('/', requireAuth, async (c) => {
  const parsed = runInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid run', details: parsed.error.flatten() }, 400);
  try {
    return c.json(await createRun(createDb(c.env.DB), c.get('user')!, parsed.data), 201);
  } catch (error) {
    return fail(c, error);
  }
});

executionRunRoutes.put('/:id', requireAuth, async (c) => {
  const parsed = runInputSchema.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid run', details: parsed.error.flatten() }, 400);
  try {
    return c.json(await updateRun(createDb(c.env.DB), c.get('user')!, parseInt(c.req.param('id'), 10), parsed.data));
  } catch (error) {
    return fail(c, error);
  }
});

executionRunRoutes.delete('/:id', requireAuth, async (c) => {
  try {
    return c.json(await deleteRun(createDb(c.env.DB), c.get('user')!, parseInt(c.req.param('id'), 10)));
  } catch (error) {
    return fail(c, error);
  }
});

export { executionRunRoutes };
