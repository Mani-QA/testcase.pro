import { format, subDays } from 'date-fns';

/**
 * Self-contained, read-only sample dataset for unauthenticated Guest Mode.
 * Never touches D1 or exposes real tenant data. All IDs are deterministic
 * and all execution timestamps are anchored relative to today so charts
 * remain populated on every visit.
 */

const DEMO_ORG_ID = 0;

function daysAgoIso(days: number, hour = 14): string {
  // Cloudflare Workers freezes Date.now() to 0 during global scope init;
  // callers that run at request time always get today's real date.
  const nowMs = Date.now();
  const d = subDays(new Date(nowMs), days);
  d.setUTCHours(hour, 15, 0, 0);
  return d.toISOString();
}

/**
 * Re-anchors an ISO date that was evaluated at Worker module-init (1969/1970)
 * onto the current wall clock at request time.
 */
function fixWorkerEpochDate(iso: string | null | undefined, fallbackDaysAgo = 0): string {
  if (!iso) return daysAgoIso(fallbackDaysAgo);
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed) || parsed < 86_400_000 * 365) {
    // Delta from epoch (negative days stored at module init)
    const offsetDays = Math.max(0, Math.round(-parsed / 86_400_000));
    return daysAgoIso(offsetDays || fallbackDaysAgo);
  }
  return iso;
}

export interface DemoAuthor {
  id: number;
  fullName: string;
  email: string;
}

const authors: Record<number, DemoAuthor> = {
  1: { id: 1, fullName: 'Sarah Chen', email: 'sarah.chen@demo.testcase.pro' },
  2: { id: 2, fullName: 'Marcus Rodriguez', email: 'marcus.r@demo.testcase.pro' },
  3: { id: 3, fullName: 'Priya Patel', email: 'priya.patel@demo.testcase.pro' },
};

export const demoFolders = [
  { id: 101, name: 'Authentication & SSO', parentId: null, projectName: 'CloudShop', orgId: DEMO_ORG_ID, createdAt: daysAgoIso(45) },
  { id: 102, name: 'Product Catalog', parentId: null, projectName: 'CloudShop', orgId: DEMO_ORG_ID, createdAt: daysAgoIso(45) },
  { id: 103, name: 'Checkout & Payments', parentId: null, projectName: 'CloudShop', orgId: DEMO_ORG_ID, createdAt: daysAgoIso(44) },
  { id: 104, name: 'Card & Wallet Flows', parentId: 103, projectName: 'CloudShop', orgId: DEMO_ORG_ID, createdAt: daysAgoIso(42) },
  { id: 105, name: 'Order Management', parentId: null, projectName: 'CloudShop', orgId: DEMO_ORG_ID, createdAt: daysAgoIso(40) },
  { id: 106, name: 'API & Security', parentId: null, projectName: 'CloudShop', orgId: DEMO_ORG_ID, createdAt: daysAgoIso(38) },
];

export const demoTags = [
  { id: 1, name: 'Smoke', orgId: DEMO_ORG_ID },
  { id: 2, name: 'Regression', orgId: DEMO_ORG_ID },
  { id: 3, name: 'P0', orgId: DEMO_ORG_ID },
  { id: 4, name: 'API', orgId: DEMO_ORG_ID },
  { id: 5, name: 'Security', orgId: DEMO_ORG_ID },
  { id: 6, name: 'AI Generated', orgId: DEMO_ORG_ID },
];

export const demoPlans = [
  {
    id: 1,
    orgId: DEMO_ORG_ID,
    title: 'Release 2.4 Full Regression Plan',
    description: 'End-to-end validation covering authentication, checkout, payments, refunds, and API rate limiting before the Q4 production rollout.',
    status: 'active',
    visibility: 'public' as const,
    createdBy: 1,
    createdAt: daysAgoIso(21),
    updatedAt: daysAgoIso(1),
  },
  {
    id: 2,
    orgId: DEMO_ORG_ID,
    title: 'Holiday Peak Checkout Readiness',
    description: 'High-priority smoke and payment gateway checks targeting 3DS verification, coupon stacking, and mobile Safari checkout.',
    status: 'active',
    visibility: 'public' as const,
    createdBy: 2,
    createdAt: daysAgoIso(10),
    updatedAt: daysAgoIso(0),
  },
];

