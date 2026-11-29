import { Pencil, Copy, Archive, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import StatusBadge from "@/components/StatusBadge";
import PlatformChip from "@/components/PlatformChip";
import { labelFor, prettyDateTime, CATEGORIES, FORMATS } from "@/lib/studio";

export default function PostRow({ post, onEdit, onDuplicate, onArchive }) {
  return (
    <article className="card-surface flex gap-3 p-3 transition-colors hover:border-border/80">
      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary/50">
        {post.media_url && post.media_type !== "video" ? (
          <Image src={post.media_url} alt="" className="h-full w-full" fittingType="fill" />
        ) : post.media_url ? (
          <video src={post.media_url} className="h-full w-full object-cover" muted />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-wider text-muted-foreground">
            No art
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate font-heading text-sm font-medium text-foreground">{post.title}</p>
          <StatusBadge status={post.status} />
        </div>
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{post.caption || "No caption yet"}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <PlatformChip platform={post.platform} />
          <span className="text-[11px] text-muted-foreground">{labelFor(FORMATS, post.format)}</span>
          <span className="text-[11px] text-muted-foreground">·</span>
          <span className="text-[11px] text-muted-foreground">
            {prettyDateTime(post.scheduled_date, post.scheduled_time)}
          </span>
          {post.category && (
            <span className="text-[11px] text-muted-foreground">· {labelFor(CATEGORIES, post.category)}</span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-end justify-between gap-1">
        <Button size="sm" variant="outline" onClick={() => onEdit(post)}>
          <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
        </Button>
        <div className="flex">
          <Button size="icon" variant="ghost" title="Duplicate" onClick={() => onDuplicate(post)}>
            <Copy className="h-3.5 w-3.5" />
          </Button>
          {post.provider_post_id && (
            <Button
              size="icon"
              variant="ghost"
              title="Open in publisher"
              onClick={() => window.open(`https://zernio.com/dashboard/posts`, "_blank", "noopener")}
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button size="icon" variant="ghost" title="Archive" onClick={() => onArchive(post)}>
            <Archive className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </article>
  );
}