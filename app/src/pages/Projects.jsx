import { useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PageHeader from "@/components/PageHeader";
import StatusBadge from "@/components/StatusBadge";
import useStudioData from "@/hooks/useStudioData";
import { useToast } from "@/components/ui/use-toast";
import { listStudioPosts, logClientActivity } from "@/lib/studio";

const asList = (result) => Array.isArray(result) ? result : result?.items || [];

async function readAll(entity, sort) {
  const rows = [];
  for (let skip = 0; ; skip += 100) {
    const page = asList(await entity.list(sort, 100, skip));
    rows.push(...page);
    if (page.length < 100) return rows;
  }
}

function accountKey(provider, id) {
  return (provider || "") + ":" + id;
}

export default function Projects() {
  const { toast } = useToast();
  const [account, setAccount] = useState("");
  const [month, setMonth] = useState("");
  const [busy, setBusy] = useState("");
  const { data, loading, error, reload } = useStudioData(async () => {
    const [batches, posts, channels] = await Promise.all([
      readAll(base44.entities.WeeklyBatch, "-week_start"),
      listStudioPosts({}),
      readAll(base44.entities.SocialChannel, "name"),
    ]);
    const projects = batches.map((batch) => {
      const saved = posts.filter((post) => post.batch_id === batch.id);
      const rows = saved.length ? saved : (batch.plan || []).map((post) => ({
        ...post, scheduled_date: post.date, status: batch.status,
      }));
      const accounts = new Map();
      const details = rows.map((post) => {
        const destinations = (post.publish_channel_ids || []).map((id) => {
          const matches = channels.filter((channel) => channel.external_id === id &&
            (!post.publish_provider || channel.provider === post.publish_provider));
          const channel = matches.length === 1 ? matches[0] : null;
          const provider = post.publish_provider || channel?.provider || "";
          const key = accountKey(provider, id);
          const name = channel ? [channel.name, channel.platform, provider, channel.group_name].filter(Boolean).join(" · ") :
            "Previously connected account" + (provider ? " · " + provider : "");
          accounts.set(key, name);
          return name;
        });
        return { ...post, destination: destinations.join(", ") || "Account not selected" };
      });
      return { ...batch, accounts: [...accounts], posts: details };
    });
    return { projects, channels };
  }, []);

  async function approve(batch) {
    setBusy(batch.id);
    try {
      await base44.entities.WeeklyBatch.update(batch.id, { status: "approved" });
      await logClientActivity({ action: "plan_approved", entity_type: "WeeklyBatch",
        entity_id: batch.id, message: "Approved plan " + (batch.label || batch.week_start), level: "success" });
      toast({ title: "Plan approved", description: "Each post still needs its own approval before publishing." });
      reload();
    } catch (err) {
      toast({ title: "Could not approve plan", description: err.message, variant: "destructive" });
    } finally { setBusy(""); }
  }

  const projects = data?.projects || [];
  const accountOptions = new Map(projects.flatMap((project) => project.accounts));
  const visible = projects.filter((project) =>
    (!account || project.accounts.some(([key]) => key === account)) &&
    (!month || (String(project.week_start || "").slice(0, 7) <= month &&
      String(project.week_end || project.week_start || "").slice(0, 7) >= month)));

  return <div className="space-y-5">
    <PageHeader title="Projects" description="Content plans, selected accounts, and the weeks they cover." />
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm">Account
        <select className="mt-1 block max-w-full rounded-md border border-border bg-background p-2" value={account} onChange={(event) => setAccount(event.target.value)}>
          <option value="">All accounts</option>
          {[...accountOptions].map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      <label className="text-sm">Month<Input type="month" className="mt-1" value={month} onChange={(event) => setMonth(event.target.value)} /></label>
      {(account || month) && <Button variant="ghost" onClick={() => { setAccount(""); setMonth(""); }}>Clear filters</Button>}
      <Button asChild><Link to="/ai">Create content plan</Link></Button>
    </div>
    {loading && <p className="text-sm text-muted-foreground">Loading projects...</p>}
    {error && <p role="alert" className="text-sm text-red-300">{error.message}</p>}
    {!loading && !error && !visible.length && <p className="card-surface p-6 text-sm text-muted-foreground">No projects match this view.</p>}
    {visible.map((project) => <article key={project.id} className="card-surface space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-semibold">{project.label || "Content plan"}</h2>
          <p className="text-sm text-muted-foreground">{project.week_start || "Date not set"} – {project.week_end || project.week_start || "Date not set"}</p>
          <p className="text-xs text-muted-foreground">{project.posts.length || project.post_count || 0} posts</p>
        </div>
        <StatusBadge status={project.status || "planned"} />
      </div>
      <div className="space-y-1 text-sm">
        {project.accounts.length ? project.accounts.map(([key, name]) => <p key={key}>{name}</p>) :
          <p className="text-muted-foreground">Account not selected for this plan</p>}
      </div>
      {project.topics && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{project.topics}</p>}
      <details className="rounded-lg border border-border p-3">
        <summary className="cursor-pointer text-sm">View planned posts</summary>
        <div className="mt-3 divide-y divide-border">
          {project.posts.map((post, index) => <div key={post.id || index} className="space-y-1 py-2">
            <p className="text-sm font-medium">{post.title || "Untitled post"}</p>
            <p className="text-xs text-muted-foreground">{post.scheduled_date || "Date not set"} {post.scheduled_time || ""} · {post.destination}</p>
            <StatusBadge status={post.status || "draft"} />
          </div>)}
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline"><Link to={"/calendar?month=" + String(project.week_start || "").slice(0, 7)}>View calendar</Link></Button>
        {project.status !== "approved" && project.status !== "archived" &&
          <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => approve(project)}>{busy === project.id ? "Approving..." : "Approve plan"}</Button>}
      </div>
    </article>)}
  </div>;
}
