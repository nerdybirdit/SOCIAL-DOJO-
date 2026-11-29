import { useState } from "react";
import { Plus, Target, Loader2, Sparkles, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import useStudioData from "@/hooks/useStudioData";
import { callFn } from "@/lib/studio";
import { useToast } from "@/components/ui/use-toast";

const EMPTY = { name: "", objective: "", audience: "", brief: "", start_date: "", end_date: "", status: "planned" };

export default function Campaigns() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [ideas, setIdeas] = useState([]);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");

  const { data, loading, reload } = useStudioData(async () => {
    const [list, counts] = await Promise.all([
      base44.entities.Campaign.list({ sort: "-created_date", limit: 100 }),
      base44.entities.ContentPost.aggregate({ groupBy: "campaign_id" }),
    ]);
    const campaigns = Array.isArray(list) ? list : list.items || [];
    const byId = {};
    (counts?.rows || []).forEach((row) => {
      byId[row.campaign_id] = row.count;
    });
    return { campaigns, byId };
  }, []);

  const startNew = () => {
    setForm(EMPTY);
    setEditingId(null);
    setError("");
    setOpen(true);
  };

  const startEdit = (campaign) => {
    setForm({ ...EMPTY, ...campaign });
    setEditingId(campaign.id);
    setError("");
    setOpen(true);
  };

  const save = async () => {
    if (!form.name.trim()) {
      setError("Give the campaign a name.");
      return;
    }
    setSaving(true);
    try {
      if (editingId) await base44.entities.Campaign.update(editingId, form);
      else await base44.entities.Campaign.create(form);
      setOpen(false);
      reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const suggest = async () => {
    setThinking(true);
    setError("");
    try {
      const result = await callFn("nbAi", { task: "campaign_ideas", payload: { count: 3 } });
      setIdeas(result.data?.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setThinking(false);
    }
  };

  const saveIdea = async (idea) => {
    await base44.entities.Campaign.create({
      name: idea.name,
      objective: idea.objective,
      audience: idea.audience,
      brief: idea.brief,
      start_date: idea.start_date,
      end_date: idea.end_date,
      status: "planned",
    });
    toast({ title: "Campaign added", description: idea.name });
    setIdeas((current) => current.filter((item) => item !== idea));
    reload();
  };

  const remove = async (campaign) => {
    if (!window.confirm(`Delete campaign “${campaign.name}”? Posts stay in the studio.`)) return;
    await base44.entities.Campaign.delete(campaign.id);
    reload();
  };

  const campaigns = data?.campaigns || [];

  return (
    <div className="space-y-5">
      <PageHeader title="Campaigns" description="Group posts around an objective, an audience and a date range.">
        <Button variant="outline" onClick={suggest} disabled={thinking}>
          {thinking ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
          Suggest ideas
        </Button>
        <Button onClick={startNew}>
          <Plus className="mr-1.5 h-4 w-4" /> New campaign
        </Button>
      </PageHeader>

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>
      )}

      {ideas.length > 0 && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {ideas.map((idea, index) => (
            <div key={index} className="card-surface p-4">
              <p className="label-xs text-accent">AI suggestion</p>
              <p className="mt-1 font-heading text-sm font-medium">{idea.name}</p>
              <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{idea.brief}</p>
              <Button size="sm" className="mt-3 w-full" onClick={() => saveIdea(idea)}>
                Add as campaign
              </Button>
            </div>
          ))}
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading campaigns…
        </div>
      )}

      {!loading && campaigns.length === 0 && (
        <EmptyState icon={Target} title="No campaigns yet" description="Create one manually, or let AI suggest a few angles." action={<Button onClick={startNew}>New campaign</Button>} />
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {campaigns.map((campaign) => (
          <article key={campaign.id} className="card-surface flex flex-col gap-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-heading text-sm font-medium">{campaign.name}</p>
                <p className="mt-0.5 text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{campaign.status}</p>
              </div>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                {data?.byId?.[campaign.id] || 0} posts
              </span>
            </div>
            {campaign.objective && <p className="text-xs text-muted-foreground">{campaign.objective}</p>}
            {campaign.brief && <p className="line-clamp-3 text-xs text-muted-foreground">{campaign.brief}</p>}
            <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3">
              <span className="text-[11px] text-muted-foreground">
                {campaign.start_date || "—"} → {campaign.end_date || "—"}
              </span>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => startEdit(campaign)}>
                  Edit
                </Button>
                <Button size="icon" variant="ghost" onClick={() => remove(campaign)}>
                  <Trash2 className="h-3.5 w-3.5 text-red-300" />
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit campaign" : "New campaign"}</DialogTitle>
            <DialogDescription>Campaigns keep related posts together — they never change how a post publishes.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Campaign name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder="Objective (e.g. book 10 tune-ups)" value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} />
            <Input placeholder="Audience" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} />
            <Textarea rows={3} placeholder="Brief" value={form.brief} onChange={(e) => setForm({ ...form, brief: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
              <Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
            </div>
            <Select value={form.status} onValueChange={(value) => setForm({ ...form, status: value })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="planned">Planned</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="archived">Archived</SelectItem>
              </SelectContent>
            </Select>
            {error && <p className="text-sm text-red-300">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Save campaign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}