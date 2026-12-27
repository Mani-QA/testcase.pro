import type { FC } from 'hono/jsx';
import type { User } from '../types';

interface LayoutProps {
  children: any;
  user: User | null;
  currentPath: string;
  title?: string;
}

const navItems = [
  { href: '/dashboard', icon: 'dashboard', label: 'Dashboard' },
  { href: '/requirements', icon: 'fact_check', label: 'Requirements' },
  { href: '/test-plan', icon: 'folder_open', label: 'Test Plans' },
  { href: '/test-run', icon: 'play_circle', label: 'Test Runs' },
  { href: '/reports', icon: 'bar_chart', label: 'Reports' },
];

const faviconDataUri =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%232563EB'/%3E%3Cpath d='M9 16.5l4.5 4.5L23 11.5' stroke='%23ffffff' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' fill='none'/%3E%3C/svg%3E";

export const Layout: FC<LayoutProps> = ({ children, user, currentPath, title }) => {
  const items = user?.role === 'admin'
    ? [...navItems, { href: '/admin', icon: 'admin_panel_settings', label: 'Admin' }]
    : navItems;
  const workspaceLabel = user?.orgName || 'CloudShop Core';
  const activeLabel = items.find((i) => currentPath === i.href || currentPath.startsWith(i.href + '/'))?.label || title || 'Workspace';

  const cmdItems = JSON.stringify(
    items.map((item) => ({
      label: item.label,
      href: item.href,
      icon: item.icon,
      group: 'Navigate',
    })).concat(
      user
        ? [
            { label: 'New Test Case', href: '/test-case/new', icon: 'add_box', group: 'Quick Actions' },
            { label: 'New Test Run', href: '/test-run/create', icon: 'play_arrow', group: 'Quick Actions' },
            { label: 'New Requirement', href: '/requirements/new', icon: 'note_add', group: 'Quick Actions' },
          ]
        : [
            { label: 'Sign In', href: '/auth/signin', icon: 'login', group: 'Account' },
            { label: 'Create Account', href: '/auth/signup', icon: 'person_add', group: 'Account' },
          ],
    ),
  ).replace(/</g, '\\u003c');

  return (
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>{title ? `${title} | TestCase Pro` : 'TestCase Pro'}</title>
        <link rel="icon" type="image/svg+xml" href={faviconDataUri} />

        {/* SEO Meta Tags */}
        <meta name="description" content="TestCase Pro - Professional Test Case Management System for QA teams" />
        <meta name="robots" content="index, follow" />

        {/* Early theme hydration to avoid light/dark flash */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('tcp-theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}`,
          }}
        />

        {/* Preconnects */}
        <link rel="dns-prefetch" href="https://fonts.googleapis.com" />
        <link rel="dns-prefetch" href="https://cdn.jsdelivr.net" />
        <link rel="preconnect" href="https://fonts.googleapis.com" crossorigin="anonymous" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin="anonymous" />

        {/* Styles & Fonts (Stitch Master Design System: Inter + JetBrains Mono + Material Symbols) */}
        <link rel="preload" href="/static/styles.css?v=20261227g" as="style" />
        <link rel="stylesheet" href="/static/styles.css?v=20261227g" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
        <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
        <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block" rel="stylesheet" />

        {/* Scripts */}
        <script src="https://cdn.jsdelivr.net/npm/htmx.org@1.9.10/dist/htmx.min.js"></script>
        <script src="https://cdn.jsdelivr.net/npm/alpinejs@3.13.3/dist/cdn.min.js" defer></script>
        <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js" defer></script>
      </head>
      <body
        class="bg-light-background dark:bg-dark-background text-light-on-surface dark:text-dark-on-surface font-sans antialiased"
        x-data={`{
          sidebarOpen: false,
          sidebarCollapsed: false,
          cmdOpen: false,
          cmdQuery: '',
          isDark: false,
          init() {
            this.isDark = document.documentElement.classList.contains('dark');
            try { this.sidebarCollapsed = localStorage.getItem('tcp-sidebar') === 'collapsed'; } catch (e) {}
            window.addEventListener('keydown', (e) => {
              if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                this.cmdOpen = !this.cmdOpen;
                this.cmdQuery = '';
                if (this.cmdOpen) this.$nextTick(() => this.$refs.cmdInput?.focus());
              } else if (e.key === 'Escape' && this.cmdOpen) {
                this.cmdOpen = false;
              }
            });
          },
          toggleTheme() {
            this.isDark = !this.isDark;
            document.documentElement.classList.toggle('dark', this.isDark);
            try { localStorage.setItem('tcp-theme', this.isDark ? 'dark' : 'light'); } catch (e) {}
          },
          toggleCollapse() {
            this.sidebarCollapsed = !this.sidebarCollapsed;
            try { localStorage.setItem('tcp-sidebar', this.sidebarCollapsed ? 'collapsed' : 'expanded'); } catch (e) {}
          },
          cmdItems: ${cmdItems},
          filteredCmd() {
            const q = this.cmdQuery.trim().toLowerCase();
            if (!q) return this.cmdItems;
            return this.cmdItems.filter(i => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q));
          }
        }`}
      >
        <div class="min-h-screen flex bg-light-background dark:bg-dark-background">
          {/* Mobile Sidebar Backdrop */}
          <div
            x-show="sidebarOpen"
            x-transition=""
            x-on:click="sidebarOpen = false"
            class="fixed inset-0 z-40 bg-dark-background/50 lg:hidden"
            style="display: none;"
            aria-hidden="true"
          />

          {/* Stitch Left Navigation Sidebar */}
          <aside
            aria-label="Primary Navigation"
            class="fixed lg:sticky top-0 left-0 z-50 lg:z-30 h-screen bg-light-surface dark:bg-dark-surface border-r border-light-border dark:border-dark-border flex flex-col justify-between transition-all duration-200 shrink-0 lg:translate-x-0"
            x-bind:class="(sidebarOpen ? 'translate-x-0 ' : '-translate-x-full ') + (sidebarCollapsed ? 'lg:w-16 w-[240px]' : 'w-[240px]')"
          >
            <div class="flex flex-col gap-3 p-3 overflow-y-auto scrollbar-thin">
              {/* Brand & Workspace Switcher */}
              <div class="flex items-center justify-between gap-2 px-1 py-1">
                <a
                  href="/dashboard"
                  class="flex items-center gap-2.5 min-w-0 flex-1 rounded-md px-1.5 py-1.5 hover:bg-light-surface-subtle dark:hover:bg-dark-surface-subtle transition-colors"
                >
                  <span class="w-7 h-7 rounded-md bg-primary text-white flex items-center justify-center shrink-0">
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                  </span>
                  <span class="flex flex-col min-w-0 flex-1" x-show="!sidebarCollapsed">
                    <span class="text-[13px] font-semibold leading-tight text-light-on-surface dark:text-dark-on-surface truncate">
                      {workspaceLabel}
                    </span>
                    <span class="text-[11px] font-medium text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">
                      TestCase Pro
                    </span>
                  </span>
                </a>
                <button
                  type="button"
                  x-on:click="sidebarOpen = false"
                  class="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md text-light-on-surface-secondary hover:bg-light-surface-subtle"
                  aria-label="Close navigation menu"
                >
                  <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
                </button>
              </div>

              {/* Global Search Trigger (Cmd+K) */}
              <button
                type="button"
                x-on:click="cmdOpen = true; cmdQuery = ''; $nextTick(() => $refs.cmdInput?.focus())"
                class="flex items-center justify-between gap-2 w-full h-9 px-2.5 rounded-md bg-light-background dark:bg-dark-background border border-light-border dark:border-dark-border hover:border-light-border-strong dark:hover:border-dark-border-strong text-light-on-surface-muted dark:text-dark-on-surface-muted transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
                aria-label="Open global search"
              >
                <span class="flex items-center gap-2 min-w-0">
                  <span class="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">search</span>
                  <span class="text-[13px] truncate" x-show="!sidebarCollapsed">Search...</span>
                </span>
                <kbd
                  x-show="!sidebarCollapsed"
                  class="inline-flex items-center px-1.5 py-0.5 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-mono text-[11px] text-light-on-surface-secondary dark:text-dark-on-surface-secondary"
                >
                  ⌘K
                </kbd>
              </button>

              {/* Main Navigation Links */}
              <nav class="flex flex-col gap-1 mt-1" aria-label="Main menu">
                {items.map((item) => {
                  const isActive = currentPath === item.href || currentPath.startsWith(item.href + '/');
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      x-on:click="sidebarOpen = false"
                      aria-current={isActive ? 'page' : undefined}
                      title={item.label}
                      class={`flex items-center gap-3 h-10 lg:h-9 px-2.5 rounded-md text-[13px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary ${
                        isActive
                          ? 'bg-primary-tint dark:bg-dark-surface-subtle text-primary dark:text-white'
                          : 'text-light-on-surface-secondary dark:text-dark-on-surface-secondary hover:bg-light-surface-subtle dark:hover:bg-dark-surface-subtle hover:text-light-on-surface dark:hover:text-white'
                      }`}
                    >
                      <span class="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">{item.icon}</span>
                      <span class="truncate" x-show="!sidebarCollapsed">{item.label}</span>
                    </a>
                  );
                })}
              </nav>
            </div>

            {/* Bottom Account / Collapse Section */}
            <div class="p-3 border-t border-light-border dark:border-dark-border space-y-2">
              {user ? (
                <div class="space-y-1.5">
                  <div class="flex items-center gap-2.5 px-2 py-1.5">
                    <span class="w-7 h-7 rounded-full bg-primary-tint dark:bg-dark-surface-subtle text-primary font-semibold text-xs flex items-center justify-center shrink-0">
                      {(user.fullName || user.email).slice(0, 1).toUpperCase()}
                    </span>
                    <div class="flex-1 min-w-0" x-show="!sidebarCollapsed">
                      <p class="text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                        {user.fullName || user.email}
                      </p>
                      <p class="text-[11px] text-light-on-surface-muted truncate">{user.role}</p>
                    </div>
                  </div>
                  <form action="/api/auth/signout" method="post" x-show="!sidebarCollapsed">
                    <button
                      type="submit"
                      class="w-full flex items-center gap-2 px-2.5 py-1.5 text-[12px] font-medium text-light-on-surface-secondary hover:text-failed hover:bg-failed-bg rounded-md transition-colors"
                    >
                      <span class="material-symbols-outlined text-[16px]" aria-hidden="true">logout</span>
                      <span>Sign Out</span>
                    </button>
                  </form>
                </div>
              ) : (
                <div class="space-y-2" x-show="!sidebarCollapsed">
                  <div class="px-2.5 py-2 rounded-md bg-blocked-bg border border-amber-200 dark:bg-dark-surface-subtle dark:border-dark-border">
                    <p class="text-[11px] font-semibold text-on-blocked-bg dark:text-amber-300">Guest Preview</p>
                    <p class="text-[11px] text-on-blocked-bg/80 dark:text-dark-on-surface-secondary">Read-only demo workspace</p>
                  </div>
                  <a
                    href="/auth/signin"
                    class="flex items-center justify-center gap-1.5 w-full h-9 px-3 rounded-md bg-primary hover:bg-primary-hover text-white text-[13px] font-medium transition-colors"
                  >
                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">login</span>
                    <span>Sign In</span>
                  </a>
                </div>
              )}

              <button
                type="button"
                x-on:click="toggleCollapse()"
                class="hidden lg:flex items-center gap-2 w-full h-8 px-2.5 rounded-md text-light-on-surface-secondary dark:text-dark-on-surface-secondary hover:bg-light-surface-subtle dark:hover:bg-dark-surface-subtle text-[12px] font-medium transition-colors"
                aria-label="Toggle sidebar width"
              >
                <span class="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true" x-text="sidebarCollapsed ? 'left_panel_open' : 'left_panel_close'">left_panel_close</span>
                <span x-show="!sidebarCollapsed">Collapse</span>
              </button>
            </div>
          </aside>

          {/* Main Workspace Column */}
          <div class="flex-1 min-w-0 flex flex-col">
            {/* Sticky 56px Top Header Bar */}
            <header class="sticky top-0 z-20 h-14 bg-light-surface dark:bg-dark-surface border-b border-light-border dark:border-dark-border px-4 lg:px-6 flex items-center justify-between gap-3">
              <div class="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  x-on:click="sidebarOpen = true"
                  class="lg:hidden inline-flex items-center justify-center w-9 h-9 -ml-1 rounded-md text-light-on-surface-secondary hover:bg-light-surface-subtle"
                  aria-label="Open navigation menu"
                >
                  <span class="material-symbols-outlined text-[22px]" aria-hidden="true">menu</span>
                </button>
                <nav aria-label="Breadcrumb" class="flex items-center gap-1.5 min-w-0 text-[13px]">
                  <span class="hidden sm:inline text-light-on-surface-muted dark:text-dark-on-surface-muted truncate">{workspaceLabel}</span>
                  <span class="hidden sm:inline text-light-on-surface-muted dark:text-dark-on-surface-muted" aria-hidden="true">/</span>
                  <span class="font-medium text-light-on-surface dark:text-dark-on-surface truncate">{activeLabel}</span>
                </nav>
                <span class="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-surface-subtle dark:bg-dark-surface-subtle border border-light-border dark:border-dark-border text-[12px] font-medium text-light-on-surface-secondary dark:text-dark-on-surface-secondary">
                  <span class="w-1.5 h-1.5 rounded-full bg-primary" aria-hidden="true"></span>
                  <span>{user ? 'Live Workspace' : 'CloudShop Demo'}</span>
                </span>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                {user ? (
                  <a
                    href="/test-case/new"
                    class="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-light-surface dark:bg-dark-surface hover:bg-light-surface-subtle dark:hover:bg-dark-surface-subtle border border-light-border dark:border-dark-border text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface transition-colors"
                  >
                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
                    <span>Create</span>
                  </a>
                ) : (
                  <a
                    href="/auth/signin"
                    class="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-primary hover:bg-primary-hover text-white text-[12px] font-medium transition-colors"
                  >
                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">login</span>
                    <span>Sign In</span>
                  </a>
                )}

                <button
                  type="button"
                  x-on:click="toggleTheme()"
                  class="inline-flex items-center justify-center w-8 h-8 rounded-md text-light-on-surface-secondary dark:text-dark-on-surface-secondary hover:bg-light-surface-subtle dark:hover:bg-dark-surface-subtle border border-light-border dark:border-dark-border transition-colors"
                  aria-label="Toggle color theme"
                  title="Toggle light/dark theme"
                >
                  <span class="material-symbols-outlined text-[18px]" aria-hidden="true" x-text="isDark ? 'light_mode' : 'dark_mode'">dark_mode</span>
                </button>
              </div>
            </header>

            {/* Main Content */}
            <main class="flex-1 overflow-auto pb-20 lg:pb-0">
              <div class="min-h-full flex flex-col">
                <div class="flex-1">{children}</div>
                <footer class="py-4 text-center text-xs text-light-on-surface-muted dark:text-dark-on-surface-muted border-t border-light-border/60 dark:border-dark-border/60" role="contentinfo" data-testid="app-footer">
                  Developed by{' '}
                  <a
                    href="https://ManiG.dev"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-primary hover:text-primary-hover font-medium transition-colors"
                    aria-label="Visit ManiG's website"
                  >
                    ManiG
                  </a>
                  {' '}with{' '}
                  <span class="text-failed" aria-label="love">&#10084;</span>
                </footer>
              </div>
            </main>
          </div>
        </div>

        {/* Global Command Palette (Cmd+K) — ported from Stitch CommandPalette.html */}
        <div
          x-show="cmdOpen"
          x-transition=""
          class="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-dark-background/50 backdrop-blur-[2px]"
          x-on:click="if ($event.target === $el) cmdOpen = false"
          style="display: none;"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <div class="w-full max-w-[580px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-xl shadow-strong overflow-hidden">
            <div class="flex items-center gap-3 px-4 py-3 border-b border-light-border dark:border-dark-border">
              <span class="material-symbols-outlined text-[20px] text-light-on-surface-muted" aria-hidden="true">search</span>
              <input
                x-ref="cmdInput"
                type="text"
                x-model="cmdQuery"
                placeholder="Jump to a page or quick action..."
                class="w-full bg-transparent text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder-light-on-surface-muted focus:outline-none"
              />
              <kbd class="px-1.5 py-0.5 rounded bg-light-surface-subtle dark:bg-dark-surface-subtle border border-light-border dark:border-dark-border font-mono text-[11px] text-light-on-surface-muted">
                ESC
              </kbd>
            </div>
            <div class="max-h-[320px] overflow-y-auto p-2 space-y-1">
              <template x-for="item in filteredCmd()" x-bind:key="item.href + item.label">
                <a
                  x-bind:href="item.href"
                  class="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg hover:bg-primary-tint dark:hover:bg-dark-surface-subtle text-light-on-surface dark:text-dark-on-surface transition-colors"
                >
                  <span class="flex items-center gap-3 min-w-0">
                    <span class="material-symbols-outlined text-[18px] text-light-on-surface-muted" aria-hidden="true" x-text="item.icon"></span>
                    <span class="text-[13px] font-medium truncate" x-text="item.label"></span>
                  </span>
                  <span class="text-[11px] font-medium text-light-on-surface-muted" x-text="item.group"></span>
                </a>
              </template>
              <div x-show="filteredCmd().length === 0" class="py-8 text-center text-[13px] text-light-on-surface-muted">
                No matching pages or actions.
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Bottom Navigation */}
        <nav class="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-light-surface dark:bg-dark-surface border-t border-light-border dark:border-dark-border safe-area-bottom">
          <div class="flex items-center justify-around py-1.5">
            {navItems.map((item) => {
              const isActive = currentPath === item.href || currentPath.startsWith(item.href + '/');
              return (
                <a
                  key={item.href}
                  href={item.href}
                  class={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-md transition-colors min-w-[56px] ${
                    isActive
                      ? 'text-primary'
                      : 'text-light-on-surface-muted hover:text-light-on-surface'
                  }`}
                >
                  <span class="material-symbols-outlined text-[20px]" aria-hidden="true">{item.icon}</span>
                  <span class="text-[10px] font-medium">{item.label.replace('Test ', '')}</span>
                </a>
              );
            })}
          </div>
        </nav>

        {/* Toast Container */}
        <div id="toast-container" class="fixed top-16 right-4 z-50 space-y-2"></div>

        {/* Toast Script */}
        <script dangerouslySetInnerHTML={{ __html: `
          window.showToast = function(message, type = 'success') {
            const container = document.getElementById('toast-container');
            if (!container) return;
            const toast = document.createElement('div');
            const colors = {
              success: 'bg-passed text-white',
              error: 'bg-failed text-white',
              warning: 'bg-blocked text-white',
              info: 'bg-primary text-white',
            };
            toast.className = 'toast-enter px-4 py-2.5 rounded-lg shadow-medium flex items-center gap-2 text-[13px] font-medium ' + (colors[type] || colors.info);
            toast.textContent = message;
            container.appendChild(toast);
            setTimeout(() => {
              toast.classList.remove('toast-enter');
              toast.classList.add('toast-exit');
              setTimeout(() => toast.remove(), 300);
            }, 3500);
          };
          document.body.addEventListener('htmx:afterRequest', function(event) {
            if (event.detail.successful && event.detail.xhr.getResponseHeader('X-Toast-Message')) {
              window.showToast(
                event.detail.xhr.getResponseHeader('X-Toast-Message'),
                event.detail.xhr.getResponseHeader('X-Toast-Type') || 'success'
              );
            }
          });
        ` }} />
      </body>
    </html>
  );
};
