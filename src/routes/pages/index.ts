import { Hono } from 'hono';
import type { Bindings } from '../../types';
import { authMiddleware } from '../../middleware/auth';
import { setCacheHeaders, CacheTTL } from '../../middleware/cache';

// Import page handlers
import { dashboardPage } from './dashboard';
import { testPlanPage, testCaseViewPage, testCaseEditPage, testCaseNewPage, importCsvPage } from './test-plan';
import { testRunListPage, testRunExecutePage, testRunCreatePage } from './test-run';
import { reportsPage } from './reports';
import { signInPage, signUpPage } from './auth';
import { requirementsPage, requirementsNewPage, requirementsDetailPage } from './requirements';
import { adminPage } from './admin';
import { landingPage } from './landing';

const pageRoutes = new Hono<{ Bindings: Bindings }>();

// Apply auth middleware to all routes
pageRoutes.use('*', authMiddleware);

// Marketing Landing Page
pageRoutes.get('/', landingPage);

// Dashboard
pageRoutes.get('/dashboard', dashboardPage);

// Requirements
pageRoutes.get('/requirements', requirementsPage);
pageRoutes.get('/requirements/new', requirementsNewPage);
pageRoutes.get('/requirements/:id', requirementsDetailPage);

// Test Plan pages
pageRoutes.get('/test-plan', testPlanPage);
pageRoutes.get('/test-plan/import', importCsvPage);
pageRoutes.get('/test-case/new', testCaseNewPage);
pageRoutes.get('/test-case/:id', testCaseViewPage);
pageRoutes.get('/test-case/:id/edit', testCaseEditPage);

// Test Run pages
pageRoutes.get('/test-run', testRunListPage);
pageRoutes.get('/test-run/create', testRunCreatePage);
pageRoutes.get('/test-run/:id', testRunExecutePage);

// Reports
pageRoutes.get('/reports', reportsPage);
pageRoutes.get('/admin', adminPage);

// Auth pages
pageRoutes.get('/auth/signin', signInPage);
pageRoutes.get('/auth/signup', signUpPage);

export { pageRoutes };

