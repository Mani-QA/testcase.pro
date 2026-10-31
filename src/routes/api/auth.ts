import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import type { Bindings } from '../../types';
import { createDb } from '../../db';
import { users, organizations } from '../../db/schema';
import { eq } from 'drizzle-orm';
import { 
  hashPassword, 
  verifyPassword, 
  createToken, 
  createAuthCookie, 
  createLogoutCookie,
  requestIsSecure,
  slugify,
} from '../../lib/auth';
import { authMiddleware } from '../../middleware/auth';
import { clientIp, rateLimit } from '../../lib/rate-limit';

const authRoutes = new Hono<{ Bindings: Bindings }>();

// Apply auth middleware to all routes
authRoutes.use('*', authMiddleware);

// Signup schema
const signupSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  fullName: z.string().min(1).max(120).optional(),
  organizationName: z.string().min(2).max(120).optional(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(48).optional(),
});

// Signin schema
const signinSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

// POST /api/auth/signup - handles both JSON and form data
authRoutes.post('/signup', async (c) => {
  const contentType = c.req.header('Content-Type') || '';
  let email: string, password: string, fullName: string | undefined, organizationName: string | undefined, slug: string | undefined;
  
  if (contentType.includes('application/json')) {
    const body = await c.req.json();
    email = body.email;
    password = body.password;
    fullName = body.fullName;
    organizationName = body.organizationName;
    slug = body.slug;
  } else {
    const formData = await c.req.parseBody();
    email = formData.email as string;
    password = formData.password as string;
    fullName = formData.fullName as string | undefined;
    organizationName = formData.organizationName as string | undefined;
    slug = formData.slug as string | undefined;
  }

  const limit = await rateLimit(c.env.SESSIONS, `signup:${clientIp(c.req.raw)}`, 5, 3600);
  if (!limit.allowed) {
    if (contentType.includes('application/json')) return c.json({ error: 'Too many signup attempts. Try again later.' }, 429);
    return c.redirect('/auth/signup?error=rate');
  }

  const parsed = signupSchema.safeParse({ email, password, fullName, organizationName, slug });
  if (!parsed.success) {
    if (contentType.includes('application/json')) return c.json({ error: 'Invalid signup details', details: parsed.error.flatten() }, 400);
    return c.redirect('/auth/signup?error=invalid');
  }
  
  const db = createDb(c.env.DB);
  const normalizedEmail = parsed.data.email.toLowerCase();
  const orgName = parsed.data.organizationName?.trim() || `${parsed.data.fullName || normalizedEmail.split('@')[0]}'s Organization`;
  
  try {
    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    
    if (existingUser) {
      if (contentType.includes('application/json')) return c.json({ error: 'Email already registered' }, 400);
      return c.redirect('/auth/signup?error=exists');
    }
    
    const passwordHash = await hashPassword(parsed.data.password);
    let slugValue = slugify(parsed.data.slug || orgName);
    let created: { orgId: number; orgName: string; userId: number; email: string; fullName: string | null } | null = null;
    let lastError: unknown;
    for (let attempt = 0; attempt < 5; attempt++) {
      const [taken] = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.slug, slugValue)).limit(1);
      if (taken) {
        slugValue = `${slugify(parsed.data.slug || orgName)}-${attempt + 2}`;
        continue;
      }
      try {
        const now = new Date().toISOString();
        const [orgResult, userResult] = await c.env.DB.batch([
          c.env.DB.prepare(
            'INSERT INTO organizations (name, slug, updated_at) VALUES (?, ?, ?) RETURNING id, name',
          ).bind(orgName, slugValue, now),
          c.env.DB.prepare(
            `INSERT INTO users (org_id, email, password_hash, full_name, role, status)
             VALUES (last_insert_rowid(), ?, ?, ?, 'admin', 'active')
             RETURNING id, email, full_name`,
          ).bind(normalizedEmail, passwordHash, parsed.data.fullName || null),
        ]);
        const orgRow = orgResult.results?.[0] as { id: number; name: string } | undefined;
        const userRow = userResult.results?.[0] as { id: number; email: string; full_name: string | null } | undefined;
        if (!orgRow || !userRow) throw new Error('Organization signup did not return the new records');
        created = {
          orgId: orgRow.id,
          orgName: orgRow.name,
          userId: userRow.id,
          email: userRow.email,
          fullName: userRow.full_name,
        };
        break;
      } catch (error) {
        lastError = error;
        slugValue = `${slugify(parsed.data.slug || orgName)}-${attempt + 2}`;
      }
    }
    if (!created) throw lastError ?? new Error('Could not create the organization');
    
    const token = await createToken(
      created.userId,
      created.email,
      created.fullName,
      c.env.JWT_SECRET,
      created.orgId,
      'admin',
    );
    
    const secureCookie = requestIsSecure(c.req.url, c.req.header('x-forwarded-proto'));
    c.header('Set-Cookie', createAuthCookie(token, undefined, secureCookie));
    
    if (contentType.includes('application/json')) {
      return c.json({
        user: {
          id: created.userId,
          email: created.email,
          name: created.fullName || created.email,
          role: 'admin',
          orgId: created.orgId,
          orgName: created.orgName,
        },
      });
    }
    return c.redirect('/dashboard');
  } catch (error) {
    console.error('Signup error:', error);
    if (contentType.includes('application/json')) return c.json({ error: 'Failed to create account' }, 500);
    return c.redirect('/auth/signup?error=failed');
  }
});

