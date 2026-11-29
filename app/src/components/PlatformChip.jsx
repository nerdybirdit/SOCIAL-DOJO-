import { Facebook, Instagram, Linkedin, Youtube, Music2, Twitter, MessageCircle, Bird } from "lucide-react";
import { cn } from "@/lib/utils";

const MAP = {
  facebook: { label: "Facebook", icon: Facebook, tone: "text-blue-300 bg-blue-500/10 border-blue-500/30" },
  instagram: { label: "Instagram", icon: Instagram, tone: "text-pink-300 bg-pink-500/10 border-pink-500/30" },
  tiktok: { label: "TikTok", icon: Music2, tone: "text-cyan-300 bg-cyan-500/10 border-cyan-500/30" },
  x: { label: "X", icon: Twitter, tone: "text-zinc-200 bg-zinc-500/10 border-zinc-500/30" },
  twitter: { label: "X", icon: Twitter, tone: "text-zinc-200 bg-zinc-500/10 border-zinc-500/30" },
  linkedin: { label: "LinkedIn", icon: Linkedin, tone: "text-sky-300 bg-sky-500/10 border-sky-500/30" },
  youtube: { label: "YouTube", icon: Youtube, tone: "text-red-300 bg-red-500/10 border-red-500/30" },
  threads: { label: "Threads", icon: MessageCircle, tone: "text-zinc-200 bg-zinc-500/10 border-zinc-500/30" },
  bluesky: { label: "Bluesky", icon: Bird, tone: "text-blue-300 bg-blue-500/10 border-blue-500/30" },
};

export const PLATFORMS = [
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "tiktok", label: "TikTok" },
  { value: "x", label: "X (Twitter)" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "youtube", label: "YouTube" },
];

export function platformLabel(platform) {
  return MAP[platform]?.label || platform || "—";
}

export default function PlatformChip({ platform, className }) {
  const item = MAP[platform] || {
    label: platform || "—",
    icon: MessageCircle,
    tone: "text-muted-foreground bg-secondary border-border",
  };
  const Icon = item.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
        item.tone,
        className
      )}
    >
      <Icon className="h-3 w-3" />
      {item.label}
    </span>
  );
}