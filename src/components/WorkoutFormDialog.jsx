import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { IconButton } from "@/components/Screen";
import { Label } from "@/components/ui/label";
import { Plus, X, Loader2 } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { workoutNote, withWorkoutNote } from "@/lib/workouts";
import { localDate } from "@/lib/nutrition";

const workoutTypes = ["strength", "cardio", "hiit", "yoga", "crossfit", "calisthenics", "other"];

export default function WorkoutFormDialog({ open, onOpenChange, editWorkout }) {
  const [date, setDate] = useState("");
  const [workoutType, setWorkoutType] = useState("strength");
  const [duration, setDuration] = useState("");
  const [notes, setNotes] = useState("");
  const [exercises, setExercises] = useState([{ name: "", sets: "", reps: "", weight_kg: "" }]);
  const queryClient = useQueryClient();
  const { user } = useAuth();

  useEffect(() => {
    if (editWorkout) {
      setDate(editWorkout.date || ""); setWorkoutType(editWorkout.workout_type || "strength");
      setDuration(editWorkout.duration_minutes?.toString() || ""); setNotes(workoutNote(editWorkout));
      setExercises(editWorkout.exercises?.length ? editWorkout.exercises.map(e => ({ name: e.name||"", sets: e.sets?.toString()||"", reps: e.reps?.toString()||"", weight_kg: e.weight_lbs?.toString()||"", original: e })) : [{ name: "", sets: "", reps: "", weight_kg: "" }]);
    } else {
      setDate(localDate()); setWorkoutType("strength"); setDuration(""); setNotes(""); setExercises([{ name: "", sets: "", reps: "", weight_kg: "" }]);
    }
  }, [editWorkout, open]);

  const mutation = useMutation({
    mutationFn: async (data) => {
      if (editWorkout) {
        const { error } = await supabase.from('workouts').update(data).eq('id', editWorkout.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('workouts').insert({ ...data, user_id: user.id });
        if (error) throw error;
      }
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["workouts"] }); toast.success(editWorkout ? "Workout updated" : "Workout logged"); onOpenChange(false); },
    onError: () => toast.error("Couldn't save your workout. Try again."),
  });

  const handleSubmit = () => {
    const exList = exercises.filter(e => e.name.trim()).map(({ original, ...e }) => {
      const row = { name: e.name.trim(), sets: parseInt(e.sets) || 0, reps: parseInt(e.reps) || 0, weight_lbs: parseFloat(e.weight_kg) || 0 };
      // Keep the set-by-set log from a live workout, unless its numbers were changed here
      const untouched = original?.set_logs && ["sets", "reps", "weight_lbs"].every(k => (Number(original[k]) || 0) === row[k]);
      return untouched ? { ...row, set_logs: original.set_logs } : row;
    });
    mutation.mutate({ date, workout_type: workoutType, duration_minutes: parseInt(duration) || 0, notes: withWorkoutNote(editWorkout, notes), exercises: exList });
  };

  const updateExercise = (i, field, value) => { setExercises(exercises.map((e, j) => (j === i ? { ...e, [field]: value } : e))); };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{editWorkout ? "Edit workout" : "Log a workout"}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0"><Label htmlFor="w-date">Date</Label><Input id="w-date" type="date" value={date} onChange={e => setDate(e.target.value)} /></div>
          <div><Label htmlFor="w-min">Minutes</Label><Input id="w-min" type="number" inputMode="numeric" value={duration} onChange={e => setDuration(e.target.value)} placeholder="45" /></div>
        </div>
        <div>
          <Label htmlFor="w-type">Type</Label>
          <Select value={workoutType} onValueChange={setWorkoutType}>
            <SelectTrigger id="w-type" className="capitalize"><SelectValue /></SelectTrigger>
            <SelectContent>{workoutTypes.map(t => <SelectItem key={t} value={t} className="h-11 text-base capitalize">{t}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Exercises</p>
          <div className="space-y-2">
            {exercises.map((ex, i) => (
              <div key={i} className="rounded-3xl bg-background p-3">
                <div className="flex items-center gap-1">
                  <Input aria-label="Exercise" placeholder="Exercise" value={ex.name} onChange={e => updateExercise(i, "name", e.target.value)} className="h-11 flex-1 rounded-xl bg-card px-3" />
                  {exercises.length > 1 && <IconButton label="Remove exercise" className="text-muted-foreground" onClick={() => setExercises(exercises.filter((_, j) => j !== i))}><X /></IconButton>}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {[["sets", "Sets"], ["reps", "Reps"], ["weight_kg", "kg"]].map(([field, label]) => (
                    <label key={field} className="text-[13px] font-medium text-muted-foreground">
                      {label}
                      <Input type="number" inputMode="decimal" value={ex[field]} onChange={e => updateExercise(i, field, e.target.value)} placeholder="0" className="mt-1 h-11 rounded-xl bg-card px-3 text-foreground" />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <Button variant="ghost" size="sm" className="mt-2 text-primary" onClick={() => setExercises([...exercises, { name: "", sets: "", reps: "", weight_kg: "" }])}><Plus />Add exercise</Button>
        </div>
        <div><Label htmlFor="w-notes">Notes (optional)</Label><Textarea id="w-notes" value={notes} onChange={e => setNotes(e.target.value)} /></div>
        <Button size="lg" onClick={handleSubmit} disabled={mutation.isPending || !date}>{mutation.isPending && <Loader2 className="animate-spin" />}{editWorkout ? "Save changes" : "Log workout"}</Button>
      </DialogContent>
    </Dialog>
  );
}
