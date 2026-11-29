import { useEffect, useState } from "react";
import { Copy, Loader2, Save, Wand2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import MediaField from "@/components/MediaField";
import PostFields from "@/components/editor/PostFields";
import CopyFields from "@/components/editor/CopyFields";
import VariantsEditor from "@/components/editor/VariantsEditor";
import { callFn, generatePostMedia, startOfWeek, toISODate } from "@/lib/studio";
import { base44 } from "@/api/base44Client";

const EMPTY = (defaults = {}) => ({
  title: "",
  category: "",
  brand_id: "",
  publish_provider: "",
  publish_channel_ids: [],
  campaign_id: "",
  campaign: "",
  platform: defaults.platform || "instagram",
  format: "single_image",
  headline: "",
  caption: "",
  cta: "",
  hashtags: "",
  link: "",
  audience: "",
  artwork_concept: "",
  notes: "",
  status: "draft",
  requires_artwork: true,
  scheduled_date: defaults.scheduled_date || toISODate(startOfWeek(new Date())),
  scheduled_time: defaults.scheduled_time || "09:30",
  variants: [],
});

export default function PostEditorDialog({ open, onOpenChange, post, defaults, campaigns = [], reusablePosts = [], onSaved }) {
  const { toast } = useToast();
  const [form, setForm] = useState(EMPTY(defaults));
  const [media, setMedia] = useState(null);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [profiles, setProfiles] = useState([]);
  const [channels, setChannels] = useState([]);
  const [destinationsLoading, setDestinationsLoading] = useState(false);
  const [destinationsError, setDestinationsError] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    setDestinationsLoading(true);
    setDestinationsError("");
    Promise.all([
      base44.entities.BrandSettings.list("company_name", 1000),
      base44.entities.SocialChannel.list("name", 1000),
    ]).then(([brands, accounts]) => {
      if (!active) return;
      setProfiles(Array.isArray(brands) ? brands : brands?.items || []);
      setChannels(Array.isArray(accounts) ? accounts : accounts?.items || []);
    }).catch((err) => {
      if (active) setDestinationsError(err.message);
    }).finally(() => { if (active) setDestinationsLoading(false); });
    return () => { active = false; };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (post) {
      setForm({ ...EMPTY(defaults), ...post, variants: post.variants || [] });
      setMedia(post.media_url ? { url: post.media_url, type: post.media_type || "image", name: post.media_name } : null);
    } else {
      setForm(EMPTY(defaults));
      setMedia(null);
    }
    setError("");
  }, [open, post?.id]);

  const payload = () => ({
    title: form.title || form.headline || "Untitled post",
    category: form.category,
    brand_id: form.brand_id || "",
    publish_provider: form.publish_provider || "",
    publish_channel_ids: form.publish_channel_ids || [],
    campaign_id: form.campaign_id,
    campaign: form.campaign,
    platform: form.platform,
    format: form.format,
    headline: form.headline,
    caption: form.caption,
    cta: form.cta,
    hashtags: form.hashtags,
    link: form.link,
    audience: form.audience,
    artwork_concept: form.artwork_concept,
    notes: form.notes,
    status: form.status === "needs_artwork" && media?.url && (form.platform !== "tiktok" || media.type === "video") ? "ready_for_review" : form.status,
    requires_artwork: form.requires_artwork !== false,
    scheduled_date: form.scheduled_date,
    scheduled_time: form.scheduled_time,
    variants: form.variants,
    media_url: media?.url || "",
    media_type: media?.type || "",
    media_name: media?.name || "",
  });

  const save = async (overrides = {}) => {
    if (!form.title && !form.caption) {
      setError("Add a title or a caption first.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const data = post
        ? await callFn("nbPosts", { action: "update", id: post.id, post: { ...payload(), ...overrides } })
        : await callFn("nbPosts", { action: "create", post: { ...payload(), ...overrides } });
      toast({
        title: post ? "Post saved" : "Post created",
        description: data?.returned_to_review
          ? "Edited after approval — it is back in review."
          : post?.status === "needs_artwork" && data?.post?.status === "ready_for_review"
            ? "Artwork saved. The draft is ready for review and sending."
            : "Your changes are saved.",
      });
      onSaved?.(data?.post);
      onOpenChange(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const video = form.platform === "tiktok";
  const generateArtwork = async () => {
    if (!form.brand_id) {
      setError("Choose a company profile before generating artwork.");
      return;
    }
    if (media && !window.confirm("Replace the current artwork with AI-generated artwork?")) return;
    setGenerating(true);
    setError("");
    try {
      setMedia(await generatePostMedia(form));
      toast({ title: video ? "Video generated" : "Artwork generated", description: "Save the post to keep it." });
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const duplicate = async () => {
    setSaving(true);
    try {
      await callFn("nbPosts", { action: "duplicate", id: post.id });
      toast({ title: "Duplicated", description: "A draft copy was created." });
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const reusePost = (id) => {
    const source = reusablePosts.find((item) => item.id === id);
    if (!source) return;
    setForm((current) => ({
      ...current,
      ...source,
      id: undefined,
      title: `${source.title || "Untitled post"} (repeat)`,
      status: "draft",
      scheduled_date: current.scheduled_date,
      scheduled_time: current.scheduled_time,
      variants: source.variants || [],
    }));
    setMedia(source.media_url ? { url: source.media_url, type: source.media_type || "image", name: source.media_name || "Attached media" } : null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{post ? "Edit post" : "New content"}</DialogTitle>
          <DialogDescription>
            Everything here saves to the workspace. Nothing publishes until it is approved and sent.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-5">
            {!post && reusablePosts.length > 0 && (
              <div className="rounded-xl border border-border bg-secondary/20 p-3">
                <p className="label-xs mb-1.5">Repeat an existing post (optional)</p>
                <select aria-label="Repeat an existing post" defaultValue="" className="w-full rounded-md border border-border bg-background p-2 text-sm" onChange={(event) => reusePost(event.target.value)}>
                  <option value="">Start a new post</option>
                  {reusablePosts.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.platform}</option>)}
                </select>
                <p className="mt-1 text-[11px] text-muted-foreground">Copies the text and attached media into this new draft. Set its own date and time below.</p>
              </div>
            )}
            <PostFields form={form} setForm={setForm} campaigns={campaigns}
              profiles={profiles} channels={channels} destinationsLoading={destinationsLoading} />
            {destinationsError && <p role="alert" className="text-sm text-red-300">Could not load publishing profiles: {destinationsError}</p>}
          </div>
          <div className="space-y-5">
            <div>
              <p className="label-xs mb-1.5">Artwork</p>
              <MediaField value={media} onChange={setMedia} convertGif={video} />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-2 w-full"
                disabled={generating}
                onClick={generateArtwork}
              >
                {generating ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Wand2 className="mr-1.5 h-3.5 w-3.5" />}
                {video ? "Generate video" : "Generate photo from post"}
              </Button>
              <p className="mt-1 text-[11px] text-muted-foreground">{video ? "The local generator animates the artwork with FFmpeg." : "The local generator uses ComfyUI to create the artwork."}</p>
            </div>
            <CopyFields form={form} setForm={setForm} />
            <VariantsEditor
              variants={form.variants}
              primaryPlatform={form.platform}
              onChange={(variants) => setForm((current) => ({ ...current, variants }))}
            />
          </div>
        </div>

        {error && (
          <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>
        )}

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          <div className="flex gap-2">
            {post && (
              <Button type="button" variant="ghost" onClick={duplicate} disabled={saving}>
                <Copy className="mr-1.5 h-4 w-4" /> Duplicate
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="button" variant="secondary" onClick={() => save({ status: "draft" })} disabled={saving}>
              Save as draft
            </Button>
            <Button type="button" onClick={() => save()} disabled={saving}>
              {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
              Save post
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
