import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { request as httpRequest } from 'node:http';
import { registerHooks } from 'node:module';

const root = fileURLToPath(new URL('../', import.meta.url));
const directory = await mkdtemp(join(tmpdir(), 'dojo-migration-check-'));
const port = 5217;
const origin = `http://127.0.0.1:${port}`;
const child = process.env.DOJO_TEST_EXTERNAL ? null : spawn(process.execPath, ['local/server.mjs'], {
  cwd: root, env: { ...process.env, SOCIAL_DOJO_DATA_DIR: directory, SOCIAL_DOJO_PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
child?.stdout.on('data', (data) => { output += data; });
child?.stderr.on('data', (data) => { output += data; });
const headers = { 'X-Social-Dojo': 'local', 'Content-Type': 'application/json' };
async function call(path, payload, expected = 200) {
  const response = await fetch(origin + path, { method: 'POST', headers, body: JSON.stringify(payload) });
  const result = await response.json();
  assert.equal(response.status, expected, JSON.stringify(result));
  return result;
}
const entity = (name, method, ...args) => call(`/api/entity/${name}/${method}`, args);
const post = (payload, status) => call('/api/function/nbPosts', payload, status);

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child && child.exitCode !== null) throw new Error(output);
    try { ready = (await fetch(origin + '/', { signal: AbortSignal.timeout(1000) })).ok; } catch {}
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(ready, output);
  assert.deepEqual(await entity('BrandSettings', 'list'), []);
  const a = await entity('BrandSettings', 'create', { company_name: 'Company A', channel_keys: ['zernio:account-a'] });
  const b = await entity('BrandSettings', 'create', { company_name: 'Company B', channel_keys: ['buffer:account-b'] });
  await entity('SocialChannel', 'create', { name: 'A Facebook', provider: 'zernio', external_id: 'account-a', platform: 'facebook' });
  await entity('SocialChannel', 'create', { name: 'B Instagram', provider: 'buffer', external_id: 'account-b', platform: 'instagram' });
  const created = await post({ action: 'create', post: { title: 'Destination test', caption: 'Draft', requires_artwork: false,
    platform: 'instagram', brand_id: b.id, publish_provider: 'buffer', publish_channel_ids: ['account-b'] } });
  assert.equal(created.post.brand_id, b.id);
  assert.equal(created.post.publish_provider, 'buffer');
  assert.deepEqual(created.post.publish_channel_ids, ['account-b']);
  const bad = await post({ action: 'update', id: created.post.id, post: { brand_id: a.id } }, 500);
  assert.match(bad.error, /not linked/);
  await entity('ContentPost', 'update', created.post.id, { status: 'approved', approved_by: 'tester' });
  const changed = await post({ action: 'update', id: created.post.id, post: {
    brand_id: a.id, platform: 'facebook', publish_provider: 'zernio', publish_channel_ids: ['account-a'], status: 'approved',
  } });
  assert.equal(changed.returned_to_review, true);
  assert.equal(changed.post.status, 'ready_for_review');
  assert.equal(changed.post.approved_by, '');
  const repeated = await post({ action: 'duplicate', id: changed.post.id });
  assert.equal(repeated.post.brand_id, a.id);
  assert.deepEqual(repeated.post.publish_channel_ids, ['account-a']);
  console.log('Profile selection persists, foreign destinations are blocked, destination changes require reapproval, and duplicates retain their destination.');

  // Exercise the browser upload module against the real HTTP server using a
  // minimal XMLHttpRequest adapter; no external service or bot is contacted.
  globalThis.XMLHttpRequest = class {
    headers = {};
    open(method, path) { this.method = method; this.path = path; }
    setRequestHeader(name, value) { this.headers[name] = value; }
    send(bytes) {
      const req = httpRequest(origin + this.path, { method: this.method, headers: this.headers }, (res) => {
        this.status = res.statusCode;
        const parts = [];
        res.on('data', (part) => parts.push(part));
        res.on('end', () => { this.responseText = Buffer.concat(parts).toString(); this.onload(); });
      });
      req.on('error', () => this.onerror());
      req.setTimeout(this.timeout, () => { this.ontimeout(); req.destroy(); });
      req.end(Buffer.from(bytes));
    }
  };
  const { uploadFile, MAX_UPLOAD_BYTES } = await import('../src/api/uploadFile.js');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aU9sAAAAASUVORK5CYII=', 'base64');
  const uploaded = await uploadFile(new File([png], 'photo.png', { type: 'image/png' }));
  const fetched = await fetch(origin + uploaded.file_url);
  assert.equal(fetched.status, 200);
  assert.deepEqual(Buffer.from(await fetched.arrayBuffer()), png);
  const noMime = await uploadFile(new File([png], 'photo.png'));
  assert.match(noMime.file_url, /\.png$/);
  await assert.rejects(uploadFile(new File([], 'empty.png')), /non-empty/);
  await assert.rejects(uploadFile({ size: MAX_UPLOAD_BYTES + 1 }), /25 MB/);
  await assert.rejects(uploadFile(new File(['not media'], 'fake.png', { type: 'image/png' })), /Choose a PNG/);
  const oversized = await fetch(origin + '/api/upload', { method: 'POST', headers: { 'X-Social-Dojo': 'local' }, body: Buffer.alloc(MAX_UPLOAD_BYTES + 1) });
  assert.equal(oversized.status, 413);
  assert.match((await oversized.json()).error, /too large/);
  assert.equal((await fetch(origin + '/api/session', { headers: { 'X-Social-Dojo': 'local' } })).status, 200);
  console.log('Shared upload saves and retrieves exact bytes, accepts files without MIME hints, rejects invalid/empty/oversized files, and returns HTTP 413 without dropping the connection.');

  registerHooks({ resolve(specifier, context, next) {
    if (specifier === 'base44:runtime') return { url: new URL('./runtime.mjs', import.meta.url).href, shortCircuit: true };
    return next(specifier, context);
  } });
  const { openStore } = await import('./store.mjs');
  const { getBrand } = await import('../base44/shared/nbCore.ts');
  const fresh = openStore(join(directory, 'fresh-install'));
  const asyncStore = { entities: new Proxy({}, { get: (_, name) => new Proxy({}, {
    get: (_, method) => async (...args) => fresh.entities[name][method](...args),
  }) }) };
  try {
    await assert.rejects(getBrand(asyncStore), /Add your company profile/);
    assert.deepEqual(fresh.entities.BrandSettings.list(), []);
    const first = fresh.entities.BrandSettings.create({ company_name: 'Owner profile' });
    fresh.entities.BrandSettings.create({ company_name: 'Second profile' });
    await assert.rejects(getBrand(asyncStore), /Choose a company profile/);
    assert.equal((await getBrand(asyncStore, first.id)).id, first.id);
  } finally { fresh.close(); }
  console.log('Fresh installations stay blank; existing profiles are preserved; multiple profiles never silently select the first.');
} finally {
  child?.kill();
  if (child && child.exitCode === null) await new Promise((resolve) => child.once('exit', resolve));
  await rm(directory, { recursive: true, force: true });
}
