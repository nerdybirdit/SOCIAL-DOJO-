import { ShieldCheck } from "lucide-react";

export default function Guardrails() {
  return (
    <section className="card-surface p-4">
      <h2 className="flex items-center gap-1.5 font-heading text-sm font-semibold">
        <ShieldCheck className="h-4 w-4 text-emerald-300" /> Guardrails
      </h2>
      <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
        <li>The AI can draft, rewrite and plan. It cannot approve, schedule or publish.</li>
        <li>Provider secrets stay server-side and are never shown in the app.</li>
        <li>A fallback provider is only used when the primary fails, and every draft records which model wrote it.</li>
      </ul>
    </section>
  );
}