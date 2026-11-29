import { PROVIDER_DEFAULTS, normalizeBaseUrl } from "./nbCore.ts";

function extractJson(text) {
  if (!text) return null;
  const cleaned = String(text)
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch (error) {
    const objStart = cleaned.indexOf("{");
    const arrStart = cleaned.indexOf("[");
    const start = arrStart !== -1 && (objStart === -1 || arrStart < objStart) ? arrStart : objStart;
    if (start === -1) return null;
    const end = Math.max(cleaned.lastIndexOf("}"), cleaned.lastIndexOf("]"));
    if (end <= start) return null;
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch (inner) {
      return null;
    }
  }
}

function baseUrlFor(provider) {
  return normalizeBaseUrl(provider.provider_type, provider.base_url);
}

/**
 * Sends one chat request to the configured provider and returns plain text.
 * OpenAI-compatible providers use /chat/completions, Gemini uses generateContent.
 */
export async function callProvider(provider, apiKey, systemPrompt, userPrompt, timeoutMs = 120000, structured = false) {
  const type = provider.provider_type;
  const model = (provider.model || PROVIDER_DEFAULTS[type]?.model || "").trim();
  if (!model) throw new Error("No model is set for this provider.");
  const base = baseUrlFor(provider);

  if (type === "ollama" && /^http:\/\/(localhost|127\.0\.0\.1):11434\/v1$/.test(base)) {
    const response = await fetch("http://127.0.0.1:11434/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        ...(structured ? { format: "json" } : {}),
        options: { num_gpu: 0, num_predict: 4096, temperature: structured ? 0.35 : 0.7, repeat_penalty: 1.12, repeat_last_n: 128 },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(Math.max(timeoutMs, 180000)),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Local Ollama returned HTTP ${response.status}.`);
    if (!data.message?.content) throw new Error("Local Ollama returned an empty response.");
    return data.message.content;
  }


  if (provider.free_only && type === 'openrouter' && !model.endsWith(':free') && model !== 'openrouter/free') {
    throw new Error('Choose an OpenRouter :free model or openrouter/free, or turn off Free models only.');
  }
  if (type === 'anthropic') {
    if (!apiKey) throw new Error('Add your Anthropic API key.');
    const response = await fetch(`${base}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 4096, system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }] }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error?.message || `Anthropic returned HTTP ${response.status}`);
    const text = (data.content || []).filter((part) => part.type === 'text').map((part) => part.text).join('');
    if (!text) throw new Error('Anthropic returned no text.');
    return text;
  }

  if (type === "gemini") {
    if (!apiKey) throw new Error("This provider needs an API key.");
    const url = `${base || PROVIDER_DEFAULTS.gemini.base_url}/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.9, maxOutputTokens: 4096 },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || `Gemini returned HTTP ${res.status}`);
    }
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
    if (!text) throw new Error("Gemini returned an empty response.");
    return text;
  }

  if (!base) throw new Error("No base URL is set for this provider.");
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  if (type === "openrouter") {
    headers["HTTP-Referer"] = "https://nerdy-bird-flow.base44.app";
    headers["X-Title"] = "Social Dojo";
  }

  let res;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        ...(type === "ollama" && structured ? { response_format: { type: "json_object" } } : {}),
        temperature: 0.9,
        max_tokens: 4096,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (type === "ollama") {
      throw new Error(
        `Could not reach your Ollama server at ${base}. Check that Ollama is running and that its URL is reachable. For the local app use http://127.0.0.1:11434/v1.`
      );
    }
    throw new Error(`Could not reach ${base}. ${error.message}`);
  }

  const raw = await res.text().catch(() => "");
  let data = {};
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch (error) {
    data = {};
  }
  if (!res.ok) {
    const message =
      data?.error?.message ||
      data?.message ||
      `Provider returned HTTP ${res.status}${raw ? `: ${raw.slice(0, 160)}` : ""}`;
    throw new Error(message);
  }
  const text = data?.choices?.[0]?.message?.content ?? "";
  if (!text) throw new Error("The provider returned an empty response.");
  return text;
}

export function parseJson(text) {
  return extractJson(text);
}

export function providerLabel(provider) {
  return provider.label || PROVIDER_DEFAULTS[provider.provider_type]?.label || provider.provider_type;
}
