import type { Context } from 'hono';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Bindings } from '../../types';
import { Layout } from '../../components/Layout';
import { createDb } from '../../db';
import { apiKeys, users } from '../../db/schema';

export async function adminPage(c: Context<{ Bindings: Bindings }>) {
  const user = c.get('user');
  if (!user) return c.redirect('/auth/signin');
  if (user.role !== 'admin') return c.redirect('/dashboard');

  const db = createDb(c.env.DB);
  const members = await db.select({
    id: users.id,
    email: users.email,
    fullName: users.fullName,
    role: users.role,
    status: users.status,
    createdAt: users.createdAt,
  }).from(users).where(eq(users.orgId, user.orgId)).orderBy(users.email);

  const keys = await db.select({
    id: apiKeys.id,
    name: apiKeys.name,
    keyPrefix: apiKeys.keyPrefix,
    scopes: apiKeys.scopes,
    lastUsedAt: apiKeys.lastUsedAt,
    expiresAt: apiKeys.expiresAt,
    createdAt: apiKeys.createdAt,
  }).from(apiKeys).where(and(eq(apiKeys.orgId, user.orgId), isNull(apiKeys.revokedAt))).orderBy(desc(apiKeys.createdAt));

  const origin = new URL(c.req.url).origin;
  const mcpUrl = `${origin}/mcp`;
  const config = JSON.stringify({
    mcpServers: {
      'testcase-pro': {
        url: mcpUrl,
        transport: 'streamable-http',
        headers: { Authorization: 'Bearer tcm_live_YOUR_KEY' },
      },
    },
  }, null, 2);

  const adminState = `{
          tab: 'users',
          inviteOpen: false,
          keyOpen: false,
          secret: '',
          saving: false,
          async send(url, method, body) {
            this.saving = true;
            try {
              const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: body ? JSON.stringify(body) : undefined,
              });
              const data = await response.json().catch(function () { return {}; });
              if (!response.ok) {
                window.showToast(data.error || 'Request failed', 'error');
                return null;
              }
              return data;
            } catch (error) {
              window.showToast('Network error', 'error');
              return null;
            } finally {
              this.saving = false;
            }
          },
          async invite(event) {
            const form = new FormData(event.target);
            const data = await this.send('/api/admin/users', 'POST', {
              fullName: form.get('fullName'),
              email: form.get('email'),
              role: form.get('role'),
              password: form.get('password'),
            });
            if (data) {
              window.showToast('User added');
              window.location.reload();
            }
          },
          async updateUser(id, field, value) {
            const data = await this.send('/api/admin/users/' + id, 'PUT', { [field]: value });
            if (data) window.showToast('User updated');
          },
          async revokeUser(id) {
            if (!confirm('Revoke this user access?')) return;
            const data = await this.send('/api/admin/users/' + id, 'DELETE');
            if (data) window.location.reload();
          },
          async createKey(event) {
            const form = new FormData(event.target);
            const scopes = ['read', 'write', 'admin'].filter(function (scope) { return form.get('scope_' + scope); });
            const data = await this.send('/api/admin/api-keys', 'POST', {
              name: form.get('name'),
              scopes: scopes.length ? scopes : ['read'],
              expiresAt: form.get('expiresAt') ? new Date(String(form.get('expiresAt'))).toISOString() : null,
            });
            if (data) {
              this.secret = data.secret;
              this.keyOpen = false;
              window.showToast('API key created. Copy it now.');
            }
          },
          async copySecret() {
            await navigator.clipboard.writeText(this.secret);
            window.showToast('API key copied');
          },
          async revokeKey(id) {
            if (!confirm('Revoke this API key immediately?')) return;
            const data = await this.send('/api/admin/api-keys/' + id, 'DELETE');
            if (data) window.location.reload();
          },
          async copyText(value) {
            await navigator.clipboard.writeText(value);
            window.showToast('Copied');
          }
        }`;

  return c.html(
    <Layout user={user} currentPath="/admin" title="Admin">
      <div
        class="p-4 sm:p-6 lg:p-8"
        x-data={adminState}
        {...{"x-on:keydown.escape.window": "inviteOpen = false; keyOpen = false"}}
      >
        <div class="max-w-6xl mx-auto">
          <div class="mb-6">
            <h1 class="text-2xl font-bold text-neutral-900">Admin</h1>
            <p class="text-sm text-neutral-600 mt-1">{user.orgName} · organization settings, access, and Gemini Spark</p>
          </div>

          <div class="flex gap-2 mb-6 border-b border-neutral-200" role="tablist">
            <button type="button" role="tab" class="px-4 py-2 text-sm font-medium border-b-2" x-bind:class="tab === 'users' ? 'border-primary-600 text-primary-700' : 'border-transparent text-neutral-500'" x-on:click="tab = 'users'">Users</button>
            <button type="button" role="tab" class="px-4 py-2 text-sm font-medium border-b-2" x-bind:class="tab === 'keys' ? 'border-primary-600 text-primary-700' : 'border-transparent text-neutral-500'" x-on:click="tab = 'keys'">API Keys</button>
            <button type="button" role="tab" class="px-4 py-2 text-sm font-medium border-b-2" x-bind:class="tab === 'mcp' ? 'border-primary-600 text-primary-700' : 'border-transparent text-neutral-500'" x-on:click="tab = 'mcp'">MCP & Integrations</button>
          </div>

          <section x-show="tab === 'users'" role="tabpanel">
            <div class="flex justify-between items-center mb-4">
              <h2 class="text-lg font-semibold text-neutral-900">Organization users</h2>
              <button type="button" class="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium" x-on:click="inviteOpen = true">Add user</button>
            </div>
            <div class="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
              <table class="min-w-full text-sm">
                <thead class="bg-neutral-50 text-left text-neutral-500">
                  <tr>
                    <th class="px-4 py-3 font-medium">Name</th>
                    <th class="px-4 py-3 font-medium">Email</th>
                    <th class="px-4 py-3 font-medium">Role</th>
                    <th class="px-4 py-3 font-medium">Status</th>
                    <th class="px-4 py-3 font-medium">Access</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => (
                    <tr class="border-t border-neutral-100" key={member.id}>
                      <td class="px-4 py-3 text-neutral-900">{member.fullName || '—'}</td>
                      <td class="px-4 py-3 text-neutral-600">{member.email}</td>
                      <td class="px-4 py-3">
                        <select class="border border-neutral-300 rounded-lg px-2 py-1" aria-label={"Role for " + member.email} x-on:change={"updateUser(" + member.id + ", 'role', $event.target.value)"}>
                          {['admin', 'manager', 'tester', 'viewer'].map((role) => (
                            <option value={role} selected={member.role === role}>{role}</option>
                          ))}
                        </select>
                      </td>
                      <td class="px-4 py-3">
                        <span class="px-2 py-1 rounded-full text-xs font-medium bg-neutral-100 text-neutral-700">{member.status}</span>
                      </td>
                      <td class="px-4 py-3">
                        {member.id !== user.id && member.status !== 'disabled' && (
                          <button type="button" class="text-danger-600 hover:underline" x-on:click={"revokeUser(" + member.id + ")"}>Revoke</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section x-show="tab === 'keys'" x-cloak role="tabpanel">
            <div class="flex justify-between items-center mb-4">
              <h2 class="text-lg font-semibold text-neutral-900">API keys</h2>
              <button type="button" class="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium" x-on:click="keyOpen = true">Generate key</button>
            </div>
            <div x-show="secret" class="mb-4 p-4 bg-warning-50 border border-warning-200 rounded-xl">
              <p class="text-sm font-medium text-warning-800 mb-2">Copy this secret now. It will not be shown again.</p>
              <div class="flex gap-2">
                <input class="flex-1 font-mono text-sm px-3 py-2 border border-warning-300 rounded-lg bg-white" readonly x-bind:value="secret" />
                <button type="button" class="px-3 py-2 bg-neutral-900 text-white rounded-lg text-sm" x-on:click="copySecret()">Copy</button>
              </div>
            </div>
            <div class="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
              <table class="min-w-full text-sm">
                <thead class="bg-neutral-50 text-left text-neutral-500">
                  <tr>
                    <th class="px-4 py-3 font-medium">Name</th>
                    <th class="px-4 py-3 font-medium">Prefix</th>
                    <th class="px-4 py-3 font-medium">Scopes</th>
                    <th class="px-4 py-3 font-medium">Last used</th>
                    <th class="px-4 py-3 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {keys.length === 0 ? (
                    <tr><td class="px-4 py-6 text-neutral-500" colspan={5}>No active keys.</td></tr>
                  ) : keys.map((key) => (
                    <tr class="border-t border-neutral-100" key={key.id}>
                      <td class="px-4 py-3">{key.name}</td>
                      <td class="px-4 py-3 font-mono text-xs">{key.keyPrefix}…</td>
                      <td class="px-4 py-3">{key.scopes}</td>
                      <td class="px-4 py-3">{key.lastUsedAt || 'Never'}</td>
                      <td class="px-4 py-3"><button type="button" class="text-danger-600 hover:underline" x-on:click={"revokeKey(" + key.id + ")"}>Revoke</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section x-show="tab === 'mcp'" x-cloak role="tabpanel" class="space-y-4">
            <div class="bg-white border border-neutral-200 rounded-xl p-6">
              <h2 class="text-lg font-semibold text-neutral-900 mb-2">Gemini Spark</h2>
              <p class="text-sm text-neutral-600 mb-4">Connect Gemini Spark to this organization with an API key. The server speaks Model Context Protocol over Streamable HTTP and Server-Sent Events.</p>
              <label class="block text-sm font-medium text-neutral-700 mb-1">MCP server URL</label>
              <div class="flex gap-2 mb-4">
                <input class="flex-1 font-mono text-sm px-3 py-2 border border-neutral-300 rounded-lg" readonly value={mcpUrl} />
                <button type="button" class="px-3 py-2 border border-neutral-300 rounded-lg text-sm" x-on:click={"copyText(" + JSON.stringify(mcpUrl) + ")"}>Copy</button>
              </div>
              <label class="block text-sm font-medium text-neutral-700 mb-1">Configuration</label>
              <pre class="text-xs bg-neutral-900 text-neutral-100 rounded-lg p-4 overflow-x-auto">{config}</pre>
              <button type="button" class="mt-3 px-3 py-2 border border-neutral-300 rounded-lg text-sm" x-on:click={"copyText(" + JSON.stringify(config) + ")"}>Copy JSON</button>
              <ol class="mt-6 space-y-2 text-sm text-neutral-700 list-decimal pl-5">
                <li>Open API Keys and generate a key with the <span class="font-medium">read</span> and <span class="font-medium">write</span> scopes.</li>
                <li>Copy the secret when it appears. TestCase Pro stores only a SHA-256 hash.</li>
                <li>In Gemini Spark, add a custom MCP server using the URL above.</li>
                <li>Set the transport to Streamable HTTP and add header <span class="font-mono">Authorization: Bearer tcm_live_…</span></li>
                <li>Save and refresh tools. Spark can then list suites, plans, cases, runs, record results, and upload attachments for this organization only.</li>
              </ol>
            </div>
          </section>
        </div>

        <div x-show="inviteOpen" x-cloak class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" role="dialog" aria-modal="true" aria-labelledby="invite-title">
          <form class="bg-white rounded-2xl shadow-strong w-full max-w-md p-6 space-y-4" {...{"x-on:submit.prevent": "invite($event)"}}>
            <h2 id="invite-title" class="text-lg font-semibold">Add user</h2>
            <label class="block text-sm">Name<input name="fullName" required class="mt-1 w-full border border-neutral-300 rounded-lg px-3 py-2" /></label>
            <label class="block text-sm">Email<input name="email" type="email" required class="mt-1 w-full border border-neutral-300 rounded-lg px-3 py-2" /></label>
            <label class="block text-sm">Role
              <select name="role" class="mt-1 w-full border border-neutral-300 rounded-lg px-3 py-2">
                <option value="tester">tester</option>
                <option value="viewer">viewer</option>
                <option value="manager">manager</option>
                <option value="admin">admin</option>
              </select>
            </label>
            <label class="block text-sm">Temporary password<input name="password" type="password" minlength={8} required class="mt-1 w-full border border-neutral-300 rounded-lg px-3 py-2" /></label>
            <div class="flex justify-end gap-2">
              <button type="button" class="px-4 py-2 text-sm" x-on:click="inviteOpen = false">Cancel</button>
              <button type="submit" class="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm" x-bind:disabled="saving">Save</button>
            </div>
          </form>
        </div>

        <div x-show="keyOpen" x-cloak class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" role="dialog" aria-modal="true" aria-labelledby="key-title">
          <form class="bg-white rounded-2xl shadow-strong w-full max-w-md p-6 space-y-4" {...{"x-on:submit.prevent": "createKey($event)"}}>
            <h2 id="key-title" class="text-lg font-semibold">Generate API key</h2>
            <label class="block text-sm">Name<input name="name" required class="mt-1 w-full border border-neutral-300 rounded-lg px-3 py-2" placeholder="Gemini Spark" /></label>
            <fieldset class="text-sm space-y-1">
              <legend class="font-medium mb-1">Scopes</legend>
              <label class="flex gap-2"><input type="checkbox" name="scope_read" checked /> read</label>
              <label class="flex gap-2"><input type="checkbox" name="scope_write" checked /> write</label>
              <label class="flex gap-2"><input type="checkbox" name="scope_admin" /> admin</label>
            </fieldset>
            <label class="block text-sm">Expires<input name="expiresAt" type="datetime-local" class="mt-1 w-full border border-neutral-300 rounded-lg px-3 py-2" /></label>
            <div class="flex justify-end gap-2">
              <button type="button" class="px-4 py-2 text-sm" x-on:click="keyOpen = false">Cancel</button>
              <button type="submit" class="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm" x-bind:disabled="saving">Generate</button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
}
