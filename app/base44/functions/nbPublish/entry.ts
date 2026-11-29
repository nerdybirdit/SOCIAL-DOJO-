import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { asArray, getSettings, loadCredential, logActivity, requireUser } from '../../shared/nbCore.ts';
import { validateDestination } from '../../shared/nbDestination.ts';

import { uploadLocalMedia } from "../../shared/nbLocalMedia.ts";

const BLOCKING_JOB_STATUSES = ['submitted', 'scheduled', 'published'];

function zernioPlatform(platform) {
  const value = String(platform || '').toLowerCase();
  if (value === 'x' || value === 'twitter') return 'twitter';
  return value;
}

function zonedToUtc(dateStr, timeStr, timeZone) {
  const naive = new Date(`${dateStr}T${timeStr || '09:00'}:00Z`);
  if (Number.isNaN(naive.getTime())) return naive.toISOString();
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || 'UTC',
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = fmt.formatToParts(naive).reduce((acc, part) => {
      acc[part.type] = part.value;
      return acc;
    }, {});
    const asZone = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour) === 24 ? 0 : Number(parts.hour),
      Number(parts.minute),
      Number(parts.second)
    );
    const offset = asZone - naive.getTime();
    return new Date(naive.getTime() - offset).toISOString();
  } catch (error) {
    return naive.toISOString();
  }
}

function captionFor(post, platform) {
  const variant = (post.variants || []).find((v) => v.platform === platform && v.caption);
  const body = (variant?.caption || post.caption || '').trim();
  const tags = (variant?.hashtags || post.hashtags || '').trim();
  return tags ? `${body}\n\n${tags}` : body;
}

