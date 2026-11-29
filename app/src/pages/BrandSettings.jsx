import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import PageHeader from "@/components/PageHeader";
import { DAYS } from "@/lib/studio";
import { useToast } from "@/components/ui/use-toast";

const FIELDS = [
  ["facebook_url", "Facebook page URL", "input"],
  ["instagram_url", "Instagram profile URL", "input"],
  ["facebook_content_notes", "Facebook content instructions", "textarea"],
  ["instagram_content_notes", "Instagram content instructions", "textarea"],
  ["epk_url", "Electronic press kit (EPK) URL", "input"],
  ["soundcloud_url", "SoundCloud URL", "input"],
  ["linktree_url", "Linktree URL", "input"],
  ["booking_email", "Booking email", "input"],
  ["representation", "Representation", "input"],

  ["company_name", "Company name", "input"],
  ["tagline", "Tagline", "input"],
  ["about", "About the business", "textarea"],
  ["brand_voice", "Brand voice", "textarea"],
  ["art_style", "Default photo and artwork style", "textarea"],
  ["facebook_art_style", "Facebook artwork style", "textarea"],
  ["instagram_art_style", "Instagram artwork style", "textarea"],
  ["target_audience", "Target audience", "textarea"],
  ["default_hashtags", "Default hashtags", "textarea"],
  ["avoid_words", "Words to avoid", "textarea"],
  ["services", "Services (comma separated)", "input"],
  ["content_categories", "Content pillars (comma separated)", "input"],
  ["timezone", "Timezone", "input"],
  ["website", "Website", "input"],
  ["email", "Contact email", "input"],
  ["phone", "Phone", "input"],
  ["location", "Location", "input"],
  ["logo_url", "Logo URL", "input"],
  ["mascot_url", "Mascot URL", "input"],
];

const ARRAYS = ["services", "content_categories"];

