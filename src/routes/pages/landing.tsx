import type { Context } from 'hono';
import type { Bindings } from '../../types';

const faviconDataUri =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%232563EB'/%3E%3Cpath d='M9 16.5l4.5 4.5L23 11.5' stroke='%23ffffff' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' fill='none'/%3E%3C/svg%3E";

const pageTitle = 'TestCase Pro | Test Management for Agile Teams and AI Agents';
const pageDescription =
  'Open-source test management where agile teams and AI agents work together, from requirement analysis and traceability to AI test generation and reporting. Try the live demo, no signup.';

const structuredData = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'TestCase Pro',
  url: 'https://testcase.pro/',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  description: pageDescription,
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
  license: 'https://opensource.org/licenses/MIT',
  softwareHelp: 'https://github.com/Mani-QA/testcase.pro',
}).replace(/</g, '\\u003c');

const managerPoints = [
  {
    title: 'Know what is covered',
    body: 'Every requirement shows the test cases linked to it, so gaps are visible before the release, not after.',
  },
  {
    title: 'Track progress without chasing people',
    body: 'Pass, fail, and blocked counts update as testers record results, suite by suite.',
  },
  {
    title: 'Share reports in minutes',
    body: 'Filter by priority, status, or automation and export the list to CSV for stakeholders.',
  },
  {
    title: 'Keep sensitive work private',
    body: 'Restrict a suite or plan to the people who need it, and give everyone else read-only access.',
  },
];

const leaderPoints = [
  {
    title: 'Make release calls on live data',
    body: 'Pass rate and a 30-day execution trend are on the dashboard, always current.',
  },
  {
    title: 'Own your data and your costs',
    body: 'Open source under the MIT license. Run it in your own Cloudflare account with no per-seat licensing.',
  },
  {
    title: 'Control who can do what',
    body: 'Four roles, separate organizations, and scoped API keys keep access tight as teams grow.',
  },
  {
    title: 'Ready for AI-assisted testing',
    body: 'Coding agents can read your plans and record results, so automated runs land in the same place.',
  },
];

const alsoIncluded = [
  {
    title: 'Step-by-step test execution',
    body: 'Record Passed, Failed, or Blocked for every step, with notes on what actually happened.',
  },
  {
    title: 'Folders, tags, and CSV',
    body: 'Organize cases in nested folders and move them in and out of spreadsheets.',
  },
  {
    title: 'Test plans and tracked runs',
    body: 'Group cases into plans and keep a record of every run per environment.',
  },
  {
    title: 'File attachments',
    body: 'Attach screenshots, logs, and documents as evidence, up to 10 MB each.',
  },
];

