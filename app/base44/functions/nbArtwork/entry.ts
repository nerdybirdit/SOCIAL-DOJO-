import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { secrets } from 'base44:runtime';
import { getBrand, getSettings, loadCredential, logActivity, requireUser } from '../../shared/nbCore.ts';

import { convertLocalGif, getLocalMedia, localMediaEnabled, queueLocalMedia, storeLocalImage } from "../../shared/nbLocalMedia.ts";

const DEFAULT_ART_STYLE = 'Professional, clear photographic composition that illustrates the subject. Natural lighting, one focal subject, no text, lettering, watermarks or invented logos.';
const VIDEO_QUEUE = 'https://queue.fal.run/fal-ai/wan-t2v';

async function videoRequest(key, path, payload) {
  const response = await fetch(VIDEO_QUEUE + path, {
    method: payload ? 'POST' : 'GET',
    headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`Video service returned HTTP ${response.status}. Check the fal key and account credits.`);
  return response.json();
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await requireUser(base44);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const sr = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));

    if (body.kind === 'gif') {
      if (!localMediaEnabled(req)) return Response.json({ error: 'GIF conversion requires the local Social Dojo app.' }, { status: 503 });
      return Response.json(await convertLocalGif(body.gif));
    }

    const post = body.post_id
      ? await sr.entities.ContentPost.get(body.post_id).catch((error) => error.status === 404 ? null : Promise.reject(error))
      : null;
    if (post?.media_url && !body.request_id && body.confirm_replace !== true) return Response.json({ error: "Confirm replacement of the existing artwork." }, { status: 409 });
    const brand = await getBrand(sr, body.brand_id || post?.brand_id);
    const platformStyle = body.platform === "facebook" ? brand.facebook_art_style :
      body.platform === "instagram" ? brand.instagram_art_style : "";
    const artStyle = platformStyle || brand.art_style || DEFAULT_ART_STYLE;
    const settings = await getSettings(sr);
    const local = localMediaEnabled(req);
    const cloudJob = typeof body.request_id === 'string' && body.request_id.startsWith('fal:');
    const artworkProvider = settings.media_provider || (await loadCredential(sr, 'fal-media') ? 'fal' : 'local');
    const key = local
      ? (cloudJob || (artworkProvider === 'fal' && !body.request_id) ? await loadCredential(sr, 'fal-media') : null)
      : secrets.get('FAL_KEY');
    if (local && !body.request_id && body.kind !== 'video' && artworkProvider === 'cloudflare') {
      const token = await loadCredential(sr, 'cloudflare-media');
      const account = settings.cloudflare_account_id;
      if (!token || !/^[a-f0-9]{32}$/i.test(account || '')) throw new Error('Configure Cloudflare artwork in Integrations.');
      const concept = String(body.concept || post?.artwork_concept || post?.caption || '').trim();
      if (!concept) throw new Error('Add a subject for the image.');
      const prompt = ('Artwork for ' + (brand.company_name || 'the selected company') + '. ' + artStyle + ' Subject: ' + concept).slice(0, 2048);
      const response = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + '/ai/run/@cf/black-forest-labs/flux-1-schnell', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, steps: 4 }), signal: AbortSignal.timeout(90000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.result?.image) throw new Error(data.errors?.map((error) => error.message).join(', ') || 'Cloudflare image generation failed. Check the token, account ID, and daily quota.');
      return Response.json(await storeLocalImage(data.result.image));
    }
    if (local && !key && !cloudJob) {
      const video = body.kind === 'video';
      if (body.request_id) return Response.json(await getLocalMedia(body.request_id, video));
      const concept = String(body.concept || '').trim().slice(0, 3000);
      if (!concept) return Response.json({ error: 'Add a caption or title to the post.' }, { status: 400 });
      const prompt = `${artStyle} ${video ? 'Vertical composition.' : 'Square composition.'} Post subject: ${concept}`;
      return Response.json(await queueLocalMedia(prompt, video, settings.media_quality || "fast"));
    }

    if (body.kind === 'video') {
      if (!key) return Response.json({ error: 'Reconnect fal in Integrations to finish this video request.' }, { status: 503 });
      if (body.request_id) {
        const id = cloudJob ? body.request_id.slice(4) : body.request_id;
        if (!/^[a-z0-9-]{1,100}$/i.test(id)) {
          return Response.json({ error: 'Invalid video request ID.' }, { status: 400 });
        }
        const path = `/requests/${id}`;
        const status = await videoRequest(key, path + '/status');
        if (status.status !== 'COMPLETED') return Response.json({ status: status.status });
        const result = await videoRequest(key, path);
        if (!result.video?.url) throw new Error('The video service returned no MP4.');
        return Response.json({ url: result.video.url });
      }
      const concept = String(body.concept || '').trim();
      if (!concept) return Response.json({ error: 'Add a caption or title to the post, or enter optional artwork direction.' }, { status: 400 });
      const result = await videoRequest(key, '', {
        prompt: `Vertical short video for the selected company, with smooth subject and icon motion. ${artStyle} Scene: ${concept}`,
        aspect_ratio: '9:16',
        resolution: '480p',
      });
      if (!result.request_id) throw new Error('The video service returned no request ID.');
      return Response.json({ request_id: local ? `fal:${result.request_id}` : result.request_id });
    }

    if (post && post.media_url && body.confirm_replace !== true) {
      return Response.json(
        { error: 'This post already has artwork. Confirm before replacing it.' },
        { status: 409 }
      );
    }

    const concept = String(body.concept || post?.artwork_concept || post?.caption || post?.headline || post?.title || '').trim();
    if (!concept) {
      return Response.json({ error: 'Add a caption or title to the post, or enter optional artwork direction.' }, { status: 400 });
    }

    const prompt = `Social media artwork for ${brand.company_name || 'an IT services business'}. Subject: ${concept}.
Style: ${artStyle} Square 1:1 social photo framing.`;

    if (!key) return Response.json({ error: 'Set the FAL_KEY server secret to enable photo generation.' }, { status: 503 });
    const imageResponse = await fetch('https://fal.run/fal-ai/flux/schnell', {
      method: 'POST',
      headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, image_size: 'square_hd', num_images: 1 }),
      signal: AbortSignal.timeout(45000),
    });
    if (!imageResponse.ok) {
      throw new Error(`Photo service returned HTTP ${imageResponse.status}. Check the fal key and account credits.`);
    }
    const result = await imageResponse.json();
    const url = result?.images?.[0]?.url;
    if (!url) {
      return Response.json({ error: 'The image service returned no artwork.' }, { status: 502 });
    }

    if (post) {
      const patch = { media_url: url, media_type: 'image', media_name: 'AI artwork' };
      if (post.status === 'needs_artwork') patch.status = 'ready_for_review';
      await sr.entities.ContentPost.update(post.id, patch);
    }

    await logActivity(sr, {
      action: 'artwork_generated',
      entity_type: 'ContentPost',
      entity_id: post?.id || '',
      message: post ? `AI artwork generated for “${post.title}”` : 'AI artwork generated',
      actor: user.full_name || user.email || 'User',
      level: 'success',
    });

    return Response.json({ ok: true, url });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 502 });
  }
}
