import { useEffect, useState } from "react";
import { Plus, Search, Loader2, PenSquare } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import PostRow from "@/components/PostRow";
import PostEditorDialog from "@/components/editor/PostEditorDialog";
import useStudioData from "@/hooks/useStudioData";
import { STATUSES, PLATFORM_OPTIONS, callFn } from "@/lib/studio";
import { STATUS_LABELS } from "@/components/StatusBadge";
import { useToast } from "@/components/ui/use-toast";

export default function Studio() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [platform, setPlatform] = useState("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [active, setActive] = useState(null);

  const { data, loading, error, reload } = useStudioData(async () => {
    const query = { archived: false };
    if (status !== "all") query.status = status;
    if (platform !== "all") query.platform = platform;
    if (search.trim().length > 1) query.title = { $regex: search.trim() };
    const [page, campaigns] = await Promise.all([
      base44.entities.ContentPost.filter(query, { sort: "-updated_date", limit: 100 }),
      base44.entities.Campaign.list({ sort: "-created_date", limit: 100 }),
    ]);
    return { posts: page.items || [], campaigns: Array.isArray(campaigns) ? campaigns : campaigns.items || [] };
  }, [status, platform, search]);

  const open = (post = null) => {
    setActive(post);
    setEditorOpen(true);
  };

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("new")) open(null);
  }, []);

  const duplicate = async (post) => {
    try {
      await callFn("nbPosts", { action: "duplicate", id: post.id });
      toast({ title: "Duplicated", description: "A draft copy was created." });
      reload();
    } catch (err) {
      toast({ title: "Could not duplicate", description: err.message, variant: "destructive" });
    }
  };

  const archive = async (post) => {
    if (!window.confirm(`Archive “${post.title}”?`)) return;
    try {
      await callFn("nbPosts", { action: "archive", id: post.id });
      reload();
    } catch (err) {
      toast({ title: "Could not archive", description: err.message, variant: "destructive" });
    }
  };

  const posts = data?.posts || [];
  const campaigns = data?.campaigns || [];

  return (
    <div className="space-y-5">
      <PageHeader title="Content Studio" description="Every post in the workspace — search, filter, write, attach artwork, duplicate or archive.">
        <Button onClick={() => open(null)}>
          <Plus className="mr-1.5 h-4 w-4" /> New content
        </Button>
      </PageHeader>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search posts by title"
            className="pl-9"
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-[190px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {STATUS_LABELS[value] || value}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={platform} onValueChange={setPlatform}>
          <SelectTrigger className="sm:w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All platforms</SelectItem>
            {PLATFORM_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading posts…
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error.message}</p>
      )}

      {!loading && !error && posts.length === 0 && (
        <EmptyState
          icon={PenSquare}
          title="No posts match this view"
          description="Create a post yourself, or generate this week's content in AI Studio."
          action={<Button onClick={() => open(null)}>New content</Button>}
        />
      )}

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {posts.map((post) => (
          <PostRow key={post.id} post={post} onEdit={open} onDuplicate={duplicate} onArchive={archive} />
        ))}
      </div>

      <PostEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        post={active}
        campaigns={campaigns}
        reusablePosts={posts}
        onSaved={reload}
      />
    </div>
  );
}