// POST /api/auth/signin - handles both JSON and form data
authRoutes.post('/signin', async (c) => {
  const contentType = c.req.header('Content-Type') || '';
  let email: string, password: string;
  
  if (contentType.includes('application/json')) {
    const body = await c.req.json();
    email = body.email;
    password = body.password;
  } else {
    const formData = await c.req.parseBody();
    email = formData.email as string;
    password = formData.password as string;
  }
  
  const limit = await rateLimit(c.env.SESSIONS, `signin:${clientIp(c.req.raw)}:${(email || '').toLowerCase()}`, 10, 900);
  if (!limit.allowed) {
    if (contentType.includes('application/json')) return c.json({ error: 'Too many sign-in attempts. Try again later.' }, 429);
    return c.redirect('/auth/signin?error=rate');
  }
  
  if (!email || !password) {
    if (contentType.includes('application/json')) {
      return c.json({ error: 'Email and password are required' }, 400);
    }
    return c.redirect('/auth/signin?error=invalid');
  }
  
  const db = createDb(c.env.DB);
  
  try {
    // Find user
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);
    
    if (!user) {
      if (contentType.includes('application/json')) {
        return c.json({ error: 'Invalid email or password' }, 401);
      }
      return c.redirect('/auth/signin?error=invalid');
    }
    
    // Verify password
    if (user.status === 'disabled') {
      if (contentType.includes('application/json')) return c.json({ error: 'This account has been disabled' }, 403);
      return c.redirect('/auth/signin?error=disabled');
    }
    
    const isValidPassword = await verifyPassword(password, user.passwordHash);
    
    if (!isValidPassword) {
      if (contentType.includes('application/json')) {
        return c.json({ error: 'Invalid email or password' }, 401);
      }
      return c.redirect('/auth/signin?error=invalid');
    }
    
    // Create JWT token
    const token = await createToken(
      user.id,
      user.email,
      user.fullName,
      c.env.JWT_SECRET,
      user.orgId,
      user.role,
    );
    
    // Set auth cookie
    const secureCookie = requestIsSecure(c.req.url, c.req.header('x-forwarded-proto'));
    c.header('Set-Cookie', createAuthCookie(token, undefined, secureCookie));
    
    if (contentType.includes('application/json')) {
      return c.json({
        user: {
          id: user.id,
          email: user.email,
          name: user.fullName || user.email,
          role: user.role,
          orgId: user.orgId,
        },
      });
    }
    return c.redirect('/dashboard');
  } catch (error) {
    console.error('Signin error:', error);
    const contentType = c.req.header('Content-Type') || '';
    if (contentType.includes('application/json')) {
      return c.json({ error: 'Failed to sign in' }, 500);
    }
    return c.redirect('/auth/signin?error=failed');
  }
});

// POST /api/auth/signout
authRoutes.post('/signout', async (c) => {
  const secureCookie = requestIsSecure(c.req.url, c.req.header('x-forwarded-proto'));
  c.header('Set-Cookie', createLogoutCookie(secureCookie));
  return c.json({ success: true });
});

// GET /api/auth/session
authRoutes.get('/session', async (c) => {
  const user = c.get('user');
  
  if (!user) {
    return c.json({ user: null });
  }
  
  return c.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.fullName || user.email,
      role: user.role,
      orgId: user.orgId,
      orgName: user.orgName,
    },
  });
});

export { authRoutes };

