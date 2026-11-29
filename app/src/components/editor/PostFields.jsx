import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import Field from "@/components/editor/Field";
import { CATEGORIES, FORMATS, PLATFORM_OPTIONS, STATUSES } from "@/lib/studio";
import { STATUS_LABELS } from "@/components/StatusBadge";

export function SelectField({ value, onChange, options, placeholder, disabled = false }) {
  return (
    <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder || "Select"} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default function PostFields({ form, setForm, campaigns = [], profiles = [], channels = [], destinationsLoading = false }) {
  const profile = profiles.find((item) => item.id === form.brand_id);
  // A publishing destination belongs to the selected company profile. Keeping
  // this boundary prevents one brand from accidentally posting as another.
  const available = channels.filter((item) => profile?.channel_keys?.includes(`${item.provider}:${item.external_id}`));
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const selected = available.find((item) => item.provider === form.publish_provider && form.publish_channel_ids?.includes(item.external_id));
  const builtInCategory = CATEGORIES.some((category) => category.value === form.category);

  return (
    <div className="space-y-4">
      <Field label="Company profile">
        <select aria-label="Company profile" className="w-full rounded-md border border-border bg-background p-2 text-sm"
          value={form.brand_id || ""} disabled={destinationsLoading}
          onChange={(event) => setForm((current) => ({ ...current, brand_id: event.target.value, publish_provider: "", publish_channel_ids: [] }))}>
          <option value="">{destinationsLoading ? "Loading profiles..." : "Choose a company profile"}</option>
          {profiles.map((item) => <option key={item.id} value={item.id}>{item.company_name || "Unnamed profile"}</option>)}
        </select>
        {!destinationsLoading && !profiles.length && <p className="mt-1 text-xs text-muted-foreground">Add your company profiles in Brand Settings first.</p>}
      </Field>
      <Field label="Publishing account">
        <select aria-label="Publishing account" className="w-full rounded-md border border-border bg-background p-2 text-sm"
          value={selected?.id || ""} disabled={destinationsLoading || !profile}
          onChange={(event) => {
            const account = available.find((item) => item.id === event.target.value);
            setForm((current) => ({ ...current,
              publish_provider: account?.provider || "",
              publish_channel_ids: account ? [account.external_id] : [],
              platform: account?.platform || current.platform,
            }));
          }}>
          <option value="">Choose the account to publish to</option>
          {available.map((item) => <option key={item.id} value={item.id}>{[item.name, item.platform, item.provider, item.group_name].filter(Boolean).join(" / ")}</option>)}
        </select>
        <p className="mt-1 text-xs text-muted-foreground">{profile && !available.length
          ? "Link this company's social accounts in Brand Settings. Connect accounts in Integrations first."
          : "Choose a company account. Its platform is set automatically and saved with this draft."}</p>
      </Field>
      <Field label="Internal title">
        <Input
          value={form.title || ""}
          onChange={(event) => update("title", event.target.value)}
          placeholder="Short name only you see"
        />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Category">
          <Select
            value={builtInCategory ? form.category : "__custom"}
            onValueChange={(value) => update("category", value === "__custom" ? "" : value)}
          >
            <SelectTrigger><SelectValue placeholder="Pick a pillar" /></SelectTrigger>
            <SelectContent>
              {CATEGORIES.map((category) => <SelectItem key={category.value} value={category.value}>{category.label}</SelectItem>)}
              <SelectItem value="__custom">Add a category…</SelectItem>
            </SelectContent>
          </Select>
          {!builtInCategory && (
            <Input
              className="mt-2"
              value={form.category || ""}
              onChange={(event) => update("category", event.target.value)}
              placeholder="Type a new category"
              autoFocus
            />
          )}
        </Field>
        <Field label="Campaign">
          <SelectField
            value={form.campaign_id}
            onChange={(v) => {
              const campaign = campaigns.find((item) => item.id === v);
              setForm((current) => ({ ...current, campaign_id: v, campaign: campaign?.name || "" }));
            }}
            options={campaigns.map((item) => ({ value: item.id, label: item.name }))}
            placeholder="No campaign"
          />
        </Field>
        <Field label="Platform" hint="Set automatically from the publishing account">
          <SelectField value={form.platform} onChange={(v) => update("platform", v)} options={PLATFORM_OPTIONS} disabled={Boolean(selected)} />
        </Field>
        <Field label="Format">
          <SelectField value={form.format} onChange={(v) => update("format", v)} options={FORMATS} />
        </Field>
        <Field label="Scheduled date">
          <Input type="date" value={form.scheduled_date || ""} onChange={(event) => update("scheduled_date", event.target.value)} />
        </Field>
        <Field label="Scheduled time">
          <Input type="time" value={form.scheduled_time || ""} onChange={(event) => update("scheduled_time", event.target.value)} />
        </Field>
        <Field label="Status">
          <SelectField
            value={form.status}
            onChange={(v) => update("status", v)}
            options={STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] || status }))}
          />
        </Field>
        <Field label="Link (optional)">
          <Input value={form.link || ""} onChange={(event) => update("link", event.target.value)} placeholder="https://your-website.com" />
        </Field>
      </div>

      <Field label="Audience">
        <Input
          value={form.audience || ""}
          onChange={(event) => update("audience", event.target.value)}
          placeholder="Who this post is for"
        />
      </Field>

      <Field label="Artwork concept" hint="Used for the artwork brief">
        <Textarea
          rows={2}
          value={form.artwork_concept || ""}
          onChange={(event) => update("artwork_concept", event.target.value)}
          placeholder="What the graphic should show"
        />
      </Field>

      <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/30 px-3 py-2.5">
        <div>
          <p className="text-sm text-foreground">This post needs artwork</p>
          <p className="text-[11px] text-muted-foreground">It stays in Needs artwork until a file is attached.</p>
        </div>
        <Switch checked={form.requires_artwork !== false} onCheckedChange={(v) => update("requires_artwork", v)} />
      </div>

      <Field label="Internal notes">
        <Textarea
          rows={2}
          value={form.notes || ""}
          onChange={(event) => update("notes", event.target.value)}
          placeholder="Notes for yourself — never published"
        />
      </Field>
    </div>
  );
}
