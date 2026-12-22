import { useState } from "react";
import { format, isSameYear } from "date-fns";
import { ChevronRight, Dumbbell, Pencil, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Section } from "@/components/Screen";
import { countSets, formatMinutes, setText, volumeKg, workingLogs, workoutNote, workoutTitle } from "@/lib/workouts";

const dayOf = (w) => new Date(`${w.date}T12:00:00`);

function details(w) {
  const sets = countSets(w.exercises);
  return [w.duration_minutes > 0 && formatMinutes(w.duration_minutes), sets > 0 && `${sets} sets`].filter(Boolean).join(" · ");
}

function setsText(e) {
  const logs = workingLogs(e);
  if (logs.length) {
    const allToFailure = logs.every((s) => s.failure);
    const sets = logs.map((s) => setText(s) + (s.failure && !allToFailure ? " to failure" : "")).join(", ");
    return allToFailure ? `${sets}, to failure` : sets;
  }
  return `${e.sets} × ${e.reps}${Number(e.weight_lbs) > 0 ? ` at ${e.weight_lbs}` : ""}`;
}

export default function WorkoutHistory({ workouts, onEdit, onDelete, onBrowse }) {
  const [selected, setSelected] = useState(null);

  if (!workouts.length) return (
    <EmptyState icon={Dumbbell} title="No workouts yet" text="Finish your first one and it shows up here.">
      <Button onClick={onBrowse}>Choose a plan</Button>
    </EmptyState>
  );

  const months = [];
  for (const w of workouts) {
    const d = dayOf(w);
    const title = format(d, isSameYear(d, new Date()) ? "MMMM" : "MMMM yyyy");
    if (months[months.length - 1]?.title !== title) months.push({ title, items: [] });
    months[months.length - 1].items.push(w);
  }
  const close = (then) => () => { const w = selected; setSelected(null); then(w); };
  const volume = selected ? Math.round(volumeKg(selected.exercises)) : 0;

  return (
    <>
      {months.map(({ title, items }) => (
        <Section key={title} title={title} className="mt-0 mb-8" action={<span className="text-sm font-medium text-muted-foreground">{items.length} {items.length === 1 ? "workout" : "workouts"}</span>}>
          <Card className="divide-y divide-char/10">
            {items.map((w) => (
              <button key={w.id} onClick={() => setSelected(w)} className="flex w-full items-center gap-4 p-4 text-left active:bg-secondary/60">
                <span className="w-9 flex-shrink-0 text-center">
                  <span className="block font-display text-[26px] leading-none tabular-nums">{format(dayOf(w), "d")}</span>
                  <span className="mt-1 block text-xs font-medium text-muted-foreground">{format(dayOf(w), "EEE")}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-bold">{workoutTitle(w)}</span>
                  <span className="block truncate text-sm text-muted-foreground">{details(w) || "No sets logged"}</span>
                </span>
                <ChevronRight className="h-5 w-5 flex-shrink-0 text-muted-foreground" />
              </button>
            ))}
          </Card>
        </Section>
      ))}

      <Dialog open={!!selected} onOpenChange={(o) => { if (!o) setSelected(null); }}>
        <DialogContent>
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{workoutTitle(selected)}</DialogTitle>
                <p className="text-sm font-medium text-muted-foreground">{[format(dayOf(selected), "EEEE d MMMM"), details(selected)].filter(Boolean).join(" · ")}</p>
              </DialogHeader>
              {selected.exercises?.length > 0 && (
                <ul className="divide-y divide-char/10 rounded-3xl bg-background px-4">
                  {selected.exercises.map((e, i) => (
                    <li key={i} className="py-3">
                      <p className="text-[15px] font-bold">{e.name}</p>
                      <p className="mt-0.5 text-[15px] tabular-nums text-muted-foreground">{setsText(e)}</p>
                      {e.set_logs?.some((s) => s.warmup) && (
                        <p className="text-sm tabular-nums text-muted-foreground">Warm-up: {e.set_logs.filter((s) => s.warmup).map(setText).join(", ")}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {volume > 0 && <p className="text-[15px]"><span className="font-bold tabular-nums">{volume.toLocaleString()} kg</span> lifted in total</p>}
              {workoutNote(selected) && <p className="text-[15px] text-muted-foreground">{workoutNote(selected)}</p>}
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" onClick={close(onEdit)}><Pencil />Edit</Button>
                <Button variant="secondary" className="text-primary" onClick={close(onDelete)}><Trash2 />Delete</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
