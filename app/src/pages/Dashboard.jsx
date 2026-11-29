import { Link } from "react-router-dom";
import { Plus, Sparkles, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/PageHeader";
import StudioStatCard from "@/components/dashboard/StudioStatCard";
import WeekProgress from "@/components/dashboard/WeekProgress";
import UpcomingPosts from "@/components/dashboard/UpcomingPosts";
import RecentActivity from "@/components/dashboard/RecentActivity";
import useStudioData from "@/hooks/useStudioData";
import { toISODate, prettyDateTime } from "@/lib/studio";

const ACCENTS = {
  yellow: "#FFC61A",
  purple: "#A855F7",
  green: "#34D399",
  red: "#F87171",
  blue: "#60A5FA",
};

export default function Dashboard() {
  const { data, loading, error } = useStudioData(async () => {
    const today = toISODate(new Date());
    const [statusRows, weekRows, upcomingRes, activityRes] = await Promise.all([
      base44.entities.ContentPost.aggregate({ query: { archived: false }, groupBy: "status" }),
      base44.entities.ContentPost.aggregate({
        query: { archived: false, scheduled_date: { $gte: today, $lte: toISODate(new Date(Date.now() + 7 * 864e5)) } },
        groupBy: "status",
      }),
      base44.entities.ContentPost.filter(
        { archived: false, scheduled_date: { $gte: today } },
        { sort: "scheduled_date", limit: 5 }
      ),
      base44.entities.ActivityLog.list({ sort: "-created_date", limit: 5 }),
    ]);
    const countBy = (rows) =>
      (rows || []).reduce((acc, row) => {
        acc[row.status || row._id] = row.count;
        return acc;
      }, {});
    return {
      counts: countBy(statusRows?.rows),
      week: countBy(weekRows?.rows),
      upcoming: upcomingRes.items || [],
      activity: Array.isArray(activityRes) ? activityRes : activityRes.items || [],
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading the studio…
      </div>
    );
  }

  const c = data?.counts || {};
  const week = data?.week || {};
  const sum = (map, keys) => keys.reduce((total, key) => total + (map[key] || 0), 0);

  const total = sum(c, Object.keys(c));
  const drafts = sum(c, ["idea", "draft"]);
  const awaiting = sum(c, ["ready_for_review", "changes_requested"]);
  const approved = c.approved || 0;
  const scheduled = sum(c, ["queued", "scheduled", "publishing"]);
  const published = c.published || 0;
  const failed = c.failed || 0;
  const needsArtwork = c.needs_artwork || 0;

  const weekTotal = sum(week, Object.keys(week));

  const cards = [
    { title: "Total content", value: total, accent: ACCENTS.yellow, details: [{ label: "Next 7 days", value: `${weekTotal} planned` }] },
    { title: "Drafts", value: drafts, accent: ACCENTS.yellow },
    { title: "Awaiting approval", value: awaiting, accent: ACCENTS.blue },
    { title: "Approved", value: approved, accent: ACCENTS.green },
    { title: "Scheduled", value: scheduled, accent: ACCENTS.yellow },
    { title: "Published", value: published, accent: ACCENTS.green },
    { title: "Failed", value: failed, accent: ACCENTS.red },
    { title: "Needs artwork", value: needsArtwork, accent: ACCENTS.purple },
  ];

  const planned = Math.max(weekTotal, 1);
  const progress = [
    { label: "Drafted", value: sum(week, ["idea", "draft", "needs_artwork", "ready_for_review", "changes_requested", "approved", "queued", "scheduled", "publishing", "published"]), total: planned, className: "bg-zinc-400" },
    { label: "Approved", value: sum(week, ["approved", "queued", "scheduled", "publishing", "published"]), total: planned, className: "bg-emerald-400" },
    { label: "Scheduled", value: sum(week, ["queued", "scheduled", "publishing", "published"]), total: planned, className: "bg-primary" },
    { label: "Needs artwork", value: week.needs_artwork || 0, total: planned, className: "bg-accent" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Plan, create, review, and schedule social content for your accounts."
      >
        <Button asChild variant="outline">
          <Link to="/studio?new=1">
            <Plus className="mr-1.5 h-4 w-4" /> New content
          </Link>
        </Button>
        <Button asChild>
          <Link to="/ai?tab=planner">
            <Sparkles className="mr-1.5 h-4 w-4" /> Create this week&apos;s posts
          </Link>
        </Button>
      </PageHeader>

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error.message}</p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <StudioStatCard key={card.title} {...card} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <WeekProgress rows={progress} />
        <UpcomingPosts
          posts={(data?.upcoming || []).map((post) => ({
            ...post,
            scheduled_label: prettyDateTime(post.scheduled_date, post.scheduled_time),
          }))}
        />
        <RecentActivity items={data?.activity || []} />
      </div>
    </div>
  );
}