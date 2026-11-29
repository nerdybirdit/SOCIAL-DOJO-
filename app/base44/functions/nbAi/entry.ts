import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { asArray, getBrand, loadCredential, logActivity, requireUser } from '../../shared/nbCore.ts';
import { callProvider, parseJson, providerLabel } from '../../shared/nbAi.ts';

const SYSTEM_RULES = `You are the senior social media writer for the company or artist described in BUSINESS CONTEXT. Use only that profile for this request.
Rules:
- Write like a knowledgeable human, never like generic AI. No "in today's fast-paced digital world", no "unlock", no "game-changer", no "delve", no "elevate", no em-dash chains.
- Vary structure and openings between posts. No two posts may share an opening line or a hashtag block.
- Be specific and useful. Prefer concrete symptoms, numbers, steps and plain language over adjectives.
- Sound professional, approachable, creative, slightly playful and tech-focused. Warm, never corporate-stiff, never meme spam.
- Respect platform norms: X short and punchy, LinkedIn a hook line then short paragraphs, Instagram visual-first with line breaks, TikTok/YouTube script-like, Facebook conversational.
- Never invent awards, reviews, prices, guarantees, client names or statistics. Only reference the services given to you.
- Hashtags: 4-8 relevant tags, no spaces inside a tag.
- Every post needs one clear call to action.`;

