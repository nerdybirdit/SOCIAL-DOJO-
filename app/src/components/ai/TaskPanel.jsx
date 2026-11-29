import {
  Lightbulb,
  Megaphone,
  PencilLine,
  TrendingUp,
  Clapperboard,
  Repeat,
  ClipboardCheck,
  Compass,
} from "lucide-react";

export const AI_TASKS = [
  { key: "ideas", label: "Suggest 10 content ideas", icon: Lightbulb, mode: "ideas", preset: { count: 10 } },
  { key: "campaign", label: "Create a campaign", icon: Megaphone, mode: "campaign", preset: { count: 3 } },
  { key: "rewrite", label: "Rewrite a caption", icon: PencilLine, mode: "rewrite" },
  { key: "engagement", label: "Improve engagement", icon: TrendingUp, mode: "rewrite", preset: { tone: "more engaging: stronger hook, more replies and saves" } },
  { key: "script", label: "Create a video script", icon: Clapperboard, mode: "script" },
  { key: "repurpose", label: "Repurpose a published post", icon: Repeat, mode: "repurpose" },
  { key: "review", label: "Review the content calendar", icon: ClipboardCheck, mode: "review" },
  { key: "strategy", label: "Suggest next week's strategy", icon: Compass, mode: "planner" },
];

export default function TaskPanel({ onSelect }) {
  return (
    <section className="card-surface p-5">
      <h2 className="font-heading text-base font-semibold">AI tasks</h2>
      <p className="text-xs text-muted-foreground">Everything here drafts or advises. Nothing sends.</p>
      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {AI_TASKS.map((task) => {
          const Icon = task.icon;
          return (
            <button
              key={task.key}
              type="button"
              onClick={() => onSelect(task)}
              className="flex flex-col items-start gap-2 rounded-xl border border-border bg-secondary/30 p-3 text-left transition-colors hover:border-primary/40 hover:bg-secondary/70"
            >
              <Icon className="h-4 w-4 text-primary" />
              <span className="text-xs font-medium leading-snug text-foreground">{task.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}