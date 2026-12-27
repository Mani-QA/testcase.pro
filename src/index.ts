import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { cors } from 'hono/cors';
import { etag } from 'hono/etag';
import type { Bindings } from './types';

// Import routes
import { authRoutes } from './routes/api/auth';
import { foldersRoutes } from './routes/api/folders';
import { testCasesRoutes } from './routes/api/test-cases';
import { tagsRoutes } from './routes/api/tags';
import { testSuitesRoutes } from './routes/api/test-suites';
import { testRunsRoutes } from './routes/api/test-runs';
import { dashboardRoutes } from './routes/api/dashboard';
import { requirementsRoutes } from './routes/api/requirements';
import { adminRoutes, orgRoutes } from './routes/api/admin';
import { planRoutes } from './routes/api/plans';
import { executionRunRoutes } from './routes/api/execution-runs';
import { attachmentRoutes } from './routes/api/attachments';
import { authMiddleware } from './middleware/auth';
import { mcpPost, mcpSse } from './mcp/handler';

// Import page routes
import { pageRoutes } from './routes/pages';

// Import CSS content directly (for Workers)
import { cssContent } from './static/styles';

// Import cache utilities
import { CacheTTL } from './middleware/cache';

const app = new Hono<{ Bindings: Bindings }>();

// Middleware
app.use('*', logger());
app.use('/api/*', cors());
app.use('/api/*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie, Authorization');
});

// ETag middleware for conditional requests (304 responses)
// This reduces bandwidth by not sending content if it hasn't changed
app.use('/static/*', etag());
app.use('/api/*', etag());

// Serve CSS directly with long cache TTL (static asset)
// This is cached for 1 year with immutable flag
app.get('/static/styles.css', (c) => {
  return c.text(cssContent, 200, {
    'Content-Type': 'text/css',
    'Cache-Control': `public, max-age=${CacheTTL.STATIC}, s-maxage=${CacheTTL.STATIC}, immutable`,
  });
});

// Serve public marketing screenshots from R2 (allowlisted filenames only)
const PUBLIC_LANDING_IMAGES = new Set(['dashboard.png', 'execution.png', 'requirements.png', 'reports.png']);
app.get('/static/images/:name', async (c) => {
  const name = c.req.param('name');
  if (!PUBLIC_LANDING_IMAGES.has(name)) return c.text('Not found', 404);
  const object = await c.env.ATTACHMENTS.get(`public/landing/${name}`);
  if (!object) return c.text('Not found', 404);
  return new Response(object.body, {
    headers: {
      'Content-Type': object.httpMetadata?.contentType || 'image/png',
      'Cache-Control': 'public, max-age=604800, s-maxage=604800, immutable',
    },
  });
});

// Serve external libraries from CDN with caching proxy
// This reduces requests by caching CDN responses at the edge
app.get('/static/cdn/*', async (c) => {
  const path = c.req.path.replace('/static/cdn/', '');
  const cdnUrl = `https://cdn.jsdelivr.net/npm/${path}`;
  
  // Check edge cache first
  const cache = caches.default;
  const cacheKey = new Request(cdnUrl);
  const cachedResponse = await cache.match(cacheKey);
  
  if (cachedResponse) {
    const response = new Response(cachedResponse.body, cachedResponse);
    response.headers.set('X-Cache', 'HIT');
    return response;
  }
  
  // Fetch from CDN
  const response = await fetch(cdnUrl);
  
  if (response.ok) {
    const newResponse = new Response(response.body, {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('Content-Type') || 'application/javascript',
        'Cache-Control': `public, max-age=${CacheTTL.STATIC}, immutable`,
        'X-Cache': 'MISS',
      },
    });
    
    // Cache at edge (non-blocking)
    c.executionCtx.waitUntil(cache.put(cacheKey, newResponse.clone()));
    
    return newResponse;
  }
  
  return c.text('Not found', 404);
});

// API Routes
app.route('/api/auth', authRoutes);
app.route('/api/folders', foldersRoutes);
app.route('/api/test-cases', testCasesRoutes);
app.route('/api/tags', tagsRoutes);
app.route('/api/test-suites', testSuitesRoutes);
app.route('/api/test-runs', testRunsRoutes);
app.route('/api/dashboard', dashboardRoutes);
app.route('/api/requirements', requirementsRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/org', orgRoutes);
app.route('/api/plans', planRoutes);
app.route('/api/execution-runs', executionRunRoutes);
app.route('/api/attachments', attachmentRoutes);

app.use('/mcp', authMiddleware);
app.get('/mcp', mcpSse);
app.post('/mcp', mcpPost);
app.delete('/mcp', (c) => c.body(null, 204));

// Page Routes (SSR)
app.route('/', pageRoutes);

export default app;

