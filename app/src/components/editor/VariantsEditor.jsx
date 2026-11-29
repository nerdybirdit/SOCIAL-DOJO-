import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PLATFORM_OPTIONS, labelFor } from "@/lib/studio";

export default function VariantsEditor({ variants = [], onChange, primaryPlatform }) {
  const available = PLATFORM_OPTIONS.filter(
    (option) => option.value !== primaryPlatform && !variants.some((v) => v.platform === option.value)
  );

  const add = (platform) => onChange([...variants, { platform, caption: "", hashtags: "", cta: "" }]);
  const update = (index, patch) =>
    onChange(variants.map((variant, i) => (i === index ? { ...variant, ...patch } : variant)));
  const remove = (index) => onChange(variants.filter((_, i) => i !== index));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="label-xs">Platform variants</p>
        {available.length > 0 && (
          <Select value="" onValueChange={add}>
            <SelectTrigger className="h-8 w-[168px] text-xs">
              <SelectValue placeholder="Add a variant" />
            </SelectTrigger>
            <SelectContent>
              {available.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {variants.length === 0 && (
        <p className="rounded-xl border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
          Optional: tailor the copy per platform. The main caption is used everywhere else.
        </p>
      )}

      {variants.map((variant, index) => (
        <div key={variant.platform} className="rounded-xl border border-border bg-secondary/30 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
              <Plus className="h-3 w-3" /> {labelFor(PLATFORM_OPTIONS, variant.platform)}
            </span>
            <Button type="button" size="icon" variant="ghost" onClick={() => remove(index)}>
              <Trash2 className="h-3.5 w-3.5 text-red-300" />
            </Button>
          </div>
          <Textarea
            rows={3}
            value={variant.caption || ""}
            onChange={(event) => update(index, { caption: event.target.value })}
            placeholder="Caption for this platform"
            className="mb-2"
          />
          <Input
            value={variant.hashtags || ""}
            onChange={(event) => update(index, { hashtags: event.target.value })}
            placeholder="#hashtags for this platform"
          />
        </div>
      ))}
    </div>
  );
}