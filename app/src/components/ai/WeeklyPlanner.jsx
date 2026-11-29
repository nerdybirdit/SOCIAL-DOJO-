import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Sparkles, Save, CalendarDays, Copy } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import MediaField from "@/components/MediaField";
import { useToast } from "@/components/ui/use-toast";
import { callFn, addDays, toISODate, startOfWeek, PLATFORM_OPTIONS, labelFor, generatePostMedia } from "@/lib/studio";

import { savePlanThenArtwork } from "@/lib/generationWorkflow";

const WEEK_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

const dayCount = (start, end) => {
  const a = new Date(`${start}T12:00:00`);
  const b = new Date(`${end}T12:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 1;
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
};

export default function WeeklyPlanner({ onSaved }) {
  const { toast } = useToast();
  const [weekStart, setWeekStart] = useState(toISODate(startOfWeek(new Date())));
  const [weekEnd, setWeekEnd] = useState(toISODate(addDays(startOfWeek(new Date()), 6)));
  const [postingDays, setPostingDays] = useState(3);
  const [perDay, setPerDay] = useState(2);
  const [platforms, setPlatforms] = useState(["instagram", "facebook", "linkedin"]);
  const [channels, setChannels] = useState([]);
  const [reusablePosts, setReusablePosts] = useState([]);
  const [repeatPostId, setRepeatPostId] = useState("");
  const [brands, setBrands] = useState([]);
  const defaultBrandId = brands.length === 1 ? brands[0].id : "";
  const [selectedIds, setSelectedIds] = useState([]);
  const [artwork, setArtwork] = useState(null);
  const selectedChannels = channels.filter((channel) => selectedIds.includes(channel.id));
  const [time, setTime] = useState("09:30");
  const [topics, setTopics] = useState("");
  const [provider, setProvider] = useState(null);
  const [thinking, setThinking] = useState(false);
  const [progress, setProgress] = useState("");
  const [artworkRunning, setArtworkRunning] = useState(false);
  const stopArtwork = useRef(false);
  const [saving, setSaving] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(null);
  const [generateArtworkWithPlan, setGenerateArtworkWithPlan] = useState(false);
  const [savedMonth, setSavedMonth] = useState("");
  const [plan, setPlan] = useState([]);
  const [error, setError] = useState("");
  const datesTouched = useRef(false);
  const previewRef = useRef(null);
  const batchRef = useRef(null);
  const [queued, setQueued] = useState(false);

  useEffect(() => {
    let active = true;
    base44.entities.ContentPost.filter({ archived: { $ne: true }, scheduled_date: { $gte: "0001-01-01" } }, "-scheduled_date", 1)
      .then((result) => {
        if (!active || datesTouched.current) return;
        const latest = (Array.isArray(result) ? result : result?.items)?.[0]?.scheduled_date;
        const date = new Date(`${latest}T12:00:00`);
        if (Number.isNaN(date.getTime())) return;
        setWeekStart(toISODate(addDays(date, 1)));
        setWeekEnd(toISODate(addDays(date, 7)));
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    Promise.all([base44.entities.BrandSettings.list(), base44.entities.AiProvider.list()])
      .then(([brandRes, providerRes]) => {
        const brandRow = Array.isArray(brandRes) ? brandRes[0] : brandRes.items?.[0];
        const brandRows = Array.isArray(brandRes) ? brandRes : brandRes?.items || [];
        setBrands(brandRows);
        const providers = Array.isArray(providerRes) ? providerRes : providerRes.items || [];
        if (brandRow?.default_times?.length) setTime(brandRow.default_times[0]);
        setProvider(providers.find((p) => p.enabled !== false && p.is_primary && !p.is_fallback) || null);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    base44.entities.SocialChannel.list({ limit: 1000 })
      .then((rows) => {
        if (active) setChannels(Array.isArray(rows) ? rows : rows?.items || []);
      })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    base44.entities.ContentPost.filter({ archived: { $ne: true } }, { sort: "-updated_date", limit: 100 })
      .then((rows) => setReusablePosts(Array.isArray(rows) ? rows : rows?.items || []))
      .catch(() => {});
  }, []);

  const rangeDays = dayCount(weekStart, weekEnd);
  const days = Math.min(Math.max(1, Number(postingDays) || 1), rangeDays);
  const perDayCount = Math.max(1, Number(perDay) || 1);
  const total = days * perDayCount;

  const changeStart = (value) => {
    datesTouched.current = true;
    setWeekStart(value);
    if (weekEnd < value) setWeekEnd(toISODate(addDays(new Date(`${value}T12:00:00`), 6)));
  };

  const changeEnd = (value) => {
    datesTouched.current = true;
    if (value < weekStart) return;
    setWeekEnd(value);
  };

  const togglePlatform = (value) =>
    setPlatforms((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
    );

  const platformMix = () => {
    const mix = selectedChannels.length ? selectedChannels.map((channel) => channel.platform) : platforms;
    const tally = {};
    for (let i = 0; i < total; i += 1) {
      const value = mix[i % mix.length];
      tally[value] = (tally[value] || 0) + 1;
    }
    return Object.entries(tally).map(([platform, count]) => ({ platform, count }));
  };

  /** Locks the plan to the chosen number of days and posts per day. */
  const applySchedule = (posts) => {
    const startPoint = new Date(`${weekStart}T12:00:00`);
    const postingDates = Array.from({ length: days }, (_, index) =>
      toISODate(addDays(startPoint, Math.round((index * (rangeDays - 1)) / Math.max(1, days - 1))))
    );
    return posts.map((post, index) => ({
      ...post,
      scheduled_date: postingDates[Math.min(postingDates.length - 1, Math.floor(index / perDayCount))],
      scheduled_time: time,
    }));
  };

  const generate = async () => {
    if (total > 30) {
      setError("Choose no more than 30 posts per plan. Create another plan for the remaining dates.");
      return;
    }
    if (!selectedChannels.length && !platforms.length) {
      setError("Choose a social account or platform.");
      return;
    }
    if (selectedChannels.length > total) {
      setError("Increase the post count so each selected account gets a post.");
      return;
    }
    setThinking(true);
    setProgress("Preparing the selected company profiles…");
    setError("");
    stopArtwork.current = false;
    try {
      const destinations = selectedChannels.length ? Array.from({ length: total }, (_, index) => selectedChannels[index % selectedChannels.length]) : [];
      const repeatedPost = reusablePosts.find((post) => post.id === repeatPostId);
      const groups = new Map();
      const brandFor = (channel) => {
        const key = channel.provider + ":" + channel.external_id;
        const matches = brands.filter((brand) => (brand.channel_keys || []).includes(key));
        if (matches.length > 1) throw new Error("Assign " + channel.name + " to one company in Brand Settings.");
        if (!matches.length && !defaultBrandId) throw new Error("Link " + channel.name + " to its company in Brand Settings before generating.");
        return matches[0]?.id || defaultBrandId;
      };
      if (destinations.length) {
        for (const channel of destinations) {
          const id = brandFor(channel);
          if (!groups.has(id)) groups.set(id, []);
          groups.get(id).push(channel);
        }
      } else groups.set(defaultBrandId, []);
      const companyPlans = [];
      let completed = 0;
      if (!repeatedPost) for (const [brandId, accounts] of groups) {
        const companyName = brands.find((brand) => brand.id === brandId)?.company_name || "Selected company";
        const requested = accounts.length || total;
        const mix = platformMix().flatMap(({ platform, count }) => Array.from({ length: count }, () => ({ platform })));
        const targets = accounts.length ? accounts : mix;
        const companyDrafts = [];
        for (let offset = 0; offset < requested; offset += 4) {
          const batch = targets.slice(offset, offset + 4);
          const tally = {};
          for (const channel of batch) tally[channel.platform] = (tally[channel.platform] || 0) + 1;
          setProgress(`Writing ${companyName}: ${completed} of ${total} posts complete…`);
          const result = await callFn("nbAi", {
            task: "weekly_plan",
            payload: {
              brand_id: brandId || undefined,
              week_start: weekStart, week_end: weekEnd, count: batch.length,
              platforms: Object.entries(tally).map(([platform, count]) => ({ platform, count })),
              days: WEEK_DAYS, times: [time], topics,
              notes: "Create distinct drafts for this company only, with the exact platform counts requested. Do not repeat these earlier titles: " + JSON.stringify(companyDrafts.map((post) => post.title)).slice(-2500),
            },
          });
          const generated = result.data?.posts || [];
          if (generated.length !== batch.length) throw new Error("The provider returned an incomplete text batch. Try fewer posts or another configured model.");
          companyDrafts.push(...generated.map((post) => ({ ...post, brand_id: brandId })));
          completed += generated.length;
        }
        companyPlans.push(companyDrafts);
      }
      const drafts = repeatedPost
        ? Array.from({ length: total }, (_, index) => {
            const destination = destinations[index];
            return {
              ...repeatedPost,
              id: undefined,
              title: `${repeatedPost.title || "Untitled post"} (repeat)`,
              status: "draft",
              platform: destination?.platform || repeatedPost.platform,
              brand_id: destination ? brandFor(destination) : repeatedPost.brand_id || defaultBrandId,
              variants: repeatedPost.variants || [],
            };
          })
        : companyPlans.flat();
      const remaining = [...drafts];
      const ordered = destinations;
      const routed = repeatedPost ? remaining : ordered.length ? ordered.map((destination) => {
        const brandId = brandFor(destination);
        const index = remaining.findIndex((draft) => draft.brand_id === brandId && draft.platform === destination.platform);
        if (index < 0) throw new Error("A draft does not match its selected company and platform. Try generation again.");
        return remaining.splice(index, 1)[0];
      }) : remaining;
      const scheduled = applySchedule(routed).map((post, index) => {
        const destination = ordered[index];
        const format = { facebook: "single_image", instagram: "single_image", tiktok: "short_video" }[post.platform];
        return {
          ...post,
          ...(format ? { format, requires_artwork: true } : {}),
          publish_channel_ids: destination ? [destination.external_id] : [],
          publish_provider: destination?.provider || "",
          ...(artwork && (post.platform !== "tiktok" || artwork.type === "video") ? {
            media_url: artwork.url, media_type: artwork.type, media_name: artwork.name,
          } : {}),
        };
      });
      if (!scheduled.length) throw new Error("The AI provider returned no posts.");
      batchRef.current = null;
      setQueued(false);
      setPlan(scheduled);
      requestAnimationFrame(() => previewRef.current?.scrollIntoView({ block: "start" }));
      setProgress("Saving the written drafts to Approval Queue…");
      const result = await savePlanThenArtwork(scheduled, {
        save: savePlan,
        withArtwork: generateArtworkWithPlan,
        onSaved: () => { setThinking(false); setArtworkRunning(generateArtworkWithPlan); },
        shouldStop: () => stopArtwork.current,
        onProgress: (index, count, post) => setProgress(`Drafts saved. Artwork ${index} of ${count}: ${post.title}. You can use Approval Queue now.`),
        generate: generatePostMedia,
        attach: async (post, media) => {
          const current = await base44.entities.ContentPost.get(post.id);
          if (current.media_url || current.caption !== post.caption || current.brand_id !== post.brand_id || current.revision !== post.revision) return null;
          const response = await callFn("nbPosts", { action: "update", id: post.id,
            post: { media_url: media.url, media_type: media.type, media_name: media.name } });
          return response.post;
        },
        onUpdated: (updated) => setPlan((rows) => rows.map((row) => row.id === updated.id ? updated : row)),
      });
      setProgress(result.stopped ? "Remaining artwork stopped. Your drafts and completed artwork are saved."
        : result.failed ? `Drafts saved. ${result.failed} artwork request(s) need retrying from Approval Queue.`
        : generateArtworkWithPlan ? "All drafts and completed artwork are saved." : "Written drafts are saved and ready in Approval Queue.");
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setThinking(false);
      setArtworkRunning(false);
    }
  };

  const patchPost = (index, patch) =>
    setPlan((current) => current.map((post, i) => (i === index ? { ...post, ...patch } : post)));

  const generateMedia = async (index) => {
    const post = plan[index];
    setMediaBusy(index);
    setError("");
    try {
      const media = await generatePostMedia(post);
      patchPost(index, { media_url: media.url, media_type: media.type, media_name: media.name });
    } catch (err) {
      setError(err.message);
    } finally {
      setMediaBusy(null);
    }
  };

  const savePlan = async (posts = plan) => {
    if (!posts.length || saving || mediaBusy !== null) return;
    setSaving(true);
    setError("");
    try {
      const batch = batchRef.current || await base44.entities.WeeklyBatch.create({
        label: "Content plan - " + (selectedChannels.map((channel) => channel.name).join(", ") || weekStart),
        week_start: weekStart,
        week_end: weekEnd,
        status: "generated",
        provider_label: provider?.label || "",
        model: provider?.model || "",
        post_count: posts.length,
        brand_ids: [...new Set(posts.map((post) => post.brand_id).filter(Boolean))],
        topics,
        plan: posts.map((post) => ({ title: post.title, platform: post.platform, date: post.scheduled_date, publish_channel_ids: post.publish_channel_ids, publish_provider: post.publish_provider, brand_id: post.brand_id })),
      });
      batchRef.current = batch;
      const saved = await callFn("nbPosts", {
        action: "bulk_create",
        batch_id: batch.id,
        posts: posts.map((post) => ({
          ...post,
          week_start: weekStart,
          batch_id: batch.id,
          campaign: "",
          status: post.media_url || post.requires_artwork === false ? "ready_for_review" : "needs_artwork",
        })),
      });
      if (Array.isArray(saved.posts) && saved.posts.length === posts.length) setPlan(saved.posts);
      toast({ title: "Plan saved", description: "Posts are in the Approval Queue and Calendar." });
      setSavedMonth((saved.posts[0]?.scheduled_date || weekStart).slice(0, 7));
      onSaved?.();
      setQueued(true);
      return saved.posts;
    } catch (err) {
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const repeatGeneratedPost = async (post) => {
    if (!post.id) return;
    try {
      await callFn("nbPosts", { action: "duplicate", id: post.id });
      toast({ title: "Repeat created", description: "A new draft copy is ready in Content Studio." });
      onSaved?.();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="card-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-heading text-base font-semibold">Weekly planner</h2>
            <p className="text-xs text-muted-foreground">
              {provider ? `${provider.label} · ${provider.model}` : "No AI provider configured yet"}
            </p>
          </div>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            {total} posts · {days} day{days === 1 ? "" : "s"}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="label-xs mb-1.5">Week starting</p>
            <Input type="date" value={weekStart} onChange={(event) => changeStart(event.target.value)} />
          </div>
          <div>
            <p className="label-xs mb-1.5">Week ending</p>
            <Input type="date" value={weekEnd} min={weekStart} onChange={(event) => changeEnd(event.target.value)} />
          </div>
          <div>
            <p className="label-xs mb-1.5">Posting time</p>
            <Input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="label-xs mb-1.5">Posting days</p>
            <Input
              type="number"
              min={1}
              max={rangeDays}
              value={days}
              onChange={(event) => setPostingDays(Math.min(rangeDays, Math.max(1, Number(event.target.value))))}
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              {rangeDays} day{rangeDays === 1 ? "" : "s"} in this range
            </p>
          </div>
          <div>
            <p className="label-xs mb-1.5">Posts per day</p>
            <Input
              type="number"
              min={1}
              max={6}
              value={perDay}
              onChange={(event) => setPerDay(Number(event.target.value))}
            />
            <p className="mt-1 text-[11px] text-muted-foreground">{perDayCount} post(s) on each posting day</p>
          </div>
          <div>
            <p className="label-xs mb-1.5">Platforms</p>
            <div className="flex flex-wrap gap-1.5">
              {PLATFORM_OPTIONS.map((option) => {
                const on = platforms.includes(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => togglePlatform(option.value)}
                    className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                      on
                        ? "border-primary/50 bg-primary/15 text-primary"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {channels.length > 0 && <fieldset className="mt-4">
          <legend className="label-xs mb-1.5">Social accounts for this plan</legend>
          <select aria-label="Add a social account to the plan" value="" disabled={thinking || saving}
            className="mb-2 rounded-md border border-border bg-background p-2 text-sm"
            onChange={(event) => { const id = event.target.value; if (id) setSelectedIds((current) => [...current, id]); }}>
            <option value="">Choose a social account</option>
            {channels.filter((channel) => !selectedIds.includes(channel.id)).map((channel) =>
              <option key={channel.id} value={channel.id}>{channel.name} ({channel.platform}) · {channel.provider} · {channel.group_name}</option>)}
          </select>
          <div className="flex flex-wrap gap-3">
            {selectedChannels.map((channel) => <div key={channel.id} className="flex items-center gap-2 rounded-md border border-border px-2 py-1 text-sm">
              <span>{channel.name} · {labelFor(PLATFORM_OPTIONS, channel.platform)} · {channel.provider}</span>
              <Button type="button" size="sm" variant="ghost" disabled={thinking || saving}
                onClick={() => setSelectedIds((current) => current.filter((id) => id !== channel.id))}>Remove</Button>
            </div>)}
          </div>
        </fieldset>}
        <div className="mt-4">
          <p className="label-xs mb-1.5">Artwork to attach to generated posts</p>
          <MediaField compact value={artwork} onChange={setArtwork} />
        </div>
        <div className="mt-4">
          <p className="label-xs mb-1.5">Topics or promotional focus</p>
          <Textarea
            rows={4}
            value={topics}
            onChange={(event) => setTopics(event.target.value)}
            placeholder="e.g. a new release, upcoming event, service promotion, or helpful audience tips"
          />
        </div>

        {reusablePosts.length > 0 && (
          <div className="mt-4">
            <p className="label-xs mb-1.5">Repeat an existing post (optional)</p>
            <select aria-label="Repeat an existing post before generation" value={repeatPostId} disabled={thinking || saving}
              className="w-full rounded-md border border-border bg-background p-2 text-sm" onChange={(event) => setRepeatPostId(event.target.value)}>
              <option value="">Generate new ideas</option>
              {reusablePosts.map((post) => <option key={post.id} value={post.id}>{post.title} · {post.platform}</option>)}
            </select>
            <p className="mt-1 text-[11px] text-muted-foreground">Uses the selected post’s copy and media for this plan, then gives every repeat its own draft and schedule.</p>
          </div>
        )}

        {error && <p className="mt-3 text-sm text-red-300">{error}</p>}

        <label className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={generateArtworkWithPlan} disabled={thinking}
            onChange={(event) => setGenerateArtworkWithPlan(event.target.checked)} />
          Generate artwork with the plan
        </label>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={generate} disabled={thinking || saving || artworkRunning || mediaBusy !== null}>
            {thinking ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
            {thinking ? "Writing posts…" : repeatPostId ? "Create repeated posts" : generateArtworkWithPlan ? "Generate posts and media" : "Generate posts"}
          </Button>
        </div>
      </div>

      {progress && <div role="status" aria-live="polite" className="rounded-lg border border-border bg-secondary/20 p-3 text-sm">
        {progress}
        {artworkRunning && <Button variant="outline" size="sm" className="ml-3" onClick={() => { stopArtwork.current = true; setProgress("Stopping after the current artwork request; drafts are already saved."); }}>Stop remaining artwork</Button>}
      </div>}

      {savedMonth && <Link className="text-sm text-primary" to={`/calendar?month=${savedMonth}`}>View saved posts in Calendar</Link>}
      {plan.length > 0 && (
        <div ref={previewRef} className="space-y-3 scroll-mt-4">
          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background p-3">
            <CalendarDays className="h-4 w-4 text-accent" />
            <p className="font-heading text-sm font-semibold">Generated posts</p>
            {queued ? (
              <Link className="sm:ml-auto text-sm text-primary" to={plan.some((post) =>
                !post.media_url && post.requires_artwork !== false) ? "/approvals?tab=needs_artwork" : "/approvals"}>
                Open Approval Queue
              </Link>
            ) : thinking || saving ? (
              <span className="text-xs text-muted-foreground">{saving ? "Saving to Approval Queue…" : "Preparing drafts…"}</span>
            ) : (
              <Button className="sm:ml-auto" onClick={() => savePlan().catch((err) => setError(err.message))}
                disabled={mediaBusy !== null}><Save className="mr-1.5 h-4 w-4" /> Retry saving to Approval Queue</Button>
            )}
            {error && <p role="alert" className="w-full text-sm text-red-300">{error}</p>}
          </div>
          {plan.map((post, index) => (
            <fieldset key={index} disabled={thinking || saving || queued} className="card-surface min-w-0 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-heading text-sm font-medium">{post.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {labelFor(PLATFORM_OPTIONS, post.platform)} · {post.format} · {post.category}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Input
                    type="date"
                    value={post.scheduled_date}
                    onChange={(event) => patchPost(index, { scheduled_date: event.target.value })}
                    className="h-8 w-[145px] text-xs"
                  />
                  <Input
                    type="time"
                    value={post.scheduled_time}
                    onChange={(event) => patchPost(index, { scheduled_time: event.target.value })}
                    className="h-8 w-[110px] text-xs"
                  />
                </div>
              </div>
              <Textarea
                rows={4}
                value={post.caption}
                onChange={(event) => patchPost(index, { caption: event.target.value })}
                className="mt-2"
              />
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input value={post.hashtags} onChange={(event) => patchPost(index, { hashtags: event.target.value })} placeholder="#hashtags" />
                <Input value={post.cta} onChange={(event) => patchPost(index, { cta: event.target.value })} placeholder="Call to action" />
              </div>
              <Textarea className="mt-2" rows={2} aria-label="Optional artwork direction"
                value={post.artwork_concept || ""}
                onChange={(event) => patchPost(index, { artwork_concept: event.target.value })}
                placeholder="Optional artwork direction. Generation uses the post caption and topic." />
              {["facebook", "instagram", "tiktok"].includes(post.platform) && !thinking && (
                <MediaField compact className="mt-2" convertGif={post.platform === "tiktok"}
                  value={post.media_url ? { url: post.media_url, type: post.media_type, name: post.media_name } : null}
                  onChange={(media) => patchPost(index, {
                    media_url: media?.url || "",
                    media_type: media?.type || "",
                    media_name: media?.name || "",
                  })}
                />
              )}
              {["facebook", "instagram", "tiktok"].includes(post.platform) && (
                <Button type="button" size="sm" variant="outline" className="mt-2"
                  disabled={saving || thinking || mediaBusy !== null || Boolean(post.media_url)} onClick={() => generateMedia(index)}>
                  {mediaBusy === index ? "Generating…" : post.media_url ? "Media attached" :
                    post.platform === "tiktok" ? "Generate video" : "Generate photo"}
                </Button>
              )}
              {queued && post.id && (
                <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => repeatGeneratedPost(post)}>
                  <Copy className="mr-1.5 h-3.5 w-3.5" /> Repeat this post
                </Button>
              )}
            </fieldset>
          ))}
        </div>
      )}
    </div>
  );
}