export const demoRequirements = [
  {
    id: 1,
    reqId: 'REQ-001',
    title: 'SSO and Multi-Factor Authentication',
    description: 'Users must be able to sign in using corporate SAML 2.0 SSO or email/password with TOTP multi-factor authentication. Sessions expire after 12 hours of inactivity and lock for 15 minutes after 5 consecutive failed attempts.',
    status: 'Approved',
    orgId: DEMO_ORG_ID,
    createdAt: daysAgoIso(35),
    updatedAt: daysAgoIso(12),
  },
  {
    id: 2,
    reqId: 'REQ-002',
    title: 'Faceted Catalog Search & Filtering',
    description: 'Shoppers can search products by keyword, SKU, or brand and filter by price range, availability, and rating. Search responses must return within 300ms p95 and preserve active filters on browser back navigation.',
    status: 'Approved',
    orgId: DEMO_ORG_ID,
    createdAt: daysAgoIso(33),
    updatedAt: daysAgoIso(10),
  },
  {
    id: 3,
    reqId: 'REQ-003',
    title: 'Guest & Authenticated Cart Persistence',
    description: 'Items added while browsing as a guest must automatically merge into the user cart upon sign-in without duplicating line items or exceeding available inventory counts.',
    status: 'Approved',
    orgId: DEMO_ORG_ID,
    createdAt: daysAgoIso(30),
    updatedAt: daysAgoIso(8),
  },
  {
    id: 4,
    reqId: 'REQ-004',
    title: 'Multi-Method Checkout & 3DS Payments',
    description: 'Checkout supports Visa/Mastercard with 3D Secure 2.0 challenge handling, Apple Pay, and store credit. Duplicate payment submissions must be rejected via idempotency keys.',
    status: 'Approved',
    orgId: DEMO_ORG_ID,
    createdAt: daysAgoIso(28),
    updatedAt: daysAgoIso(5),
  },
  {
    id: 5,
    reqId: 'REQ-005',
    title: 'Promotional Codes & Discount Rules',
    description: 'Support percentage, fixed-amount, and free-shipping promo codes with minimum order thresholds, single-use enforcement, and clear inline validation messages when expired or ineligible.',
    status: 'In Review',
    orgId: DEMO_ORG_ID,
    createdAt: daysAgoIso(24),
    updatedAt: daysAgoIso(4),
  },
  {
    id: 6,
    reqId: 'REQ-006',
    title: 'Order Tracking & Self-Service Cancellation',
    description: 'Customers can view real-time carrier tracking events and cancel unshipped orders directly from Order History. Cancelled orders trigger an automatic refund and inventory restock.',
    status: 'Approved',
    orgId: DEMO_ORG_ID,
    createdAt: daysAgoIso(20),
    updatedAt: daysAgoIso(3),
  },
  {
    id: 7,
    reqId: 'REQ-007',
    title: 'Partial & Full Refund Processing',
    description: 'Support agents can issue full or line-item partial refunds against settled orders. Refund totals must never exceed the captured charge and must generate an updated PDF credit memo.',
    status: 'In Review',
    orgId: DEMO_ORG_ID,
    createdAt: daysAgoIso(15),
    updatedAt: daysAgoIso(2),
  },
  {
    id: 8,
    reqId: 'REQ-008',
    title: 'Public API Rate Limiting & Token Scopes',
    description: 'Bearer API keys enforce read/write/admin scopes and return HTTP 429 with Retry-After headers when exceeding 120 requests per minute per tenant.',
    status: 'Draft',
    orgId: DEMO_ORG_ID,
    createdAt: daysAgoIso(9),
    updatedAt: daysAgoIso(1),
  },
];

interface DemoStep {
  id: number;
  testCaseId: number;
  stepNumber: number;
  action: string;
  expectedResult: string;
}

interface DemoTestCaseRaw {
  id: number;
  title: string;
  description: string;
  preConditions: string;
  priority: 'High' | 'Medium' | 'Low';
  status: string;
  isAutomated: boolean;
  folderId: number;
  authorId: number;
  tagIds: number[];
  reqIds: number[];
  createdDaysAgo: number;
  steps: Array<[string, string]>;
}

