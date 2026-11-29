import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { callFn } from "@/lib/studio";

import { PROVIDER_TYPES } from "@/lib/providerCatalog";
export { PROVIDER_TYPES };

const EMPTY = { provider_type: "openrouter", label: "", base_url: "", model: "", api_key: "", free_only: false, enabled: true, fallback_order: 1, account_id: "", cost_note: "", notes: "" };

export default function ProviderDialog({ open, onOpenChange, provider, onSaved }) {
  const [form, setForm] = useState({ ...EMPTY, ...(provider || {}) });
  const [models, setModels] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const set = (patch) => setForm((current) => ({ ...current, ...patch }));

  const loadModels = async () => {
    setBusy("models");
    setError("");
    try {
      const result = await callFn("nbProviders", {
        action: "models",
        id: provider?.id,
        provider_type: form.provider_type,
        base_url: form.base_url,
        account_id: form.account_id,
        api_key: form.api_key || undefined,
      });
      setModels(result.models || []);
      if (!result.models?.length) setError("No models returned. Check the key and base URL.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    setBusy("save");
    setError("");
    try {
      const result = await callFn("nbProviders", {
        action: "save",
        id: provider?.id,
        provider_type: form.provider_type,
        label: form.label,
        base_url: form.base_url,
        account_id: form.account_id,
        model: form.model,
        api_key: form.api_key || undefined,
        free_only: form.free_only,
        enabled: form.enabled,
        fallback_order: form.fallback_order,
        generation_order: form.generation_order,
        cost_note: form.cost_note,
        notes: form.notes,
      });
      if (!result.provider?.id) throw new Error("The server did not confirm the provider was saved.");
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{provider?.id ? "Edit AI provider" : "Add AI provider"}</DialogTitle>
          <DialogDescription>Keys are stored encrypted on the server and never sent back to the browser.</DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
          <div>
            <p className="label-xs mb-1.5">Provider</p>
            <Select value={form.provider_type} onValueChange={(value) => { const choice = PROVIDER_TYPES.find((item) => item.value === value); set({ provider_type: value, base_url: choice.base_url, model: choice.model, free_only: false }); setModels([]); setError(""); }}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROVIDER_TYPES.map((type) => (
                  <SelectItem key={type.value} value={type.value}>
                    {type.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {PROVIDER_TYPES.find((type) => type.value === form.provider_type)?.hint}
            </p>
          </div>

          {form.provider_type === "ollama" && (
            <div className="rounded-lg border border-accent/30 bg-accent/5 p-3 text-[11px] leading-relaxed text-muted-foreground">
              <p className="font-medium text-foreground">Connecting to Ollama</p>
              <p className="mt-1">For the local app, use http://127.0.0.1:11434/v1. For a hosted app, use an Ollama URL the hosted server can reach.</p>
            </div>
          )}

          {form.provider_type === "cloudflare" && <Input aria-label="Cloudflare Account ID" placeholder="Cloudflare Account ID" value={form.account_id || ""} onChange={(e) => set({ account_id: e.target.value })} />}
          <p className="text-xs text-muted-foreground">Cloud providers use your account credits or billing. Test generation sends a small real request. Available balances are managed by each provider.</p>
          <Input placeholder="Label (how it appears in the studio)" value={form.label} onChange={(e) => set({ label: e.target.value })} />
          <Input
            placeholder={form.provider_type === "ollama" ? "http://127.0.0.1:11434/v1" : "Base URL (leave empty for the default)"}
            value={form.base_url}
            onChange={(e) => set({ base_url: e.target.value })}
          />
          <Input
            type="password"
            placeholder={
              form.provider_type === "ollama"
                ? "Bearer token (optional — leave empty for plain Ollama)"
                : provider?.has_key
                  ? "Replace API key (leave empty to keep it)"
                  : "API key"
            }
            value={form.api_key}
            onChange={(e) => set({ api_key: e.target.value })}
          />

          <div>
            <p className="label-xs mb-1.5">Model</p>
            <div className="flex gap-2">
              <Input placeholder={PROVIDER_TYPES.find((type) => type.value === form.provider_type)?.model || "Choose Fetch or enter the provider model ID"} value={form.model} onChange={(e) => set({ model: e.target.value })} />
              <Button variant="outline" onClick={loadModels} disabled={busy === "models"}>
                {busy === "models" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Fetch"}
              </Button>
            </div>
            {models.length > 0 && (
              <div className="scrollbar-thin mt-2 max-h-40 overflow-y-auto rounded-lg border border-border">
                {models.map((model) => (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => set({ model: model.id })}
                    className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-secondary/60"
                  >
                    <span className="truncate">{model.id}</span>
                    {model.free && <span className="shrink-0 text-emerald-300">free</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {form.provider_type === "openrouter" && <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
            <div>
              <p className="text-sm text-foreground">Free models only</p>
              <p className="text-[11px] text-muted-foreground">Only allows OpenRouter :free models or openrouter/free.</p>
            </div>
            <Switch checked={form.free_only !== false} onCheckedChange={(value) => set({ free_only: value })} />
          </div>

          }
          <Input placeholder="Cost note (optional)" value={form.cost_note} onChange={(e) => set({ cost_note: e.target.value })} />
          <Textarea rows={2} placeholder="Notes (optional)" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />

          {error && <p className="text-sm text-red-300">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={Boolean(busy)}>
            {busy === "save" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Save provider
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}