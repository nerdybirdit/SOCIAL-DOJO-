import { useState } from "react";
import { Plus, Loader2, BrainCircuit } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import PlatformChip from "@/components/PlatformChip";
import useStudioData from "@/hooks/useStudioData";
import { PROVIDER_TYPES } from "@/lib/providerCatalog";
import ProviderCard from "@/components/integrations/ProviderCard";
import ProviderDialog from "@/components/integrations/ProviderDialog";
import MediaSettings from "@/components/integrations/MediaSettings";
import PublishingCard from "@/components/integrations/PublishingCard";
import { callFn } from "@/lib/studio";
import { useToast } from "@/components/ui/use-toast";



export default function Integrations() {
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [disconnecting, setDisconnecting] = useState("");

  const { data, loading, error, reload } = useStudioData(async () => {
    const [providersRes, settingsRes, channelsRes, mediaRes] = await Promise.allSettled([
      base44.entities.AiProvider.list("-created_date", 1000),
      base44.entities.IntegrationSettings.list(),
      base44.entities.SocialChannel.list({ limit: 1000 }),
      callFn("nbIntegrations", { action: "media_status" }),
    ]);
    if (providersRes.status === "rejected") throw providersRes.reason;
    const providerRows = providersRes.value;
    const settingsRows = settingsRes.value;
    const channelRows = channelsRes.value;
    return {
      providers: Array.isArray(providerRows) ? providerRows : providerRows?.items || [],
      settings: (Array.isArray(settingsRows) ? settingsRows[0] : settingsRows?.items?.[0]) || null,
      channels: Array.isArray(channelRows) ? channelRows : channelRows?.items || [],
      media: mediaRes.value,
    };
  }, []);

  const providers = data?.providers || [];
  const settings = data?.settings;
  const channels = data?.channels || [];

  async function disconnectChannel(channel) {
    if (!window.confirm(`Disconnect ${channel.name} (${channel.provider}) from Social Dojo?`)) return;
    setDisconnecting(channel.id);
    try {
      await callFn("nbIntegrations", { action: "disconnect_channel", id: channel.id });
      toast({ title: "Account disconnected", description: "Use Restore disconnected channels and Sync channels to reconnect it later." });
      reload();
    } catch (err) {
      toast({ title: "Could not disconnect account", description: err.message, variant: "destructive" });
    } finally { setDisconnecting(""); }
  }

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (provider) => {
    setEditing(provider);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Integrations" description="Connect the AI that writes and the publisher that schedules. Every key stays on the server." />
      <MediaSettings key={String(data?.media?.provider) + (data?.media?.account_id || "")} status={data?.media} onChanged={reload} />

      {error && <p role="alert" className="text-sm text-red-300">Could not load AI providers. {error.message}</p>}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-heading text-sm font-semibold">
              <BrainCircuit className="h-4 w-4 text-accent" /> AI providers
            </h2>
            <p className="text-[11px] text-muted-foreground">Select one Primary provider. Turning Primary on clears the previous selection. Turn Backup on for other providers to try them in Backup order if the primary fails. Each cloud service uses its own credits or billing; balances are checked in that service.</p>
          </div>
          <Button size="sm" onClick={openNew}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add provider
          </Button>
        </div>

        {loading && (
          <div className="flex items-center justify-center py-10 text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading providers…
          </div>
        )}

        {!loading && providers.length === 0 && (
          <EmptyState
            icon={BrainCircuit}
            title="No AI provider yet"
            description="Add OpenRouter, Groq or Gemini with a free key to start generating posts."
            action={<Button onClick={openNew}>Add provider</Button>}
          />
        )}

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {providers.map((provider) => (
            <ProviderCard key={provider.id} provider={provider} onEdit={openEdit} onChanged={reload} />
          ))}
          {PROVIDER_TYPES.filter((type) => !providers.some((provider) => provider.provider_type === type.value)).map((type) => (
            <article key={type.value} className="card-surface space-y-2 p-4">
              <p className="font-heading text-sm font-medium">{type.label}</p>
              <p className="text-xs text-muted-foreground">{type.hint}</p>
              <p className="text-xs text-muted-foreground">Not configured</p>
              <Button size="sm" variant="outline" onClick={() => openEdit({ provider_type: type.value, label: type.label, base_url: type.base_url, model: type.model, free_only: false, enabled: true })}>Configure</Button>
            </article>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-heading text-sm font-semibold">Publishing connections</h2>
          <p className="text-xs text-muted-foreground">Connect all your Zernio and Buffer accounts. Choose the destination for each draft in AI Studio.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <PublishingCard
            name="zernio"
            settings={settings}
            channelCount={channels.filter((channel) => channel.provider === "zernio").length}
            onChanged={reload}
          />
          <PublishingCard
            name="buffer"
            settings={settings}
            channelCount={channels.filter((channel) => channel.provider === "buffer").length}
            onChanged={reload}
          />
        </div>
      </section>

      <section className="card-surface overflow-hidden">
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-heading text-sm font-semibold">Connected channels</h2>
          <p className="text-[11px] text-muted-foreground">Disconnect individual social accounts here, or remove an entire saved publisher connection above. Disconnected channels stay excluded when you sync again.</p>
        </div>
        {channels.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No channels yet — save a key and sync.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {channels.map((channel) => (
              <div key={channel.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <PlatformChip platform={channel.platform} />
                  <span className="text-sm text-foreground">{channel.name}</span>
                  {channel.username && <span className="text-[11px] text-muted-foreground">@{channel.username}</span>}
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {channel.provider} {channel.group_name ? `· ${channel.group_name}` : ""}
                </span>
                <Button size="sm" variant="ghost" disabled={Boolean(disconnecting)} onClick={() => disconnectChannel(channel)}>
                  {disconnecting === channel.id ? "Disconnecting..." : "Disconnect"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <ProviderDialog
        key={editing?.id || editing?.provider_type || "new"}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        provider={editing}
        onSaved={() => {
          toast({ title: "Provider saved" });
          reload();
        }}
      />
    </div>
  );
}
