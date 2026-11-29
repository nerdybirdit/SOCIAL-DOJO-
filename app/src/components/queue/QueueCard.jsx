import { useState } from "react";
import { Check, MessageSquareWarning, ImageIcon, Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Image } from "@/components/ui/image";
import StatusBadge from "@/components/StatusBadge";
import PlatformChip from "@/components/PlatformChip";
import MediaField from "@/components/MediaField";
import { useToast } from "@/components/ui/use-toast";
import { FORMATS, labelFor, prettyDateTime, callFn, generatePostMedia } from "@/lib/studio";

export default function QueueCard({ post, onDone, channels }) {
  const { toast } = useToast();
  const preferred = channels.filter((channel) =>
    post.publish_channel_ids?.includes(channel.external_id) &&
    channel.provider === post.publish_provider && channel.platform === post.platform);
  const destination = preferred.length === 1 ? preferred[0] : null;
  const channelId = destination?.external_id || "";
  const publisher = destination?.provider || "";
  const publisherLabel = publisher === "buffer" ? "Buffer" : "Zernio";
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const missingRequiredMedia = post.platform === "tiktok" || destination?.platform === "tiktok"
    ? !post.media_url || post.media_type !== "video"
    : post.requires_artwork !== false && !post.media_url;

  const act = async (decision, extraNote) => {
    setBusy(decision);
    setError("");
    try {
      await callFn("nbApprove", { post_id: post.id, decision, note: extraNote ?? note });
      if (decision === "approve") {
        try {
          const result = await callFn("nbPublish", { post_id: post.id });
          toast({ title: result.job?.status === "published" ? `Published through ${publisherLabel}` : `Scheduled with ${publisherLabel}`, description: prettyDateTime(post.scheduled_date, post.scheduled_time) });
        } catch (err) {
          toast({ title: `Approved. ${publisherLabel} did not confirm scheduling.`, description: `${err.message} Check Publishing for this post.`, variant: "destructive" });
        }
      }
      setNote("");
      setShowNote(false);
      onDone?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const attachArtwork = async (media) => {
    if (!media) return;
    if (post.platform === "tiktok" && media.type !== "video") {
      setError("TikTok needs a video. Upload a video or a GIF to convert to MP4.");
      return;
    }
    setBusy("artwork");
    setError("");
    try {
      await callFn("nbPosts", {
        action: "update",
        id: post.id,
        post: { media_url: media.url, media_type: media.type, media_name: media.name },
      });
      onDone?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const generateArtwork = async () => {
    setBusy("generate");
    setError("");
    try {
      await attachArtwork(await generatePostMedia(post));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <article className="card-surface overflow-hidden">
      <div className="grid grid-cols-1 md:grid-cols-[220px_1fr]">
        <div className="relative min-h-[180px] bg-black/40">
          {post.media_url && post.media_type !== "video" ? (
            <Image src={post.media_url} alt="" className="h-full w-full" fittingType="fill" />
          ) : post.media_url ? (
            <video src={post.media_url} controls className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
              <ImageIcon className="h-6 w-6 text-accent" />
              <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Artwork missing</p>
              {post.artwork_concept && (
                <p className="line-clamp-3 text-[11px] text-muted-foreground">{post.artwork_concept}</p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-medium">{post.title}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <PlatformChip platform={post.platform} />
                <span className="text-[11px] text-muted-foreground">{labelFor(FORMATS, post.format)}</span>
                <span className="text-[11px] text-muted-foreground">
                  · {prettyDateTime(post.scheduled_date, post.scheduled_time)}
                </span>
              </div>
            </div>
            <StatusBadge status={post.status} />
          </div>

          <p className="max-h-28 overflow-y-auto whitespace-pre-wrap text-sm text-muted-foreground">
            {post.caption || "No caption yet."}
          </p>
          {post.hashtags && <p className="text-xs text-accent">{post.hashtags}</p>}
          {post.changes_note && (
            <p className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-2.5 py-1.5 text-xs text-orange-200">
              Change requested: {post.changes_note}
            </p>
          )}

          <div className="mt-auto space-y-2">
            <div className="space-y-2">
              {!busy && <MediaField compact convertGif={post.platform === "tiktok"} value={null} onChange={attachArtwork}
                uploadLabel={post.media_url ? "Replace photo or video" : "Upload photo or video"}
                hint="Use your own media. PNG, JPG, WEBP, MP4 or MOV, up to 25 MB." />}
              {(missingRequiredMedia || !post.media_url) && (
              <Button size="sm" variant="outline" onClick={generateArtwork} disabled={Boolean(busy)}>
                {busy === "generate" ? "Generating..." : post.platform === "tiktok" ? "Generate and attach video" : "Generate and attach artwork"}
              </Button>
              )}
            </div>
            {showNote && (
              <Textarea
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="What needs to change?"
              />
            )}
            {error && <p className="text-xs text-red-300">{error}</p>}
            <div className="text-xs text-muted-foreground">
              <p>Publishing account</p>
              <p className="mt-1 text-foreground">{destination
                ? [destination.name, destination.platform, destination.provider, destination.group_name].filter(Boolean).join(" · ")
                : "No saved publishing account. Choose it using Edit."}</p>
              {destination && <p className="mt-1">Uses the account saved on this post. Use Edit to change it.</p>}
            </div>
            {publisher === "buffer" && post.media_url?.startsWith("/nb-media/") && (
              <p className="text-xs text-amber-300">Buffer needs artwork on a public URL. Use Edit to change the account or artwork.</p>
            )}
            <div className="flex flex-wrap gap-2">
              {(
                <Button size="sm" title="Approve this post and send it to the publisher for its scheduled date and time." onClick={() => act("approve")} disabled={Boolean(busy) || missingRequiredMedia || !channelId || (publisher === "buffer" && post.media_url?.startsWith("/nb-media/"))}>
                  {busy === "approve" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />}
                  Approve and send
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => (showNote ? act("request_changes") : setShowNote(true))}
                disabled={Boolean(busy)}
              >
                <MessageSquareWarning className="mr-1.5 h-3.5 w-3.5" />
                {showNote ? "Send change request" : "Request changes"}
              </Button>
              {post.status !== "needs_artwork" && (
                <Button size="sm" variant="ghost" onClick={() => act("needs_artwork", "Artwork still needed")} disabled={Boolean(busy)}>
                  <ImageIcon className="mr-1.5 h-3.5 w-3.5" /> Needs artwork
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => onDone?.("edit", post)} disabled={Boolean(busy)}>
                <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
              </Button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}