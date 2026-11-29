import { secrets } from "base44:runtime";

import { protectSecret as encryptSecret, unprotectSecret as decryptSecret } from "../../local/protect.mjs";

export function maskKey(plain) {
  if (!plain) return "";
  const text = String(plain);
  if (text.length <= 4) return "Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢";
  return `Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢Ã¢â‚¬Â¢${text.slice(-4)}`;
}

export const PROVIDER_DEFAULTS = {
  "openrouter": {
    "label": "OpenRouter",
    "base_url": "https://openrouter.ai/api/v1",
    "model": "openrouter/auto",
    "hint": "Choose a model your account can access at openrouter.ai."
  },
  "ollama": {
    "label": "Local Ollama",
    "base_url": "http://127.0.0.1:11434/v1",
    "model": "llama3.2:3b",
    "hint": "Fetch lists models already installed on your PC."
  },
  "gemini": {
    "label": "Google Gemini",
    "base_url": "https://generativelanguage.googleapis.com/v1beta",
    "model": "gemini-2.5-flash",
    "hint": "Get your own API key from Google AI Studio."
  },
  "groq": {
    "label": "Groq",
    "base_url": "https://api.groq.com/openai/v1",
    "model": "llama-3.3-70b-versatile",
    "hint": "Get a key at console.groq.com."
  },
  "mistral": {
    "label": "Mistral AI",
    "base_url": "https://api.mistral.ai/v1",
    "model": "mistral-small-latest",
    "hint": "Get a key at console.mistral.ai."
  },
  "cerebras": {
    "label": "Cerebras",
    "base_url": "https://api.cerebras.ai/v1",
    "model": "",
    "hint": "Fetch models available to your Cerebras account."
  },
  "cloudflare": {
    "label": "Cloudflare Workers AI",
    "base_url": "",
    "model": "@cf/meta/llama-3.1-8b-instruct",
    "hint": "Enter your Cloudflare Account ID and a token with Workers AI permission."
  },
  "nvidia": {
    "label": "NVIDIA NIM",
    "base_url": "https://integrate.api.nvidia.com/v1",
    "model": "",
    "hint": "Fetch a model available to your NVIDIA account."
  },
  "sambanova": {
    "label": "SambaNova",
    "base_url": "https://api.sambanova.ai/v1",
    "model": "",
    "hint": "Fetch models available to your SambaNova account."
  },
  "together": {
    "label": "Together AI",
    "base_url": "https://api.together.xyz/v1",
    "model": "",
    "hint": "Fetch models available to your Together account."
  },
  "fireworks": {
    "label": "Fireworks AI",
    "base_url": "https://api.fireworks.ai/inference/v1",
    "model": "",
    "hint": "Enter a serverless model ID from your Fireworks account."
  },
  "deepinfra": {
    "label": "DeepInfra",
    "base_url": "https://api.deepinfra.com/v1/openai",
    "model": "",
    "hint": "Fetch models available to your DeepInfra account."
  },
  "deepseek": {
    "label": "DeepSeek",
    "base_url": "https://api.deepseek.com/v1",
    "model": "deepseek-chat",
    "hint": "Use an API key with available DeepSeek balance."
  },
  "anthropic": {
    "label": "Anthropic Claude",
    "base_url": "https://api.anthropic.com/v1",
    "model": "",
    "hint": "Fetch a Claude model available to your account."
  },
  "openai": {
    "label": "OpenAI",
    "base_url": "https://api.openai.com/v1",
    "model": "gpt-4o-mini",
    "hint": "Get a key at platform.openai.com."
  },
  "custom": {
    "label": "Custom OpenAI-compatible",
    "base_url": "",
    "model": "",
    "hint": "Enter an OpenAI-compatible base URL and model ID."
  }
};

/**
 * Resolves the base URL a provider is called at.
 * Ollama always speaks the OpenAI-compatible API, so its URL ends in /v1 whether
 * the user pastes http://localhost:11434 or https://machine.tailnet.ts.net.
 */
export function normalizeBaseUrl(type, raw) {
  const value = String(raw || PROVIDER_DEFAULTS[type]?.base_url || "")
    .trim()
    .replace(/\/+$/, "");
  if (!value) return "";
  if (type === "ollama" && !/\/v1$/i.test(value)) return `${value}/v1`;
  return value;
}

function asArray(result) {
  if (Array.isArray(result)) return result;
  if (result && Array.isArray(result.items)) return result.items;
  if (result && Array.isArray(result.data)) return result.data;
  return [];
}

export async function getSettings(sr) {
  const rows = await asArray(await sr.entities.IntegrationSettings.list());
  if (rows.length > 0) return rows[0];
  return await sr.entities.IntegrationSettings.create({
    publisher: "zernio",
    zernio_base_url: "https://zernio.com/api/v1",
    buffer_base_url: "https://api.buffer.com",
    allow_paid_models: false,
    require_artwork: true,
  });
}

export async function getBrand(sr, brandId) {
  if (brandId) {
    const brand = await sr.entities.BrandSettings.get(brandId).catch(() => null);
    if (!brand) throw new Error("The selected company profile no longer exists. Choose a company in Brand Settings.");
    return brand;
  }
  const rows = asArray(await sr.entities.BrandSettings.list("created_date", 1000));
  if (rows.length === 1) return rows[0];
  if (!rows.length) throw new Error("Add your company profile in Brand Settings before generating content.");
  throw new Error("Choose a company profile for this content. Multiple profiles are available.");
}

export async function saveCredential(sr, scope, plain) {
  const existing = await asArray(await sr.entities.ProviderCredential.filter({ scope }));
  const payload = { scope, cipher: await encryptSecret(plain), key_hint: maskKey(plain) };
  if (existing.length > 0) {
    await sr.entities.ProviderCredential.update(existing[0].id, payload);
  } else {
    await sr.entities.ProviderCredential.create(payload);
  }
  return payload.key_hint;
}

export async function loadCredential(sr, scope) {
  const rows = await asArray(await sr.entities.ProviderCredential.filter({ scope }));
  if (rows.length === 0) return null;
  return await decryptSecret(rows[0].cipher);
}

export async function deleteCredential(sr, scope) {
  const rows = await asArray(await sr.entities.ProviderCredential.filter({ scope }));
  if (rows.length === 0) return;
  await sr.entities.ProviderCredential.deleteMany({ scope });
}

export async function logActivity(sr, entry) {
  try {
    await sr.entities.ActivityLog.create({
      action: entry.action || "update",
      entity_type: entry.entity_type || "",
      entity_id: entry.entity_id || "",
      message: entry.message || "",
      actor: entry.actor || "System",
      level: entry.level || "info",
    });
  } catch (error) {
    console.error("activity log failed", error.message);
  }
}

export async function requireUser(base44) {
  const user = await base44.auth
    .me()
    .catch((e) => (e.status === 401 ? null : Promise.reject(e)));
  return user;
}

export { asArray };