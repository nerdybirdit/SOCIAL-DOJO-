import { useState } from "react";
import { BarChart3, Loader2, Pencil } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import PlatformChip from "@/components/PlatformChip";
import MetricsDialog from "@/components/analytics/MetricsDialog";
import useStudioData from "@/hooks/useStudioData";
import { labelFor, PLATFORM_OPTIONS, prettyDateTime } from "@/lib/studio";

function Stat({ label, value, sub }) {
  return (
    <div className="card-surface p-4">
      <p className="label-xs">{label}</p>
      <p className="mt-1 font-heading text-2xl font-semibold text-foreground">{value.toLocaleString()}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

export default function Analytics() {
  const [editing, setEditing] = useState(null);

  const { data, loading, reload } = useStudioData(async () => {
    const [postsRes, platformAgg, statusAgg] = await Promise.all([
      base44.entities.ContentPost.filter(
        { status: "published" },
        { sort: "-updated_date", limit: 100 }
      ),
      base44.entities.ContentPost.aggregate({
        query: { status: "published" },
        groupBy: "platform",
        sum: ["reach", "engagement", "clicks"],
      }),
      base44.entities.ContentPost.aggregate({ groupBy: "status" }),
    ]);
    return {
      published: postsRes.items || [],
      platforms: platformAgg?.rows || [],
      statuses: statusAgg?.rows || [],
    };
  }, []);

  const published = data?.published || [];
  const totals = published.reduce(
    (acc, post) => ({
      reach: acc.reach + (post.reach || 0),
      engagement: acc.engagement + (post.engagement || 0),
      clicks: acc.clicks + (post.clicks || 0),
    }),
    { reach: 0, engagement: 0, clicks: 0 }
  );
  const scheduled = (data?.statuses || [])
    .filter((row) => ["approved", "queued", "scheduled"].includes(row.status))
    .reduce((sum, row) => sum + row.count, 0);

  const rate = totals.reach > 0 ? ((totals.engagement / totals.reach) * 100).toFixed(1) : "0.0";

  return (
    <div className="space-y-5">
      <PageHeader title="Analytics" description="Published results only. Numbers are entered by hand from each platform — no network data is pulled in." />

      {loading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading results…
        </div>
      )}

      {!loading && published.length === 0 && (
        <EmptyState
          icon={BarChart3}
          title="No published posts yet"
          description="Once something goes live, record its reach and engagement here to see what works."
        />
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Published" value={published.length} sub={`${scheduled} in the pipeline`} />
        <Stat label="Reach" value={totals.reach} sub="across recorded posts" />
        <Stat label="Engagement" value={totals.engagement} sub={`${rate}% of reach`} />
        <Stat label="Clicks" value={totals.clicks} sub="link clicks recorded" />
      </div>

      {(data?.platforms || []).length > 0 && (
        <section className="card-surface overflow-hidden">
          <div className="border-b border-border px-4 py-3">
            <h2 className="font-heading text-sm font-semibold">By platform</h2>
          </div>
          <div className="divide-y divide-border">
            {data.platforms.map((row) => {
              const reach = row.sum_reach || 0;
              const engagement = row.sum_engagement || 0;
              const width = totals.reach > 0 ? Math.round((reach / totals.reach) * 100) : 0;
              return (
                <div key={row.platform} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <PlatformChip platform={row.platform} />
                    <span className="text-[11px] text-muted-foreground">
                      {row.count} post{row.count === 1 ? "" : "s"} · {reach.toLocaleString()} reach · {engagement.toLocaleString()} engagement
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {published.length > 0 && (
        <section className="card-surface overflow-hidden">
          <div className="border-b border-border px-4 py-3">
            <h2 className="font-heading text-sm font-semibold">Published posts</h2>
            <p className="text-[11px] text-muted-foreground">Update any row as new numbers come in.</p>
          </div>
          <div className="divide-y divide-border">
            {published.map((post) => (
              <div key={post.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm text-foreground">{post.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {labelFor(PLATFORM_OPTIONS, post.platform)} · {prettyDateTime(post.scheduled_date, post.scheduled_time)} ·{" "}
                    {post.metrics_source === "manual" ? "manual entry" : "not recorded"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-muted-foreground">
                    {post.reach || 0} reach · {post.engagement || 0} eng · {post.clicks || 0} clicks
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(post)}>
                    <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {editing && (
        <MetricsDialog post={editing} onOpenChange={(open) => !open && setEditing(null)} onSaved={reload} />
      )}
    </div>
  );
}