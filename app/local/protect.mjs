import * as windows from './protect-windows-original.mjs';
import * as linux from './protect-linux.mjs';
export function protectSecret(value) {
  return (process.platform === 'win32' ? windows : linux).protectSecret(value);
}
export function unprotectSecret(value) {
  return (process.platform === 'win32' ? windows : linux).unprotectSecret(value);
}