const rawTestCases: DemoTestCaseRaw[] = [
  {
    id: 1,
    title: 'Login with valid SSO credentials and TOTP code',
    description: 'Verify a corporate user can complete SAML 2.0 SSO login followed by a valid 6-digit authenticator code.',
    preConditions: 'User account has SSO enabled and TOTP device enrolled.',
    priority: 'High',
    status: 'Approved',
    isAutomated: true,
    folderId: 101,
    authorId: 1,
    tagIds: [1, 3, 5],
    reqIds: [1],
    createdDaysAgo: 29,
    steps: [
      ['Navigate to /auth/signin and click "Continue with SSO".', 'User is redirected to the configured identity provider.'],
      ['Authenticate with valid corporate email and password.', 'IdP posts a signed SAML assertion back to CloudShop.'],
      ['Enter the current 6-digit TOTP verification code.', 'User is redirected to the dashboard with an active session cookie.'],
    ],
  },
  {
    id: 2,
    title: 'Account locks after 5 consecutive failed logins',
    description: 'Ensure brute-force protection locks the account for 15 minutes after 5 invalid password attempts.',
    preConditions: 'Active user account exists with no prior failed attempts.',
    priority: 'High',
    status: 'Approved',
    isAutomated: true,
    folderId: 101,
    authorId: 1,
    tagIds: [2, 5],
    reqIds: [1],
    createdDaysAgo: 28,
    steps: [
      ['Submit an invalid password 4 times for the test account.', 'Each request returns 401 with remaining-attempt feedback.'],
      ['Submit a 5th invalid password attempt.', 'Account is locked and returns HTTP 423 with lockout duration.'],
      ['Attempt login with the correct password immediately after.', 'Login remains rejected until the 15-minute cooldown expires.'],
    ],
  },
  {
    id: 3,
    title: 'Expired session redirects cleanly to sign-in',
    description: 'Verify users with expired JWT cookies are redirected to /auth/signin without losing their intended path.',
    preConditions: 'Browser holds an expired auth_token cookie.',
    priority: 'Medium',
    status: 'Approved',
    isAutomated: true,
    folderId: 101,
    authorId: 3,
    tagIds: [2, 5],
    reqIds: [1],
    createdDaysAgo: 26,
    steps: [
      ['Open /orders while holding an expired session cookie.', 'Server returns 302 redirect to /auth/signin?next=/orders.'],
      ['Sign in with valid credentials.', 'User lands back on /orders with no console or cookie errors.'],
    ],
  },
  {
    id: 4,
    title: 'Search products by SKU and apply price filter',
    description: 'Verify exact SKU search returns the matching product and combined price filters narrow results accurately.',
    preConditions: 'Catalog contains at least 200 active SKUs across price tiers.',
    priority: 'High',
    status: 'Approved',
    isAutomated: true,
    folderId: 102,
    authorId: 2,
    tagIds: [1, 2],
    reqIds: [2],
    createdDaysAgo: 25,
    steps: [
      ['Enter SKU "CS-PRO-402" into the header search input.', 'Matching product appears as the top result in under 300ms.'],
      ['Clear search, filter category to "Electronics" and max price to $150.', 'All displayed products belong to Electronics and cost <= $150.'],
      ['Open a product detail page and click browser Back.', 'Category and max-price filters remain active.'],
    ],
  },
  {
    id: 5,
    title: 'Empty search state shows helpful suggestions',
    description: 'Confirm queries with zero matches display trending categories and a one-click reset action.',
    preConditions: 'Shopper is on the catalog listing page.',
    priority: 'Low',
    status: 'Approved',
    isAutomated: false,
    folderId: 102,
    authorId: 2,
    tagIds: [2],
    reqIds: [2],
    createdDaysAgo: 24,
    steps: [
      ['Search for "zzzznonexistent99".', 'Zero-results banner appears with suggested popular categories.'],
      ['Click "Clear filters".', 'Default product catalog grid reloads immediately.'],
    ],
  },
  {
    id: 6,
    title: 'Merge guest cart items on sign-in',
    description: 'Ensure items added before login merge into the authenticated user cart without duplicating SKUs.',
    preConditions: 'Authenticated user already has 1x SKU-A in cart; guest adds 2x SKU-A and 1x SKU-B.',
    priority: 'High',
    status: 'Approved',
    isAutomated: true,
    folderId: 103,
    authorId: 3,
    tagIds: [1, 2, 3],
    reqIds: [3],
    createdDaysAgo: 22,
    steps: [
      ['Browse as guest and add 2x SKU-A and 1x SKU-B to cart.', 'Header cart badge shows 3 items.'],
      ['Sign in with the existing customer account.', 'Cart merges to 3x SKU-A and 1x SKU-B without losing items.'],
      ['Refresh the page.', 'Merged cart counts persist from the backend database.'],
    ],
  },
  {
    id: 7,
    title: 'Complete checkout with Visa 3DS challenge',
    description: 'Verify full card payment flow including 3D Secure 2.0 OTP verification and order confirmation.',
    preConditions: 'Customer has 1+ in-stock item in cart and a saved shipping address.',
    priority: 'High',
    status: 'Approved',
    isAutomated: true,
    folderId: 104,
    authorId: 1,
    tagIds: [1, 3],
    reqIds: [4],
    createdDaysAgo: 20,
    steps: [
      ['Proceed to checkout and select the 3DS test Visa card.', 'Order summary displays subtotal, tax, and shipping accurately.'],
      ['Click "Place Order" and complete the 3DS challenge modal.', 'Payment is authorized and captured with a transaction ID.'],
      ['Verify confirmation screen and order history.', 'Order appears with status "Confirmed" and email receipt is queued.'],
    ],
  },
  {
    id: 8,
    title: 'Reject duplicate payment via idempotency key',
    description: 'Confirm double-clicking Pay Now or retrying a timed-out POST does not double-charge the customer.',
    preConditions: 'Checkout session is open with a valid payment method.',
    priority: 'High',
    status: 'Approved',
    isAutomated: true,
    folderId: 104,
    authorId: 1,
    tagIds: [3, 4, 5],
    reqIds: [4],
    createdDaysAgo: 19,
    steps: [
      ['Send POST /api/checkout/pay with Idempotency-Key "key-123".', 'Returns HTTP 201 and creates a single charge.'],
      ['Replay the identical request with the same Idempotency-Key.', 'Returns the cached response without creating a second charge.'],
    ],
  },
  {
    id: 9,
    title: 'Apple Pay express checkout on Safari mobile',
    description: 'Verify Apple Pay sheet opens cleanly and captures shipping/contact details in a single step.',
    preConditions: 'iOS Safari device with Apple Pay wallet configured.',
    priority: 'High',
    status: 'Ready',
    isAutomated: false,
    folderId: 104,
    authorId: 2,
    tagIds: [1, 3],
    reqIds: [4],
    createdDaysAgo: 17,
    steps: [
      ['Open cart on mobile Safari and tap "Apple Pay".', 'Native Apple Pay payment sheet launches with total amount.'],
      ['Authenticate with Face ID.', 'Order completes and navigates to confirmation view.'],
    ],
  },
  {
    id: 10,
    title: 'Apply percentage promo code with minimum spend',
    description: 'Validate WELCOME15 applies 15% off subtotal only when the cart exceeds $50.',
    preConditions: 'Active coupon WELCOME15 requires $50 minimum spend.',
    priority: 'Medium',
    status: 'Approved',
    isAutomated: true,
    folderId: 103,
    authorId: 3,
    tagIds: [2, 6],
    reqIds: [5],
    createdDaysAgo: 16,
    steps: [
      ['With a $35 cart, apply code "WELCOME15".', 'Inline error explains minimum order of $50 is required.'],
      ['Increase quantity so subtotal reaches $60 and reapply.', 'Discount of $9.00 is applied and total updates immediately.'],
    ],
  },
  {
    id: 11,
    title: 'Reject expired or already-redeemed coupon',
    description: 'Ensure expired promo codes show a clear reason and do not alter order totals.',
    preConditions: 'Coupon EXPIRED10 past end date; ONCE20 already redeemed by user.',
    priority: 'Medium',
    status: 'Ready',
    isAutomated: true,
    folderId: 103,
    authorId: 3,
    tagIds: [2, 6],
    reqIds: [5],
    createdDaysAgo: 14,
    steps: [
      ['Submit coupon "EXPIRED10" at checkout.', 'Error banner displays "This promo code has expired."'],
      ['Submit single-use coupon "ONCE20" again.', 'Error banner displays "You have already used this promo code."'],
    ],
  },
  {
    id: 12,
    title: 'Cancel unshipped order and trigger auto-refund',
    description: 'Verify customer can self-cancel a Processing order and inventory is automatically restored.',
    preConditions: 'Order is in "Processing" status with no shipping label created.',
    priority: 'High',
    status: 'Approved',
    isAutomated: true,
    folderId: 105,
    authorId: 2,
    tagIds: [2, 3],
    reqIds: [6],
    createdDaysAgo: 12,
    steps: [
      ['Open Order Details and click "Cancel Order".', 'Confirmation modal warns the cancellation cannot be undone.'],
      ['Confirm cancellation.', 'Order status changes to "Cancelled" and refund status shows "Pending".'],
      ['Check SKU inventory level.', 'Available stock count increments back by the cancelled quantity.'],
    ],
  },
  {
    id: 13,
    title: 'Block cancellation once order has shipped',
    description: 'Confirm Cancel button is hidden/disabled and backend API rejects cancellation for Shipped orders.',
    preConditions: 'Order is in "Shipped" status with a valid tracking number.',
    priority: 'Medium',
    status: 'Approved',
    isAutomated: true,
    folderId: 105,
    authorId: 2,
    tagIds: [2, 4],
    reqIds: [6],
    createdDaysAgo: 10,
    steps: [
      ['Open a shipped order in Order History.', 'Carrier tracking timeline is displayed; Cancel button is unavailable.'],
      ['Send POST /api/orders/:id/cancel directly.', 'API returns HTTP 409 Conflict with descriptive error.'],
    ],
  },
  {
    id: 14,
    title: 'Issue partial line-item refund and credit memo',
    description: 'Verify support agent can refund a single line item and download a valid PDF credit memo.',
    preConditions: 'Settled order contains 2 distinct line items totaling $140.',
    priority: 'High',
    status: 'Approved',
    isAutomated: false,
    folderId: 105,
    authorId: 1,
    tagIds: [2, 3],
    reqIds: [7],
    createdDaysAgo: 8,
    steps: [
      ['Open settled order in Admin Console and select "Issue Refund".', 'Refund form lists each line item with refundable balance.'],
      ['Select Item 1 ($40) and submit refund.', 'Refund succeeds; remaining refundable balance updates to $100.'],
      ['Click "Download Credit Memo".', 'PDF opens with accurate line-item breakdown and refund reference ID.'],
    ],
  },
  {
    id: 15,
    title: 'API key enforces read-only scope on mutations',
    description: 'Verify a tcm_live_ key scoped to read returns HTTP 403 on POST/PUT/DELETE requests.',
    preConditions: 'Active API key exists with scopes=["read"].',
    priority: 'High',
    status: 'Approved',
    isAutomated: true,
    folderId: 106,
    authorId: 1,
    tagIds: [4, 5],
    reqIds: [8],
    createdDaysAgo: 6,
    steps: [
      ['Call GET /api/orders with the read-scoped Bearer token.', 'Request succeeds with HTTP 200.'],
      ['Call POST /api/orders with the same token.', 'Request is rejected with HTTP 403 "missing the write scope".'],
    ],
  },
  {
    id: 16,
    title: 'API rate limiter returns 429 with Retry-After',
    description: 'Confirm exceeding 120 requests/minute per tenant triggers HTTP 429 and Retry-After header.',
    preConditions: 'Load test script sends sequential authenticated requests.',
    priority: 'Medium',
    status: 'Draft',
    isAutomated: true,
    folderId: 106,
    authorId: 3,
    tagIds: [4, 5, 6],
    reqIds: [8],
    createdDaysAgo: 4,
    steps: [
      ['Send 120 GET requests within 60 seconds.', 'All 120 requests succeed with HTTP 200.'],
      ['Send request #121 within the same minute window.', 'API returns HTTP 429 with a positive numeric Retry-After header.'],
    ],
  },
];