export default function BrandSettings() {
  const { toast } = useToast();
  const [record, setRecord] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [channels, setChannels] = useState([]);
  const [platform, setPlatform] = useState("facebook");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function chooseProfile(row) {
    setRecord(row || null);
    setPlatform("facebook");
    const base = row || { company_name: "", default_post_count: 6, timezone: "America/Los_Angeles", default_times: [], default_days: [], channel_keys: [] };
    setForm({
      ...base,
      services: (base.services || []).join(", "),
      content_categories: (base.content_categories || []).join(", "),
      default_times: (base.default_times || []).join(", "),
    });
  }

  useEffect(() => {
    Promise.all([base44.entities.BrandSettings.list("-created_date", 1000), base44.entities.SocialChannel.list("name", 1000)])
      .then(([brands, accounts]) => {
        const rows = Array.isArray(brands) ? brands : brands?.items || [];
        setProfiles(rows);
        setChannels(Array.isArray(accounts) ? accounts : accounts?.items || []);
        chooseProfile(rows[0]);
      }).catch((err) => setError(err.message));
  }, []);

  const set = (patch) => setForm((current) => ({ ...current, ...patch }));

  const toggleDay = (day) => {
    const current = (form.default_days || []).includes(day)
      ? form.default_days.filter((item) => item !== day)
      : [...(form.default_days || []), day];
    set({ default_days: current });
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const payload = {};
      FIELDS.forEach(([key]) => {
        if (ARRAYS.includes(key)) {
          payload[key] = String(form[key] || "")
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);
        } else {
          payload[key] = form[key] || "";
        }
      });
      payload.default_post_count = Number(form.default_post_count) || 0;
      payload.default_times = String(form.default_times || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      payload.default_days = form.default_days || [];
      payload.channel_keys = form.channel_keys || [];
      if (!payload.company_name.trim()) throw new Error("Enter a company name.");


      const saved = record
        ? await base44.entities.BrandSettings.update(record.id, payload)
        : await base44.entities.BrandSettings.create(payload);
      for (const other of profiles.filter((profile) => profile.id !== saved.id)) {
        const remaining = (other.channel_keys || []).filter((key) => !payload.channel_keys.includes(key));
        if (remaining.length !== (other.channel_keys || []).length) await base44.entities.BrandSettings.update(other.id, { channel_keys: remaining });
      }
      setRecord(saved);
      const refreshed = await base44.entities.BrandSettings.list("-created_date", 1000);
      setProfiles(Array.isArray(refreshed) ? refreshed : refreshed?.items || []);
      toast({ title: "Brand saved", description: "AI prompts now use these details." });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading brand settings…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Brand Settings" description="Manage the brand details AI uses to write and generate content. Only admins can save changes.">
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />} Save brand
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Company profile
          <select className="mt-1 block rounded-md border border-border bg-background p-2" value={record?.id || "new"} disabled={saving}
            onChange={(event) => chooseProfile(profiles.find((profile) => profile.id === event.target.value))}>
            <option value="new">New company</option>
            {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.company_name || "Unnamed company"}</option>)}
          </select>
        </label>
        <Button variant="outline" disabled={saving} onClick={() => chooseProfile(null)}>Add company</Button>
      </div>
      <div role="tablist" aria-label="Company social platform" className="flex flex-wrap gap-2">
        {["facebook", "instagram", ...(channels.some((channel) => !["facebook", "instagram"].includes(channel.platform)) ? ["other"] : [])].map((value) =>
          <Button key={value} role="tab" aria-selected={platform === value} variant={platform === value ? "default" : "outline"}
            disabled={saving} onClick={() => setPlatform(value)}>
            {value === "facebook" ? "Facebook" : value === "instagram" ? "Instagram" : "Other accounts"}
          </Button>)}
      </div>
      <section role="tabpanel" aria-label={platform === "facebook" ? "Facebook settings" : platform === "instagram" ? "Instagram settings" : "Other social settings"} className="card-surface space-y-4 p-4">
        <h2 className="font-heading text-base font-semibold">{record?.company_name || form.company_name || "New company"} · {platform === "facebook" ? "Facebook" : platform === "instagram" ? "Instagram" : "Other accounts"}</h2>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">Connected accounts for this company</legend>
          {channels.filter((channel) => (platform === "other" ? !["facebook", "instagram"].includes(channel.platform) : channel.platform === platform) &&
            (form.channel_keys || []).includes(channel.provider + ":" + channel.external_id)).map((channel) => {
            const key = channel.provider + ":" + channel.external_id;
            return <div key={channel.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3">
              <div>
                <p className="text-sm font-medium">{channel.name}</p>
                <p className="text-xs text-muted-foreground">{[channel.username ? "@" + channel.username : "", channel.provider, channel.group_name].filter(Boolean).join(" · ")}</p>
              </div>
              <Button type="button" size="sm" variant="ghost" disabled={saving}
                onClick={() => set({ channel_keys: (form.channel_keys || []).filter((item) => item !== key) })}>Remove from company</Button>
            </div>
          })}
          {!channels.some((channel) => (platform === "other" ? !["facebook", "instagram"].includes(channel.platform) : channel.platform === platform) &&
            (form.channel_keys || []).includes(channel.provider + ":" + channel.external_id)) &&
            <p className="text-sm text-muted-foreground">No account selected for this company on this platform.</p>}
          <label className="block text-sm">Add account
            <select className="mt-1 block w-full rounded-md border border-border bg-background p-2" value="" disabled={saving}
              onChange={(event) => { if (event.target.value) set({ channel_keys: [...(form.channel_keys || []), event.target.value] }); }}>
              <option value="">Choose a connected account</option>
              {channels.filter((channel) => (platform === "other" ? !["facebook", "instagram"].includes(channel.platform) : channel.platform === platform) &&
                !(form.channel_keys || []).includes(channel.provider + ":" + channel.external_id)).map((channel) => {
                const key = channel.provider + ":" + channel.external_id;
                const owner = profiles.find((profile) => profile.id !== record?.id && (profile.channel_keys || []).includes(key));
                return <option key={channel.id} value={key}>
                  {[channel.name, channel.provider, owner ? "Currently " + owner.company_name : "Unassigned"].join(" · ")}
                </option>;
              })}
            </select>
          </label>
          <p className="text-xs text-muted-foreground">Choose accounts connected in Integrations. Save brand to apply account assignments.</p>
        </fieldset>
        {platform !== "other" && <>
          <label className="block text-sm">{platform === "facebook" ? "Facebook page URL" : "Instagram profile URL"}
            <Input className="mt-1" value={form[platform + "_url"] || ""} disabled={saving}
              onChange={(event) => set({ [platform + "_url"]: event.target.value })} />
          </label>
          <label className="block text-sm">{platform === "facebook" ? "Facebook content instructions" : "Instagram content instructions"}
            <Textarea className="mt-1" rows={3} value={form[platform + "_content_notes"] || ""} disabled={saving}
              onChange={(event) => set({ [platform + "_content_notes"]: event.target.value })} />
          </label>
        </>}
        {platform !== "other" && <label className="block text-sm">
          {platform === "facebook" ? "Facebook artwork style" : "Instagram artwork style"}
          <Textarea className="mt-1" rows={4} value={form[platform + "_art_style"] || ""} disabled={saving}
            onChange={(event) => set({ [platform + "_art_style"]: event.target.value })} />
          <span className="text-xs text-muted-foreground">Applies to this company's selected platform. Leave blank to use the default photo and artwork style.</span>
        </label>}
      </section>

      {error && <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {FIELDS.filter(([key]) => !["facebook_art_style", "instagram_art_style", "facebook_url", "instagram_url", "facebook_content_notes", "instagram_content_notes"].includes(key)).map(([key, label, type]) => (
          <div key={key} className={type === "textarea" ? "xl:col-span-1" : ""}>
            <p className="label-xs mb-1.5">{label}</p>
            {type === "textarea" ? (
              <Textarea rows={key === "about" ? 5 : 3} value={form[key] || ""} onChange={(event) => set({ [key]: event.target.value })} />
            ) : (
              <Input value={form[key] || ""} onChange={(event) => set({ [key]: event.target.value })} />
            )}
          </div>
        ))}
      </div>

      <div className="card-surface space-y-4 p-5">
        <h2 className="font-heading text-sm font-semibold">Default week</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="label-xs mb-1.5">Posts per week</p>
            <Input
              type="number"
              min={1}
              max={21}
              value={form.default_post_count ?? 6}
              onChange={(event) => set({ default_post_count: event.target.value })}
            />
          </div>
          <div>
            <p className="label-xs mb-1.5">Posting times (comma separated)</p>
            <Input value={form.default_times || ""} onChange={(event) => set({ default_times: event.target.value })} placeholder="09:30, 12:30, 17:30" />
          </div>
        </div>
        <div>
          <p className="label-xs mb-1.5">Posting days</p>
          <div className="flex flex-wrap gap-1.5">
            {DAYS.map((day) => {
              const on = (form.default_days || []).includes(day.value);
              return (
                <button
                  key={day.value}
                  type="button"
                  onClick={() => toggleDay(day.value)}
                  className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                    on ? "border-primary/50 bg-primary/15 text-primary" : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {day.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}