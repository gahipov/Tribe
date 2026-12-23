import { useState } from "react";
import { ChevronDown, Lock, Pencil, Play, Share2, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { countSets, setStyle } from "@/lib/workouts";
import { cn } from "@/lib/utils";

export const planSize = (plan) => {
  const days = plan.days?.length || 0;
  const exercises = (plan.days || []).reduce((n, d) => n + (d.exercises?.length || 0), 0);
  return `${days} ${days === 1 ? "day" : "days"} · ${exercises} exercises`;
};

function Day({ day, open, onToggle, onStart, locked }) {
  const exercises = day.exercises || [];
  return (
    <div className="rounded-3xl bg-background">
      <button aria-expanded={open} disabled={locked} onClick={onToggle} className="flex w-full items-center gap-3 p-4 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold">{day.focus || day.day}</span>
          <span className="block text-sm text-muted-foreground">{day.focus ? `${day.day} · ` : ""}{exercises.length} exercises · {countSets(exercises)} sets</span>
        </span>
        {locked ? <Lock className="h-4 w-4 flex-shrink-0 text-muted-foreground" aria-label="Pro" /> : <ChevronDown className={cn("h-5 w-5 flex-shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />}
      </button>
      {open && (
        <div className="px-4 pb-4">
          <ul className="divide-y divide-char/10 border-t border-char/10">
            {exercises.map((ex, i) => (
              <li key={i} className="flex items-baseline justify-between gap-4 py-2.5">
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">{ex.name}</span>
                  {setStyle(ex) && <span className="block text-sm text-muted-foreground">{setStyle(ex)}</span>}
                </span>
                <span className="flex-shrink-0 text-sm tabular-nums text-muted-foreground">{ex.sets} × {ex.reps}</span>
              </li>
            ))}
          </ul>
          {onStart && <Button className="mt-3 w-full" disabled={!exercises.length} onClick={() => onStart(day)}><Play className="fill-current" />Start {day.day}</Button>}
        </div>
      )}
    </div>
  );
}

// One plan, opened from any list. The buttons depend on whose plan it is.
// `onUnlock` is there when the plan needs Pro: it shows the days, but not what's in them.
export default function PlanSheet({ plan, following, onClose, onStart, onFollow, onStop, onEdit, onShare, onDelete, onCopy, onUnlock, busy }) {
  const [openDay, setOpenDay] = useState(null);
  return (
    <Dialog open={!!plan} onOpenChange={(o) => { if (!o) { setOpenDay(null); onClose(); } }}>
      <DialogContent>
        {plan && (
          <>
            <DialogHeader>
              <DialogTitle>{plan.name}</DialogTitle>
              <p className="text-sm font-medium text-muted-foreground">{planSize(plan)}</p>
            </DialogHeader>
            {plan.description && <p className="-mt-1 text-[15px]">{plan.description}</p>}
            {onUnlock && <Button size="lg" onClick={onUnlock}>Get Tribe Pro</Button>}
            {onFollow && (following
              ? <Button variant="secondary" onClick={onStop}>Stop following this plan</Button>
              : <Button size="lg" disabled={!plan.days?.length} onClick={() => onFollow(plan)}>Follow this plan</Button>)}
            {onCopy && <Button size="lg" disabled={busy} onClick={() => onCopy(plan)}>Save to my plans</Button>}
            <div className="space-y-2">
              {(plan.days || []).map((day, i) => (
                <Day key={i} day={day} locked={!!onUnlock} open={openDay === i} onToggle={() => setOpenDay(openDay === i ? null : i)} onStart={onStart && ((d) => onStart(d, plan))} />
              ))}
            </div>
            {onEdit && (
              <div className="grid grid-cols-3 gap-2">
                <Button variant="secondary" size="sm" onClick={() => onEdit(plan)}><Pencil />Edit</Button>
                <Button variant="secondary" size="sm" disabled={busy || plan.is_public} onClick={() => onShare(plan)}><Share2 />{plan.is_public ? "Shared" : "Share"}</Button>
                <Button variant="secondary" size="sm" className="text-primary" onClick={() => onDelete(plan)}><Trash2 />Delete</Button>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