function brandBlock(brand) {
  return [
    `Company: ${brand.company_name || 'Selected company'}`,
    brand.tagline ? `Tagline: ${brand.tagline}` : '',
    brand.about ? `About: ${brand.about}` : '',
    brand.services?.length ? `Services: ${brand.services.join(', ')}` : '',
    brand.brand_voice ? `Brand voice: ${brand.brand_voice}` : '',
    brand.target_audience ? `Audience: ${brand.target_audience}` : '',
    brand.content_categories?.length ? `Content pillars: ${brand.content_categories.join(', ')}` : '',
    brand.website ? `Website: ${brand.website}` : '',
    brand.location ? `Location: ${brand.location}` : '',
    brand.email ? `Contact email: ${brand.email}` : '',
    brand.booking_email ? `Booking email: ${brand.booking_email}` : '',
    brand.representation ? `Representation: ${brand.representation}` : '',
    brand.epk_url ? `EPK: ${brand.epk_url}` : '',
    brand.soundcloud_url ? `SoundCloud: ${brand.soundcloud_url}` : '',
    brand.linktree_url ? `Linktree: ${brand.linktree_url}` : '',
    brand.facebook_url ? `Facebook: ${brand.facebook_url}` : '',
    brand.instagram_url ? `Instagram: ${brand.instagram_url}` : '',
    brand.facebook_content_notes ? `Facebook instructions: ${brand.facebook_content_notes}` : '',
    brand.instagram_content_notes ? `Instagram instructions: ${brand.instagram_content_notes}` : '',
    brand.phone ? `Phone: ${brand.phone}` : '',
    brand.default_hashtags ? `Always-on hashtags to draw from: ${brand.default_hashtags}` : '',
    brand.avoid_words ? `Avoid these words: ${brand.avoid_words}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildPrompt(task, payload, brand) {
  const brandInfo = brandBlock(brand);
  const platformList = (payload.platforms || []).map((p) => `${p.platform} (${p.count} post${p.count === 1 ? '' : 's'})`).join(', ');

  if (task === 'weekly_plan') {
    return {
      system: `${SYSTEM_RULES}\n\nBUSINESS CONTEXT\n${brandInfo}`,
      user: `Build a content plan for the week ${payload.week_start} to ${payload.week_end}.
Total posts: ${payload.count}. Platform mix: ${platformList || 'one primary platform'}.
Posting days: ${(payload.days || []).join(', ')}.
Usable posting times: ${(payload.times || []).join(', ')}.
${payload.topics ? `Focus / promo topics: ${payload.topics}` : 'Mix the content pillars evenly.'}
${payload.notes ? `Extra notes: ${payload.notes}` : ''}

Return ONLY valid JSON, no markdown fence, shaped exactly like:
{"posts":[{"title":"short internal title","category":"one of the content pillars","platform":"one of facebook,instagram,tiktok,x,linkedin,youtube","format":"one of single_image,carousel,reel,short_video,story,text,link","scheduled_date":"YYYY-MM-DD inside the week","scheduled_time":"HH:MM from the usable times","headline":"attention-grabbing first line","caption":"full ready-to-publish caption with line breaks (no hashtags inside)","hashtags":"#tag #tag","cta":"one clear call to action","audience":"who this speaks to in a few words","artwork_concept":"a specific visual brief for the artwork","requires_artwork":true}]}
Keep each caption under 60 words and each artwork concept under 15 words. Spread the categories so no pillar repeats back to back. Dates must fall between ${payload.week_start} and ${payload.week_end} inclusive.`,
      json: true,
    };
  }

  if (task === 'ideas') {
    return {
      system: `${SYSTEM_RULES}\n\nBUSINESS CONTEXT\n${brandInfo}`,
      user: `Give ${payload.count || 6} distinct post ideas${payload.focus ? ` about: ${payload.focus}` : ' across the content pillars'}. Mix offerings, education, announcements, collaborations and community appropriate to this company.
Return ONLY valid JSON: {"items":[{"title":"","angle":"one sentence on the angle","category":"","platform":"","hook":"a first line that earns the scroll"}]}`,
      json: true,
    };
  }

  if (task === 'rewrite') {
    return {
      system: `${SYSTEM_RULES}\n\nBUSINESS CONTEXT\n${brandInfo}`,
      user: `Rewrite this post for ${payload.platform || 'a general audience'}.${payload.tone ? ` Tone direction: ${payload.tone}.` : ''} Keep the facts, make it sharper and platform-native.
Original:
"""${payload.caption || ''}"""
Return ONLY valid JSON: {"caption":"","hashtags":"","cta":""}`,
      json: true,
    };
  }

  if (task === 'campaign_ideas') {
    return {
      system: `${SYSTEM_RULES}\n\nBUSINESS CONTEXT\n${brandInfo}`,
      user: `Propose ${payload.count || 3} campaigns${payload.focus ? ` around: ${payload.focus}` : ''} for the next quarter. Each needs a clear objective, audience and angle.
Return ONLY valid JSON: {"items":[{"name":"","objective":"","audience":"","brief":"2-3 sentences","start_date":"YYYY-MM-DD","end_date":"YYYY-MM-DD"}]}`,
      json: true,
    };
  }

  if (task === 'video_script') {
    return {
      system: `${SYSTEM_RULES}\n\nBUSINESS CONTEXT\n${brandInfo}`,
      user: `Write a ${payload.duration || 30}-second ${payload.platform || 'short form'} video script about: ${payload.concept || payload.title || 'a useful topic for this company'}.
Format: HOOK (0-3s), BEATS with timestamps, ON-SCREEN TEXT, CTA. Keep it filmable by one person with a phone.`,
      json: false,
    };
  }

  if (task === 'repurpose') {
    return {
      system: `${SYSTEM_RULES}\n\nBUSINESS CONTEXT\n${brandInfo}`,
      user: `Turn this post into a ${payload.target_platform || 'LinkedIn'} version. Different structure, same value, no copy-paste phrasing.
"""${payload.caption || ''}"""`,
      json: false,
    };
  }

  if (task === 'strategy_review') {
    return {
      system: `${SYSTEM_RULES}\n\nBUSINESS CONTEXT\n${brandInfo}`,
      user: `Review this content pipeline and give a short, blunt, useful assessment: gaps, repetition risks and the next 3 things to fix.
Pipeline: ${JSON.stringify(payload.summary || {}).slice(0, 4000)}`,
      json: false,
    };
  }

  return {
    system: `${SYSTEM_RULES}\n\nBUSINESS CONTEXT\n${brandInfo}`,
    user: `Write a detailed image-generation prompt for this artwork brief, describing composition, subject, style, lighting and colours (dark tech aesthetic, yellow and purple accents, no text in the image).
Brief: ${payload.concept || ''}
Return ONLY valid JSON: {"prompt":""}`,
    json: true,
  };
}

function normalizePlan(posts, payload) {
  const weekStart = payload.week_start;
  const weekEnd = payload.week_end;
  const times = payload.times && payload.times.length ? payload.times : ['09:30'];
  const allowed = (payload.platforms || []).map((p) => p.platform);
  return posts.slice(0, 24).map((post, index) => {
    let date = String(post.scheduled_date || '');
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= weekStart && date <= weekEnd;
    if (!valid) {
      const base = new Date(`${weekStart}T12:00:00Z`);
      base.setUTCDate(base.getUTCDate() + (index % 7));
      date = base.toISOString().slice(0, 10);
      if (date > weekEnd) date = weekEnd;
    }
    const time = /^\d{2}:\d{2}$/.test(String(post.scheduled_time || ''))
      ? String(post.scheduled_time)
      : times[index % times.length];
    const platform = allowed.length && !allowed.includes(post.platform) ? allowed[index % allowed.length] : post.platform || (allowed[0] || 'instagram');
    return {
      title: String(post.title || post.headline || 'Untitled post').slice(0, 140),
      category: String(post.category || '').slice(0, 80),
      platform,
      format: String(post.format || 'single_image'),
      scheduled_date: date,
      scheduled_time: time,
      headline: String(post.headline || '').slice(0, 200),
      caption: String(post.caption || '').trim(),
      hashtags: String(post.hashtags || '').trim(),
      cta: String(post.cta || '').trim(),
      audience: String(post.audience || '').slice(0, 200),
      artwork_concept: String(post.artwork_concept || '').slice(0, 600),
      requires_artwork: post.requires_artwork !== false,
    };
  });
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await requireUser(base44);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const sr = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const task = body.task;
    const payload = body.payload || {};
    if (!task) return Response.json({ error: 'Missing task.' }, { status: 400 });

    const providers = asArray(await sr.entities.AiProvider.list()).filter((provider) => provider.enabled !== false);
    const primary = providers.find((provider) => provider.is_primary && !provider.is_fallback);
    const backups = providers.filter((provider) => provider.is_fallback)
      .sort((a, b) => (a.fallback_order || 1) - (b.fallback_order || 1) || String(a.id).localeCompare(String(b.id)));
    if (!primary) {
      return Response.json(
        { error: 'Turn on Primary for one enabled AI provider in Integrations.' },
        { status: 400 }
      );
    }

    const brand = await getBrand(sr, payload.brand_id);
    const { system, user: userPrompt, json } = buildPrompt(task, payload, brand);

    const generationStarted = Date.now();
    let providerCalls = 0;
    const attempt = async (provider) => {
      const key = await loadCredential(sr, `provider:${provider.id}`);
      if (!key && provider.provider_type !== 'ollama') {
        throw new Error(`${providerLabel(provider)} has no saved API key.`);
      }
      providerCalls += 1;
      const text = await callProvider(provider, key, system, userPrompt, task === "weekly_plan" && provider.provider_type === "ollama" ? 480000 : 120000, json);
    let data = null;
    if (json) {
      data = parseJson(text);
      if (!data) {
        if (task === 'weekly_plan') {
          throw new Error('The provider returned a plan that could not be read. Try again or switch models.');
        }
        data = { text: text };
      }
    }

    if (task === 'weekly_plan') {
      const list = Array.isArray(data) ? data : data.posts;
      if (!Array.isArray(list) || list.length === 0) {
        throw new Error('The provider returned no posts. Try again or switch models.');
      }
      const requested = Math.min(24, Math.max(1, Math.trunc(Number(payload.count) || list.length)));
      const posts = list.slice(0, requested);
      for (let retry = 0; retry < 2 && posts.length < requested; retry += 1) {
        const remaining = requested - posts.length;
        const titles = posts.map((post) => String(post.title || '').slice(0, 140));
        const prompt = userPrompt.replace(/Total posts: [^.]+\./, `Total posts: ${remaining}.`)
          + `\nReturn exactly ${remaining} additional distinct post(s). Existing titles: ${JSON.stringify(titles)}.`;
        providerCalls += 1;
        const additional = parseJson(await callProvider(
          provider, key, system, prompt,
          provider.provider_type === 'ollama' ? 480000 : 120000, true,
        ));
        const candidates = Array.isArray(additional) ? additional : additional?.posts;
        if (Array.isArray(candidates)) posts.push(...candidates.slice(0, remaining));
      }
      if (posts.length !== requested) {
        throw new Error(`The provider returned ${posts.length} of ${requested} requested posts. Try a smaller batch or a different model.`);
      }
      data = { posts: normalizePlan(posts, payload) };
    }

      return { text, provider, data };
    };

    let result = null;
    const failures = [];
    const attempts = [];
    for (const provider of [primary, ...backups.filter((provider) => provider.id !== primary.id)]) {
      const started = Date.now();
      const callsBefore = providerCalls;
      try {
        result = await attempt(provider);
        attempts.push({ provider: providerLabel(provider), duration_ms: Date.now() - started, calls: providerCalls - callsBefore, ok: true });
        break;
      } catch (error) {
        const message = String(error.message).replace(/([?&](?:key|api_key|token)=)[^&\s]+/gi, "$1[redacted]").slice(0, 400);
        attempts.push({ provider: providerLabel(provider), duration_ms: Date.now() - started, calls: providerCalls - callsBefore, ok: false });
        failures.push(`${providerLabel(provider)}: ${message}`);
        await logActivity(sr, { action: "ai_provider_retry", entity_type: "BrandSettings", entity_id: brand.id, message: `${brand.company_name}: ${providerLabel(provider)} failed after ${Math.round((Date.now() - started) / 1000)}s (${providerCalls - callsBefore} request(s)): ${message}`, level: "warning" });
      }
    }
    if (!result) throw new Error('All configured providers failed. ' + failures.join(' | '));
    const usedFallback = result.provider.is_fallback === true;

    const used = result.provider;
    const data = result.data;

    await logActivity(sr, {
      action: 'ai_generation',
      entity_type: 'AiProvider',
      entity_id: used.id,
      message: `${brand.company_name}: ${task} generated with ${providerLabel(used)} (${used.model})${usedFallback ? ' via fallback' : ''} in ${Math.round((Date.now() - generationStarted) / 1000)}s (${providerCalls} request(s))`,
      actor: user.full_name || user.email || 'User',
      level: 'success',
    });

    return Response.json({
      ok: true,
      provider: providerLabel(used),
      model: used.model,
      used_fallback: usedFallback,
      duration_ms: Date.now() - generationStarted,
      attempts,
      data,
      text: json ? null : result.text,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 502 });
  }
}