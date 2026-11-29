import { base44 } from "@/api/base44Client";

export const CATEGORIES = [
  { value: "it_tips", label: "IT tips" },
  { value: "cybersecurity", label: "Cybersecurity" },
  { value: "troubleshooting", label: "Computer troubleshooting" },
  { value: "service_promotion", label: "Service promotion" },
  { value: "small_business", label: "Small business tech" },
  { value: "community", label: "Community" },
  { value: "educational", label: "Educational" },
  { value: "brand_awareness", label: "Brand awareness" },
];

export const FORMATS = [
  { value: "single_image", label: "Single image" },
  { value: "carousel", label: "Carousel" },
  { value: "reel", label: "Reel" },
  { value: "short_video", label: "Short video" },
  { value: "story", label: "Story" },
  { value: "text", label: "Text only" },
  { value: "link", label: "Link post" },
];

export const STATUSES = [
  "idea",
  "draft",
  "needs_artwork",
  "ready_for_review",
  "changes_requested",
  "approved",
  "queued",
  "scheduled",
  "publishing",
  "published",
  "failed",
  "archived",
];

export const DAYS = [
  { value: "monday", label: "Mon" },
  { value: "tuesday", label: "Tue" },
  { value: "wednesday", label: "Wed" },
  { value: "thursday", label: "Thu" },
  { value: "friday", label: "Fri" },
  { value: "saturday", label: "Sat" },
  { value: "sunday", label: "Sun" },
];

export const PLATFORM_OPTIONS = [
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "tiktok", label: "TikTok" },
  { value: "x", label: "X (Twitter)" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "youtube", label: "YouTube" },
];

export function labelFor(list, value) {
  return list.find((item) => item.value === value)?.label || value || "—";
}

export function toISODate(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function startOfWeek(reference = new Date()) {
  const d = new Date(reference);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(date, amount) {
  const d = new Date(date);
  d.setDate(d.getDate() + amount);
  return d;
}

export function weekLabel(start) {
  const end = addDays(start, 6);
  return `${start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${end.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
}

export function prettyDateTime(date, time) {
  if (!date) return "Unscheduled";
  const parsed = new Date(`${date}T${time || "09:00"}:00`);
  if (Number.isNaN(parsed.getTime())) return `${date} ${time || ""}`.trim();
  return parsed.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function isPast(date, time) {
  if (!date) return false;
  const parsed = new Date(`${date}T${time || "09:00"}:00`);
  return !Number.isNaN(parsed.getTime()) && parsed.getTime() < Date.now();
}

/** Calls a backend function and surfaces the server's message on failure. */
export async function callFn(name, payload = {}) {
  try {
    const response = await base44.functions.invoke(name, payload);
    return response.data;
  } catch (error) {
    const message =
      error?.response?.data?.error ||
      error?.response?.data?.message ||
      error?.message ||
      "Something went wrong.";
    const failure = new Error(message);
    failure.status = error?.response?.status;
    failure.data = error?.response?.data;
    throw failure;
  }
}

/** Uploads artwork to public storage so scheduling providers can fetch it. */
export async function convertGifToVideo(file) {
  if (file.size > 4 * 1024 * 1024) throw new Error("Choose a GIF smaller than 4 MB.");
  const gif = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("Could not read the GIF."));
    reader.readAsDataURL(file);
  });
  const result = await callFn("nbArtwork", { kind: "gif", gif });
  return { url: result.url, type: "video", name: file.name.replace(/\.gif$/i, "") + ".mp4" };
}

export async function uploadMedia(file) {
  const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
  if (!file_url) throw new Error("The upload did not return a media URL. Please try again.");
  return {
    url: file_url,
    name: file.name,
    type: file.type.startsWith("video") ? "video" : "image",
    mime: file.type,
    size: file.size,
  };
}

export async function logClientActivity(entry) {
  try {
    await base44.entities.ActivityLog.create({
      action: entry.action || "ui_event",
      entity_type: entry.entity_type || "",
      entity_id: entry.entity_id || "",
      message: entry.message || "",
      actor: entry.actor || "User",
      level: entry.level || "info",
    });
  } catch (error) {
    /* logging must never block the UI */
  }
}
export async function generatePostMedia(post) {
  const video = post.platform === "tiktok";
  const request = await callFn("nbArtwork", {
    kind: video ? "video" : "image",
    brand_id: post.brand_id || undefined,
    platform: post.platform,
    concept: [post.artwork_concept, post.headline, post.title, post.caption]
      .find((value) => value?.trim())?.trim().slice(0, 240),
  });
  const media = (url) => ({ url, type: video ? "video" : "image", name: video ? "AI video.mp4" : "AI artwork" });
  if (request.url) return media(request.url);
  if (!request.request_id) throw new Error("The media generator did not return a request ID.");

  for (let attempt = 0; attempt < (request.local ? 300 : 90); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const status = await callFn("nbArtwork", { kind: video ? "video" : "image", request_id: request.request_id });
    if (status.url) return media(status.url);
  }
  throw new Error("Media is still processing. Check the generator queue before trying again.");
}

export async function listStudioPosts(query, sort = "scheduled_date") {
  const posts = [];
  const limit = 100;
  for (let skip = 0; ; skip += limit) {
    const page = await base44.entities.ContentPost.filter(query, sort, limit, skip);
    const rows = Array.isArray(page) ? page : page?.items || [];
    posts.push(...rows);
    if (rows.length < limit) return posts;
  }
}