export const demoTestCases = rawTestCases.map((tc) => {
  const steps: DemoStep[] = tc.steps.map(([action, expectedResult], idx) => ({
    id: tc.id * 100 + idx + 1,
    testCaseId: tc.id,
    stepNumber: idx + 1,
    action,
    expectedResult,
  }));
  const tags = tc.tagIds
    .map((tid) => demoTags.find((t) => t.id === tid))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));
  const folder = demoFolders.find((f) => f.id === tc.folderId) || null;
  const author = authors[tc.authorId] || authors[1];
  const createdAt = daysAgoIso(tc.createdDaysAgo);

  return {
    id: tc.id,
    title: tc.title,
    description: tc.description,
    preConditions: tc.preConditions,
    priority: tc.priority,
    status: tc.status,
    isAutomated: tc.isAutomated,
    folderId: tc.folderId,
    authorId: tc.authorId,
    orgId: DEMO_ORG_ID,
    visibility: 'public' as const,
    createdAt,
    updatedAt: createdAt,
    steps,
    tags,
    folder,
    author,
    reqIds: tc.reqIds,
  };
});

export const demoRequirementsWithCounts = demoRequirements.map((req) => ({
  ...req,
  testCaseCount: demoTestCases.filter((tc) => tc.reqIds.includes(req.id)).length,
}));

