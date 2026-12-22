import { useState } from "react";
import { subDays } from "date-fns";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { localDate } from "@/lib/nutrition";
import { buildWorkoutNotes, formatMinutes, isMovement, thisWeeksMovement, workoutTitle } from "@/lib/workouts";
import { celebrate, tap } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Section, Segments } from "@/components/Screen";

const ACTIVITIES = ["Walking", "Surfing", "Hiking", "Running", "Skating", "Cycling", "Swimming", "Martial arts", "Basketball", "Yoga"];
const PRESETS = [20, 30, 45, 60, 90, 120];
const DAYS = [{ id: "today", label: "Today" }, { id: "yesterday", label: "Yesterday" }];

function LogMovement({ activity, onClose }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [minutes, setMinutes] = useState(45);
  const [when, setWhen] = useState("today");
  const change = (by) => { tap(); setMinutes((m) => Math.min(600, Math.max(5, m + by))); };

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("workouts").insert({
        user_id: user.id,
        date: localDate(when === "today" ? new Date() : subDays(new Date(), 1)),
        workout_type: "cardio",
        duration_minutes: minutes,
        notes: buildWorkoutNotes(activity, []),
        exercises: [],
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workouts"] });
      celebrate();
      toast.success(`${activity} logged`);
      onClose();
    },
    onError: () => toast.error("Couldn't save that. Try again."),
  });

  return (
    <>
      <DialogHeader><DialogTitle>{activity}</DialogTitle></DialogHeader>
      <Segments items={DAYS} value={when} onChange={setWhen} className="mb-0" />
      <div className="flex items-center justify-between rounded-3xl bg-background p-4">
        <button aria-label="5 minutes less" onClick={() => change(-5)} className="flex h-14 w-14 items-center justify-center rounded-2xl bg-card transition active:scale-95"><Minus className="h-5 w-5" /></button>
        <p className="text-center" aria-live="polite">
          <span className="block font-title text-[46px] leading-none tabular-nums">{minutes}</span>
          <span className="mt-1 block text-sm font-medium text-muted-foreground">minutes</span>
        </p>
        <button aria-label="5 minutes more" onClick={() => change(5)} className="flex h-14 w-14 items-center justify-center rounded-2xl bg-card transition active:scale-95"><Plus className="h-5 w-5" /></button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {PRESETS.map((m) => (
          <button key={m} aria-pressed={m === minutes} onClick={() => { tap(); setMinutes(m); }} className={cn("h-12 rounded-full text-[15px] font-semibold transition active:scale-95", m === minutes ? "bg-sun text-char" : "bg-secondary")}>
            {formatMinutes(m)}
          </button>
        ))}
      </div>
      <Button size="lg" disabled={save.isPending} onClick={() => save.mutate()}>Log {formatMinutes(minutes)}</Button>
    </>
  );
}

// Surfing, walking and everything else you do for fun. Saved with the workouts, but
// kept apart from training days.
export default function MoveCard({ workouts }) {
  const { user } = useAuth();
  const [activity, setActivity] = useState(null);
  const liked = user?.fitness_interests || [];
  const activities = [...ACTIVITIES].sort((a, b) => liked.includes(b) - liked.includes(a));
  const total = thisWeeksMovement(workouts);
  const today = workouts.filter((w) => isMovement(w) && w.date === localDate());

  return (
    <Section title="Log an activity" action={total > 0 && <span className="text-sm font-medium tabular-nums text-muted-foreground">{formatMinutes(total)} this week</span>}>
      {today.length > 0 && (
        <ul className="mb-3 divide-y divide-char/10 rounded-3xl bg-card shadow-card px-4">
          {today.map((w) => (
            <li key={w.id} className="flex justify-between gap-3 py-3.5 text-[15px]"><span className="truncate font-bold">{workoutTitle(w)}</span><span className="flex-shrink-0 font-semibold tabular-nums">{formatMinutes(w.duration_minutes)}</span></li>
          ))}
        </ul>
      )}
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5">
        {activities.map((a) => (
          <button key={a} onClick={() => setActivity(a)} className="flex h-12 flex-shrink-0 items-center gap-1.5 rounded-full bg-card pl-3.5 pr-5 text-[15px] font-semibold transition active:scale-95">
            <Plus className="h-4 w-4 text-primary" strokeWidth={3} />{a}
          </button>
        ))}
      </div>
      <Dialog open={!!activity} onOpenChange={(o) => { if (!o) setActivity(null); }}>
        <DialogContent>{activity && <LogMovement activity={activity} onClose={() => setActivity(null)} />}</DialogContent>
      </Dialog>
    </Section>
  );
}
