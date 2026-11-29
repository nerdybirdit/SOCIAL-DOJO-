import { useSearchParams } from "react-router-dom";
import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import QueueCard from "@/components/queue/QueueCard";
import PostEditorDialog from "@/components/editor/PostEditorDialog";
import useStudioData from "@/hooks/useStudioData";
import { listStudioPosts } from "@/lib/studio";

const TABS = [
  { value: "ready_for_review", label: "Ready for review" },
  { value: "changes_requested", label: "Changes requested" },
  { value: "needs_artwork", label: "Needs artwork" },
];

export default function Approvals() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get("tab") === "needs_artwork" ? "needs_artwork" : "ready_for_review");
  const [editing, setEditing] = useState(null);

  const { data, loading, error, reload } = useStudioData(async () => {
    const [posts, campaigns, channels, settings] = await Promise.all([
      listStudioPosts({ archived: { $ne: true }, status: { $in: ["ready_for_review", "changes_requested", "needs_artwork"] } }),
      base44.entities.Campaign.list("-created_date", 100).catch(() => []),
      base44.entities.SocialChannel.list({ sort: "name", limit: 1000 }),
      base44.entities.IntegrationSettings.list().catch(() => []),
    ]);
    const publisherSettings = (Array.isArray(settings) ? settings : settings.items || [])[0];
    return {
      posts,
      campaigns: Array.isArray(campaigns) ? campaigns : campaigns.items || [],
      channels: Array.isArray(channels) ? channels : channels.items || [],
      defaults: publisherSettings?.default_channel_ids || [],
      publisher: publisherSettings?.publisher === "buffer" ? "buffer" : "zernio",
    };
  }, []);

  const posts = data?.posts || [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Approval Queue"
        description="Nothing publishes without a human decision here. Approving locks the schedule; editing an approved post sends it back."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex w-full flex-wrap justify-start sm:w-auto">
          {TABS.map((item) => (
            <TabsTrigger key={item.value} value={item.value} className="gap-2">
              {item.label}
              <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                {posts.filter((post) => post.status === item.value).length}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>

        {TABS.map((item) => (
          <TabsContent key={item.value} value={item.value} className="mt-4 space-y-3">
            {loading && (
              <div className="flex items-center justify-center py-16 text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading queue…
              </div>
            )}
            {error && (
              <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {error.message}
              </p>
            )}
            {!loading && !error && posts.filter((post) => post.status === item.value).length === 0 && (
              <EmptyState
                icon={CheckCircle2}
                title="Clear here"
                description="No posts in this state right now."
              />
            )}
            {posts
              .filter((post) => post.status === item.value)
              .map((post) => (
                <QueueCard
                  key={post.id}
                  post={post}
                  channels={data?.channels || []}
                  defaultPublisher={data?.publisher || "zernio"}
                  defaultChannelIds={data?.defaults || []}
                  onDone={(action, target) => {
                    if (action === "edit") setEditing(target);
                    else reload();
                  }}
                />
              ))}
          </TabsContent>
        ))}
      </Tabs>

      <PostEditorDialog
        open={Boolean(editing)}
        onOpenChange={(value) => !value && setEditing(null)}
        post={editing}
        campaigns={data?.campaigns || []}
        onSaved={(savedPost) => {
          if (TABS.some((item) => item.value === savedPost?.status)) setTab(savedPost.status);
          reload();
        }}
      />
    </div>
  );
}