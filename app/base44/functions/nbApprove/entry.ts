import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { logActivity, requireUser } from '../../shared/nbCore.ts';
import { validateDestination } from '../../shared/nbDestination.ts';

function missingArtwork(post) {
  return post.requires_artwork !== false && !post.media_url;
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await requireUser(base44);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const sr = base44.asServiceRole;
    const actor = user.full_name || user.email || 'Reviewer';
    const body = await req.json().catch(() => ({}));
    const decision = body.decision;
    const id = body.post_id;
    if (!id) return Response.json({ error: 'Missing post id.' }, { status: 400 });
    const post = await sr.entities.ContentPost.get(id).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!post) return Response.json({ error: 'Post not found.' }, { status: 404 });

    if (decision === 'approve') {
      const destination = {
        ...post,
        ...(typeof body.channel_id === 'string' && body.channel_id ? { publish_channel_ids: [body.channel_id] } : {}),
        ...(['zernio', 'buffer'].includes(body.provider) ? { publish_provider: body.provider } : {}),
      };
      if (!destination.publish_provider || !destination.publish_channel_ids?.length) {
        return Response.json({ error: 'Choose the company profile and publishing account in Content Studio before approving.' }, { status: 400 });
      }
      try { await validateDestination(sr, destination); }
      catch (error) { return Response.json({ error: error.message }, { status: 400 }); }
      const problems = [];
      if (!post.caption || post.caption.trim().length < 10) problems.push('a caption');
      if (!post.scheduled_date || !post.scheduled_time) problems.push('a scheduled date and time');
      if (post.platform === 'tiktok' && (!post.media_url || post.media_type !== 'video')) {
        problems.push('a TikTok video');
      } else if (missingArtwork(post)) {
        problems.push('artwork');
      }
      if (problems.length > 0) {
        return Response.json(
          { error: `This post still needs ${problems.join(', ')} before it can be approved.` },
          { status: 400 }
        );
      }
      const when = new Date(`${post.scheduled_date}T${post.scheduled_time}:00`);
      if (!Number.isNaN(when.getTime()) && when.getTime() < Date.now() - 60 * 1000) {
        return Response.json(
          { error: 'The scheduled time is in the past. Pick a future date and time first.' },
          { status: 400 }
        );
      }
      if (post.status === 'archived') {
        return Response.json({ error: 'Restore this post before approving it.' }, { status: 400 });
      }

      const updated = await sr.entities.ContentPost.update(id, {
        status: 'approved',
        publish_channel_ids: destination.publish_channel_ids,
        publish_provider: destination.publish_provider,
        approved_destination: {
          brand_id: destination.brand_id,
          provider: destination.publish_provider,
          channel_ids: [...new Set(destination.publish_channel_ids)].sort(),
        },
        approved_by: actor,
        approved_at: new Date().toISOString(),
        approval_note: body.note || '',
        changes_note: '',
      });
      await sr.entities.ApprovalRecord.create({
        post_id: id,
        post_title: post.title,
        decision: 'approved',
        reviewer_name: actor,
        reviewer_id: user.id,
        note: body.note || '',
        decided_at: new Date().toISOString(),
      });
      await logActivity(sr, {
        action: 'post_approved',
        entity_type: 'ContentPost',
        entity_id: id,
        message: `Approved “${post.title}”`,
        actor,
        level: 'success',
      });
      return Response.json({ ok: true, post: updated });
    }

    if (decision === 'request_changes') {
      if (!body.note || String(body.note).trim().length < 3) {
        return Response.json({ error: 'Add a short note so the change is clear.' }, { status: 400 });
      }
      const updated = await sr.entities.ContentPost.update(id, {
        status: 'changes_requested',
        changes_note: body.note,
        approved_by: '',
        approved_at: '',
      });
      await sr.entities.ApprovalRecord.create({
        post_id: id,
        post_title: post.title,
        decision: 'changes_requested',
        reviewer_name: actor,
        reviewer_id: user.id,
        note: body.note,
        decided_at: new Date().toISOString(),
      });
      await logActivity(sr, {
        action: 'changes_requested',
        entity_type: 'ContentPost',
        entity_id: id,
        message: `Changes requested on “${post.title}”: ${body.note}`,
        actor,
        level: 'warning',
      });
      return Response.json({ ok: true, post: updated });
    }

    if (decision === 'needs_artwork') {
      const updated = await sr.entities.ContentPost.update(id, {
        status: 'needs_artwork',
        approved_by: '',
        approved_at: '',
      });
      await sr.entities.ApprovalRecord.create({
        post_id: id,
        post_title: post.title,
        decision: 'artwork_added',
        reviewer_name: actor,
        reviewer_id: user.id,
        note: body.note || 'Sent back for artwork',
        decided_at: new Date().toISOString(),
      });
      await logActivity(sr, {
        action: 'artwork_requested',
        entity_type: 'ContentPost',
        entity_id: id,
        message: `“${post.title}” sent back for artwork`,
        actor,
        level: 'warning',
      });
      return Response.json({ ok: true, post: updated });
    }

    return Response.json({ error: 'Unknown decision.' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