export function getDemoRequirementDetail(id: number) {
  const requirement = demoRequirements.find((r) => r.id === id);
  if (!requirement) return null;
  const linkedCases = demoTestCases
    .filter((tc) => tc.reqIds.includes(id))
    .map((tc) => ({
      id: tc.id,
      title: tc.title,
      description: tc.description,
      priority: tc.priority,
      status: tc.status,
      isAutomated: tc.isAutomated,
      steps: tc.steps,
    }));
  return { requirement, linkedCases };
}

export function getDemoTestCases() {
  return demoTestCases.map((tc) => ({
    ...tc,
    createdAt: fixWorkerEpochDate(tc.createdAt, 10),
    updatedAt: fixWorkerEpochDate(tc.updatedAt, 10),
  }));
}

export function getDemoTestCaseById(id: number) {
  const tc = demoTestCases.find((item) => item.id === id);
  if (!tc) return null;
  return {
    ...tc,
    createdAt: fixWorkerEpochDate(tc.createdAt, 10),
    updatedAt: fixWorkerEpochDate(tc.updatedAt, 10),
  };
}

export const demoTestSuites = [
  {
    id: 1,
    title: 'Release 2.4 Full Regression',
    description: 'Comprehensive regression pass ahead of the v2.4 production release.',
    status: 'In Progress',
    createdBy: 1,
    orgId: DEMO_ORG_ID,
    visibility: 'public' as const,
    createdAt: daysAgoIso(14),
    updatedAt: daysAgoIso(0),
    creator: authors[1],
  },
  {
    id: 2,
    title: 'Checkout & Payments Smoke',
    description: 'Critical path checkout, 3DS card, Apple Pay, and promo code validation.',
    status: 'Completed',
    createdBy: 2,
    orgId: DEMO_ORG_ID,
    visibility: 'public' as const,
    createdAt: daysAgoIso(9),
    updatedAt: daysAgoIso(1),
    creator: authors[2],
  },
  {
    id: 3,
    title: 'Auth & Security Audit',
    description: 'SSO, TOTP MFA, lockout thresholds, API scopes, and rate-limit enforcement.',
    status: 'In Progress',
    createdBy: 3,
    orgId: DEMO_ORG_ID,
    visibility: 'public' as const,
    createdAt: daysAgoIso(6),
    updatedAt: daysAgoIso(0),
    creator: authors[3],
  },
  {
    id: 4,
    title: 'Order Lifecycle & Refunds',
    description: 'Self-service order cancellation, inventory restock, and partial PDF refunds.',
    status: 'Completed',
    createdBy: 2,
    orgId: DEMO_ORG_ID,
    visibility: 'public' as const,
    createdAt: daysAgoIso(3),
    updatedAt: daysAgoIso(0),
    creator: authors[2],
  },
];

