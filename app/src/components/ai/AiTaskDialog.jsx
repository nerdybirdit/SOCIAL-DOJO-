import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import AiTools from "@/components/ai/AiTools";

export default function AiTaskDialog({ task, open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>{task?.label || "AI task"}</DialogTitle>
          <DialogDescription>Drafts only — you still approve everything before it schedules.</DialogDescription>
        </DialogHeader>
        {task && <AiTools mode={task.mode} preset={task.preset} />}
      </DialogContent>
    </Dialog>
  );
}