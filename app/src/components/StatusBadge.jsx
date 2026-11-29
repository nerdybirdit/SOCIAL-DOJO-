import { cn } from "@/lib/utils";

const STYLES = {
  idea: "bg-zinc-500/12 text-zinc-300 border-zinc-500/30",
  draft: "bg-zinc-500/12 text-zinc-300 border-zinc-500/30",
  needs_artwork: "bg-violet-500/12 text-violet-300 border-violet-500/35",
  ready_for_review: "bg-blue-500/12 text-blue-300 border-blue-500/35",
  changes_requested: "bg-orange-500/12 text-orange-300 border-orange-500/35",
  approved: "bg-emerald-500/12 text-emerald-300 border-emerald-500/35",
  queued: "bg-amber-500/12 text-amber-300 border-amber-500/35",
  scheduled: "bg-primary/12 text-primary border-primary/40",
  publishing: "bg-amber-500/12 text-amber-300 border-amber-500/35",
  published: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  failed: "bg-red-500/12 text-red-300 border-red-500/35",
  archived: "bg-zinc-600/10 text-zinc-400 border-zinc-600/30",
};

const LABELS = {
  idea: "Idea",
  draft: "Draft",
  needs_artwork: "Needs artwork",
  ready_for_review: "Ready for review",
  changes_requested: "Changes requested",
  approved: "Approved",
  queued: "Queued for publisher",
  scheduled: "Scheduled",
  publishing: "Publishing",
  published: "Published",
  failed: "Failed",
  archived: "Archived",
};

export const STATUS_LABELS = LABELS;

export default function StatusBadge({ status, className }) {
  const key = status || "draft";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        STYLES[key] || STYLES.draft,
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {LABELS[key] || key}
    </span>
  );
}