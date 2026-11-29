import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { callFn } from "@/lib/studio";

export default function MetricsDialog({ post, onOpenChange, onSaved }) {
  const [form, setForm] = useState({
    reach: post?.reach || 0,
    engagement: post?.engagement || 0,
    clicks: post?.clicks || 0,
    metrics_note: post?.metrics_note || "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await callFn("nbPosts", { action: "metrics", id: post.id, ...form });
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(post)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Results for this post</DialogTitle>
          <DialogDescription>{post?.title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {[
            ["reach", "Reach"],
            ["engagement", "Engagement"],
            ["clicks", "Link clicks"],
          ].map(([key, label]) => (
            <div key={key}>
              <p className="label-xs mb-1.5">{label}</p>
              <Input
                type="number"
                min={0}
                value={form[key]}
                onChange={(event) => setForm({ ...form, [key]: Number(event.target.value) })}
              />
            </div>
          ))}
          <div>
            <p className="label-xs mb-1.5">Note</p>
            <Input
              value={form.metrics_note}
              onChange={(event) => setForm({ ...form, metrics_note: event.target.value })}
              placeholder="Where these numbers came from"
            />
          </div>
          {error && <p className="text-sm text-red-300">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Save results
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}