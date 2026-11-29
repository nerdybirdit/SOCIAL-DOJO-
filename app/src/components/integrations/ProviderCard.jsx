import { useState } from "react";
import { Loader2, FlaskConical, Pencil, Trash2, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/use-toast";
import { callFn } from "@/lib/studio";

export default function ProviderCard({ provider, onEdit, onChanged }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState("");

  const run = async (action, payload = {}) => {
    setBusy(action);
    try {
      const result = await callFn("nbProviders", { action, id: provider.id, ...payload });
      if (action === "test") toast({ title: "Connection works", description: result.message });
      onChanged();
    } catch (err) {
      toast({ title: "Test failed", description: err.message, variant: "destructive" });
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (!window.confirm(`Remove ${provider.label}? Its stored key is deleted too.`)) return;
    await run("delete");
  };

  return (
    <article className="card-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-heading text-sm font-medium">
            {provider.label}
            {provider.is_primary && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">PRIMARY</span>}
            {provider.is_fallback && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">BACKUP {provider.fallback_order || 1}</span>}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {provider.provider_type} · {provider.model}
          </p>
        </div>
        <span className={`flex items-center gap-1 text-[11px] ${provider.connected ? "text-emerald-300" : "text-muted-foreground"}`}>
          {provider.connected ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
          {provider.enabled === false ? "Disabled" : provider.connected ? "Verified" : "Untested"}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
        <span className="rounded bg-secondary px-1.5 py-0.5">{provider.has_key ? `key ${provider.key_hint || "saved"}` : "no key"}</span>
        {provider.provider_type === "openrouter" && provider.free_only && <span className="rounded bg-secondary px-1.5 py-0.5">free only</span>}
        {provider.last_tested_at && <span className="rounded bg-secondary px-1.5 py-0.5">tested {new Date(provider.last_tested_at).toLocaleDateString()}</span>}
      </div>
      {provider.cost_note && <p className="mt-2 text-[11px] text-muted-foreground">{provider.cost_note}</p>}
      {provider.test_message && <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">“{provider.test_message}”</p>}

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" onClick={() => run("test")} disabled={Boolean(busy)}>
          {busy === "test" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="mr-1 h-3.5 w-3.5" />} Test
        </Button>

        <label className="flex items-center gap-2 text-xs">
          <Switch aria-label={"Use " + provider.label + " as primary"} checked={Boolean(provider.is_primary)}
            disabled={Boolean(busy)}
            onCheckedChange={(value) => run(value ? "set_primary" : "clear_primary")} />
          Primary
        </label>
        <label className="flex items-center gap-2 text-xs">
          <Switch aria-label={"Use " + provider.label + " as backup"} checked={Boolean(provider.is_fallback)}
            disabled={Boolean(busy)}
            onCheckedChange={(value) => run(value ? "set_fallback" : "remove_backup")} />
          Use as backup
        </label>
        {provider.is_fallback && <>
          <label className="text-xs">Backup order <input aria-label="Backup order" type="number" min="1" className="w-14 rounded border bg-background p-1"
            defaultValue={provider.fallback_order || 1} onBlur={(e) => { const order = Number(e.target.value); if (Number.isInteger(order) && order > 0 && order !== (provider.fallback_order || 1)) run("set_backup_order", { order }); }} /></label>
        </>}
        <Button size="sm" variant="ghost" onClick={() => run("set_enabled", { enabled: provider.enabled === false })} disabled={Boolean(busy)}>
          {provider.enabled === false ? "Enable" : "Disable"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onEdit(provider)}>
          <Pencil className="mr-1 h-3.5 w-3.5" /> Configure
        </Button>
        <Button size="sm" variant="ghost" onClick={remove} disabled={Boolean(busy)}>
          <Trash2 className="mr-1 h-3.5 w-3.5 text-red-300" />
        </Button>
      </div>
    </article>
  );
}