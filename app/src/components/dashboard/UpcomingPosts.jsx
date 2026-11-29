import { Link } from "react-router-dom";
import { CalendarClock } from "lucide-react";
import StatusBadge from "@/components/StatusBadge";
import PlatformChip from "@/components/PlatformChip";
import EmptyState from "@/components/EmptyState";

function formatWhen(post) {
  const date = post.scheduled_date || "";
  const time = post.scheduled_time || "";
  if (!date) return "Unscheduled";
  const parsed = new Date(`${date}T${time || "09:00"}:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function UpcomingPosts({ posts = [] }) {
  return (
    <section className="card-surface p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-heading text-base font-semibold">Upcoming posts</h2>
        <Link to="/calendar" className="text-xs font-medium text-primary hover:underline">
          Calendar
        </Link>
      </div>
      {posts.length === 0 ? (
        <EmptyState
          className="mt-4 border-0 bg-transparent py-8"
          icon={CalendarClock}
          title="No upcoming posts"
          description="Generate this week's content to see your schedule here."
        />
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {posts.map((post) => (
            <li key={post.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{post.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <PlatformChip platform={post.platform} />
                  <span className="text-[11px] text-muted-foreground">{formatWhen(post)}</span>
                </div>
              </div>
              <StatusBadge status={post.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}