export const demoFormalRuns = [
  {
    id: 1,
    orgId: DEMO_ORG_ID,
    planId: 1,
    title: 'v2.4 Staging Sign-Off Run',
    environment: 'staging',
    status: 'active',
    visibility: 'public' as const,
    createdBy: 1,
    createdAt: daysAgoIso(5),
    updatedAt: daysAgoIso(0),
    passedCount: 9,
    failedCount: 1,
    blockedCount: 1,
    untestedCount: 1,
  },
  {
    id: 2,
    orgId: DEMO_ORG_ID,
    planId: 2,
    title: 'Checkout Hotfix Verification',
    environment: 'pre-prod',
    status: 'completed',
    visibility: 'public' as const,
    createdBy: 2,
    createdAt: daysAgoIso(3),
    updatedAt: daysAgoIso(1),
    passedCount: 6,
    failedCount: 0,
    blockedCount: 0,
    untestedCount: 0,
  },
  {
    id: 3,
    orgId: DEMO_ORG_ID,
    planId: 1,
    title: 'API Security Regression',
    environment: 'staging',
    status: 'active',
    visibility: 'public' as const,
    createdBy: 3,
    createdAt: daysAgoIso(1),
    updatedAt: daysAgoIso(0),
    passedCount: 4,
    failedCount: 1,
    blockedCount: 0,
    untestedCount: 1,
  },
];

interface DemoEntryRaw {
  suiteId: number;
  testCaseId: number;
  status: 'Passed' | 'Failed' | 'Blocked' | 'Not Run';
  daysAgo: number;
  actualResult: string;
  assignedTo: number;
}

