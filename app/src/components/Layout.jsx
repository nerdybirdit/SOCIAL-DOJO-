import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Menu } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import StudioSidebar from "@/components/StudioSidebar";
import { base44 } from "@/api/base44Client";

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(0);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let alive = true;
    base44.entities.ContentPost
      .count({ status: "ready_for_review" })
      .then((n) => alive && setPending(Number(n) || 0))
      .catch(() => alive && setPending(0));
    return () => {
      alive = false;
    };
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-border lg:block">
        <StudioSidebar pendingApprovals={pending} />
      </aside>

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background/85 px-4 py-3 backdrop-blur lg:hidden">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Open menu">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[272px] border-border p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <StudioSidebar pendingApprovals={pending} onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
          <span className="font-heading text-sm font-semibold">Social Dojo</span>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}