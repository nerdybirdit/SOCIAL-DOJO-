import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  PenSquare,
  CalendarDays,
  CheckCircle2,
  Sparkles,
  Send,
  Target,
  FolderOpen,
  Images,
  BarChart3,
  Palette,
  Plug,
  ScrollText,
} from "lucide-react";
import { cn } from "@/lib/utils";

const PRIMARY = [
  { label: "Dashboard", path: "/", icon: LayoutDashboard },
  { label: "Content Studio", path: "/studio", icon: PenSquare },
  { label: "Calendar", path: "/calendar", icon: CalendarDays },
  { label: "Approval Queue", path: "/approvals", icon: CheckCircle2, badgeKey: "approvals" },
  { label: "AI Studio", path: "/ai", icon: Sparkles },
  { label: "Projects", path: "/projects", icon: FolderOpen },
  { label: "Publishing", path: "/publishing", icon: Send },
  { label: "Campaigns", path: "/campaigns", icon: Target },
  { label: "Media Library", path: "/media", icon: Images },
  { label: "Analytics", path: "/analytics", icon: BarChart3 },
];

const SECONDARY = [
  { label: "Brand Settings", path: "/brand", icon: Palette },
  { label: "Integrations", path: "/integrations", icon: Plug },
  { label: "Activity Log", path: "/activity", icon: ScrollText },
];

function Item({ item, pendingApprovals, onNavigate }) {
  const Icon = item.icon;
  const count = item.badgeKey === "approvals" ? pendingApprovals : 0;
  return (
    <NavLink
      to={item.path}
      end={item.path === "/"}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
          isActive
            ? "bg-secondary text-foreground"
            : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            className={cn(
              "h-[17px] w-[17px] shrink-0",
              isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
            )}
          />
          <span className="flex-1 truncate">{item.label}</span>
          {count > 0 && (
            <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary-foreground">
              {count}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

export default function StudioSidebar({ pendingApprovals = 0, onNavigate }) {
  return (
    <div className="flex h-full flex-col bg-[hsl(var(--sidebar-background))]">
      <div className="flex items-center gap-3 px-4 py-5">
        <div className="flex h-9 w-9 items-center justify-center">
          <img src="/social-dojo-mark.png" alt="" className="h-8 w-8" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-heading text-sm font-semibold leading-tight">Social Dojo</p>
          <p className="truncate text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            Content Studio
          </p>
        </div>
      </div>

      <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-2 pb-4">
        {PRIMARY.map((item) => (
          <Item
            key={item.path}
            item={item}
            pendingApprovals={pendingApprovals}
            onNavigate={onNavigate}
          />
        ))}
        <p className="label-xs px-3 pb-1 pt-5">Settings</p>
        {SECONDARY.map((item) => (
          <Item
            key={item.path}
            item={item}
            pendingApprovals={pendingApprovals}
            onNavigate={onNavigate}
          />
        ))}
      </nav>

      <div className="border-t border-border px-4 py-3">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Draft → artwork → review → approve → schedule.
        </p>
      </div>
    </div>
  );
}
