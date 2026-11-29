import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { asArray, logActivity, requireUser } from '../../shared/nbCore.ts';
import { validateDestination } from '../../shared/nbDestination.ts';

const MATERIAL_FIELDS = [
  'caption',
  'headline',
  'hashtags',
  'cta',
  'media_url',
  'scheduled_date',
  'scheduled_time',
  'platform',
  'format',
  'brand_id',
  'publish_provider',
  'publish_channel_ids',
];

function needsArtwork(post) {
  return post.requires_artwork !== false;
}

function resolveStatus(post) {
  const status = post.status || 'draft';
  const requiresArt = needsArtwork(post);
  const hasMedia = Boolean(post.media_url) && (post.platform !== "tiktok" || post.media_type === "video");
  if (status === "needs_artwork" && hasMedia) return "ready_for_review";
  if (requiresArt && !hasMedia && ['ready_for_review', 'approved', 'queued', 'scheduled'].includes(status)) {
    return 'needs_artwork';
  }
  return status;
}

function defaultStatus(post) {
  if (post.status) return resolveStatus(post);
  if (needsArtwork(post) && !post.media_url) return 'needs_artwork';
  return post.caption ? 'ready_for_review' : 'draft';
}

function buildRecord(input) {
  const record = { ...input };
  delete record.id;
  delete record.action;
  record.archived = record.archived ?? false;
  record.status = defaultStatus(record);
  if (!record.scheduled_for && record.scheduled_date && record.scheduled_time) {
    record.scheduled_for = `${record.scheduled_date}T${record.scheduled_time}:00`;
  }
  return record;
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await requireUser(base44);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const sr = base44.asServiceRole;
    const actor = user.full_name || user.email || 'User';
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'update';

    if (action === 'create') {
      const record = buildRecord(body.post || {});
      if (!record.title) return Response.json({ error: 'A title is required.' }, { status: 400 });
      await validateDestination(sr, record);
      const created = await sr.entities.ContentPost.create(record);
      await logActivity(sr, {
        action: 'post_created',
        entity_type: 'ContentPost',
        entity_id: created.id,
        message: `Created “${created.title}”`,
        actor,
      });
      return Response.json({ ok: true, post: created });
    }

    if (action === 'bulk_create') {
      const posts = Array.isArray(body.posts) ? body.posts : [];
      if (posts.length === 0) return Response.json({ error: 'Nothing to save.' }, { status: 400 });
      if (posts.length > 30 || posts.some((post) => !post.title || !/^\d{4}-\d{2}-\d{2}$/.test(post.scheduled_date || ''))) {
        return Response.json({ error: 'Each plan must have at most 30 posts with titles and calendar dates.' }, { status: 400 });
      }
      if (body.batch_id) {
        const existing = asArray(await sr.entities.ContentPost.filter({ batch_id: body.batch_id }));
        if (existing.length === posts.length) return Response.json({ ok: true, posts: existing });
        if (existing.length) return Response.json({ error: 'Some drafts were already saved. Check the Approval Queue before retrying.' }, { status: 409 });
      }
      const records = posts.map(buildRecord);
      for (const record of records) await validateDestination(sr, record);
      const created = asArray(await sr.entities.ContentPost.bulkCreate(records));
      if (created.length !== records.length) {
        return Response.json({ error: 'The database did not confirm every post was saved. Check Content Studio before retrying.' }, { status: 502 });
      }
      await logActivity(sr, {
        action: 'plan_saved',
        entity_type: 'WeeklyBatch',
        entity_id: body.batch_id || '',
        message: `Saved ${records.length} posts from an AI weekly plan`,
        actor,
        level: 'success',
      });
      return Response.json({ ok: true, count: records.length, posts: created });
    }

    if (action === 'update') {
      const id = body.id;
      if (!id) return Response.json({ error: 'Missing post id.' }, { status: 400 });
      const existing = await sr.entities.ContentPost.get(id).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!existing) return Response.json({ error: 'Post not found.' }, { status: 404 });

      const patch = { ...(body.post || {}) };
      delete patch.id;
      const materialChange = MATERIAL_FIELDS.some(
        (field) => patch[field] !== undefined && String(patch[field] ?? '') !== String(existing[field] ?? '')
      );

      const merged = { ...existing, ...patch };
      if (['brand_id', 'publish_provider', 'publish_channel_ids', 'platform'].some((field) => Object.hasOwn(patch, field))) {
        await validateDestination(sr, merged);
      }
      let nextStatus = resolveStatus(merged);

      let returnedToReview = false;
      if (materialChange && (!patch.status || ["approved", "queued"].includes(patch.status))) {
        if (['approved', 'queued'].includes(existing.status)) {
          nextStatus = 'ready_for_review';
          returnedToReview = true;
          patch.approved_by = '';
          patch.approved_at = '';
          patch.approval_note = '';
          patch.approved_destination = null;
        } else if (existing.status === 'needs_artwork' && merged.media_url) {
          nextStatus = 'ready_for_review';
        }
      }
      patch.status = nextStatus;
      patch.revision = Number(existing.revision || 0) + 1;
      if (patch.scheduled_date && patch.scheduled_time) {
        patch.scheduled_for = `${patch.scheduled_date}T${patch.scheduled_time}:00`;
      }
      if (!['approved', 'queued', 'scheduled', 'published'].includes(nextStatus)) {
        patch.queued_at = '';
      }

      const updated = await sr.entities.ContentPost.update(id, patch);
      await logActivity(sr, {
        action: returnedToReview ? 'post_returned_to_review' : 'post_updated',
        entity_type: 'ContentPost',
        entity_id: id,
        message: returnedToReview
          ? `“${existing.title}” was edited after approval and returned to review`
          : `Updated “${existing.title}”`,
        actor,
        level: returnedToReview ? 'warning' : 'info',
      });
      return Response.json({ ok: true, post: updated, returned_to_review: returnedToReview });
    }

    if (action === 'duplicate') {
      const id = body.id;
      const existing = await sr.entities.ContentPost.get(id).catch(() => null);
      if (!existing) return Response.json({ error: 'Post not found.' }, { status: 404 });
      const copy = { ...existing, title: `${existing.title} (copy)`, status: 'draft' };
      delete copy.id;
      delete copy.provider_post_id;
      delete copy.provider_status;
      delete copy.published_url;
      delete copy.publish_error;
      delete copy.approved_by;
      delete copy.approved_at;
      copy.publish_attempts = 0;
      copy.revision = 0;
      const created = await sr.entities.ContentPost.create(copy);
      await logActivity(sr, {
        action: 'post_duplicated',
        entity_type: 'ContentPost',
        entity_id: created.id,
        message: `Duplicated “${existing.title}”`,
        actor,
      });
      return Response.json({ ok: true, post: created });
    }

    if (action === 'archive' || action === 'restore') {
      const id = body.id;
      const existing = await sr.entities.ContentPost.get(id).catch(() => null);
      if (!existing) return Response.json({ error: 'Post not found.' }, { status: 404 });
      const archived = action === 'archive';
      const updated = await sr.entities.ContentPost.update(id, {
        archived,
        status: archived ? 'archived' : 'draft',
      });
      await logActivity(sr, {
        action: archived ? 'post_archived' : 'post_restored',
        entity_type: 'ContentPost',
        entity_id: id,
        message: `${archived ? 'Archived' : 'Restored'} “${existing.title}”`,
        actor,
      });
      return Response.json({ ok: true, post: updated });
    }

    if (action === 'metrics') {
      const id = body.id;
      const existing = await sr.entities.ContentPost.get(id).catch(() => null);
      if (!existing) return Response.json({ error: 'Post not found.' }, { status: 404 });
      const updated = await sr.entities.ContentPost.update(id, {
        reach: Number(body.reach) || 0,
        engagement: Number(body.engagement) || 0,
        clicks: Number(body.clicks) || 0,
        metrics_source: 'manual',
        metrics_note: body.metrics_note || 'Entered manually',
      });
      await logActivity(sr, {
        action: 'metrics_recorded',
        entity_type: 'ContentPost',
        entity_id: id,
        message: `Metrics recorded for “${existing.title}”`,
        actor,
      });
      return Response.json({ ok: true, post: updated });
    }

    return Response.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