export async function landingPage(c: Context<{ Bindings: Bindings }>) {
  const user = c.get('user');

  return c.html(
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>{pageTitle}</title>
        <link rel="icon" type="image/svg+xml" href={faviconDataUri} />
        <link rel="canonical" href="https://testcase.pro/" />

        <meta name="description" content={pageDescription} />
        <meta name="robots" content="index, follow" />

        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="TestCase Pro" />
        <meta property="og:url" content="https://testcase.pro/" />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={pageDescription} />
        <meta property="og:image" content="https://testcase.pro/static/images/dashboard.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={pageTitle} />
        <meta name="twitter:description" content={pageDescription} />
        <meta name="twitter:image" content="https://testcase.pro/static/images/dashboard.png" />

        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('tcp-theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}`,
          }}
        />

        <link rel="preconnect" href="https://fonts.googleapis.com" crossorigin="anonymous" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
        <link rel="preload" href="/static/styles.css?v=20261227h" as="style" />
        <link rel="stylesheet" href="/static/styles.css?v=20261227h" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block"
          rel="stylesheet"
        />
        <style
          dangerouslySetInnerHTML={{
            __html: `.landing-font { font-family: 'Geist', system-ui, -apple-system, sans-serif; }`,
          }}
        />
      </head>
      <body class="landing-font bg-white dark:bg-dark-background text-neutral-900 dark:text-neutral-100 antialiased">
        <div class="min-h-screen flex flex-col">
          <header class="sticky top-0 z-40 h-16 bg-white/95 dark:bg-dark-background/95 backdrop-blur border-b border-neutral-200/80 dark:border-dark-border">
            <div class="max-w-7xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-6">
              <a
                href="#top"
                class="flex items-center gap-2.5 shrink-0 focus:outline-none focus:ring-2 focus:ring-primary rounded-md"
              >
                <span class="w-6 h-6 rounded-[5px] bg-primary text-white flex items-center justify-center shrink-0">
                  <span class="material-symbols-outlined text-[15px]" aria-hidden="true">check</span>
                </span>
                <span class="text-[14px] font-semibold tracking-tight text-neutral-900 dark:text-white whitespace-nowrap">
                  TestCase Pro
                </span>
              </a>

              <nav class="hidden md:flex items-center gap-7 text-[13px] font-medium text-neutral-600 dark:text-neutral-400" aria-label="Primary">
                <a href="#coverage" class="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap">Coverage</a>
                <a href="#readiness" class="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap">Release readiness</a>
                <a href="#teams" class="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap">For teams</a>
                <a href="#agents" class="hover:text-neutral-900 dark:hover:text-white transition-colors whitespace-nowrap">AI agents</a>
              </nav>

              <div class="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onclick="window.toggleTcpTheme()"
                  aria-label="Toggle color theme"
                  class="inline-flex items-center justify-center w-8 h-8 rounded-md text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-dark-surface-subtle transition-colors"
                >
                  <span id="landing-theme-icon" class="material-symbols-outlined text-[18px]" aria-hidden="true">dark_mode</span>
                </button>

                {user ? (
                  <a
                    href="/dashboard"
                    class="inline-flex items-center justify-center h-8 px-3.5 rounded-md bg-primary hover:bg-primary-hover text-white text-[13px] font-medium whitespace-nowrap transition-colors"
                  >
                    Open dashboard
                  </a>
                ) : (
                  <>
                    <a
                      href="/dashboard"
                      class="hidden sm:inline-flex items-center justify-center h-8 px-3 text-[13px] font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white whitespace-nowrap transition-colors"
                    >
                      Explore demo
                    </a>
                    <a
                      href="/auth/signup"
                      class="hidden sm:inline-flex items-center justify-center h-8 px-3.5 rounded-md bg-primary hover:bg-primary-hover text-white text-[13px] font-medium whitespace-nowrap transition-colors"
                    >
                      Create workspace
                    </a>
                  </>
                )}

                <button
                  type="button"
                  onclick="window.toggleLandingMenu()"
                  aria-label="Toggle navigation menu"
                  aria-expanded="false"
                  id="mobile-menu-btn"
                  class="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-dark-surface-subtle"
                >
                  <span class="material-symbols-outlined text-[20px]" aria-hidden="true">menu</span>
                </button>
              </div>
            </div>

            <div id="mobile-menu" class="hidden md:hidden bg-white dark:bg-dark-surface border-b border-neutral-200 dark:border-dark-border px-5 py-4 flex flex-col gap-1">
              <a href="#coverage" onclick="window.toggleLandingMenu()" class="h-10 flex items-center text-[14px] font-medium">Coverage</a>
              <a href="#readiness" onclick="window.toggleLandingMenu()" class="h-10 flex items-center text-[14px] font-medium">Release readiness</a>
              <a href="#teams" onclick="window.toggleLandingMenu()" class="h-10 flex items-center text-[14px] font-medium">For teams</a>
              <a href="#agents" onclick="window.toggleLandingMenu()" class="h-10 flex items-center text-[14px] font-medium">AI agents</a>
              <div class="pt-3 mt-2 border-t border-neutral-200 dark:border-dark-border flex items-center gap-2">
                <a href="/dashboard" class="flex-1 inline-flex items-center justify-center h-10 rounded-md border border-neutral-300 dark:border-dark-border text-[13px] font-medium">
                  Explore demo
                </a>
                {!user && (
                  <a href="/auth/signup" class="flex-1 inline-flex items-center justify-center h-10 rounded-md bg-primary text-white text-[13px] font-medium">
                    Create workspace
                  </a>
                )}
              </div>
            </div>
          </header>

          <main id="top" class="flex-1">
            {/* Hero: outcome-led headline for QA managers and engineering leaders */}
            <section class="max-w-7xl mx-auto px-5 sm:px-8 pt-12 pb-16 lg:pt-16 lg:pb-24">
              <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                <div class="lg:col-span-6 space-y-6">
                  <h1 class="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] leading-[1.06] text-neutral-900 dark:text-white">
                    Test Management for Agile Teams and AI Agents.
                  </h1>
                  <p class="text-[17px] leading-[1.6] text-neutral-600 dark:text-neutral-400 max-w-[48ch]">
                    Modern teams now run more AI agents than people. TestCase Pro is where agile teams and agents work together at every step, from requirement analysis and traceability to AI test generation and reporting.
                  </p>
                  <div class="flex flex-wrap items-center gap-3 pt-2">
                    <a
                      href={user ? '/dashboard' : '/auth/signup'}
                      class="inline-flex items-center justify-center h-11 px-6 rounded-md bg-primary hover:bg-primary-hover text-white text-[15px] font-medium whitespace-nowrap transition-colors active:scale-[0.98]"
                    >
                      {user ? 'Open dashboard' : 'Create workspace'}
                    </a>
                    {!user && (
                      <a
                        href="/dashboard"
                        class="inline-flex items-center justify-center h-11 px-6 rounded-md border border-neutral-300 dark:border-dark-border hover:bg-neutral-50 dark:hover:bg-dark-surface text-[15px] font-medium text-neutral-900 dark:text-white whitespace-nowrap transition-colors active:scale-[0.98]"
                      >
                        Explore demo
                      </a>
                    )}
                  </div>
                </div>

                <div class="lg:col-span-6">
                  <figure class="rounded-lg border border-neutral-200 dark:border-dark-border overflow-hidden bg-neutral-50 dark:bg-dark-surface shadow-[0_12px_40px_rgba(15,23,42,0.08)]">
                    <img
                      src="/static/images/dashboard.png"
                      alt="TestCase Pro dashboard with test case count, pass rate, execution trend, and recent test suites"
                      width="1440"
                      height="900"
                      class="w-full h-auto block"
                    />
                  </figure>
                </div>
              </div>
            </section>

            {/* Capability 1: Requirements to coverage (split) */}
            <section id="coverage" class="border-t border-neutral-200 dark:border-dark-border bg-neutral-50/60 dark:bg-dark-surface/40">
              <div class="max-w-7xl mx-auto px-5 sm:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
                <div class="lg:col-span-5 space-y-5">
                  <h2 class="text-[28px] sm:text-[34px] font-semibold tracking-[-0.025em] leading-[1.15] text-neutral-900 dark:text-white">
                    Every requirement tested, and you can prove it.
                  </h2>
                  <p class="text-[15px] leading-[1.65] text-neutral-600 dark:text-neutral-400">
                    Write a user story and let AI draft the test cases, including steps and expected results. Each case stays linked to its requirement, so coverage is always visible.
                  </p>
                  <ul class="space-y-2.5 text-[14px] text-neutral-700 dark:text-neutral-300">
                    <li class="flex gap-2.5"><span class="material-symbols-outlined text-[18px] text-primary mt-px" aria-hidden="true">check</span><span>Draft cases from a requirement in seconds</span></li>
                    <li class="flex gap-2.5"><span class="material-symbols-outlined text-[18px] text-primary mt-px" aria-hidden="true">check</span><span>See linked test cases for each requirement</span></li>
                    <li class="flex gap-2.5"><span class="material-symbols-outlined text-[18px] text-primary mt-px" aria-hidden="true">check</span><span>Spot requirements that have no tests yet</span></li>
                  </ul>
                </div>

                <div class="lg:col-span-7">
                  <figure class="rounded-lg border border-neutral-200 dark:border-dark-border overflow-hidden bg-white dark:bg-dark-surface shadow-[0_12px_40px_rgba(15,23,42,0.07)]">
                    <img
                      src="/static/images/requirements.png"
                      alt="TestCase Pro requirements list showing the number of linked test cases for each requirement"
                      width="1440"
                      height="900"
                      class="w-full h-auto block"
                    />
                  </figure>
                </div>
              </div>
            </section>

            {/* Capability 2: Release readiness (stacked, full-width visual) */}
            <section id="readiness" class="border-t border-neutral-200 dark:border-dark-border">
              <div class="max-w-7xl mx-auto px-5 sm:px-8 py-16 lg:py-24 space-y-10">
                <div class="max-w-[640px] space-y-4">
                  <h2 class="text-[28px] sm:text-[34px] font-semibold tracking-[-0.025em] leading-[1.15] text-neutral-900 dark:text-white">
                    See release readiness without asking for a status update.
                  </h2>
                  <p class="text-[15px] leading-[1.65] text-neutral-600 dark:text-neutral-400">
                    Results feed a live dashboard and report. Pass rate, failures, blocked tests, and trends are always current, and every report exports to CSV.
                  </p>
                </div>

                <figure class="rounded-lg border border-neutral-200 dark:border-dark-border overflow-hidden bg-white dark:bg-dark-surface shadow-[0_16px_48px_rgba(15,23,42,0.07)]">
                  <img
                    src="/static/images/reports.png"
                    alt="TestCase Pro reports page with pass rate, execution status chart, priority chart, and trend"
                    width="1440"
                    height="900"
                    class="w-full h-auto block"
                  />
                </figure>
              </div>
            </section>

            {/* For QA managers and engineering leaders (text only, two columns) */}
            <section id="teams" class="border-t border-neutral-200 dark:border-dark-border bg-neutral-50/60 dark:bg-dark-surface/40">
              <div class="max-w-7xl mx-auto px-5 sm:px-8 py-16 lg:py-24 space-y-12">
                <h2 class="max-w-[640px] text-[28px] sm:text-[34px] font-semibold tracking-[-0.025em] leading-[1.15] text-neutral-900 dark:text-white">
                  Built for the people who answer for quality.
                </h2>

                <div class="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
                  <div>
                    <h3 class="text-[17px] font-semibold tracking-tight text-neutral-900 dark:text-white pb-4 border-b border-neutral-900/15 dark:border-white/15">
                      For QA managers
                    </h3>
                    <dl class="divide-y divide-neutral-200 dark:divide-dark-border">
                      {managerPoints.map((point) => (
                        <div key={point.title} class="py-4 space-y-1">
                          <dt class="text-[15px] font-medium text-neutral-900 dark:text-white">{point.title}</dt>
                          <dd class="text-[14px] leading-[1.65] text-neutral-600 dark:text-neutral-400">{point.body}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  <div>
                    <h3 class="text-[17px] font-semibold tracking-tight text-neutral-900 dark:text-white pb-4 border-b border-neutral-900/15 dark:border-white/15">
                      For CTOs and engineering leaders
                    </h3>
                    <dl class="divide-y divide-neutral-200 dark:divide-dark-border">
                      {leaderPoints.map((point) => (
                        <div key={point.title} class="py-4 space-y-1">
                          <dt class="text-[15px] font-medium text-neutral-900 dark:text-white">{point.title}</dt>
                          <dd class="text-[14px] leading-[1.65] text-neutral-600 dark:text-neutral-400">{point.body}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              </div>
            </section>

            {/* AI agents: plain language, no code */}
            <section id="agents" class="border-t border-neutral-200 dark:border-dark-border">
              <div class="max-w-7xl mx-auto px-5 sm:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14">
                <h2 class="lg:col-span-5 text-[28px] sm:text-[34px] font-semibold tracking-[-0.025em] leading-[1.15] text-neutral-900 dark:text-white">
                  Your AI coding agents can work with your test plans.
                </h2>
                <div class="lg:col-span-7 space-y-4 text-[15px] leading-[1.65] text-neutral-600 dark:text-neutral-400 max-w-[60ch]">
                  <p>
                    TestCase Pro includes a built-in connection for AI agents such as Gemini, Claude Code, and CI runners, using the open MCP standard. Agents can read plans, start runs, record results, and attach evidence.
                  </p>
                  <p>
                    Access is controlled with API keys that you create, scope, and revoke. Everything an agent records shows up in the same dashboard and reports as manual testing.
                  </p>
                </div>
              </div>
            </section>

            {/* Also included */}
            <section class="border-t border-neutral-200 dark:border-dark-border bg-neutral-50/60 dark:bg-dark-surface/40">
              <div class="max-w-7xl mx-auto px-5 sm:px-8 py-16 lg:py-24 space-y-10">
                <h2 class="text-[24px] sm:text-[28px] font-semibold tracking-[-0.025em] leading-[1.2] text-neutral-900 dark:text-white">
                  Everything else your testers need.
                </h2>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10">
                  {alsoIncluded.map((item) => (
                    <div key={item.title} class="border-t border-neutral-900/15 dark:border-white/15 pt-4 space-y-2">
                      <h3 class="text-[15px] font-semibold tracking-tight text-neutral-900 dark:text-white">{item.title}</h3>
                      <p class="text-[14px] leading-[1.65] text-neutral-600 dark:text-neutral-400">{item.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Final action */}
            <section class="border-t border-neutral-200 dark:border-dark-border">
              <div class="max-w-7xl mx-auto px-5 sm:px-8 py-14 lg:py-20 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div class="space-y-1.5">
                  <h2 class="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] text-neutral-900 dark:text-white">
                    Try it with a sample project.
                  </h2>
                  <p class="text-[14px] text-neutral-600 dark:text-neutral-400">
                    The demo includes requirements, test cases, runs, and reports. No signup needed.
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-3 shrink-0">
                  <a
                    href="/dashboard"
                    class="inline-flex items-center justify-center h-10 px-5 rounded-md border border-neutral-300 dark:border-dark-border bg-white dark:bg-dark-surface hover:bg-neutral-50 dark:hover:bg-dark-surface-subtle text-[14px] font-medium text-neutral-900 dark:text-white whitespace-nowrap transition-colors"
                  >
                    Explore demo
                  </a>
                  {!user && (
                    <a
                      href="/auth/signup"
                      class="inline-flex items-center justify-center h-10 px-5 rounded-md bg-primary hover:bg-primary-hover text-white text-[14px] font-medium whitespace-nowrap transition-colors"
                    >
                      Create workspace
                    </a>
                  )}
                </div>
              </div>
            </section>
          </main>

          <footer class="border-t border-neutral-200 dark:border-dark-border">
            <div class="max-w-7xl mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[13px] text-neutral-500 dark:text-neutral-400">
              <div class="flex items-center gap-4">
                <span class="font-medium text-neutral-900 dark:text-white">TestCase Pro</span>
                <span>MIT License</span>
              </div>
              <div class="flex flex-wrap items-center gap-5">
                <a href="/dashboard" class="hover:text-neutral-900 dark:hover:text-white transition-colors">Dashboard</a>
                <a href="/requirements" class="hover:text-neutral-900 dark:hover:text-white transition-colors">Requirements</a>
                <a href="/test-plan" class="hover:text-neutral-900 dark:hover:text-white transition-colors">Test Plans</a>
                <a href="/test-run" class="hover:text-neutral-900 dark:hover:text-white transition-colors">Test Runs</a>
                <a href="/reports" class="hover:text-neutral-900 dark:hover:text-white transition-colors">Reports</a>
                <a href="https://github.com/Mani-QA/testcase.pro" target="_blank" rel="noopener noreferrer" class="hover:text-neutral-900 dark:hover:text-white transition-colors">GitHub</a>
                <span>
                  By{' '}
                  <a href="https://ManiG.dev" target="_blank" rel="noopener noreferrer" class="text-neutral-900 dark:text-white hover:text-primary font-medium transition-colors">
                    ManiG
                  </a>
                </span>
              </div>
            </div>
          </footer>
        </div>

        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                var icon = document.getElementById('landing-theme-icon');
                function syncIcon() {
                  if (icon) icon.textContent = document.documentElement.classList.contains('dark') ? 'light_mode' : 'dark_mode';
                }
                syncIcon();
                window.toggleTcpTheme = function() {
                  var dark = document.documentElement.classList.toggle('dark');
                  try { localStorage.setItem('tcp-theme', dark ? 'dark' : 'light'); } catch (e) {}
                  syncIcon();
                };
                window.toggleLandingMenu = function() {
                  var menu = document.getElementById('mobile-menu');
                  var btn = document.getElementById('mobile-menu-btn');
                  if (!menu || !btn) return;
                  var hidden = menu.classList.toggle('hidden');
                  btn.setAttribute('aria-expanded', String(!hidden));
                };
              })();
            `,
          }}
        />
      </body>
    </html>,
  );
}
