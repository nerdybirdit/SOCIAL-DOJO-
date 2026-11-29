import { spawnSync } from "node:child_process";

const prelude = "Add-Type -AssemblyName System.Security; $value = [Console]::In.ReadToEnd();";
const commands = {
  protect: "$bytes = [Text.Encoding]::UTF8.GetBytes($value); $result = [Security.Cryptography.ProtectedData]::Protect($bytes,$null,'CurrentUser'); [Console]::Write([Convert]::ToBase64String($result));",
  unprotect: "$bytes = [Convert]::FromBase64String($value); $result = [Security.Cryptography.ProtectedData]::Unprotect($bytes,$null,'CurrentUser'); [Console]::Write([Convert]::ToBase64String($result));",
};

function dpapi(operation, value) {
  if (process.platform !== "win32") throw new Error("Windows is required for local credential storage.");
  const result = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    "$ErrorActionPreference='Stop';" + prelude + commands[operation]], {
    input: value,
    encoding: "utf8",
    windowsHide: true,
    timeout: 15000,
  });
  if (result.status !== 0 || !result.stdout) throw new Error("Windows could not access this user's protected credentials.");
  return result.stdout.trim();
}

export function protectSecret(value) {
  return "dpapi:" + dpapi("protect", value);
}

export function unprotectSecret(value) {
  if (typeof value !== "string" || !value.startsWith("dpapi:")) return null;
  return Buffer.from(dpapi("unprotect", value.slice(6)), "base64").toString("utf8");
}