async function submitToZernio(base, key, post, channels, idempotencyKey) {
  const platforms = channels.map((channel) => ({
    platform: zernioPlatform(channel.platform),
    accountId: channel.external_id,
    ...(post.variants?.some((v) => v.platform === channel.platform && v.caption)
      ? { customContent: captionFor(post, channel.platform) }
      : {}),
  }));

  const mediaType = post.media_type === 'video' ? 'video' : 'image';
  const mediaUrl = await uploadLocalMedia(base, key, post.media_url);
  const payload = {
    content: captionFor(post, channels[0]?.platform),
    platforms,
    scheduledFor: `${post.scheduled_date}T${post.scheduled_time}:00`,
    timezone: post.timezone || 'America/Los_Angeles',
    ...(mediaUrl ? { mediaItems: [{ url: mediaUrl, type: mediaType }] } : {}),
    title: post.title,
    metadata: { nerdyBirdPostId: post.id, revision: String(post.revision || 0) },
    ...(post.link ? { metadata_link: post.link } : {}),
  };

  const res = await fetch(`${base}/posts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data?.error?.message ||
      data?.message ||
      (Array.isArray(data?.errors) ? data.errors.map((e) => e.message || e).join('; ') : '') ||
      `Zernio returned HTTP ${res.status}`;
    throw new Error(message);
  }
  const providerPost = data.post || data.data || data;
  const id = providerPost?._id || providerPost?.id || '';
  if (!id) throw new Error('Zernio accepted the request but returned no post id.');
  return {
    provider_post_id: String(id),
    provider_status: String(providerPost.status || 'scheduled'),
    published_url: providerPost.platformPostUrl || providerPost.url || '',
    response: data,
  };
}

async function bufferGql(base, key, query, variables) {
  const res = await fetch(base, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(45000),
  });
  const payload = await res.json().catch(() => ({}));
  if (payload.errors?.length) throw new Error(payload.errors.map((e) => e.message).join('; '));
  if (!res.ok) throw new Error(`Buffer returned HTTP ${res.status}`);
  return payload.data || {};
}

async function submitToBuffer(base, key, post, channel, scheduledAt) {
  const media = post.media_url
    ? [{ [post.media_type === 'video' ? 'video' : 'image']: { url: post.media_url } }]
    : undefined;

  const candidates = [
    {
      query:
        'mutation($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { id status scheduledAt } } ... on MutationError { message } } }',
      input: {
        channelId: channel.external_id,
        text: captionFor(post, channel.platform),
        schedulingType: 'customScheduled',
        scheduledAt,
        ...(media ? { assets: media } : {}),
      },
    },
    {
      query: 'mutation($input: CreatePostInput!) { createPost(input: $input) { post { id status scheduledAt } } }',
      input: {
        channelId: channel.external_id,
        text: captionFor(post, channel.platform),
        scheduledAt,
        ...(media ? { assets: media } : {}),
      },
    },
    {
      query: 'mutation($input: CreatePostInput!) { createPost(input: $input) { post { id status } } }',
      input: { channelId: channel.external_id, text: captionFor(post, channel.platform), scheduledAt },
    },
  ];

  let lastError = 'Buffer did not accept the post.';
  for (const candidate of candidates) {
    try {
      const data = await bufferGql(base, key, candidate.query, { input: candidate.input });
      const result = data.createPost;
      if (result?.message) {
        lastError = result.message;
        continue;
      }
      const id = result?.post?.id || result?.id;
      if (!id) {
        lastError = 'Buffer returned no post id.';
        continue;
      }
      return {
        provider_post_id: String(id),
        provider_status: String(result?.post?.status || 'scheduled'),
        response: data,
      };
    } catch (error) {
      lastError = error.message;
    }
  }
  throw new Error(lastError);
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await requireUser(base44);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const sr = base44.asServiceRole;
    const actor = user.full_name || user.email || 'User';
    const body = await req.json().catch(() => ({}));
    const postId = body.post_id;
    if (!postId) return Response.json({ error: 'Missing post id.' }, { status: 400 });

    const post = await sr.entities.ContentPost.get(postId).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!post) return Response.json({ error: 'Post not found.' }, { status: 404 });
    const settings = await getSettings(sr);
    const jobChannelIds = [...new Set(post.publish_channel_ids || [])];
    const provider = post.publish_provider || '';
    if ((body.provider !== undefined && body.provider !== provider) ||
        (body.channel_ids !== undefined && (!Array.isArray(body.channel_ids) ||
          JSON.stringify([...new Set(body.channel_ids)].sort()) !== JSON.stringify([...jobChannelIds].sort())))) {
      return Response.json({ error: 'The publishing destination differs from the saved post. Change it in Content Studio and approve it again.' }, { status: 409 });
    }
    const approved = post.approved_destination;
    if (approved && (approved.brand_id !== post.brand_id || approved.provider !== provider ||
        JSON.stringify(approved.channel_ids) !== JSON.stringify([...jobChannelIds].sort()))) {
      return Response.json({ error: 'The destination changed after approval. Review and approve the selected profile again.' }, { status: 409 });
    }
    if (!provider || !jobChannelIds.length) {
      return Response.json({ error: 'Choose a company profile and publishing account in Content Studio, then approve the post.' }, { status: 400 });
    }
    try { await validateDestination(sr, post); }
    catch (error) { return Response.json({ error: error.message }, { status: 400 }); }
    const allChannels = asArray(await sr.entities.SocialChannel.list());
    if (!['zernio', 'buffer', 'manual'].includes(provider)) {
      return Response.json({ error: 'Choose a publishing account for this post.' }, { status: 400 });
    }

    if (provider === 'manual') {
      return Response.json({ error: 'Manual handoff does not need a submission — copy the caption instead.' }, { status: 400 });
    }
    if (!['approved', 'queued', 'failed'].includes(post.status)) {
      return Response.json(
        { error: 'Only approved posts can be sent. Approve this post first.' },
        { status: 400 }
      );
    }
    if (post.requires_artwork !== false && !post.media_url) {
      return Response.json({ error: 'Attach artwork before sending this post.' }, { status: 400 });
    }
    if (!post.scheduled_date || !post.scheduled_time) {
      return Response.json({ error: 'Set a scheduled date and time first.' }, { status: 400 });
    }

    if (!jobChannelIds.length) {
      return Response.json({ error: 'Choose at least one channel to publish to.' }, { status: 400 });
    }

    const channels = allChannels.filter(
      (channel) => jobChannelIds.includes(channel.external_id) && channel.provider === provider
    );
    if (!channels.length || channels.length !== new Set(jobChannelIds).size) {
      return Response.json(
        { error: `Those channels are not synced for ${provider}. Re-sync channels in Integrations.` },
        { status: 400 }
      );
    }

    if (channels.some((channel) => channel.platform === 'tiktok') &&
        (!post.media_url || post.media_type !== 'video')) {
      return Response.json({ error: 'Attach a video before scheduling this TikTok post.' }, { status: 400 });
    }

    const existingJobs = await asArray(await sr.entities.PublishJob.filter({ post_id: postId }));
    const live = existingJobs.find((job) => BLOCKING_JOB_STATUSES.includes(job.status));
    if (live) {
      return Response.json(
        {
          error: `This post was already accepted (${live.provider_post_id || 'submitted'}). Retrying would create a duplicate.`,
          duplicate: true,
          job: live,
        },
        { status: 409 }
      );
    }

    const scopes = new Set(channels.map((channel) => channel.credential_scope || provider));
    if (scopes.size > 1) {
      return Response.json({ error: 'Select channels from one publisher account per post. Create a separate post for the other account.' }, { status: 400 });
    }
    const key = await loadCredential(sr, [...scopes][0] || provider);
    if (!key) {
      return Response.json(
        { error: `No ${provider} API key is saved. Add and test it in Integrations first.` },
        { status: 400 }
      );
    }

    const attemptNumber = existingJobs.length + 1;
    const idempotencyKey = `nb-${postId}-r${post.revision || 0}-${post.scheduled_date}T${post.scheduled_time}`;
    await sr.entities.ContentPost.update(postId, { status: 'publishing', publish_error: '' });

    try {
      let outcome;
      if (provider === 'zernio') {
        const base = 'https://zernio.com/api/v1';
        outcome = await submitToZernio(base, key, post, channels, idempotencyKey);
        outcome.channel_names = channels.map((c) => c.name);
      } else {
        const base = settings.buffer_base_url || 'https://api.buffer.com';
        const scheduledAt = zonedToUtc(post.scheduled_date, post.scheduled_time, post.timezone);
        const results = [];
        for (const channel of channels.slice(0, 6)) {
          results.push({ channel, result: await submitToBuffer(base, key, post, channel, scheduledAt) });
        }
        outcome = {
          provider_post_id: results.map((r) => r.result.provider_post_id).join(', '),
          provider_status: results.every((r) => r.result.provider_status === 'scheduled') ? 'scheduled' : 'submitted',
          response: results,
          channel_names: channels.map((c) => c.name),
        };
      }

      const job = await sr.entities.PublishJob.create({
        post_id: postId,
        brand_id: post.brand_id,
        post_title: post.title,
        provider,
        channel_ids: channels.map((c) => c.external_id),
        channel_names: channels.map((c) => c.name),
        scheduled_for: `${post.scheduled_date}T${post.scheduled_time}`,
        timezone: post.timezone || 'America/Los_Angeles',
        status: outcome.provider_status === 'published' ? 'published' : 'scheduled',
        provider_post_id: outcome.provider_post_id,
        provider_response: { status: outcome.provider_status },
        attempt: attemptNumber,
        idempotency_key: idempotencyKey,
        submitted_at: new Date().toISOString(),
      });

      const updated = await sr.entities.ContentPost.update(postId, {
        status: outcome.provider_status === 'published' ? 'published' : 'scheduled',
        provider_post_id: outcome.provider_post_id,
        provider_status: outcome.provider_status,
        publish_provider: provider,
        publish_channel_ids: channels.map((c) => c.external_id),
        published_url: outcome.published_url || '',
        publish_error: '',
        publish_attempts: attemptNumber,
        last_publish_at: new Date().toISOString(),
      });

      await logActivity(sr, {
        action: 'published',
        entity_type: 'ContentPost',
        entity_id: postId,
        message: `“${post.title}” accepted by ${provider} for ${post.scheduled_date} at ${post.scheduled_time} (${channels.length} channel${channels.length === 1 ? '' : 's'})`,
        actor,
        level: 'success',
      });

      return Response.json({ ok: true, job, post: updated });
    } catch (error) {
      const job = await sr.entities.PublishJob.create({
        post_id: postId,
        brand_id: post.brand_id,
        post_title: post.title,
        provider,
        channel_ids: channels.map((c) => c.external_id),
        channel_names: channels.map((c) => c.name),
        scheduled_for: `${post.scheduled_date}T${post.scheduled_time}`,
        timezone: post.timezone || 'America/Los_Angeles',
        status: 'failed',
        error: String(error.message).slice(0, 900),
        attempt: attemptNumber,
        idempotency_key: idempotencyKey,
        submitted_at: new Date().toISOString(),
      });
      await sr.entities.ContentPost.update(postId, {
        status: 'failed',
        publish_error: String(error.message).slice(0, 900),
        publish_attempts: attemptNumber,
      });
      await logActivity(sr, {
        action: 'publish_failed',
        entity_type: 'ContentPost',
        entity_id: postId,
        message: `Publishing “${post.title}” failed: ${error.message}`,
        actor,
        level: 'error',
      });
      return Response.json({ error: String(error.message), job }, { status: 502 });
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
