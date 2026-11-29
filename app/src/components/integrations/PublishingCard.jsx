import { useState } from "react";
import { Loader2, FlaskConical, RefreshCw, Unplug, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { callFn } from "@/lib/studio";

const META = {
  zernio: { label: "Zernio", prefix: "zernio", placeholder: "https://zernio.com/api/v1", note: "Zernio API key from your account settings." },
  buffer: { label: "Buffer", prefix: "buffer", placeholder: "https://api.buffer.com", note: "Buffer personal API key." },
};

export default function PublishingCard({ name, settings, channelCount, onChanged }) {
  const { toast } = useToast();
  const meta = META[name];
  const p = meta.prefix;
  const [baseUrl, setBaseUrl] = useState(settings?.[`${p}_base_url`] || meta.placeholder);
  const [accountName, setAccountName] = useState("");
  const [additionalKey, setAdditionalKey] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [keySaved, setKeySaved] = useState(false);

  const connected = settings?.[`${p}_connected`];
  const hasKey = keySaved || settings?.[`${p}_has_key`];

  const run = async (action, payload = {}, successMessage) => {
    setBusy(action);
    setError("");
    try {
      const result = await callFn("nbIntegrations", { action, ...payload });
      if (action === "save_zernio" || action === "save_buffer") {
        if (action === "save_zernio" && result.key_saved !== true) throw new Error("The server did not confirm the key was saved.");
        setKeySaved(true);
      }
      if (action === "save_" + p || action === "add_" + p + "_account") {
        try {
          const synced = await callFn("nbIntegrations", { action: "sync_channels", provider: p });
          result.count = synced.count;
          result.message = String(synced.count) + " social channels synced";
        } catch (syncError) {
          onChanged();
          throw new Error("Credentials saved, but channels could not sync. " + syncError.message);
        }
      }
      if (action === "test_connections" && result.ok === false) { onChanged(); throw new Error(result.message); }
      if (action === "disconnect") setKeySaved(false);
      if (successMessage) toast({ title: successMessage, description: result.message || `${result.count ?? ""} channels` });
      if (action === `add_${p}_account`) { setAccountName(""); setAdditionalKey(""); }
      setApiKey("");
      onChanged();
    } catch (err) {
      setError(err.message);
      toast({ title: `${meta.label}: ${action.replace(/_/g, " ")} failed`, description: err.message, variant: "destructive" });
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="card-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-heading text-sm font-medium">{meta.label}</p>
          <p className="text-[11px] text-muted-foreground">
            {connected ? `Connected · ${channelCount} channel${channelCount === 1 ? "" : "s"}` : hasKey ? "Key saved, not verified" : "Not configured"}
          </p>
        </div>
        <span className={`flex items-center gap-1 text-[11px] ${connected ? "text-emerald-300" : "text-muted-foreground"}`}>
          {connected ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
          {connected ? "Live" : "Offline"}
        </span>
      </div>

      <div className="mt-3 space-y-2">
        <Input aria-label="API base URL" readOnly={p === "zernio"} placeholder={meta.placeholder} value={p === "zernio" ? meta.placeholder : baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
        <Input
          type="password"
          placeholder={hasKey ? "Replace API key (stored encrypted)" : meta.note}
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
        />
      </div>

      {(
        <div className="mt-4 space-y-2 border-t border-border pt-3">
          <p className="text-sm font-medium">Saved {meta.label} connections</p>
          {hasKey && <div className="flex items-center justify-between gap-2">
            <span className="text-xs">Primary {meta.label} account</span>
            <Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => {
              if (window.confirm(`Disconnect the primary ${meta.label} connection and its channels from Social Dojo?`)) run("disconnect", { provider: p }, "Primary account disconnected");
            }}>Disconnect</Button>
          </div>}
          <p className="text-xs text-muted-foreground">Each connection stores its own API key. Disconnect it to remove its key and channels from Social Dojo. Other saved connections stay available.</p>
          <p className="text-sm font-medium">Add another {meta.label} account</p>
          {(settings?.[`${p}_accounts`] || []).map((account) => (
            <div key={account.scope} className="flex items-center justify-between gap-2">
              <span className="text-xs">{account.label}</span>
              <Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => {
                if (window.confirm(`Remove ${account.label} from Social Dojo?`)) {
                  run("remove_publisher_account", { provider: p, scope: account.scope }, "Account removed");
                }
              }}>Disconnect</Button>
            </div>
          ))}
          <Input aria-label={`${meta.label} account name`} placeholder="Account name" value={accountName}
            onChange={(event) => setAccountName(event.target.value)} />
          <Input aria-label={`Additional ${meta.label} API key`} type="password" placeholder="API key for this account"
            value={additionalKey} onChange={(event) => setAdditionalKey(event.target.value)} />
          <Button size="sm" variant="outline" disabled={Boolean(busy) || !accountName.trim() || !additionalKey.trim()}
            onClick={() => run(`add_${p}_account`, { label: accountName, api_key: additionalKey }, `${meta.label} account added`)}>
            Add {meta.label} account
          </Button>
        </div>
      )}

      {(settings?.disconnected_channel_ids || []).some((id) => id.startsWith(p + ":")) && <Button size="sm" variant="outline" disabled={Boolean(busy)}
        onClick={() => run("restore_channels", { provider: p }, "Channels ready to reconnect")}>Restore disconnected channels</Button>}
      {settings?.[`${p}_test_message`] && (
        <p className="mt-2 text-[11px] text-muted-foreground">“{settings[`${p}_test_message`]}”</p>
      )}
      {error && <p className="mt-2 text-[11px] text-red-300">{error}</p>}

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Button size="sm" onClick={() => run(`save_${p}`, { base_url: baseUrl, api_key: apiKey || undefined }, "Credentials saved")} disabled={Boolean(busy)}>
          {busy === `save_${p}` && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />} Save
        </Button>
        <Button size="sm" variant="outline" onClick={() => run("test_connections", { provider: p }, "Connection checks finished")} disabled={Boolean(busy)}>
          {busy === "test_connections" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="mr-1 h-3.5 w-3.5" />} Test all connections
        </Button>
        {p === "zernio" && (
          <Button asChild size="sm" variant="outline">
            <a href="https://zernio.com/dashboard" target="_blank" rel="noopener noreferrer">Add channels in Zernio</a>
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => run("sync_channels", { provider: p }, "Channels synced")} disabled={Boolean(busy)}>
          {busy === "sync_channels" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1 h-3.5 w-3.5" />} Sync channels
        </Button>
        {(hasKey || connected) && (
          <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`Disconnect the primary ${meta.label} account from Social Dojo?`)) run("disconnect", { provider: p }, "Disconnected"); }} disabled={Boolean(busy)}>
            <Unplug className="mr-1 h-3.5 w-3.5" /> Disconnect primary
          </Button>
        )}
      </div>
    </div>
  );
}