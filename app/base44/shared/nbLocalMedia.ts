import { secrets } from "base44:runtime";

const MEDIA_PATH = /^\/nb-media\/([0-9a-f-]{36}\.(?:png|jpg|webp|gif|mp4|mov|webm))$/i;
const BRIDGE = "http://127.0.0.1:" + (Number(secrets.get("NB_MEDIA_PORT")) || 8191);

export function localMediaEnabled(req) {
  const mode = secrets.get("NB_LOCAL_MEDIA");
  const backend = req.headers.get("Base44-Api-Url") || "";
  return mode === "1" || (mode !== "0" && /^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(backend));
}

async function localMedia(path, payload?) {
  let response;
  try {
    response = await fetch(BRIDGE + path, {
      method: payload ? "POST" : "GET",
      headers: payload ? { "Content-Type": "application/json" } : {},
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(90000),
    });
  } catch {
    throw new Error("Start the Social Dojo local media helper and try again.");
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Local media helper returned HTTP ${response.status}.`);
  }
  return response;
}

export async function convertLocalGif(gif) {
  return (await localMedia("/convert-gif", { gif })).json();
}

export async function queueLocalMedia(prompt, video, quality = "fast") {
  return (await localMedia("/generate", { prompt, video, quality })).json();
}

export async function storeLocalImage(image) {
  return (await localMedia("/store-image", { image })).json();
}

export async function getLocalMedia(id, video) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid local media request ID.");
  return (await localMedia(`/job/${id}?video=${video ? 1 : 0}`)).json();
}

export async function uploadLocalMedia(base, key, url) {
  if (!url?.startsWith("/nb-media/")) return url;
  const filename = MEDIA_PATH.exec(url)?.[1];
  if (!filename) throw new Error("The local media file is unavailable.");
  const contentType = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm" }[filename.split(".").pop()];
  const bytes = await (await localMedia(`/nb-media/${filename}`)).arrayBuffer();
  const response = await fetch(`${base}/media/presign`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ filename, contentType, size: bytes.byteLength }),
    signal: AbortSignal.timeout(30000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.uploadUrl || !result.publicUrl) {
    throw new Error(`Zernio could not prepare the media upload (HTTP ${response.status}).`);
  }
  const upload = await fetch(result.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: bytes,
    signal: AbortSignal.timeout(60000),
  });
  if (!upload.ok) throw new Error(`Zernio media upload failed (HTTP ${upload.status}).`);
  return result.publicUrl;
}
