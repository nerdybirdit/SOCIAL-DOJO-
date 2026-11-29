import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import WeeklyPlanner from "@/components/ai/WeeklyPlanner";

export default function PlannerCard({ open, onOpenChange, onSaved }) {
  return (
    <section className="card-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-base font-semibold">Weekly content planner</h2>
          <p className="text-xs text-muted-foreground">Choose accounts and dates to create a content project.</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline"><Link to="/projects">View projects</Link></Button>
          <Button onClick={() => onOpenChange(!open)}>
            <Plus className="mr-1.5 h-4 w-4" /> {open ? "Close planner" : "Plan ahead"}
          </Button>
        </div>
      </div>
      <div hidden={!open} className="mt-4 border-t border-border pt-4">
        <WeeklyPlanner onSaved={onSaved} />
      </div>
    </section>
  );
}
