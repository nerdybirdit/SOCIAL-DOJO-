import { useState } from "react";
import { Link } from "react-router-dom";
import { SlidersHorizontal, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import useStudioData from "@/hooks/useStudioData";
import { listStudioPosts, toISODate } from "@/lib/studio";
import ActiveProviderCard from "@/components/ai/ActiveProviderCard";
import PlannerCard from "@/components/ai/PlannerCard";
import TaskPanel from "@/components/ai/TaskPanel";
import ProviderHealth from "@/components/ai/ProviderHealth";
import OperationalHealth from "@/components/ai/OperationalHealth";
import Guardrails from "@/components/ai/Guardrails";
import AiTaskDialog from "@/components/ai/AiTaskDialog";

const asList = (result) => (Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : []);

export default function AiStudio() {
  const [task, setTask] = useState(null);
  const [plannerOpen, setPlannerOpen] = useState(false);

  const { data, loading, reload } = useStudioData(async () => {
    const today = toISODate(new Date());
    const [providers, posts, settings] = await Promise.allSettled([
      base44.entities.AiProvider.list(),
      listStudioPosts({ archived: { $ne: true } }),
      base44.entities.IntegrationSettings.list(),
    ]);

    const providerRows = asList(providers.value);
    return {
      providers: providerRows,
      provider: providerRows.find((item) => item.enabled !== false && item.is_primary && !item.is_fallback) || null,
      stats: {
        awaiting: posts.value?.filter((post) => post.status === "ready_for_review").length,
        artwork: posts.value?.filter((post) => post.status === "needs_artwork").length,
        upcoming: posts.value?.filter((post) =>
          post.scheduled_date >= today && ["approved", "queued", "scheduled"].includes(post.status)
        ).length,
        failed: posts.value?.filter((post) => post.status === "failed").length,
      },
      loadError: [providers, posts, settings].find((result) => result.status === "rejected")?.reason,
      bufferKey: Boolean(asList(settings.value)[0]?.buffer_has_key),
    };
  }, []);

  const openTask = (selected) => {
    if (selected.mode === "planner") {
      setPlannerOpen(true);
      document.getElementById("weekly-planner")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setTask(selected);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label-xs">AI operations</p>
          <h1 className="mt-1 font-heading text-[28px] font-semibold">AI command center</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Setup includes local text and media generation. You can enable paid providers later in Integrations.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/integrations">
            <SlidersHorizontal className="mr-1.5 h-4 w-4" /> Providers
          </Link>
        </Button>
      </div>

      {data?.loadError && (
        <p role="alert" className="text-sm text-red-300">Some studio data could not load. {data.loadError.message}</p>
      )}

      {loading && !data ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading the command center…
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-5">
            <ActiveProviderCard provider={data?.provider} stats={data?.stats} />
            <div id="weekly-planner">
              <PlannerCard
                open={plannerOpen}
                onOpenChange={setPlannerOpen}
                onSaved={reload}
              />
            </div>
            <TaskPanel onSelect={openTask} />
          </div>

          <div className="space-y-4">
            <ProviderHealth providers={data?.providers || []} />
            <OperationalHealth stats={data?.stats} bufferKey={data?.bufferKey} />
            <Guardrails />
          </div>
        </div>
      )}

      <AiTaskDialog task={task} open={Boolean(task)} onOpenChange={(next) => !next && setTask(null)} />
    </div>
  );
}
