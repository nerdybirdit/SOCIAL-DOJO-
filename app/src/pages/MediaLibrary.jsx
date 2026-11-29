import { useRef, useState } from "react";
import { UploadCloud, Loader2, Trash2, Link2, ImageIcon, Video, Paperclip } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Image } from "@/components/ui/image";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import useStudioData from "@/hooks/useStudioData";
import { callFn, uploadMedia, prettyDateTime } from "@/lib/studio";
import { useToast } from "@/components/ui/use-toast";

export default function MediaLibrary() {
  const { toast } = useToast();
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [attachTo, setAttachTo] = useState(null);
  const [postSearch, setPostSearch] = useState("");
  const [posts, setPosts] = useState([]);
  const [loadingPosts, setLoadingPosts] = useState(false);

  const { data, loading, error, reload } = useStudioData(async () => {
    const result = await base44.entities.MediaAsset.list({ sort: "-created_date", limit: 120 });
    return Array.isArray(result) ? result : result.items || [];
  }, []);

  const upload = async (files) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const uploaded = await uploadMedia(file);
        await base44.entities.MediaAsset.create({
          name: uploaded.name,
          file_url: uploaded.url,
          file_type: uploaded.type,
          mime_type: uploaded.mime,
          size_bytes: uploaded.size,
          source: "upload",
        });
      }
      toast({ title: "Uploaded", description: `${files.length} file(s) added to the library.` });
      reload();
    } catch (err) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const remove = async (asset) => {
    if (!window.confirm(`Delete “${asset.name}”? Posts that already use it keep their copy.`)) return;
    await base44.entities.MediaAsset.delete(asset.id);
    reload();
  };

  const copyLink = async (asset) => {
    await navigator.clipboard.writeText(asset.file_url);
    toast({ title: "Link copied" });
  };

  const openAttach = async (asset) => {
    setAttachTo(asset);
    setLoadingPosts(true);
    try {
      const result = await base44.entities.ContentPost.filter({ archived: false }, { sort: "-created_date", limit: 40 });
      setPosts(result.items || []);
    } finally {
      setLoadingPosts(false);
    }
  };

  const attach = async (post) => {
    try {
      await callFn("nbPosts", {
        action: "update",
        id: post.id,
        post: { media_url: attachTo.file_url, media_type: attachTo.file_type, media_name: attachTo.name },
      });
      toast({ title: "Artwork attached", description: post.title });
      setAttachTo(null);
    } catch (err) {
      toast({ title: "Could not attach", description: err.message, variant: "destructive" });
    }
  };

  const assets = (data || []).filter((asset) =>
    postSearch ? asset.name?.toLowerCase().includes(postSearch.toLowerCase()) : true
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Media Library" description="Your finished artwork and video. Upload once, reuse anywhere.">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
          className="hidden"
          onChange={(event) => upload(event.target.files)}
        />
        <Button onClick={() => inputRef.current?.click()} disabled={uploading}>
          {uploading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <UploadCloud className="mr-1.5 h-4 w-4" />}
          Upload media
        </Button>
      </PageHeader>

      <Input
        value={postSearch}
        onChange={(event) => setPostSearch(event.target.value)}
        placeholder="Filter by file name"
        className="sm:max-w-xs"
      />

      {loading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading library…
        </div>
      )}
      {error && <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error.message}</p>}

      {!loading && assets.length === 0 && (
        <EmptyState
          icon={ImageIcon}
          title="No media yet"
          description="Upload the artwork you already made — PNG, JPG, WEBP, MP4 or MOV."
          action={<Button onClick={() => inputRef.current?.click()}>Upload media</Button>}
        />
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {assets.map((asset) => (
          <div key={asset.id} className="card-surface group overflow-hidden">
            <button
              type="button"
              onClick={() => setPreview(asset)}
              className="relative block aspect-square w-full bg-black/40"
            >
              {asset.file_type === "video" ? (
                <video src={asset.file_url} className="h-full w-full object-cover" muted />
              ) : (
                <Image src={asset.file_url} alt={asset.name} className="h-full w-full" fittingType="fill" />
              )}
              <span className="absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-white">
                {asset.file_type === "video" ? <Video className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}
              </span>
            </button>
            <div className="space-y-2 p-2.5">
              <p className="truncate text-xs text-foreground">{asset.name || "Untitled"}</p>
              <div className="flex justify-between">
                <Button size="icon" variant="ghost" title="Attach to a post" onClick={() => openAttach(asset)}>
                  <Paperclip className="h-3.5 w-3.5" />
                </Button>
                <Button size="icon" variant="ghost" title="Copy link" onClick={() => copyLink(asset)}>
                  <Link2 className="h-3.5 w-3.5" />
                </Button>
                <Button size="icon" variant="ghost" title="Delete" onClick={() => remove(asset)}>
                  <Trash2 className="h-3.5 w-3.5 text-red-300" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={Boolean(preview)} onOpenChange={(value) => !value && setPreview(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{preview?.name}</DialogTitle>
            <DialogDescription>Reusable artwork — attach it to any post from here or the editor.</DialogDescription>
          </DialogHeader>
          {preview && (
            <div className="rounded-xl bg-black/50">
              {preview.file_type === "video" ? (
                <video src={preview.file_url} controls className="max-h-[60vh] w-full rounded-xl" />
              ) : (
                <Image src={preview.file_url} alt={preview.name} className="max-h-[60vh] w-full rounded-xl" fittingType="fit" />
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(attachTo)} onOpenChange={(value) => !value && setAttachTo(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Attach artwork to a post</DialogTitle>
            <DialogDescription>This replaces the post&apos;s current artwork.</DialogDescription>
          </DialogHeader>
          {loadingPosts ? (
            <div className="flex items-center justify-center py-10 text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading posts…
            </div>
          ) : (
            <div className="max-h-[50vh] space-y-1.5 overflow-y-auto">
              {posts.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No posts yet.</p>}
              {posts.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => attach(post)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-secondary/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-foreground">{post.title}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {post.platform} · {prettyDateTime(post.scheduled_date, post.scheduled_time)}
                    </span>
                  </span>
                  <span className="text-[11px] uppercase tracking-wide text-muted-foreground">{post.status}</span>
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}