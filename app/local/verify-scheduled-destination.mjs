import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const records = new Map();
let counter = 0;
const scopeReads = [];
const sr = { entities: new Proxy({}, { get: (_, name) => {
  if (!records.has(name)) records.set(name, new Map());
  const table = records.get(name);
  return {
    list: async () => [...table.values()],
    filter: async (query) => [...table.values()].filter((row) => Object.entries(query).every(([key, value]) => row[key] === value)),
    get: async (id) => { if (!table.has(id)) throw Object.assign(new Error('Not found'), { status: 404 }); return { ...table.get(id) }; },
    create: async (row) => { const value = { ...row, id: `test-${++counter}` }; table.set(value.id, value); return value; },
    update: async (id, patch) => { const value = { ...table.get(id), ...patch }; table.set(id, value); return value; },
  };
} }) };
globalThis.__routingTest = { sr, scopeReads };
const mockCore = `
export const asArray = (result) => Array.isArray(result) ? result : result?.items || [];
export const requireUser = async () => ({ id: 'reviewer', full_name: 'Test reviewer' });
export const getSettings = async () => ({ publisher: 'zernio', default_channel_ids: ['default-a'], buffer_base_url: 'https://api.buffer.com' });
export const loadCredential = async (sr, scope) => { globalThis.__routingTest.scopeReads.push(scope); return 'test-credential'; };
export const logActivity = async () => {};
`;
registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith('npm:@base44/sdk@')) return { url: 'data:text/javascript,' + encodeURIComponent('export const createClientFromRequest = () => ({ asServiceRole: globalThis.__routingTest.sr });'), shortCircuit: true };
  if (specifier.endsWith('/nbCore.ts')) return { url: 'data:text/javascript,' + encodeURIComponent(mockCore), shortCircuit: true };
  if (specifier === 'base44:runtime') return { url: 'data:text/javascript,export const secrets = { get: () => undefined };', shortCircuit: true };
  return next(specifier, context);
} });
const { default: approve } = await import('../base44/functions/nbApprove/entry.ts');
const { default: publish } = await import('../base44/functions/nbPublish/entry.ts');
const a = await sr.entities.BrandSettings.create({ company_name: 'Default company', channel_keys: ['zernio:default-a'] });
const b = await sr.entities.BrandSettings.create({ company_name: 'Selected company', channel_keys: ['buffer:selected-b'] });
await sr.entities.SocialChannel.create({ provider: 'zernio', external_id: 'default-a', platform: 'facebook', name: 'Default profile', credential_scope: 'a-key' });
const selected = await sr.entities.SocialChannel.create({ provider: 'buffer', external_id: 'selected-b', platform: 'facebook', name: 'Selected profile', credential_scope: 'b-key' });
const outbound = [];
let fail = false;
globalThis.fetch = async (url, init) => {
  if (url === 'https://zernio.com/api/v1/posts') {
    const body = JSON.parse(init.body);
    outbound.push(body);
    return Response.json({ post: { id: 'mock-zernio-id', status: 'scheduled' } });
  }
  assert.equal(url, 'https://api.buffer.com');
  const body = JSON.parse(init.body);
  outbound.push(body.variables.input);
  if (fail) return Response.json({ errors: [{ message: 'Temporary provider failure' }] }, { status: 503 });
  return Response.json({ data: { createPost: { post: { id: 'mock-provider-id', status: 'scheduled' } } } });
};
async function invoke(handler, body, status = 200) {
  const response = await handler(new Request('http://local.test/api', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }));
  const data = await response.json();
  assert.equal(response.status, status, JSON.stringify(data));
  return data;
}
async function draft(overrides = {}) {
  return sr.entities.ContentPost.create({ title: 'Selected profile schedule', caption: 'This is a test caption for a scheduled post.',
    requires_artwork: false, platform: 'facebook', scheduled_date: '2099-01-01', scheduled_time: '12:00',
    status: 'ready_for_review', brand_id: b.id, publish_provider: 'buffer', publish_channel_ids: ['selected-b'], ...overrides });
}
const post = await draft();
const approved = await invoke(approve, { post_id: post.id, decision: 'approve' });
assert.deepEqual(approved.post.approved_destination, { brand_id: b.id, provider: 'buffer', channel_ids: ['selected-b'] });
await invoke(publish, { post_id: post.id, provider: 'zernio', channel_ids: ['default-a'] }, 409);
assert.equal(outbound.length, 0);
const result = await invoke(publish, { post_id: post.id });
assert.equal(result.job.brand_id, b.id);
assert.deepEqual(result.job.channel_ids, ['selected-b']);
assert.equal(outbound.length, 1);
assert.equal(outbound[0].channelId, 'selected-b');
assert.equal(scopeReads[0], 'b-key');
console.log('Scheduling uses the selected profile and its own credentials, even with another company configured as default.');

const retry = await draft();
await invoke(approve, { post_id: retry.id, decision: 'approve' });
fail = true;
await invoke(publish, { post_id: retry.id }, 502);
fail = false;
const retried = await invoke(publish, { post_id: retry.id });
assert.deepEqual(retried.job.channel_ids, ['selected-b']);
assert.ok(outbound.every((input) => input.channelId === 'selected-b'));
console.log('Provider failures and retries keep the same selected profile; no fallback to a default account.');

const changed = await draft();
await invoke(approve, { post_id: changed.id, decision: 'approve' });
await sr.entities.ContentPost.update(changed.id, { brand_id: a.id, publish_provider: 'zernio', publish_channel_ids: ['default-a'] });
let count = outbound.length;
await invoke(publish, { post_id: changed.id }, 409);
assert.equal(outbound.length, count);
const empty = await draft({ publish_provider: '', publish_channel_ids: [] });
await invoke(approve, { post_id: empty.id, decision: 'approve' }, 400);
await invoke(publish, { post_id: empty.id }, 400);
assert.equal(outbound.length, count);
const disconnected = await draft();
await invoke(approve, { post_id: disconnected.id, decision: 'approve' });
records.get('SocialChannel').delete(selected.id);
await invoke(publish, { post_id: disconnected.id }, 400);
assert.equal(outbound.length, count);
console.log('Changed approvals, missing destinations and disconnected profiles stop safely before contacting the publisher. No real posts were sent.');
await sr.entities.BrandSettings.update(b.id, { channel_keys: ['buffer:selected-b', 'zernio:selected-b-zernio'] });
await sr.entities.SocialChannel.create({ provider: 'zernio', external_id: 'selected-b-zernio', platform: 'facebook', name: 'Chosen Zernio profile', credential_scope: 'b-zernio-key' });
const zernioPost = await draft({ publish_provider: 'zernio', publish_channel_ids: ['selected-b-zernio'] });
await invoke(approve, { post_id: zernioPost.id, decision: 'approve' });
const zernioResult = await invoke(publish, { post_id: zernioPost.id });
assert.deepEqual(zernioResult.job.channel_ids, ['selected-b-zernio']);
assert.equal(outbound.at(-1).platforms[0].accountId, 'selected-b-zernio');
assert.equal(scopeReads.at(-1), 'b-zernio-key');
console.log('Zernio also receives only the selected profile accountId, even when a different account on the same publisher is the default.');
