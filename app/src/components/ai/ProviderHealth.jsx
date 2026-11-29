import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

const TONE = {
  green: "bg-emerald-500/15 text-emerald-300",
  yellow: "bg-yellow-500/15 text-yellow-300",
  purple: "bg-accent/15 text-accent",
  gray: "bg-secondary text-muted-foreground",
};

function statusFor(provider) {
  if (provider.provider_type !== "ollama" && !provider.has_key) return { label: "needs key", tone: "gray" };
  if (provider.connected) return { label: "connected", tone: "green" };
  if (provider.is_primary) return { label: "primary", tone: "yellow" };
  if (provider.is_fallback) return { label: "fallback", tone: "purple" };
  return { label: "untested", tone: "gray" };
}

export default function ProviderHealth({ providers }) {
  return (
    <section className="card-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-heading text-sm font-semibold">Provider health</h2>
        <Link to="/integrations" className="flex items-center gap-1 text-[11px] text-primary hover:underline">
          Manage <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>

      {providers.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">No providers yet. Add a free one to go live.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {providers.map((provider) => {
            const status = statusFor(provider);
            return (
              <li key={provider.id} className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium">{provider.label}</p>
                  <p className="truncate text-[10px] text-muted-foreground">{provider.model || provider.provider_type}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${TONE[status.tone]}`}>
                  {status.label}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}