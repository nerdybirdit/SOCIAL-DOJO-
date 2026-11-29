import { Link } from "react-router-dom";
import { CheckCircle2, AlertTriangle } from "lucide-react";

const TILES = [
  { key: "awaiting", label: "Awaiting approval", to: "/approvals", tone: "text-primary" },
  { key: "artwork", label: "Missing artwork", to: "/studio", tone: "text-accent" },
  { key: "upcoming", label: "Upcoming posts", to: "/calendar", tone: "text-sky-300" },
  { key: "failed", label: "Failed publishing", to: "/publishing", tone: "text-red-300" },
];

export default function ActiveProviderCard({ provider, stats }) {
  return (
    <section className="card-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label-xs">Active AI provider</p>
          <p className="mt-1 font-heading text-lg font-semibold">
            {provider ? provider.label : "No provider configured"}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {provider ? [provider.provider_type, provider.model].filter(Boolean).join(" · ") : "Add a free provider to start drafting"}
          </p>
        </div>
        {provider?.connected ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> connected
          </span>
        ) : provider ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-500/40 bg-yellow-500/10 px-2.5 py-1 text-[11px] font-medium text-yellow-300">
            <AlertTriangle className="h-3.5 w-3.5" /> untested
          </span>
        ) : (
          <Link to="/integrations" className="text-[11px] text-primary underline">
            Set one up
          </Link>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TILES.map((tile) => (
          <Link
            key={tile.key}
            to={tile.to}
            className="rounded-xl border border-border bg-secondary/30 px-3 py-2.5 transition-colors hover:border-primary/40 hover:bg-secondary/60"
          >
            <p className={`font-heading text-xl font-semibold ${tile.tone}`}>{stats?.[tile.key] ?? 0}</p>
            <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground">{tile.label}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}