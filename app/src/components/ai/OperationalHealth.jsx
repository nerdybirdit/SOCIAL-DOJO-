import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export default function OperationalHealth({ stats, bufferKey }) {
  const rows = [
    { label: "Posts awaiting approval", value: stats?.awaiting ?? 0 },
    { label: "Posts needing artwork", value: stats?.artwork ?? 0 },
    { label: "Upcoming scheduled posts", value: stats?.upcoming ?? 0 },
    { label: "Failed publishing", value: stats?.failed ?? 0 },
  ];

  return (
    <section className="card-surface p-4">
      <h2 className="font-heading text-sm font-semibold">Operational health</h2>
      <ul className="mt-3 space-y-1.5">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{row.label}</span>
            <span className="font-heading font-semibold">{row.value}</span>
          </li>
        ))}
        <li className="flex items-center justify-between gap-2 border-t border-border pt-1.5 text-xs">
          <span className="text-muted-foreground">Buffer API key</span>
          <span className={bufferKey ? "text-emerald-300" : "text-yellow-300"}>{bufferKey ? "saved" : "not set"}</span>
        </li>
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline">
          <Link to="/approvals">Approval queue</Link>
        </Button>
        <Button asChild size="sm" variant="ghost">
          <Link to="/publishing">Publishing</Link>
        </Button>
      </div>
    </section>
  );
}