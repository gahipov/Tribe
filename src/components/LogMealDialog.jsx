import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Bookmark, Loader2, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { QUICK_FOODS, isRealFood, localDate, notesText, withRealFood } from "@/lib/nutrition";

const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"];

function mealTypeNow() {
  const h = new Date().getHours();
  if (h < 11) return "breakfast";
  if (h < 17) return "lunch";
  return "dinner";
}

const blankMeal = () => ({ date: localDate(), mealType: mealTypeNow(), name: "", protein: "", real: true, notes: "" });

export default function LogMealDialog({ open, onOpenChange, editMeal, startWith, onDelete }) {
  const [form, setForm] = useState(blankMeal);
  const [more, setMore] = useState(false);
  const [saved, setSaved] = useState(false);
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const set = (updates) => setForm(f => ({ ...f, ...updates }));

  useEffect(() => {
    if (!open) return;
    setSaved(false);
    setForm(editMeal ? {
      date: editMeal.date || localDate(),
      mealType: editMeal.meal_type || "lunch",
      name: editMeal.name || "",
      protein: editMeal.protein_g?.toString() || "",
      real: isRealFood(editMeal),
      notes: notesText(editMeal),
    } : { ...blankMeal(), ...(startWith && { name: startWith.name, protein: String(startWith.protein) }) });
    setMore(!!editMeal);
  }, [editMeal, startWith, open]);

  const { data: savedMeals = [] } = useQuery({
    queryKey: ["saved_meals"],
    queryFn: async () => {
      const { data } = await supabase.from("saved_meals").select("*").eq("user_id", user.id).order("created_at", { ascending: false });
      return data || [];
    },
    enabled: !!user && open,
  });

  const deleteSaved = async (id) => {
    const { error } = await supabase.from("saved_meals").delete().eq("id", id);
    if (error) toast.error("Couldn't remove that meal");
    queryClient.invalidateQueries({ queryKey: ["saved_meals"] });
  };

  const saveForLater = async () => {
    setSaved(true);
    const { error } = await supabase.from("saved_meals").insert({
      user_id: user.id, name: form.name.trim(), protein_g: Math.round(parseFloat(form.protein) || 0),
      calories: 0, carbs_g: 0, fat_g: 0, serving_size: "1 serving",
    });
    if (error) { setSaved(false); toast.error("Couldn't save that meal. Try again."); return; }
    queryClient.invalidateQueries({ queryKey: ["saved_meals"] });
    toast.success("Saved. Find it here next time.");
  };

  // Tapping several foods builds up one meal
  const addFood = (name, protein) => setForm(f => ({
    ...f,
    name: f.name.trim() ? `${f.name.trim()}, ${name.toLowerCase()}` : name,
    protein: String(Math.round((parseFloat(f.protein) || 0) + protein)),
  }));

  const mutation = useMutation({
    mutationFn: async () => {
      const meal = {
        date: form.date,
        meal_type: form.mealType,
        name: form.name.trim(),
        protein_g: Math.round(parseFloat(form.protein) || 0),
        notes: withRealFood(form.notes, form.real),
      };
      const { error } = editMeal
        ? await supabase.from("meals").update(meal).eq("id", editMeal.id)
        : await supabase.from("meals").insert({ ...meal, calories: 0, carbs_g: 0, fat_g: 0, user_id: user.id });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meals"] });
      toast.success(editMeal ? "Meal updated" : "Meal logged");
      onOpenChange(false);
    },
    onError: () => toast.error("Couldn't save your meal. Try again."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{editMeal ? "Edit meal" : "Log a meal"}</DialogTitle></DialogHeader>

        <div>
          <p className="mb-2 text-sm font-semibold">Tap what you ate</p>
          <div className="flex flex-wrap gap-2">
            {QUICK_FOODS.map(f => (
              <button key={f.name} onClick={() => addFood(f.name, f.protein)} className="flex h-11 items-center gap-1.5 rounded-full bg-secondary px-4 text-[15px] font-semibold transition active:scale-95 active:bg-sun">
                {f.name}<span className="text-[13px] font-medium tabular-nums text-muted-foreground">{f.protein} g</span>
              </button>
            ))}
          </div>
        </div>

        {savedMeals.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-semibold">Your saved meals</p>
            <div className="flex flex-wrap gap-2">
              {savedMeals.map(m => (
                <span key={m.id} className="flex h-11 max-w-full items-center rounded-full bg-secondary">
                  <button onClick={() => addFood(m.name, Number(m.protein_g) || 0)} className="flex min-w-0 items-center gap-1.5 pl-4 text-[15px] font-semibold">
                    <span className="truncate">{m.name}</span><span className="flex-shrink-0 text-[13px] font-medium text-muted-foreground">{Math.round(m.protein_g || 0)} g</span>
                  </button>
                  <button onClick={() => deleteSaved(m.id)} aria-label={`Remove ${m.name}`} className="flex h-11 w-10 flex-shrink-0 items-center justify-center text-muted-foreground"><X className="h-4 w-4" /></button>
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-[1fr_6.5rem] gap-3">
          <div>
            <Label htmlFor="meal-name">Meal</Label>
            <Input id="meal-name" value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Steak and eggs" />
          </div>
          <div>
            <Label htmlFor="meal-protein">Protein (g)</Label>
            <Input id="meal-protein" type="number" inputMode="numeric" value={form.protein} onChange={e => set({ protein: e.target.value })} placeholder="0" />
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold">Was it real food?</p>
          <div className="grid grid-cols-2 gap-2">
            {[{ value: true, label: "Real food", on: "bg-leaf text-bone" }, { value: false, label: "Processed", on: "bg-char text-bone" }].map(({ value, label, on }) => (
              <button key={label} onClick={() => set({ real: value })} aria-pressed={form.real === value}
                className={cn("h-12 rounded-2xl text-[15px] font-semibold transition active:scale-[0.97]", form.real === value ? on : "bg-secondary text-muted-foreground")}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {more ? (
          <>
            <div className="grid grid-cols-4 gap-1 rounded-full bg-secondary p-1">
              {MEAL_TYPES.map(t => (
                <button key={t} onClick={() => set({ mealType: t })} aria-pressed={form.mealType === t}
                  className={cn("h-10 rounded-full text-sm font-semibold capitalize transition-colors", form.mealType === t ? "bg-char text-bone" : "text-muted-foreground")}>
                  {t}
                </button>
              ))}
            </div>
            <div>
              <Label htmlFor="meal-date">Date</Label>
              <Input id="meal-date" type="date" value={form.date} onChange={e => set({ date: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="meal-notes">Notes (optional)</Label>
              <Textarea id="meal-notes" value={form.notes} onChange={e => set({ notes: e.target.value })} />
            </div>
          </>
        ) : (
          <button onClick={() => setMore(true)} className="-my-2 h-10 self-start text-sm font-semibold text-primary">
            <span className="capitalize">{form.mealType}</span>, today. Change
          </button>
        )}

        <Button size="lg" onClick={() => mutation.mutate()} disabled={mutation.isPending || !form.name.trim() || !form.date}>
          {mutation.isPending && <Loader2 className="animate-spin" />}{editMeal ? "Save changes" : "Log meal"}
        </Button>
        {editMeal && (
          <div className="-mt-2 grid grid-cols-2 gap-3">
            <Button variant="secondary" size="sm" disabled={saved || !form.name.trim()} onClick={saveForLater}><Bookmark />{saved ? "Saved" : "Save for later"}</Button>
            <Button variant="secondary" size="sm" className="text-primary" onClick={() => onDelete(editMeal)}><Trash2 />Delete</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
