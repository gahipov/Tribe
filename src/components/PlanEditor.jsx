// src/components/PlanEditor.jsx
import { useState, useEffect } from "react";
import { X, Plus, Trash2, ChevronDown, Share2 } from "lucide-react";
import { IconButton } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { TRIBE_SETS, usesTribeSets } from "@/lib/workouts";
import { cn } from "@/lib/utils";

const small = "h-11 rounded-xl px-3 text-[15px]";

function ExerciseRow({ ex, onChange, onDelete }) {
  return (
    <div className="border-t border-char/10 py-3">
      <div className="flex items-center gap-1">
        <Input aria-label="Exercise name" value={ex.name} onChange={(e) => onChange({ ...ex, name: e.target.value })} placeholder="Exercise" className={cn(small, "flex-1")} />
        <IconButton label="Remove exercise" className="text-muted-foreground" onClick={onDelete}><X /></IconButton>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {[["warmup", "Warm-up", "0"], ["sets", "Sets", "3"], ["reps", "Reps", "8-10"], ["rest", "Rest", "2min"]].map(([field, label, placeholder]) => (
          <label key={field} className="text-[13px] font-medium text-muted-foreground">
            {label}
            <Input value={ex[field] ?? ""} onChange={(e) => onChange({ ...ex, [field]: e.target.value })} placeholder={placeholder} inputMode={field === "sets" || field === "warmup" ? "numeric" : undefined} className={cn(small, "mt-1 px-2.5 text-foreground")} />
          </label>
        ))}
      </div>
      <button role="switch" aria-checked={!!ex.to_failure} onClick={() => onChange({ ...ex, to_failure: !ex.to_failure })} className="mt-2 flex h-11 w-full items-center justify-between text-[15px] font-medium">
        Take every set to failure
        <span className={cn("flex h-7 w-12 items-center rounded-full p-0.5 transition-colors", ex.to_failure ? "bg-primary" : "bg-char/15")}>
          <span className={cn("h-6 w-6 rounded-full bg-white transition-transform", ex.to_failure && "translate-x-5")} />
        </span>
      </button>
    </div>
  );
}

function DaySection({ day, index, onChange, onDelete }) {
  const [expanded, setExpanded] = useState(true);
  const setExercises = (exercises) => onChange({ ...day, exercises });

  return (
    <div className="rounded-3xl bg-card shadow-card p-4">
      <div className="flex items-center gap-1">
        <button aria-expanded={expanded} onClick={() => setExpanded((e) => !e)} className="flex h-11 flex-1 items-center gap-2 text-left text-base font-bold">
          Day {index + 1}
          <ChevronDown className={cn("h-5 w-5 text-muted-foreground transition-transform", expanded && "rotate-180")} />
        </button>
        <IconButton label={`Delete day ${index + 1}`} className="-mr-2 text-muted-foreground" onClick={onDelete}><Trash2 /></IconButton>
      </div>
      <div className="mb-3 mt-1 grid grid-cols-[6rem_1fr] gap-2">
        <Input aria-label="Day name" value={day.day} onChange={(e) => onChange({ ...day, day: e.target.value })} placeholder="Day 1" className={small} />
        <Input aria-label="What the day trains" value={day.focus} onChange={(e) => onChange({ ...day, focus: e.target.value })} placeholder="Upper: V-taper" className={small} />
      </div>
      {expanded && (
        <>
          {day.exercises.map((ex, i) => (
            <ExerciseRow
              key={i}
              ex={ex}
              onChange={(updated) => setExercises(day.exercises.map((e, j) => (j === i ? updated : e)))}
              onDelete={() => setExercises(day.exercises.filter((_, j) => j !== i))}
            />
          ))}
          <Button variant="secondary" size="sm" className="mt-1 w-full" onClick={() => setExercises([...day.exercises, { name: "", ...TRIBE_SETS, reps: "", rest: "", notes: "" }])}><Plus />Add exercise</Button>
        </>
      )}
    </div>
  );
}

