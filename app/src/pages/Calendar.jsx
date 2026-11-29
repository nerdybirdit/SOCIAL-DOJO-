import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Loader2, Plus, CalendarX2, AlertTriangle, RefreshCw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/PageHeader";
import PostEditorDialog from "@/components/editor/PostEditorDialog";
import useStudioData from "@/hooks/useStudioData";
import { PLATFORM_OPTIONS, STATUSES, toISODate, addDays, listStudioPosts, callFn } from "@/lib/studio";
import { STATUS_LABELS } from "@/components/StatusBadge";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/use-toast";

const DOT = {
  approved: "bg-emerald-400",
  scheduled: "bg-primary",
  published: "bg-emerald-400",
  needs_artwork: "bg-accent",
  ready_for_review: "bg-blue-400",
  changes_requested: "bg-orange-400",
  failed: "bg-red-400",
};

const WEEKDAYS = [
  { key: "sun", label: "Sun" },
  { key: "mon", label: "Mon" },
  { key: "tue", label: "Tue" },
  { key: "wed", label: "Wed" },
  { key: "thu", label: "Thu" },
  { key: "fri", label: "Fri" },
  { key: "sat", label: "Sat" },
];

export default function Calendar() {
  const { toast } = useToast();
  const [params] = useSearchParams();
  const [cursor, setCursor] = useState(() => {
    const month = params.get("month");
    const d = /^\d{4}-(0[1-9]|1[0-2])$/.test(month || "") ? new Date(`${month}-01T12:00:00`) : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [platform, setPlatform] = useState("all");
  const [status, setStatus] = useState("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [defaults, setDefaults] = useState();
  const [editing, setEditing] = useState(null);
  const [externalEvents, setExternalEvents] = useState([]);
  const [refreshingExternal, setRefreshingExternal] = useState(false);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthStart = new Date(year, month, 1);
  const monthEnd = new Date(year, month + 1, 0);
  const todayISO = toISODate(new Date());

  const { data, loading, error, reload } = useStudioData(async () => {
    const [page, campaignResult] = await Promise.all([
      listStudioPosts({
        archived: { $ne: true },
        scheduled_date: { $gte: toISODate(new Date(year, month, 1)), $lte: toISODate(new Date(year, month + 1, 0)) },
      }),
      base44.entities.Campaign.list("-created_date", 100).catch(() => []),
    ]);
    const campaigns = Array.isArray(campaignResult) ? campaignResult : campaignResult.items || [];
    return { posts: Array.isArray(page) ? page : page.items || [], campaigns };
  }, [year, month]);

  const posts = useMemo(() => {
    const external = externalEvents.map((event) => {
      const instant = new Date(event.scheduled_for);
      return {
        ...event,
        external: true,
        scheduled_date: Number.isNaN(instant.getTime()) ? "" : toISODate(instant),
        scheduled_time: Number.isNaN(instant.getTime()) ? "" : instant.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }),
      };
    });
    return [...(data?.posts || []), ...external].filter(
      (post) => (platform === "all" || post.platform === platform) && (status === "all" || post.status === status)
    );
  }, [data, externalEvents, platform, status]);

  const days = useMemo(() => {
    const lead = new Date(year, month, 1).getDay();
    const total = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < lead; i += 1) cells.push(null);
    for (let day = 1; day <= total; day += 1) cells.push(new Date(year, month, day));
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [year, month]);

  const openNew = (date) => {
    setEditing(null);
    setDefaults({ scheduled_date: toISODate(date) });
    setEditorOpen(true);
  };

  const openPost = (post) => {
    if (post.external) {
      toast({ title: `Managed by ${post.provider}`, description: `This scheduled post belongs to ${post.account_name || post.source_label}. Edit or publish it in ${post.provider === "buffer" ? "Buffer" : "Zernio"}.` });
      return;
    }
    setEditing(post);
    setDefaults(undefined);
    setEditorOpen(true);
  };

  const refreshExternal = async () => {
    setRefreshingExternal(true);
    try {
      const result = await callFn("nbIntegrations", {
        action: "sync_schedule",
        from_date: toISODate(monthStart),
        to_date: toISODate(monthEnd),
      });
      setExternalEvents(result.events || []);
      const failures = (result.results || []).filter((item) => !item.ok);
      toast({
        title: "Provider calendar refreshed",
        description: failures.length ? `${result.events?.length || 0} posts loaded; ${failures.length} connection${failures.length === 1 ? " needs" : "s need"} attention.` : result.message,
        variant: failures.length ? "destructive" : "default",
      });
    } catch (err) {
      toast({ title: "Calendar refresh failed", description: err.message, variant: "destructive" });
    } finally {
      setRefreshingExternal(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Content Calendar" description="Every scheduled post by day. Click a day to add content, click a post to edit it.">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous month"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[140px] text-center font-heading text-sm font-medium">
            {cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </span>
          <Button variant="outline" size="icon" aria-label="Next month" onClick={() => setCursor(new Date(year, month + 1, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const now = new Date();
              setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
            }}
          >
            Today
          </Button>
          <Button variant="outline" size="sm" onClick={refreshExternal} disabled={refreshingExternal}>
            <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", refreshingExternal && "animate-spin")} />
            Refresh providers
          </Button>
        </div>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={platform} onValueChange={setPlatform}>
          <SelectTrigger className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All platforms</SelectItem>
            {PLATFORM_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-[190px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {STATUS_LABELS[value] || value}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" /> The calendar could not load: {error.message || "unknown error"}
          </span>
          <Button size="sm" variant="outline" onClick={reload}>
            Try again
          </Button>
        </div>
      )}

      <div className="card-surface overflow-hidden">
        <div className="grid grid-cols-7 border-b border-border bg-secondary/30">
          {WEEKDAYS.map((day) => (
            <div key={day.key} className="px-2 py-2 text-center text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
              {day.label}
            </div>
          ))}
        </div>
        {loading && !data ? (
          <div className="grid grid-cols-7">
            {Array.from({ length: 35 }).map((_, index) => (
              <div key={index} className="min-h-[104px] animate-pulse border-b border-r border-border bg-secondary/20" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-7">
            {days.map((day, index) => {
              const iso = day ? toISODate(day) : null;
              const dayPosts = iso ? posts.filter((post) => post.scheduled_date === iso) : [];
              const isToday = iso === todayISO;
              return (
                <div
                  key={index}
                  className={cn(
                    "group min-h-[104px] border-b border-r border-border p-1.5 last:border-r-0",
                    !day && "bg-secondary/10",
                    isToday && "bg-primary/5"
                  )}
                >
                  {day && (
                    <>
                      <div className="mb-1 flex items-center justify-between">
                        <span className={cn("text-[11px]", isToday ? "font-semibold text-primary" : "text-muted-foreground")}>
                          {day.getDate()}
                        </span>
                        <button
                          type="button"
                          onClick={() => openNew(day)}
                          className="rounded p-0.5 text-muted-foreground transition-opacity hover:text-primary focus:opacity-100 md:opacity-60 md:group-hover:opacity-100"
                          aria-label={`Add post on ${iso}`}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="space-y-1">
                        {dayPosts.slice(0, 3).map((post) => (
                          <button
                            key={post.id}
                            type="button"
                            onClick={() => openPost(post)}
                            className="w-full rounded-md bg-secondary/70 px-1.5 py-1 text-left transition-colors hover:bg-secondary"
                          >
                            <span className="flex items-center gap-1">
                              <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT[post.status] || "bg-zinc-500")} />
                              <span className="truncate text-[10px] font-medium text-foreground">{post.title}</span>
                            </span>
                            <span className="block truncate pl-2.5 text-[10px] text-muted-foreground">
                              {post.scheduled_time || "—"} · {post.platform || "—"}{post.external ? ` · ${post.provider}` : ""}
                            </span>
                          </button>
                        ))}
                        {dayPosts.length > 3 && (
                          <p className="pl-1 text-[10px] text-muted-foreground">+{dayPosts.length - 3} more</p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {!loading && !error && posts.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-6 text-center">
          <CalendarX2 className="h-5 w-5 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Nothing scheduled in {cursor.toLocaleDateString(undefined, { month: "long" })}. Generate a week from AI Studio, or
            click a day to add a post by hand.
          </p>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Showing {addDays(monthStart, 0).toLocaleDateString()} – {monthEnd.toLocaleDateString()} · {posts.length} post
        {posts.length === 1 ? "" : "s"}
      </p>

      <PostEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        post={editing}
        defaults={defaults}
        campaigns={data?.campaigns || []}
        onSaved={reload}
      />
    </div>
  );
}
