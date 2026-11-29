import { Link } from "react-router-dom";
import { ScrollText } from "lucide-react";
import EmptyState from "@/components/EmptyState";

function timeAgo(value) {
  if (!value) return "";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "";
  const diff = Math.max(Date.now() - then, 0);
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export default function RecentActivity({ items = [] }) {
  return (
    <section className="card-surface p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-heading text-base font-semibold">Recent activity</h2>
        <Link to="/activity" className="text-xs font-medium text-primary hover:underline">
          Full log
        </Link>
      </div>
      {items.length === 0 ? (
        <EmptyState
          className="mt-4 border-0 bg-transparent py-8"
          icon={ScrollText}
          title="No activity yet"
          description="Drafts, approvals and publishing results will show up here."
        />
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => (
            <li key={item.id} className="flex gap-3">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <div className="min-w-0">
                <p className="text-sm text-foreground">{item.message}</p>
                <p className="text-[11px] text-muted-foreground">
                  {item.actor || "System"} · {timeAgo(item.created_date)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}