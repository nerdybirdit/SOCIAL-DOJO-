import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, unlink } from "node:fs/promises";
import { once } from "node:events";
import { join } from "node:path";
import { unprotectSecret } from "./protect.mjs";
import { openStore } from "./store.mjs";

const directory = await mkdtemp(join(process.cwd(), "local-test-"));
const port = 5199;
const base = `http://127.0.0.1:${port}`;
let server;

async function start() {
  server = spawn(process.execPath, ["local/server.mjs"], {
    env: { ...process.env, SOCIAL_DOJO_DATA_DIR: directory, SOCIAL_DOJO_PORT: String(port) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(([code]) => { throw new Error(`Server exited ${code}`); }),
  ]);
}

async function stop() {
  const current = server;
  server = undefined;
  if (!current || current.exitCode !== null || current.signalCode !== null) return;
  const exit = once(current, "exit");
  current.kill();
  await exit;
}

async function call(path, payload) {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { "X-Social-Dojo": "local", "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json();
  assert.ok(response.ok, JSON.stringify(result));
  return result;
}

try {
  await start();
  assert.equal((await fetch(base + "/api/session")).status, 403);
  assert.match(await (await fetch(base + "/calendar")).text(), /Social Dojo/);
  assert.deepEqual(await call("/api/entity/ContentPost/list", []), []);
  const key = "test-credential-never-use-in-production";
  assert.equal((await call("/api/function/nbIntegrations", { action: "save_zernio", api_key: key })).key_saved, true);
  const { post } = await call("/api/function/nbPosts", { action: "create", post: { title: "Persistent draft", scheduled_date: "2026-12-15", scheduled_time: "10:00" } });
  await stop();
  await start();
  const page = await call("/api/entity/ContentPost/filter", [{ scheduled_date: "2026-12-15" }, { limit: 10 }]);
  assert.equal(page.items[0].id, post.id);
  const settings = await call("/api/entity/IntegrationSettings/list", []);
  assert.equal(settings[0].zernio_has_key, true);
  const denied = await fetch(base + "/api/entity/ProviderCredential/list", {
    method: "POST", headers: { "X-Social-Dojo": "local" }, body: "[]",
  });
  assert.equal(denied.status, 404);
  await stop();
  const db = openStore(directory);
  const stored = db.entities.ProviderCredential.filter({ scope: "zernio" })[0];
  assert.ok(stored.cipher.startsWith("dpapi:"));
  assert.equal(unprotectSecret(stored.cipher), key);
  db.close();
  const bytes = await readFile(join(directory, "social-dojo.sqlite"));
  assert.equal(bytes.includes(Buffer.from(key)), false);
  console.log("Verified: empty workspace, draft and encrypted Zernio key survive a server restart, credentials hidden from browser API.");
} finally {
  await stop();
  for (const filename of ["social-dojo.sqlite", "social-dojo.sqlite-wal", "social-dojo.sqlite-shm"]) {
    await unlink(join(directory, filename)).catch((error) => { if (error.code !== "ENOENT") throw error; });
  }
}
