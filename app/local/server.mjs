import { getCACertificates, setDefaultCACertificates } from "node:tls";

// Trust the Windows certificate store as well as Node's bundled roots.
setDefaultCACertificates([...new Set([
  ...getCACertificates("default"),
  ...getCACertificates("system"),
])]);

import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { dataDirectory, store, user } from "./sdk.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const port = Number(process.env.SOCIAL_DOJO_PORT || 5190);
const host = `127.0.0.1:${port}`;
const origin = `http://${host}`;
const assets = resolve(root, "dist");
const media = join(dataDirectory, "media");
await mkdir(media, { recursive: true });

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "base44:runtime") return { url: new URL("./runtime.mjs", import.meta.url).href, shortCircuit: true };
    if (specifier.startsWith("npm:@base44/sdk@")) return { url: new URL("./sdk.mjs", import.meta.url).href, shortCircuit: true };
    return next(specifier, context);
  },
});

const functions = new Set(["nbAi", "nbApprove", "nbArtwork", "nbIntegrations", "nbPosts", "nbProviders", "nbPublish"]);
const methods = new Set(["list", "filter", "get", "create", "update", "delete", "count", "aggregate"]);
const mediaTypes = {
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm",
};

function mediaExtension(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return ".png";
  if (bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) return ".jpg";
  const header = bytes.toString("ascii", 0, 12);
  if (header.startsWith("RIFF") && header.slice(8) === "WEBP") return ".webp";
  if (/^GIF8[79]a/.test(header)) return ".gif";
  if (header.slice(4, 8) === "ftyp") return header.slice(8) === "qt  " ? ".mov" : ".mp4";
  if (bytes.subarray(0, 4).equals(Buffer.from("1a45dfa3", "hex")) &&
      bytes.subarray(0, 128).includes(Buffer.from("webm"))) return ".webm";
  return null;
}
const types = { ...mediaTypes, ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json", ".ico": "image/x-icon" };

function body(req, limit = 7_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let settled = false;
    const parts = [];
    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        settled = true;
        parts.length = 0;
        // Drain the remaining request without destroying its socket. Breaking an
        // async iterator here destroys IncomingMessage before the 413 can arrive.
        reject(Object.assign(new Error("File or request is too large. Choose a file no larger than 25 MB."), { status: 413 }));
        return;
      }
      parts.push(chunk);
    });
    req.on("end", () => { if (!settled) { settled = true; resolve(Buffer.concat(parts)); } });
    req.on("error", (error) => { if (!settled) { settled = true; reject(error); } });
    req.on("aborted", () => { if (!settled) { settled = true; reject(Object.assign(new Error("Upload was interrupted. Please retry."), { status: 400 })); } });
  });
}

function json(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}

async function file(req, res, path) {
  const entry = await stat(path).catch(() => null);
  if (!entry?.isFile()) return false;
  const headers = { "Content-Type": types[extname(path)] || "application/octet-stream", "X-Content-Type-Options": "nosniff" };
  let range = {};
  const requested = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  if (requested && mediaTypes[extname(path)]) {
    const start = Number(requested[1]);
    const end = Math.min(entry.size - 1, requested[2] ? Number(requested[2]) : entry.size - 1);
    if (start > end) {
      res.writeHead(416, { "Content-Range": `bytes */${entry.size}` }).end();
      return true;
    }
    range = { start, end };
    headers["Content-Range"] = `bytes ${start}-${end}/${entry.size}`;
    headers["Content-Length"] = end - start + 1;
  } else headers["Content-Length"] = entry.size;
  res.writeHead(requested && range.start !== undefined ? 206 : 200, headers);
  if (req.method === "HEAD") res.end();
  else createReadStream(path, range).pipe(res);
  return true;
}

const server = createServer(async (req, res) => {
  try {
    let requestOrigin = origin;
    if (req.headers.host !== host || req.headers["tailscale-user-login"]) {
      const remote = await readFile(join(dataDirectory, "remote.json"), "utf8")
        .then(JSON.parse).catch(() => null);
      if (!remote?.owner || req.headers["tailscale-user-login"] !== remote.owner ||
          (req.headers.host !== host && `https://${req.headers.host}` !== remote.origin)) {
        return json(res, 403, { error: "Open Social Dojo using its local launcher or your private link." });
      }
      requestOrigin = remote.origin;
    }
    if (req.headers.origin && req.headers.origin !== requestOrigin) {
      return json(res, 403, { error: "Open Social Dojo using its local launcher." });
    }
    const url = new URL(req.url, origin);
    const path = decodeURIComponent(url.pathname);
    if (path.startsWith("/api/")) {
      if (req.headers["x-social-dojo"] !== "local" || req.headers["sec-fetch-site"] === "cross-site") {
        return json(res, 403, { error: "Open Social Dojo using its local launcher." });
      }
      if (path === "/api/session" && req.method === "GET") return json(res, 200, user);
      if (req.method !== "POST") return json(res, 405, { error: "Method not supported." });
      const [, , area, name, method] = path.split("/");
      if (area === "entity" && methods.has(method) && name !== "ProviderCredential") {
        const args = JSON.parse((await body(req)).toString());
        if (!Array.isArray(args)) return json(res, 400, { error: "Invalid entity request." });
        return json(res, 200, store.entities[name][method](...args));
      }
      if (area === "function" && functions.has(name)) {
        const content = await body(req);
        const { default: handler } = await import(`../base44/functions/${name}/entry.ts`);
        const response = await handler(new Request(url, {
          method: "POST", body: content, headers: { "Content-Type": "application/json", "Base44-Api-Url": origin },
        }));
        return json(res, response.status, await response.json());
      }
      if (path === "/api/upload") {
        const bytes = await body(req, 25 * 1024 * 1024);
        if (!bytes.length) return json(res, 400, { error: "The media file is empty." });
        const extension = mediaExtension(bytes);
        if (!extension) return json(res, 400, { error: "Choose a PNG, JPG, WebP, GIF, MP4, MOV, or WebM file." });
        const filename = randomUUID() + extension;
        await writeFile(join(media, filename), bytes, { flag: "wx" });
        return json(res, 201, { file_url: `/nb-media/${filename}` });
      }
      return json(res, 404, { error: "Local route not found." });
    }

    if (!["GET", "HEAD"].includes(req.method)) return json(res, 405, { error: "Method not supported." });
    if (path.startsWith("/nb-media/")) {
      const match = path.match(/^\/nb-media\/([\da-f-]{36}\.(?:png|jpg|webp|gif|mp4|mov|webm))$/i);
      if (match && await file(req, res, join(media, match[1]))) return;
      return json(res, 404, { error: "Media file not found." });
    }
    const asset = resolve(assets, "." + path);
    if (asset.startsWith(assets + sep) && await file(req, res, asset)) return;
    if (!extname(path) && await file(req, res, join(assets, "index.html"))) return;
    json(res, 404, { error: "App file not found." });
  } catch (error) {
    if (!res.headersSent) json(res, error.status || 500, { error: error.message || "Local request failed." });
    else res.end();
  }
});

server.on("error", (error) => {
  console.error(error.code === "EADDRINUSE"
    ? `Port ${port} is in use. If Social Dojo is already open, go to ${origin}.`
    : error.message);
  store.close();
  process.exitCode = 1;
});
server.listen(port, "127.0.0.1", () => console.log(`Social Dojo is running at ${origin}`));
