import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  PROVIDER_DEFAULTS,
  asArray,
  loadCredential,
  normalizeBaseUrl,
  requireUser,
  saveCredential,
  deleteCredential,
  logActivity,
} from '../../shared/nbCore.ts';
import { callProvider, providerLabel } from '../../shared/nbAi.ts';

function isLocalOllama(req, base) {
  const backend = req.headers.get('Base44-Api-Url') || '';
  return /^http:\/\/(localhost|127\.0\.0\.1):\d+\/?$/.test(backend) &&
    /^http:\/\/(localhost|127\.0\.0\.1):11434\/v1$/.test(base);
}

function clean(value) {
  return typeof value === 'string' ? value.trim() : value;
}

async function handleProvider(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await requireUser(base44);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') {
      return Response.json({ error: 'Only an admin can manage AI providers.' }, { status: 403 });
    }
    const sr = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const actor = user.full_name || user.email || 'Admin';

    if (action === 'save') {
      const type = body.provider_type;
      if (!type || !PROVIDER_DEFAULTS[type]) {
        return Response.json({ error: 'Choose a supported provider type.' }, { status: 400 });
      }
      const defaults = PROVIDER_DEFAULTS[type];
      const record = {
        label: clean(body.label) || defaults.label,
        provider_type: type,
        base_url: normalizeBaseUrl(type, clean(body.base_url)),
        model: clean(body.model) || defaults.model,
        free_only: body.free_only !== false,
        cost_note: clean(body.cost_note) || '',
        notes: clean(body.notes) || '',
        enabled: body.enabled !== false,
        fallback_order: Math.max(1, Math.trunc(Number(body.fallback_order) || 1)),
        generation_order: Math.max(1, Math.trunc(Number(body.generation_order) || 1)),
        account_id: clean(body.account_id) || '',
      };
      if (type === 'cloudflare') {
        if (!/^[a-f0-9]{32}$/i.test(record.account_id)) {
          return Response.json({ error: 'Enter your 32-character Cloudflare Account ID.' }, { status: 400 });
        }
        record.base_url = `https://api.cloudflare.com/client/v4/accounts/${record.account_id}/ai/v1`;
      }
      if (!record.base_url) {
        return Response.json({ error: 'A base URL is required.' }, { status: 400 });
      }
      const localOllama = type === 'ollama' && isLocalOllama(req, record.base_url);
      if (localOllama) {
        record.base_url = 'http://127.0.0.1:11434/v1';
        record.model = clean(body.model) || 'llama3.2:3b';
      }
      if (type === 'ollama' && !localOllama && /^(https?:\/\/)(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(record.base_url)) {
        return Response.json(
          {
            error:
              'localhost is not reachable from the server. Run "tailscale funnel --bg 11434" on the Ollama machine and use its https://ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦.ts.net/v1 address.',
          },
          { status: 400 }
        );
      }
      if (!record.model) {
        return Response.json({ error: 'A model is required.' }, { status: 400 });
      }

      let id = body.id;
      if (id) {
        await sr.entities.AiProvider.update(id, record);
      } else {
        const created = await sr.entities.AiProvider.create({ ...record, connected: false });
        id = created.id;
      }

      let hint = null;
      if (body.api_key) {
        hint = await saveCredential(sr, `provider:${id}`, String(body.api_key));
      }
      const patch = { has_key: Boolean(body.api_key) || undefined };
      if (body.api_key) patch.key_hint = hint;
      if (!body.api_key) delete patch.has_key;
      if (Object.keys(patch).length > 0) await sr.entities.AiProvider.update(id, patch);

      if (body.is_primary === true) {
        await sr.entities.AiProvider.updateMany({ is_primary: true }, { $set: { is_primary: false } });
        await sr.entities.AiProvider.update(id, { is_primary: true, is_fallback: false });
      }
      if (body.is_fallback === true) {
        await sr.entities.AiProvider.update(id, { is_fallback: true, is_primary: false });
      }

      await logActivity(sr, {
        action: 'ai_provider_saved',
        entity_type: 'AiProvider',
        entity_id: id,
        message: `AI provider ${record.label} saved (${record.model})`,
        actor,
      });
      const provider = await sr.entities.AiProvider.get(id);
      return Response.json({ ok: true, id, provider });
    }

    if (action === 'test') {
      if (!body.id) return Response.json({ error: 'Missing provider id.' }, { status: 400 });
      const provider = await sr.entities.AiProvider.get(body.id).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!provider) return Response.json({ error: 'Provider not found.' }, { status: 404 });
      const key = await loadCredential(sr, `provider:${provider.id}`);
      if (!key && provider.provider_type !== 'ollama') {
        return Response.json({ error: 'Add an API key for this provider first.' }, { status: 400 });
      }
      try {
        const text = await callProvider(
          provider,
          key,
          'You are a connection test. Reply with exactly: SOCIAL DOJO ONLINE.',
          'Reply with exactly: SOCIAL DOJO ONLINE.',
          provider.provider_type === 'ollama' ? 90000 : 45000
        );
        await sr.entities.AiProvider.update(provider.id, {
          connected: true,
          last_tested_at: new Date().toISOString(),
          test_message: String(text).slice(0, 180),
        });
        await logActivity(sr, {
          action: 'ai_provider_test',
          entity_type: 'AiProvider',
          entity_id: provider.id,
          message: `${providerLabel(provider)} connection test passed`,
          actor,
          level: 'success',
        });
        return Response.json({ ok: true, message: String(text).slice(0, 180), model: provider.model });
      } catch (error) {
        await sr.entities.AiProvider.update(provider.id, {
          connected: false,
          last_tested_at: new Date().toISOString(),
          test_message: String(error.message).slice(0, 400),
        });
        await logActivity(sr, {
          action: 'ai_provider_test',
          entity_type: 'AiProvider',
          entity_id: provider.id,
          message: `${providerLabel(provider)} test failed: ${error.message}`,
          actor,
          level: 'error',
        });
        return Response.json({ error: String(error.message) }, { status: 502 });
      }
    }

    if (action === 'models') {
      const provider = body.id
        ? await sr.entities.AiProvider.get(body.id).catch(() => null)
        : null;
      const type = body.provider_type || provider?.provider_type || 'openrouter';
      let candidate = normalizeBaseUrl(type, body.base_url || provider?.base_url || '');
      if (type === 'cloudflare') {
        const account = body.account_id || provider?.account_id;
        if (!/^[a-f0-9]{32}$/i.test(account || '')) return Response.json({ error: 'Enter your Cloudflare Account ID first.' }, { status: 400 });
        candidate = `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1`;
      }
      const base = type === 'ollama' && isLocalOllama(req, candidate) ? 'http://127.0.0.1:11434/v1' : candidate;
      const key = body.api_key || (provider ? await loadCredential(sr, `provider:${provider.id}`) : null);
      const headers = {};
      if (key) headers.Authorization = `Bearer ${key}`;
      if (type === 'anthropic') {
        delete headers.Authorization;
        headers['x-api-key'] = key;
        headers['anthropic-version'] = '2023-06-01';
      }
      const url = type === 'gemini' ? `${base}/models?key=${encodeURIComponent(key || '')}` :
        type === 'cloudflare' ? base.replace(/\/v1$/, '/models/search') : `${base}/models`;
      try {
        const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
        const raw = type === 'gemini' ? data.models || [] : data.data || data.result || (Array.isArray(data) ? data : []);
        const models = raw
          .map((m) => ({
            id: type === 'gemini' ? String(m.name || '').replace('models/', '') : type === 'cloudflare' ? m.name : m.id || m.name,
            free:
              type === 'openrouter'
                ? String(m.id).includes(':free') ||
                  (Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0)
                : null,
            cost: type === 'openrouter' && m.pricing ? `in ${m.pricing.prompt} / out ${m.pricing.completion}` : null,
          }))
          .filter((m) => m.id)
          .sort((a, b) => Number(Boolean(b.free)) - Number(Boolean(a.free)) || a.id.localeCompare(b.id))
;
        return Response.json({ ok: true, models });
      } catch (error) {
        const message =
          type === 'ollama'
            ? `Could not reach ${base}. Check that "tailscale funnel --bg 11434" is running on that machine. (${error.message})`
            : String(error.message);
        return Response.json({ error: message }, { status: 502 });
      }
    }

    if (action === 'delete') {
      if (!body.id) return Response.json({ error: 'Missing provider id.' }, { status: 400 });
      await deleteCredential(sr, `provider:${body.id}`);
      await sr.entities.AiProvider.delete(body.id).catch(() => null);
      await logActivity(sr, {
        action: 'ai_provider_deleted',
        entity_type: 'AiProvider',
        entity_id: body.id,
        message: 'AI provider removed',
        actor,
        level: 'warning',
      });
      return Response.json({ ok: true });
    }

    if (action === 'set_enabled' || action === 'set_backup_order' || action === 'set_generation_order' || action === 'clear_primary' || action === 'remove_backup') {
      if (!body.id) return Response.json({ error: 'Missing provider id.' }, { status: 400 });
      const patch = action === 'set_enabled' ? { enabled: body.enabled !== false } :
        action === 'remove_backup' ? { is_fallback: false } :
        action === 'clear_primary' ? { is_primary: false } :
        action === 'set_generation_order' ? { generation_order: Math.max(1, Math.trunc(Number(body.order) || 1)) } :
        { fallback_order: Math.max(1, Math.trunc(Number(body.order) || 1)) };
      await sr.entities.AiProvider.update(body.id, patch);
      return Response.json({ ok: true });
    }

    if (action === 'set_primary' || action === 'set_fallback' || action === 'clear_flags') {
      const field = action === 'set_primary' ? 'is_primary' : 'is_fallback';
      if (action === 'clear_flags') {
        await sr.entities.AiProvider.updateMany({}, { $set: { is_primary: false, is_fallback: false } });
      } else {
        if (action === 'set_primary') await sr.entities.AiProvider.updateMany({ is_primary: true }, { $set: { is_primary: false } });
        if (body.id) {
          const backups = asArray(await sr.entities.AiProvider.list()).filter((p) => p.is_fallback);
          const nextOrder = Math.max(0, ...backups.map((p) => Number(p.fallback_order) || 1)) + 1;
          await sr.entities.AiProvider.update(body.id, {
            [field]: true, enabled: true,
            ...(action === 'set_primary' ? { is_fallback: false } : { is_primary: false, fallback_order: nextOrder }),
          });
        }
      }
      return Response.json({ ok: true });
    }

    return Response.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
// Apply saved provider role changes in order within the local app process.
let pendingChanges = Promise.resolve();

export default async function (req) {
  const action = (await req.clone().json().catch(() => ({}))).action;
  if (action === "models" || action === "test") return handleProvider(req);
  const response = pendingChanges.then(() => handleProvider(req));
  pendingChanges = response.then(() => undefined, () => undefined);
  return response;
}
