import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import Field from "@/components/editor/Field";

const LIMITS = { x: 280, instagram: 2200, linkedin: 3000, facebook: 63206, tiktok: 2200, youtube: 5000 };

export default function CopyFields({ form, setForm }) {
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const limit = LIMITS[form.platform] || 2200;
  const length = (form.caption || "").length;
  const over = length > limit;

  return (
    <div className="space-y-4">
      <Field label="Headline" hint="First line that earns the scroll">
        <Input value={form.headline || ""} onChange={(event) => update("headline", event.target.value)} />
      </Field>

      <Field label="Caption" hint={`${length}/${limit}`}>
        <Textarea
          rows={8}
          value={form.caption || ""}
          onChange={(event) => update("caption", event.target.value)}
          className={over ? "border-red-500/60" : ""}
          placeholder="Write the post the way it will publish"
        />
      </Field>
      {over && <p className="text-xs text-red-300">This is longer than {form.platform} allows.</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Call to action">
          <Input value={form.cta || ""} onChange={(event) => update("cta", event.target.value)} placeholder="Call us, book a checkupâ€¦" />
        </Field>
        <Field label="Hashtags">
          <Input value={form.hashtags || ""} onChange={(event) => update("hashtags", event.target.value)} placeholder="#YourBrand #YourTopic" />
        </Field>
      </div>
    </div>
  );
}