const rawRunEntries: DemoEntryRaw[] = [
  // Suite 1: Release 2.4 Full Regression (14 entries)
  { suiteId: 1, testCaseId: 1, status: 'Passed', daysAgo: 26, actualResult: 'SSO + TOTP completed in 1.8s.', assignedTo: 1 },
  { suiteId: 1, testCaseId: 2, status: 'Passed', daysAgo: 24, actualResult: 'Account locked cleanly on attempt #5.', assignedTo: 1 },
  { suiteId: 1, testCaseId: 3, status: 'Passed', daysAgo: 22, actualResult: 'Redirect preserved /orders return path.', assignedTo: 3 },
  { suiteId: 1, testCaseId: 4, status: 'Passed', daysAgo: 20, actualResult: 'SKU lookup returned in 142ms p95.', assignedTo: 2 },
  { suiteId: 1, testCaseId: 5, status: 'Passed', daysAgo: 18, actualResult: 'Suggestions rendered and clear filter worked.', assignedTo: 2 },
  { suiteId: 1, testCaseId: 6, status: 'Passed', daysAgo: 16, actualResult: 'Guest cart merged with exact SKU quantities.', assignedTo: 3 },
  { suiteId: 1, testCaseId: 7, status: 'Passed', daysAgo: 14, actualResult: '3DS challenge succeeded; order #CS-88412 created.', assignedTo: 1 },
  { suiteId: 1, testCaseId: 8, status: 'Passed', daysAgo: 13, actualResult: 'Duplicate POST returned cached 201 response.', assignedTo: 1 },
  { suiteId: 1, testCaseId: 9, status: 'Blocked', daysAgo: 11, actualResult: 'Blocked awaiting sandbox Apple Pay merchant cert renewal.', assignedTo: 2 },
  { suiteId: 1, testCaseId: 10, status: 'Passed', daysAgo: 9, actualResult: 'WELCOME15 applied $9 discount correctly.', assignedTo: 3 },
  { suiteId: 1, testCaseId: 11, status: 'Failed', daysAgo: 7, actualResult: 'EXPIRED10 returned generic 400 error instead of expiration message (DEF-418).', assignedTo: 3 },
  { suiteId: 1, testCaseId: 12, status: 'Passed', daysAgo: 5, actualResult: 'Order cancelled and inventory restocked.', assignedTo: 2 },
  { suiteId: 1, testCaseId: 14, status: 'Passed', daysAgo: 3, actualResult: 'Partial refund issued; PDF memo generated.', assignedTo: 1 },
  { suiteId: 1, testCaseId: 16, status: 'Not Run', daysAgo: 1, actualResult: '', assignedTo: 3 },

  // Suite 2: Checkout & Payments Smoke (6 entries)
  { suiteId: 2, testCaseId: 6, status: 'Passed', daysAgo: 12, actualResult: 'Cart persisted cleanly across sign-in.', assignedTo: 2 },
  { suiteId: 2, testCaseId: 7, status: 'Passed', daysAgo: 10, actualResult: 'Visa 3DS2 auth captured in 2.1s.', assignedTo: 1 },
  { suiteId: 2, testCaseId: 8, status: 'Passed', daysAgo: 8, actualResult: 'Idempotency key blocked duplicate charge.', assignedTo: 1 },
  { suiteId: 2, testCaseId: 9, status: 'Passed', daysAgo: 6, actualResult: 'Apple Pay completed on iOS 18 Safari.', assignedTo: 2 },
  { suiteId: 2, testCaseId: 10, status: 'Passed', daysAgo: 4, actualResult: 'Minimum spend check passed.', assignedTo: 3 },
  { suiteId: 2, testCaseId: 11, status: 'Passed', daysAgo: 2, actualResult: 'Expired code rejected cleanly.', assignedTo: 3 },

  // Suite 3: Auth & Security Audit (6 entries)
  { suiteId: 3, testCaseId: 1, status: 'Passed', daysAgo: 15, actualResult: 'SAML assertion signature validated.', assignedTo: 1 },
  { suiteId: 3, testCaseId: 2, status: 'Passed', daysAgo: 11, actualResult: 'Lockout verified via automated suite.', assignedTo: 1 },
  { suiteId: 3, testCaseId: 3, status: 'Passed', daysAgo: 8, actualResult: 'HttpOnly and SameSite=Strict flags verified.', assignedTo: 3 },
  { suiteId: 3, testCaseId: 8, status: 'Passed', daysAgo: 4, actualResult: 'Replay returned original transaction reference.', assignedTo: 1 },
  { suiteId: 3, testCaseId: 15, status: 'Passed', daysAgo: 2, actualResult: 'Read-scoped key rejected POST with 403.', assignedTo: 1 },
  { suiteId: 3, testCaseId: 16, status: 'Failed', daysAgo: 0, actualResult: 'Retry-After header missing on burst 429 response (DEF-423).', assignedTo: 3 },

  // Suite 4: Order Lifecycle & Refunds (5 entries)
  { suiteId: 4, testCaseId: 12, status: 'Passed', daysAgo: 5, actualResult: 'Auto-refund queued and stock incremented.', assignedTo: 2 },
  { suiteId: 4, testCaseId: 13, status: 'Passed', daysAgo: 3, actualResult: 'Shipped order returned HTTP 409 on cancel.', assignedTo: 2 },
  { suiteId: 4, testCaseId: 14, status: 'Passed', daysAgo: 2, actualResult: 'PDF credit memo totals matched charge.', assignedTo: 1 },
  { suiteId: 4, testCaseId: 4, status: 'Passed', daysAgo: 1, actualResult: 'Restocked SKU immediately searchable.', assignedTo: 2 },
  { suiteId: 4, testCaseId: 10, status: 'Not Run', daysAgo: 0, actualResult: '', assignedTo: 3 },
];

