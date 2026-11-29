import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  asArray,
  deleteCredential,
  getSettings,
  loadCredential,
  logActivity,
  requireUser,
  saveCredential,
} from '../../shared/nbCore.ts';
import { localMediaEnabled } from '../../shared/nbLocalMedia.ts';

async function bufferGql(base, key, query, variables) {
  const res = await fetch(base, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(25000),
  });
  const payload = await res.json().catch(() => ({}));
  if (payload.errors?.length) {
    throw new Error(payload.errors.map((e) => e.message).join('; '));
  }
  if (!res.ok) throw new Error(`Buffer returned HTTP ${res.status}`);
  return payload.data || {};
}

async function zernioGet(base, key, path) {
  const res = await fetch(`${base}${path}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(25000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || data?.message || `Zernio returned HTTP ${res.status}`);
  }
  return data;
}

function platformKey(value) {
  const text = String(value || '').toLowerCase();
  if (text.includes('twitter') || text === 'x') return 'x';
  if (text.includes('facebook')) return 'facebook';
  if (text.includes('instagram')) return 'instagram';
  if (text.includes('linkedin')) return 'linkedin';
  if (text.includes('tiktok')) return 'tiktok';
  if (text.includes('youtube')) return 'youtube';
  if (text.includes('threads')) return 'threads';
  if (text.includes('bluesky')) return 'bluesky';
  return text;
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await requireUser(base44);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') {
      return Response.json({ error: 'Only an admin can change integrations.' }, { status: 403 });
    }
    const sr = base44.asServiceRole;
    const actor = user.full_name || user.email || 'Admin';
    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const settings = await getSettings(sr);
    if (localMediaEnabled(req) && ['media_status', 'save_media', 'save_fal_media', 'remove_fal_media', 'remove_cloudflare_media'].includes(action)) {
      if (action === 'save_fal_media') {
        const key = String(body.api_key || '').trim();
        if (!key || key.length > 512) return Response.json({ error: 'Enter your fal API key.' }, { status: 400 });
        await saveCredential(sr, 'fal-media', key);
        await sr.entities.IntegrationSettings.update(settings.id, { media_provider: 'fal' });
      }
      if (action === 'remove_fal_media' || action === 'remove_cloudflare_media') {
        await deleteCredential(sr, action === 'remove_fal_media' ? 'fal-media' : 'cloudflare-media');
        await sr.entities.IntegrationSettings.update(settings.id, { media_provider: 'local' });
      }
      if (action === 'save_media') {
        if (!['local', 'cloudflare', 'fal'].includes(body.provider)) return Response.json({ error: 'Choose an artwork provider.' }, { status: 400 });
        if (body.provider === 'cloudflare' && !/^[a-f0-9]{32}$/i.test(body.account_id || '')) return Response.json({ error: 'Enter your 32-character Cloudflare Account ID.' }, { status: 400 });
        if (body.provider !== 'local') {
          const scope = body.provider === 'fal' ? 'fal-media' : 'cloudflare-media';
          const key = String(body.api_key || '').trim();
          if (key.length > 512) return Response.json({ error: 'The API key is too long.' }, { status: 400 });
          if (key) await saveCredential(sr, scope, key);
          else if (!await loadCredential(sr, scope)) return Response.json({ error: 'Enter your own artwork API key.' }, { status: 400 });
        }
        await sr.entities.IntegrationSettings.update(settings.id, {
          media_provider: body.provider,
          media_quality: body.quality === 'standard' ? 'standard' : 'fast',
          cloudflare_account_id: String(body.account_id || settings.cloudflare_account_id || ''),
        });
      }
      const current = await getSettings(sr);
      const fal = Boolean(await loadCredential(sr, 'fal-media'));
      const cloudflare = Boolean(await loadCredential(sr, 'cloudflare-media'));
      return Response.json({ enabled: current.media_provider === 'fal' || (!current.media_provider && fal),
        provider: current.media_provider || (fal ? 'fal' : 'local'), quality: current.media_quality || 'fast',
        account_id: current.cloudflare_account_id || '', has_fal_key: fal, has_cloudflare_key: cloudflare });
    }
    if (action === 'test_connections') {
      if (!['zernio', 'buffer'].includes(body.provider)) return Response.json({ error: 'Invalid publisher.' }, { status: 400 });
      const provider = body.provider;
      const connections = [{ scope: provider, label: 'Primary ' + provider }, ...(settings[provider + '_accounts'] || [])];
      const results = [];
      for (const connection of connections) {
        if (body.scope && body.scope !== connection.scope) continue;
        const key = await loadCredential(sr, connection.scope);
        if (!key) {
          if (connection.scope !== provider || settings[provider + '_has_key']) results.push({ label: connection.label, ok: false, error: 'No API key is saved for this connection.' });
          continue;
        }
        try {
          if (provider === 'zernio') {
            const data = await zernioGet('https://zernio.com/api/v1', key, '/accounts');
            const accounts = (data.accounts || []).filter((account) => account.isActive !== false);
            results.push({ label: connection.label, ok: true, channels: accounts.length });
          } else {
            const data = await bufferGql(settings.buffer_base_url || 'https://api.buffer.com', key,
              'query { account { organizations { id name } } }');
            const organizations = data.account?.organizations || [];
            let channels = 0;
            for (const organization of organizations) {
              const data = await bufferGql(settings.buffer_base_url || 'https://api.buffer.com', key,
                'query($org: OrganizationId!) { channels(input: { organizationId: $org }) { id isDisconnected } }',
                { org: organization.id });
              channels += (data.channels || []).filter((channel) => !channel.isDisconnected).length;
            }
            results.push({ label: connection.label, ok: true, workspaces: organizations.length, channels });
          }
        } catch (error) {
          results.push({ label: connection.label, ok: false, error: String(error.message) });
        }
      }
      if (!results.length) return Response.json({ error: 'No saved connection was found.' }, { status: 400 });
      const passed = results.filter((result) => result.ok).length;
      const message = results.map((result) => result.label + ': ' + (result.ok ?
        ((result.workspaces === undefined ? '' : result.workspaces + ' workspace(s), ') + result.channels + ' social account(s)') : result.error)).join(' | ');
      if (!body.scope) await sr.entities.IntegrationSettings.update(settings.id, {
        [provider + '_connected']: passed > 0,
        [provider + '_test_message']: message,
        [provider + '_last_tested_at']: new Date().toISOString(),
      });
      return Response.json({ ok: passed === results.length, results, message });
    }

    if (action === 'add_buffer_account') {
      const key = String(body.api_key || '').trim();
      const label = String(body.label || '').trim().slice(0, 80);
      if (!key || !label) return Response.json({ error: 'Enter an account name and API key.' }, { status: 400 });
      const data = await bufferGql(settings.buffer_base_url || 'https://api.buffer.com', key,
        'query { account { organizations { id name } } }');
      if (!data.account?.organizations?.length) {
        return Response.json({ error: 'No Buffer organization is available for this key.' }, { status: 400 });
      }
      const scope = 'buffer:' + crypto.randomUUID();
      await saveCredential(sr, scope, key);
      await sr.entities.IntegrationSettings.update(settings.id, {
        buffer_accounts: [...(settings.buffer_accounts || []), { scope, label }],
        disconnected_channel_ids: (settings.disconnected_channel_ids || []).filter((id) => !id.startsWith('buffer:')),
        buffer_connected: true,
      });
      return Response.json({ ok: true, message: 'Account added. Sync channels to import its pages.' });
    }

    if (action === 'add_zernio_account') {
      const key = String(body.api_key || '').trim();
      const label = String(body.label || '').trim().slice(0, 80);
      if (!key || !label) return Response.json({ error: 'Enter an account name and API key.' }, { status: 400 });
      await zernioGet('https://zernio.com/api/v1', key, '/accounts');
      const scope = 'zernio:' + crypto.randomUUID();
      await saveCredential(sr, scope, key);
      await sr.entities.IntegrationSettings.update(settings.id, {
        zernio_accounts: [...(settings.zernio_accounts || []), { scope, label }],
        disconnected_channel_ids: (settings.disconnected_channel_ids || []).filter((id) => !id.startsWith('zernio:')),
        zernio_connected: true,
      });
      return Response.json({ ok: true, message: 'Account added. Sync channels to import its pages.' });
    }

    if (action === 'save_zernio') {
      const key = String(body.api_key || '').trim();
      if (!key) return Response.json({ error: 'Enter a Zernio API key to save.' }, { status: 400 });
      const hint = await saveCredential(sr, 'zernio', key);
      if (await loadCredential(sr, 'zernio') !== key) {
        return Response.json({ error: 'The saved Zernio key could not be read back.' }, { status: 500 });
      }
      const patch = {
        zernio_base_url: 'https://zernio.com/api/v1',
        zernio_has_key: true,
        zernio_test_message: hint,
        zernio_connected: false,
      };
      await sr.entities.IntegrationSettings.update(settings.id, patch);
      await logActivity(sr, {
        action: 'integration_saved',
        entity_type: 'IntegrationSettings',
        entity_id: settings.id,
        message: 'Zernio credentials saved',
        actor,
      });
      return Response.json({ ok: true, key_saved: true, message: 'Zernio key saved and verified in this workspace.' });
    }

    if (action === 'save_buffer') {
      const patch = {};
      if (body.base_url) patch.buffer_base_url = String(body.base_url).trim().replace(/\/$/, '');
      if (body.api_key) {
        const hint = await saveCredential(sr, 'buffer', String(body.api_key).trim());
        patch.buffer_has_key = true;
        patch.buffer_test_message = hint;
      }
      patch.buffer_connected = false;
      await sr.entities.IntegrationSettings.update(settings.id, patch);
      await logActivity(sr, {
        action: 'integration_saved',
        entity_type: 'IntegrationSettings',
        entity_id: settings.id,
        message: 'Buffer credentials saved',
        actor,
      });
      return Response.json({ ok: true });
    }

    if (action === 'test_zernio') {
      const key = await loadCredential(sr, 'zernio');
      if (!key) return Response.json({ error: 'Save a Zernio API key first.' }, { status: 400 });
      const base = 'https://zernio.com/api/v1';
      try {
        const data = await zernioGet(base, key, '/accounts');
        const count = Array.isArray(data.accounts) ? data.accounts.length : 0;
        const message = `Connected — ${count} account${count === 1 ? '' : 's'} available`;
        await sr.entities.IntegrationSettings.update(settings.id, {
          zernio_connected: true,
          zernio_last_tested_at: new Date().toISOString(),
          zernio_test_message: message,
        });
        await logActivity(sr, {
          action: 'integration_test',
          entity_type: 'IntegrationSettings',
          entity_id: settings.id,
          message: `Zernio test passed (${count} accounts)`,
          actor,
          level: 'success',
        });
        return Response.json({ ok: true, message, accounts: count });
      } catch (error) {
        await sr.entities.IntegrationSettings.update(settings.id, {
          zernio_connected: false,
          zernio_last_tested_at: new Date().toISOString(),
          zernio_test_message: String(error.message).slice(0, 400),
        });
        await logActivity(sr, {
          action: 'integration_test',
          entity_type: 'IntegrationSettings',
          entity_id: settings.id,
          message: `Zernio test failed: ${error.message}`,
          actor,
          level: 'error',
        });
        return Response.json({ error: String(error.message) }, { status: 502 });
      }
    }

    if (action === 'test_buffer') {
      const key = await loadCredential(sr, 'buffer');
      if (!key) return Response.json({ error: 'Save a Buffer API key first.' }, { status: 400 });
      const base = settings.buffer_base_url || 'https://api.buffer.com';
      try {
        const data = await bufferGql(
          base,
          key,
          'query { account { id email name timezone organizations { id name } } }'
        );
        const orgs = data.account?.organizations || [];
        let channelCount = 0;
        for (const organization of orgs) {
          const channelData = await bufferGql(base, key,
            'query($org: OrganizationId!) { channels(input: { organizationId: $org }) { id isDisconnected } }',
            { org: organization.id });
          channelCount += (channelData.channels || []).filter((channel) => !channel.isDisconnected).length;
        }
        const summary = 'Connected: ' + orgs.length + ' workspace(s), ' + channelCount + ' social account(s).';
        await sr.entities.IntegrationSettings.update(settings.id, {
          buffer_connected: true,
          buffer_last_tested_at: new Date().toISOString(),
          buffer_test_message: summary,
          buffer_organization_id: orgs[0]?.id || settings.buffer_organization_id || '',
          buffer_organization_name: orgs[0]?.name || settings.buffer_organization_name || '',
        });
        await logActivity(sr, {
          action: 'integration_test',
          entity_type: 'IntegrationSettings',
          entity_id: settings.id,
          message: 'Buffer test passed',
          actor,
          level: 'success',
        });
        return Response.json({ ok: true, organizations: orgs, channel_count: channelCount, message: summary });
      } catch (error) {
        await sr.entities.IntegrationSettings.update(settings.id, {
          buffer_connected: false,
          buffer_last_tested_at: new Date().toISOString(),
          buffer_test_message: summary,
        });
        await logActivity(sr, {
          action: 'integration_test',
          entity_type: 'IntegrationSettings',
          entity_id: settings.id,
          message: `Buffer test failed: ${error.message}`,
          actor,
          level: 'error',
        });
        return Response.json({ error: String(error.message) }, { status: 502 });
      }
    }

    if (action === 'disconnect_channel') {
      const channel = await sr.entities.SocialChannel.get(body.id).catch(() => null);
      if (!channel || !['zernio', 'buffer'].includes(channel.provider)) return Response.json({ error: 'Channel not found.' }, { status: 404 });
      const key = channel.provider + ':' + channel.external_id;
      const excluded = [...new Set([...(settings.disconnected_channel_ids || []), key])];
      await sr.entities.IntegrationSettings.update(settings.id, {
        disconnected_channel_ids: excluded,
        default_channel_ids: (settings.default_channel_ids || []).filter((id) => id !== channel.external_id),
      });
      await sr.entities.SocialChannel.delete(channel.id);
      return Response.json({ ok: true, message: 'Channel disconnected from Social Dojo.' });
    }

    if (action === 'restore_channels') {
      if (!['zernio', 'buffer'].includes(body.provider)) return Response.json({ error: 'Invalid publisher.' }, { status: 400 });
      await sr.entities.IntegrationSettings.update(settings.id, {
        disconnected_channel_ids: (settings.disconnected_channel_ids || []).filter((id) => !id.startsWith(body.provider + ':')),
      });
      return Response.json({ ok: true, message: 'Click Sync channels to reconnect previously removed channels.' });
    }

    if (action === 'remove_publisher_account') {
      const provider = body.provider;
      if (provider !== 'zernio' && provider !== 'buffer') {
        return Response.json({ error: 'Invalid publisher.' }, { status: 400 });
      }
      const field = provider + '_accounts';
      const accounts = settings[field] || [];
      const account = accounts.find((item) => item.scope === body.scope);
      if (!account || !account.scope.startsWith(provider + ':')) {
        return Response.json({ error: 'Account not found.' }, { status: 404 });
      }
      await sr.entities.SocialChannel.deleteMany({ provider, credential_scope: account.scope });
      await deleteCredential(sr, account.scope);
      const remaining = accounts.filter((item) => item.scope !== account.scope);
      await sr.entities.IntegrationSettings.update(settings.id, {
        [field]: remaining,
        [provider + '_connected']: Boolean(remaining.length || await loadCredential(sr, provider)),
      });
      return Response.json({ ok: true, message: 'Account removed from Social Dojo.' });
    }

    // Read the provider calendars on demand. These rows deliberately stay transient:
    // Social Dojo must never edit or re-submit a post that was created in Buffer/Zernio.
    if (action === 'sync_schedule') {
      const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.from_date || '')) ? body.from_date : new Date().toISOString().slice(0, 10);
      const toDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.to_date || '')) ? body.to_date : new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10);
      const events = [];
      const results = [];

      for (const provider of ['zernio', 'buffer']) {
        const connections = [{ scope: provider, label: `Primary ${provider}` }, ...(settings[provider + '_accounts'] || [])];
        for (const connection of connections) {
          const key = await loadCredential(sr, connection.scope);
          if (!key) continue;
          try {
            if (provider === 'zernio') {
              const data = await zernioGet('https://zernio.com/api/v1', key,
                `/posts?status=scheduled&fromDate=${encodeURIComponent(fromDate)}&toDate=${encodeURIComponent(toDate)}&view=summary&limit=100`);
              for (const post of data.posts || []) {
                for (const target of post.platforms || []) {
                  const scheduledFor = target.scheduledFor || post.scheduledFor;
                  if (!scheduledFor) continue;
                  events.push({
                    id: `zernio:${post._id}:${target.accountId?._id || target.accountId || target.platform}`,
                    provider, provider_post_id: post._id, platform: platformKey(target.platform),
                    title: post.title || String(post.content || '').slice(0, 80) || 'Scheduled post',
                    caption: post.content || '', scheduled_for: scheduledFor, status: target.status || post.status || 'scheduled',
                    account_name: target.username || connection.label, account_id: target.accountId?._id || target.accountId || '',
                    source_label: connection.label,
                  });
                }
              }
              results.push({ provider, label: connection.label, ok: true });
            } else {
              const account = await bufferGql(settings.buffer_base_url || 'https://api.buffer.com', key,
                'query { account { organizations { id name } } }');
              for (const organization of account.account?.organizations || []) {
                const data = await bufferGql(settings.buffer_base_url || 'https://api.buffer.com', key,
                  'query($org: OrganizationId!, $from: DateTime!, $to: DateTime!) { posts(first: 100, input: { organizationId: $org, filter: { status: [scheduled], startDate: $from, endDate: $to } }) { edges { node { id text dueAt channelId channelService status externalLink channel { name displayName } } } } }',
                  { org: organization.id, from: `${fromDate}T00:00:00.000Z`, to: `${toDate}T23:59:59.999Z` });
                for (const edge of data.posts?.edges || []) {
                  const post = edge.node;
                  if (!post?.dueAt) continue;
                  events.push({
                    id: `buffer:${post.id}`, provider, provider_post_id: post.id, platform: platformKey(post.channelService),
                    title: String(post.text || '').slice(0, 80) || 'Scheduled post', caption: post.text || '',
                    scheduled_for: post.dueAt, status: post.status || 'scheduled',
                    account_name: post.channel?.displayName || post.channel?.name || connection.label,
                    account_id: post.channelId || '', source_label: `${connection.label} / ${organization.name}`,
                    external_link: post.externalLink || '',
                  });
                }
              }
              results.push({ provider, label: connection.label, ok: true });
            }
          } catch (error) {
            results.push({ provider, label: connection.label, ok: false, error: String(error.message) });
          }
        }
      }
      const ok = results.filter((result) => result.ok).length;
      if (!results.length) return Response.json({ error: 'No saved Buffer or Zernio connection was found.' }, { status: 400 });
      return Response.json({ ok: ok > 0, events, results, message: `Retrieved ${events.length} scheduled provider post${events.length === 1 ? '' : 's'}.` });
    }

    if (action === 'sync_channels') {
      const provider = body.provider || settings.publisher;
      if (provider !== 'zernio' && provider !== 'buffer') {
        return Response.json({ error: 'Invalid publisher.' }, { status: 400 });
      }
      const now = new Date().toISOString();
      const rows = [];

      if (provider === 'zernio') {
        const connections = [{ scope: 'zernio', label: 'Primary Zernio' }, ...(settings.zernio_accounts || [])];
        let hasKey = false;
        for (const connection of connections) {
          const key = await loadCredential(sr, connection.scope);
          if (!key) continue;
          hasKey = true;
          const base = 'https://zernio.com/api/v1';
          const data = await zernioGet(base, key, '/accounts');
          for (const account of data.accounts || []) {
            if (account.isActive === false) continue;
            rows.push({
              provider: 'zernio',
              credential_scope: connection.scope,
              external_id: account._id,
              platform: platformKey(account.platform),
              name: account.displayName || account.username || account.platform,
              username: account.username || '',
              avatar_url: account.avatar || account.avatarUrl || '',
              group_id: account.profileId?._id || (typeof account.profileId === 'string' ? account.profileId : ''),
              group_name: [connection.label, account.profileId?.name].filter(Boolean).join(' / '),
              last_synced_at: now,
            });
          }
        }
        if (!hasKey) return Response.json({ error: 'Save a Zernio API key first.' }, { status: 400 });
        const seen = new Set();
        for (let i = 0; i < rows.length;) {
          if (seen.has(rows[i].external_id)) rows.splice(i, 1);
          else seen.add(rows[i++].external_id);
        }
      } else {
        const base = settings.buffer_base_url || 'https://api.buffer.com';
        const connections = [{ scope: 'buffer', label: 'Primary Buffer' }, ...(settings.buffer_accounts || [])];
        const seen = new Set();
        let hasKey = false;
        for (const connection of connections) {
          const key = await loadCredential(sr, connection.scope);
          if (!key) continue;
          hasKey = true;
          const accountData = await bufferGql(base, key, 'query { account { organizations { id name } } }');
          const organizations = accountData.account?.organizations || [];
          for (const organization of organizations) {
            const data = await bufferGql(
              base, key,
              'query($org: OrganizationId!) { channels(input: { organizationId: $org }) { id name displayName service avatar isDisconnected externalLink } }',
              { org: organization.id },
            );
            for (const channel of data.channels || []) {
              if (channel.isDisconnected || seen.has(channel.id)) continue;
              seen.add(channel.id);
              rows.push({
                provider: 'buffer',
                credential_scope: connection.scope,
                external_id: channel.id,
                platform: platformKey(channel.service),
                name: channel.displayName || channel.name || channel.service,
                username: channel.name || '',
                avatar_url: channel.avatar || '',
                group_id: organization.id,
                group_name: [connection.label, organization.name].filter(Boolean).join(' / '),
                last_synced_at: now,
              });
            }
          }
        }
        if (!hasKey) return Response.json({ error: 'Save a Buffer API key first.' }, { status: 400 });
      }

      const excluded = new Set(settings.disconnected_channel_ids || []);
      for (let index = rows.length - 1; index >= 0; index--) {
        if (excluded.has(provider + ':' + rows[index].external_id)) rows.splice(index, 1);
      }
      const existing = asArray(await sr.entities.SocialChannel.filter({ provider })).filter((channel) => channel.provider === provider);
      for (const row of rows) {
        const match = existing.find((channel) => channel.external_id === row.external_id);
        if (match) await sr.entities.SocialChannel.update(match.id, row);
        else await sr.entities.SocialChannel.create(row);
      }
      const syncedIds = new Set(rows.map((row) => row.external_id));
      for (const channel of existing) {
        if (!syncedIds.has(channel.external_id)) await sr.entities.SocialChannel.delete(channel.id);
      }
      await logActivity(sr, {
        action: 'channels_synced',
        entity_type: 'SocialChannel',
        message: `Synced ${rows.length} ${provider} channel${rows.length === 1 ? '' : 's'}`,
        actor,
        level: 'success',
      });
      return Response.json({ ok: true, count: rows.length, channels: rows });
    }

    if (action === 'disconnect') {
      const provider = body.provider;
      if (provider !== 'zernio' && provider !== 'buffer') {
        return Response.json({ error: 'Invalid publisher.' }, { status: 400 });
      }
      await deleteCredential(sr, provider);
      const channels = asArray(await sr.entities.SocialChannel.filter({ provider }));
      for (const channel of channels) {
        if (!channel.credential_scope || channel.credential_scope === provider) {
          await sr.entities.SocialChannel.delete(channel.id);
        }
      }
      await sr.entities.IntegrationSettings.update(settings.id, {
        [provider + '_connected']: Boolean(settings[provider + '_accounts']?.length),
        [provider + '_has_key']: false,
        [provider + '_test_message']: '',
      });
      await logActivity(sr, {
        action: 'integration_disconnected',
        entity_type: 'IntegrationSettings',
        entity_id: settings.id,
        message: `${provider} disconnected and key removed`,
        actor,
        level: 'warning',
      });
      return Response.json({ ok: true });
    }

    if (action === 'set_publisher') {
      if (!['zernio', 'buffer', 'manual'].includes(body.publisher)) {
        return Response.json({ error: 'Invalid publisher.' }, { status: 400 });
      }
      await sr.entities.IntegrationSettings.update(settings.id, { publisher: body.publisher });
      return Response.json({ ok: true });
    }

    return Response.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 502 });
  }
}