export default function PlanEditor({ open, onClose, editPlan = null }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState(editPlan?.name || "");
  const [description, setDescription] = useState(editPlan?.description || "");
  const [days, setDays] = useState(editPlan?.days || []);

  useEffect(() => {
    setName(editPlan?.name || "");
    setDescription(editPlan?.description || "");
    setDays(editPlan?.days || []);
  }, [editPlan, open]);

  const addDay = () =>
    setDays((d) => [
      ...d,
      {
        day: `Day ${d.length + 1}`,
        focus: "",
        exercises: [],
      },
    ]);

  const updateDay = (i, day) => setDays((d) => d.map((x, j) => (j === i ? day : x)));
  const allExercises = days.flatMap((d) => d.exercises || []);
  const applyTribeSets = () => setDays((all) => all.map((d) => ({ ...d, exercises: d.exercises.map((e) => ({ ...e, ...TRIBE_SETS })) })));
  const deleteDay = (i) => setDays((d) => d.filter((_, j) => j !== i));

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Not authenticated");
      const payload = { user_id: user.id, name, description, days, is_public: false };
      if (editPlan) {
        const { error } = await supabase
          .from("workout_plans")
          .update(payload)
          .eq("id", editPlan.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("workout_plans").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workout_plans"] });
      toast.success(editPlan ? "Plan updated" : "Plan saved");
      onClose();
    },
    onError: () => toast.error("Couldn't save that plan. Try again."),
  });

  const shareMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Not authenticated");
      if (editPlan) {
        await supabase.from("workout_plans").update({ is_public: true }).eq("id", editPlan.id);
      } else {
        await supabase.from("workout_plans").insert({
          user_id: user.id,
          name,
          description,
          days,
          is_public: true,
        });
      }
      const { error } = await supabase.from("posts").insert({
        post_type: "workout_plan",
        plan_data: { name, description, days },
        content: name + (description ? ": " + description : ""),
        user_id: user.id,
        author_name: user.full_name || "Tribe member",
        author_image: user.profile_image || "",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workout_plans"] });
      queryClient.invalidateQueries({ queryKey: ["posts"] });
      toast.success("Plan shared with the tribe");
      onClose();
    },
    onError: () => toast.error("Couldn't share that plan. Try again."),
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-background" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <div className="mx-auto flex w-full max-w-lg flex-shrink-0 items-center justify-between gap-2 px-3 py-2">
        <IconButton label="Close" onClick={onClose}><X /></IconButton>
        <h1 className="font-title text-[21px] leading-none">{editPlan ? "Edit plan" : "New plan"}</h1>
        <Button size="sm" onClick={() => saveMutation.mutate()} disabled={!name.trim() || saveMutation.isPending}>Save</Button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-lg space-y-3 px-5 pt-3" style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom))" }}>
          <div className="space-y-4 rounded-3xl bg-card shadow-card p-4">
            <div>
              <Label htmlFor="plan-name">Plan name</Label>
              <Input id="plan-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Upper and lower, 4 days" />
            </div>
            <div>
              <Label htmlFor="plan-about">What is it about? (optional)</Label>
              <Textarea id="plan-about" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="min-h-[72px]" />
            </div>
          </div>
          {allExercises.some((e) => !usesTribeSets(e)) && (
            <div className="rounded-3xl bg-sun p-4 text-char">
              <p className="text-base font-bold">Train it the Tribe way</p>
              <p className="mt-0.5 text-[15px]">One warm-up, then two sets to complete failure, on every exercise in this plan.</p>
              <Button size="sm" className="mt-3 w-full bg-char text-bone" onClick={applyTribeSets}>Change every exercise</Button>
            </div>
          )}
          {days.map((day, i) => (
            <DaySection key={i} day={day} index={i} onChange={(d) => updateDay(i, d)} onDelete={() => deleteDay(i)} />
          ))}
          <button onClick={addDay} className="flex h-14 w-full items-center justify-center gap-2 rounded-3xl border-[1.5px] border-dashed border-char/20 text-[15px] font-semibold active:bg-card">
            <Plus className="h-5 w-5 text-primary" />Add a day
          </button>
          <Button variant="ghost" className="w-full" onClick={() => shareMutation.mutate()} disabled={!name.trim() || shareMutation.isPending}><Share2 />Save and share with the tribe</Button>
        </div>
      </div>
    </div>
  );
}
