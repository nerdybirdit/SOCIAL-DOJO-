import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Send, Loader2, Copy, Download, CheckCircle2, RefreshCw, AlertTriangle, Plug } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import StatusBadge from "@/components/StatusBadge";
import PlatformChip from "@/components/PlatformChip";
import useStudioData from "@/hooks/useStudioData";
import { callFn, prettyDateTime, isPast } from "@/lib/studio";
import { useToast } from "@/components/ui/use-toast";
import { Image } from "@/components/ui/image";

export default function Publishing() {
  const { toast } = useToast();
  const [busy, setBusy] = useState("");
  const [results, setResults] = useState({});

  const { data, loading, reload } = useStudioData(async () => {
    const [settingsRes, channelRes, postRes, jobRes] = await Promise.all([
      base44.entities.IntegrationSettings.list(),
      base44.entities.SocialChannel.list({ limit: 100 }),
      base44.entities.ContentPost.filter({ status: { $in: ["approved", "queued", "failed"] } }, { sort: "scheduled_date", limit: 100 }),
      base44.entities.PublishJob.list({ sort: "-created_date", limit: 50 }),
    ]);
    return {
      settings: (Array.isArray(settingsRes) ? settingsRes[0] : settingsRes.items?.[0]) || null,
      channels: Array.isArray(channelRes) ? channelRes : channelRes.items || [],
      posts: postRes.items || [],
      jobs: Array.isArray(jobRes) ? jobRes : jobRes.items || [],
    };
  }, []);

  const settings = data?.settings;
  const provider = settings?.publisher || "zernio";
  const channels = useMemo(
    () => (data?.channels || []),
    [data]
  );
  const posts = data?.posts || [];
  const jobs = data?.jobs || [];

  const connected = provider === "zernio" ? settings?.zernio_connected : settings?.buffer_connected;

  const send = async (post) => {
    const destinationProvider = post.publish_provider;
    setBusy(post.id);
    setResults((current) => ({ ...current, [post.id]: null }));
    try {
      const response = await callFn("nbPublish", {
        post_id: post.id,
      });
      setResults((current) => ({
        ...current,
        [post.id]: { ok: true, message: `Accepted by ${destinationProvider} — ${response.job?.provider_post_id}` },
      }));
      toast({ title: "Accepted by publisher", description: `${post.title} is scheduled for ${prettyDateTime(post.scheduled_date, post.scheduled_time)}.` });
      reload();
    } catch (err) {
      setResults((current) => ({ ...current, [post.id]: { ok: false, message: err.message } }));
      toast({ title: "Not accepted", description: err.message, variant: "destructive" });
    } finally {
      setBusy("");
    }
  };

  const sendAll = async () => {
    for (const post of posts.filter((item) => item.status === "approved")) {
      await send(post);
    }
  };

  const copyCaption = async (post) => {
    const text = [post.caption, post.hashtags].filter(Boolean).join("\n\n");
    await navigator.clipboard.writeText(text);
    toast({ title: "Caption copied", description: "Paste it into the network or Buffer." });
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Publishing" description="Approved posts go out through your publisher. Nothing is marked scheduled until the API confirms it.">
        {connected && posts.some((post) => post.status === "approved") && (
          <Button variant="outline" onClick={sendAll} disabled={Boolean(busy)}>
            <Send className="mr-1.5 h-4 w-4" /> Send all approved
          </Button>
        )}
      </PageHeader>

      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <span className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-red-400"}`} />
          <div>
            <p className="text-sm font-medium text-foreground">
              {provider === "zernio" ? "Zernio" : provider === "buffer" ? "Buffer" : "Manual handoff"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {provider === "manual"
                ? "Copy captions and download artwork yourself."
                : connected
                  ? `Connected · ${channels.length} channel${channels.length === 1 ? "" : "s"} synced`
                  : "Not verified — add and test the key in Integrations"}
            </p>
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/integrations">
            <Plug className="mr-1.5 h-3.5 w-3.5" /> Manage connection
          </Link>
        </Button>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading approved posts…
        </div>
      )}

      {!loading && posts.length === 0 && (
        <EmptyState icon={CheckCircle2} title="Nothing approved yet" description="Approve posts in the queue and they'll appear here ready to schedule." />
      )}

      <div className="space-y-3">
        {posts.map((post) => {
          const postProvider = post.publish_provider || "";
          const postConnected = settings?.[`${postProvider}_connected`];
          const availableChannels = channels.filter((channel) => channel.provider === postProvider && post.publish_channel_ids?.includes(channel.external_id));

          const past = isPast(post.scheduled_date, post.scheduled_time);
          const result = results[post.id];
          const postChannels = post.publish_channel_ids || [];
          return (
            <article key={post.id} className="card-surface grid grid-cols-1 gap-4 p-4 md:grid-cols-[130px_1fr]">
              <div className="aspect-square overflow-hidden rounded-xl border border-border bg-black/40">
                {post.media_url ? (
                  post.media_type === "video" ? (
                    <video src={post.media_url} className="h-full w-full object-cover" muted />
                  ) : (
                    <Image src={post.media_url} alt="" className="h-full w-full" fittingType="fill" />
                  )
                ) : (
                  <div className="flex h-full items-center justify-center text-[11px] text-muted-foreground">No artwork</div>
                )}
              </div>

              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-heading text-sm font-medium">{post.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <PlatformChip platform={post.platform} />
                      <span className="text-[11px] text-muted-foreground">{prettyDateTime(post.scheduled_date, post.scheduled_time)}</span>
                      {post.approved_by && <span className="text-[11px] text-muted-foreground">· approved by {post.approved_by}</span>}
                    </div>
                  </div>
                  <StatusBadge status={post.status} />
                </div>

                {past && (
                  <p className="flex items-center gap-1.5 text-[11px] text-amber-300">
                    <AlertTriangle className="h-3 w-3" /> Scheduled time is in the past — set a future time before sending.
                  </p>
                )}
                {post.publish_error && (
                  <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200">
                    Last attempt: {post.publish_error}
                  </p>
                )}

                {postProvider !== "manual" && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                    <p className="text-xs text-muted-foreground">Scheduled destination: {availableChannels.map((channel) => `${channel.name} (${channel.provider})`).join(", ") || "Choose an account in Content Studio"}</p>
                    <Link to="/studio" className="text-xs text-accent underline">Change in Content Studio</Link>
                  </div>
                )}

                {result && (
                  <p className={`text-[11px] ${result.ok ? "text-emerald-300" : "text-red-300"}`}>{result.message}</p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {postProvider !== "manual" ? (
                    <Button
                      size="sm"
                      onClick={() => send(post)}
                      disabled={Boolean(busy) || !postConnected || postChannels.length === 0}
                    >
                      {busy === post.id ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : post.status === "failed" ? <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                      {post.status === "failed" ? "Retry submission" : `Send to ${postProvider === "zernio" ? "Zernio" : "Buffer"}`}
                    </Button>
                  ) : (
                    <>
                      <Button size="sm" variant="outline" onClick={() => copyCaption(post)}>
                        <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy caption
                      </Button>
                      {post.media_url && (
                        <Button size="sm" variant="outline" onClick={() => window.open(post.media_url, "_blank", "noopener")}>
                          <Download className="mr-1.5 h-3.5 w-3.5" /> Open artwork
                        </Button>
                      )}
                    </>
                  )}
                </div>
                {!postConnected && postProvider !== "manual" && (
                  <p className="text-[11px] text-amber-300">Verify the {postProvider} connection in Integrations to enable sending.</p>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <section className="card-surface overflow-hidden">
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-heading text-sm font-semibold">Publishing history</h2>
        </div>
        {jobs.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">No submission attempts yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {jobs.map((job) => (
              <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm text-foreground">{job.post_title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {job.provider} · {job.channel_names?.join(", ") || "—"} · {job.scheduled_for || ""}
                    {job.provider_post_id ? ` · id ${job.provider_post_id}` : ""}
                  </p>
                  {job.error && <p className="text-[11px] text-red-300">{job.error}</p>}
                </div>
                <StatusBadge status={job.status} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
