import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
function key() {
  const folder = process.env.SOCIAL_DOJO_KEY_DIR || join(homedir(), '.config', 'social-dojo');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(folder, 'credentials.key');
  try { writeFileSync(file, randomBytes(32), { flag: 'wx', mode: 0o600 }); }
  catch (e) { if (e.code !== 'EEXIST') throw e; }
  const value = readFileSync(file);
  if (value.length !== 32) throw new Error('Invalid Social Dojo credential key.');
  return value;
}
export function protectSecret(value) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), nonce);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return 'linux-aes:' + Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString('base64');
}
export function unprotectSecret(value) {
  if (typeof value !== 'string' || !value.startsWith('linux-aes:')) return null;
  const bytes = Buffer.from(value.slice(10), 'base64');
  if (bytes.length < 28) throw new Error('Invalid encrypted credential.');
  const decipher = createDecipheriv('aes-256-gcm', key(), bytes.subarray(0,12));
  decipher.setAuthTag(bytes.subarray(12,28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
}
