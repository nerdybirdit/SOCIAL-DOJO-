import { useState } from "react";
import { Loader2, ScrollText } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import useStudioData from "@/hooks/useStudioData";
import { cn } from "@/lib/utils";

const LEVELS = [
  { value: "all", label: "All levels" },
  { value: "info", label: "Info" },
  { value: "success", label: "Success" },
  { value: "warning", label: "Warnings" },
  { value: "error", label: "Errors" },
];

const DOT = { info: "bg-zinc-400", success: "bg-emerald-400", warning: "bg-amber-400", error: "bg-red-400" };

export default function ActivityLog() {
  const [level, setLevel] = useState("all");
  const [search, setSearch] = useState("");

  const { data, loading } = useStudioData(async () => {
    const result = await base44.entities.ActivityLog.list({ sort: "-created_date", limit: 150 });
    return Array.isArray(result) ? result : result.items || [];
  }, []);

  const rows = (data || []).filter((row) => {
    if (level !== "all" && row.level !== level) return false;
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return `${row.action} ${row.message} ${row.actor || ""}`.toLowerCase().includes(term);
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Activity Log" description="Every save, approval, test and submission attempt, newest first.">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Filter by action or actor"
          className="w-[190px]"
        />
        <Select value={level} onValueChange={setLevel}>
          <SelectTrigger className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LEVELS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </PageHeader>

      {loading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading activity…
        </div>
      )}

      {!loading && rows.length === 0 && (
        <EmptyState icon={ScrollText} title="Nothing logged yet" description="Actions across the studio will show up here." />
      )}

      <div className="card-surface divide-y divide-border overflow-hidden">
        {rows.map((row) => (
          <div key={row.id} className="flex flex-wrap items-start gap-3 px-4 py-2.5">
            <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", DOT[row.level] || "bg-zinc-500")} />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-foreground">{row.message}</p>
              <p className="text-[11px] text-muted-foreground">
                {row.action}
                {row.entity_type ? ` · ${row.entity_type}` : ""}
                {row.actor ? ` · ${row.actor}` : ""}
              </p>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {row.created_date ? new Date(row.created_date).toLocaleString() : ""}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}