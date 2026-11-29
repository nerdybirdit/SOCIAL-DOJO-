import { useEffect, useState } from "react";
import { Loader2, Sparkles, Copy, Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { PLATFORM_OPTIONS, callFn } from "@/lib/studio";

export default function AiTools({ mode, preset = {} }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [posts, setPosts] = useState([]);
  const [form, setForm] = useState({
    focus: preset.focus || "",
    count: preset.count || 6,
    caption: "",
    platform: preset.platform || "instagram",
    target_platform: preset.target_platform || "linkedin",
    concept: "",
    duration: "30",
    tone: preset.tone || "",
  });

  useEffect(() => {
    if (mode !== "rewrite" && mode !== "repurpose") return;
    base44.entities.ContentPost
      .filter({ archived: false }, { sort: "-created_date", limit: 40 })
      .then((page) => setPosts(page.items || []))
      .catch(() => setPosts([]));
  }, [mode]);

  const run = async () => {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      if (mode === "ideas") {
        const data = await callFn("nbAi", { task: "ideas", payload: { count: Number(form.count) || 6, focus: form.focus } });
        setResult({ type: "ideas", items: data.data?.items || [], provider: data.provider, model: data.model });
      } else if (mode === "campaign") {
        const data = await callFn("nbAi", {
          task: "campaign_ideas",
          payload: { count: Number(form.count) || 3, focus: form.focus },
        });
        setResult({ type: "campaigns", items: data.data?.items || [], provider: data.provider, model: data.model });
      } else if (mode === "repurpose") {
        if (!form.caption.trim()) throw new Error("Pick a post or paste a caption first.");
        const data = await callFn("nbAi", {
          task: "repurpose",
          payload: { caption: form.caption, target_platform: form.target_platform },
        });
        setResult({ type: "text", text: data.text, provider: data.provider, model: data.model });
      } else if (mode === "rewrite") {
        if (!form.caption.trim()) throw new Error("Paste a caption first.");
        const data = await callFn("nbAi", {
          task: "rewrite",
          payload: { caption: form.caption, platform: form.platform, tone: form.tone },
        });
        setResult({ type: "rewrite", data: data.data, provider: data.provider, model: data.model });
      } else if (mode === "script") {
        const data = await callFn("nbAi", {
          task: "video_script",
          payload: { concept: form.concept, platform: form.platform, duration: form.duration },
        });
        setResult({ type: "text", text: data.text, provider: data.provider, model: data.model });
      } else {
        const [counts, published] = await Promise.all([
          base44.entities.ContentPost.aggregate({ groupBy: "status" }),
          base44.entities.ContentPost.count({ status: "published" }),
        ]);
        const data = await callFn("nbAi", {
          task: "strategy_review",
          payload: { summary: { by_status: counts?.rows || [], published } },
        });
        setResult({ type: "text", text: data.text, provider: data.provider, model: data.model });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const createDraft = async (idea) => {
    try {
      await callFn("nbPosts", {
        action: "create",
        post: {
          title: idea.title,
          headline: idea.hook || idea.title,
          caption: idea.hook || "",
          category: "it_tips",
          platform: idea.platform || "instagram",
          status: "draft",
          requires_artwork: true,
        },
      });
      toast({ title: "Draft created", description: idea.title });
    } catch (err) {
      toast({ title: "Could not create draft", description: err.message, variant: "destructive" });
    }
  };

  const saveCampaign = async (campaign) => {
    try {
      await base44.entities.Campaign.create({
        name: campaign.name,
        objective: campaign.objective,
        audience: campaign.audience,
        brief: campaign.brief,
        start_date: campaign.start_date,
        end_date: campaign.end_date,
        status: "planned",
      });
      toast({ title: "Campaign created", description: campaign.name });
    } catch (err) {
      toast({ title: "Could not create the campaign", description: err.message, variant: "destructive" });
    }
  };

  const copy = async (text) => {
    await navigator.clipboard.writeText(text);
    toast({ title: "Copied" });
  };

  return (
    <div className="space-y-4">
      <div className="card-surface space-y-3 p-5">
        {(mode === "ideas" || mode === "campaign") && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[120px_1fr]">
            <div>
              <p className="label-xs mb-1.5">How many</p>
              <Input type="number" min={1} max={12} value={form.count} onChange={(e) => setForm({ ...form, count: e.target.value })} />
            </div>
            <div>
              <p className="label-xs mb-1.5">Focus (optional)</p>
              <Input value={form.focus} onChange={(e) => setForm({ ...form, focus: e.target.value })} placeholder="e.g. network security for small offices" />
            </div>
          </div>
        )}

        {mode === "repurpose" && (
          <div className="space-y-3">
            <div>
              <p className="label-xs mb-1.5">Post to repurpose</p>
              <Select
                value=""
                onValueChange={(id) => {
                  const post = posts.find((item) => item.id === id);
                  if (post) setForm({ ...form, caption: post.caption || post.headline || "" });
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pick a post" />
                </SelectTrigger>
                <SelectContent>
                  {posts.map((post) => (
                    <SelectItem key={post.id} value={post.id}>
                      {post.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Textarea rows={5} value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} placeholder="Or paste the caption to repurpose" />
            <div>
              <p className="label-xs mb-1.5">Target platform</p>
              <Select value={form.target_platform} onValueChange={(value) => setForm({ ...form, target_platform: value })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PLATFORM_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {mode === "rewrite" && (
          <div className="space-y-3">
            <div>
              <p className="label-xs mb-1.5">Post to work from (optional)</p>
              <Select
                value=""
                onValueChange={(id) => {
                  const post = posts.find((item) => item.id === id);
                  if (post) setForm({ ...form, caption: post.caption || "", platform: post.platform || "instagram" });
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pick an existing post" />
                </SelectTrigger>
                <SelectContent>
                  {posts.map((post) => (
                    <SelectItem key={post.id} value={post.id}>
                      {post.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Textarea rows={5} value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} placeholder="Paste the caption to rewrite" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select value={form.platform} onValueChange={(value) => setForm({ ...form, platform: value })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PLATFORM_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })} placeholder="Tone direction (optional)" />
            </div>
          </div>
        )}

        {mode === "script" && (
          <div className="space-y-3">
            <Textarea rows={3} value={form.concept} onChange={(e) => setForm({ ...form, concept: e.target.value })} placeholder="What is the video about?" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select value={form.platform} onValueChange={(value) => setForm({ ...form, platform: value })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PLATFORM_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="number" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} placeholder="Seconds" />
            </div>
          </div>
        )}

        {mode === "review" && (
          <p className="text-sm text-muted-foreground">
            Sends your current pipeline counts to the AI for a short, blunt read on gaps and repetition.
          </p>
        )}

        {error && <p className="text-sm text-red-300">{error}</p>}

        <Button onClick={run} disabled={busy}>
          {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
          {busy
            ? "Thinking…"
            : mode === "review"
              ? "Review my pipeline"
              : mode === "campaign"
                ? "Suggest campaigns"
                : "Generate"}
        </Button>
      </div>

      {result?.type === "ideas" && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {result.items.map((idea, index) => (
            <article key={index} className="card-surface p-4">
              <p className="font-heading text-sm font-medium">{idea.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{idea.angle}</p>
              {idea.hook && <p className="mt-2 rounded-lg bg-secondary/50 px-2.5 py-1.5 text-xs text-foreground">“{idea.hook}”</p>}
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="outline" onClick={() => createDraft(idea)}>
                  <Plus className="mr-1 h-3.5 w-3.5" /> Draft it
                </Button>
                <Button size="sm" variant="ghost" onClick={() => copy(`${idea.title}\n\n${idea.hook || ""}`)}>
                  <Copy className="mr-1 h-3.5 w-3.5" /> Copy
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {result?.type === "campaigns" && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {result.items.map((campaign, index) => (
            <article key={index} className="card-surface p-4">
              <p className="font-heading text-sm font-medium">{campaign.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">{campaign.objective}</p>
              {campaign.brief && <p className="mt-2 text-xs">{campaign.brief}</p>}
              <p className="mt-2 text-[11px] text-muted-foreground">
                {campaign.start_date} → {campaign.end_date}
              </p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="outline" onClick={() => saveCampaign(campaign)}>
                  <Plus className="mr-1 h-3.5 w-3.5" /> Create campaign
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {result?.type === "rewrite" && (
        <div className="card-surface space-y-3 p-5">
          <p className="label-xs">Rewritten caption</p>
          <p className="whitespace-pre-wrap text-sm">{result.data?.caption}</p>
          {result.data?.hashtags && <p className="text-xs text-accent">{result.data.hashtags}</p>}
          {result.data?.cta && <p className="text-xs text-muted-foreground">CTA: {result.data.cta}</p>}
          <Button size="sm" variant="outline" onClick={() => copy(`${result.data?.caption}\n\n${result.data?.hashtags || ""}`)}>
            <Copy className="mr-1 h-3.5 w-3.5" /> Copy
          </Button>
        </div>
      )}

      {result?.type === "text" && (
        <div className="card-surface space-y-3 p-5">
          <p className="whitespace-pre-wrap text-sm">{result.text}</p>
          <Button size="sm" variant="outline" onClick={() => copy(result.text)}>
            <Copy className="mr-1 h-3.5 w-3.5" /> Copy
          </Button>
        </div>
      )}
    </div>
  );
}