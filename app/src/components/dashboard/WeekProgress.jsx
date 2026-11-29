import { cn } from "@/lib/utils";

export default function WeekProgress({ rows = [], title = "This week's progress" }) {
  return (
    <section className="card-surface p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="font-heading text-base font-semibold">{title}</h2>
        <span className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Pipeline</span>
      </div>
      <div className="mt-5 space-y-4">
        {rows.length === 0 && (
          <p className="text-sm text-muted-foreground">Nothing planned for this week yet.</p>
        )}
        {rows.map((row) => {
          const pct = row.total > 0 ? Math.round((row.value / row.total) * 100) : 0;
          return (
            <div key={row.label}>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{row.label}</span>
                <span className="font-medium tabular-nums text-foreground">
                  {row.value}
                  <span className="text-muted-foreground">/{row.total}</span>
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className={cn("h-full rounded-full transition-all duration-700", row.className)}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}