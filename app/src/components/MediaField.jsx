import { useRef, useState } from "react";
import { UploadCloud, Replace, Trash2, Loader2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import { convertGifToVideo, uploadMedia } from "@/lib/studio";
import { cn } from "@/lib/utils";

/**
 * Upload / preview / replace / remove one media file for a post.
 * Files live in public storage so scheduling providers can fetch them.
 */
export default function MediaField({
  value,
  onChange,
  className,
  compact = false,
  uploadLabel = "Upload artwork",
  convertGif = false,
  hint = "PNG, JPG, WEBP up to 25 MB — MP4/MOV for video",
}) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleFile = async (file) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const isGif = file.type === "image/gif" || /\.gif$/i.test(file.name);
      const uploaded = await (convertGif && isGif ? convertGifToVideo(file) : uploadMedia(file));
      await onChange(uploaded);
    } catch (err) {
      setError(err.message || "Upload failed. Try a smaller file.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const pick = () => inputRef.current?.click();

  const media = value?.url ? value : null;

  return (
    <div className={cn("w-full", className)}>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
        className="hidden"
        onChange={(event) => handleFile(event.target.files?.[0])}
      />

      {media ? (
        <div className="overflow-hidden rounded-xl border border-border bg-secondary/40">
          <div className={cn("relative w-full bg-black/40", compact ? "aspect-video" : "aspect-square max-h-[320px]")}>
            {media.type === "video" ? (
              <video src={media.url} controls className="h-full w-full object-contain" />
            ) : (
              <Image src={media.url} alt={media.name || "Post artwork"} className="h-full w-full" fittingType="fit" />
            )}
          </div>
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <p className="truncate text-xs text-muted-foreground">{media.name || "Artwork"}</p>
            <div className="flex shrink-0 items-center gap-1">
              <Button type="button" size="sm" variant="ghost" onClick={pick} title="Replace media">
                <Replace className="mr-1 h-3.5 w-3.5" /> Replace
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                title="Open in a new tab"
                onClick={() => window.open(media.url, "_blank", "noopener")}
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-red-300 hover:text-red-200"
                title="Remove media"
                onClick={() => onChange(null)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={pick}
          disabled={busy}
          className={cn(
            "flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-secondary/30 px-4 text-center transition-colors hover:border-primary/50 hover:bg-secondary/60",
            compact ? "py-6" : "py-9"
          )}
        >
          {busy ? (
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          ) : (
            <UploadCloud className="h-5 w-5 text-accent" />
          )}
          <span className="text-sm font-medium text-foreground">
            {busy ? "Uploading..." : uploadLabel}
          </span>
          <span className="text-[11px] text-muted-foreground">{convertGif ? "Upload a video or a GIF up to 4 MB. GIFs convert to vertical MP4." : hint}</span>
        </button>
      )}
      {error && <p className="mt-1.5 text-xs text-red-300">{error}</p>}
    </div>
  );
}