export const demoRunEntries = rawRunEntries.map((entry, idx) => ({
  id: idx + 1,
  testSuiteId: entry.suiteId,
  testCaseId: entry.testCaseId,
  status: entry.status,
  actualResult: entry.actualResult || null,
  executedAt: entry.status === 'Not Run' ? null : daysAgoIso(entry.daysAgo, 10 + (idx % 8)),
  assignedTo: entry.assignedTo,
  orgId: DEMO_ORG_ID,
}));

export function getDemoSuitesWithStats() {
  return demoTestSuites.map((suite) => {
    const entries = demoRunEntries.filter((e) => e.testSuiteId === suite.id);
    const total = entries.length;
    const passed = entries.filter((e) => e.status === 'Passed').length;
    const failed = entries.filter((e) => e.status === 'Failed').length;
    const blocked = entries.filter((e) => e.status === 'Blocked').length;
    const notRun = entries.filter((e) => e.status === 'Not Run').length;
    return {
      ...suite,
      createdAt: fixWorkerEpochDate(suite.createdAt, 5),
      updatedAt: fixWorkerEpochDate(suite.updatedAt, 0),
      stats: { total, passed, failed, blocked, notRun },
    };
  });
}

export function getDemoSuiteDetail(suiteId: number) {
  const suite = demoTestSuites.find((s) => s.id === suiteId);
  if (!suite) return null;

  const entries = demoRunEntries
    .filter((e) => e.testSuiteId === suiteId)
    .map((entry) => {
      const testCase = demoTestCases.find((tc) => tc.id === entry.testCaseId) || null;
      const steps = (testCase?.steps || []).map((step) => ({
        ...step,
        resultStatus: entry.status,
        actualResult: entry.actualResult || '',
      }));
      return { entry, testCase, steps };
    });

  const total = entries.length;
  const passed = entries.filter((e) => e.entry.status === 'Passed').length;
  const failed = entries.filter((e) => e.entry.status === 'Failed').length;
  const blocked = entries.filter((e) => e.entry.status === 'Blocked').length;

  return { suite, entries, stats: { total, passed, failed, blocked } };
}

export function getDemoDashboardData() {
  const statusOrder = ['Passed', 'Failed', 'Blocked', 'Not Run'] as const;
  const statusData = statusOrder
    .map((status) => ({
      status,
      count: demoRunEntries.filter((e) => e.status === status).length,
    }))
    .filter((s) => s.count > 0);

  const byDate = new Map<string, number>();
  for (const entry of demoRunEntries) {
    if (!entry.executedAt) continue;
    const key = fixWorkerEpochDate(entry.executedAt, 0).slice(0, 10);
    byDate.set(key, (byDate.get(key) || 0) + 1);
  }

  const trendData = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([isoDate, count]) => ({
      date: format(new Date(`${isoDate}T12:00:00Z`), 'MMM d'),
      count,
    }));

  return {
    summary: {
      totalTestCases: demoTestCases.length,
      totalTestSuites: demoTestSuites.length,
      totalTestRuns: demoRunEntries.length,
      totalRequirements: demoRequirements.length,
    },
    statusData,
    trendData,
  };
}

export function getDemoReportsData(filters: {
  priority?: string;
  status?: string;
  automated?: string;
}) {
  const dash = getDemoDashboardData();
  const priorityCounts = new Map<string, number>();
  for (const tc of demoTestCases) {
    priorityCounts.set(tc.priority, (priorityCounts.get(tc.priority) || 0) + 1);
  }
  const priorityData = Array.from(priorityCounts.entries()).map(([priority, count]) => ({
    priority,
    count,
  }));

  const suiteStats = getDemoSuitesWithStats().map((s) => ({
    name: s.title,
    total: s.stats.total,
    passed: s.stats.passed,
    passRate: s.stats.total > 0 ? Math.round((s.stats.passed / s.stats.total) * 100) : 0,
  }));

  let filteredCases = demoTestCases.map((tc) => ({
    testCase: tc,
    folder: tc.folder,
    author: tc.author,
  }));

  if (filters.priority) {
    filteredCases = filteredCases.filter((item) => item.testCase.priority === filters.priority);
  }
  if (filters.status) {
    filteredCases = filteredCases.filter((item) => item.testCase.status === filters.status);
  }
  if (filters.automated) {
    const isAutomated = filters.automated === 'true';
    filteredCases = filteredCases.filter((item) => item.testCase.isAutomated === isAutomated);
  }

  return {
    summary: dash.summary,
    statusData: dash.statusData,
    priorityData,
    trendData: dash.trendData,
    suiteStats,
    allTestCases: filteredCases,
  };
}
