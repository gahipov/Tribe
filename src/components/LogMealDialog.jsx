import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, X } from "lucide-react";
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

export default function LogMealDialog({ open, onOpenChange, editMeal }) {
  const [form, setForm] = useState(blankMeal);
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const set = (updates) => setForm(f => ({ ...f, ...updates }));

  useEffect(() => {
    if (!open) return;
    setForm(editMeal ? {
      date: editMeal.date || localDate(),
      mealType: editMeal.meal_type || "lunch",
      name: editMeal.name || "",
      protein: editMeal.protein_g?.toString() || "",
      real: isRealFood(editMeal),
      notes: notesText(editMeal),
    } : blankMeal());
  }, [editMeal, open]);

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
      toast.success(editMeal ? "Meal updated!" : "Meal logged!");
      onOpenChange(false);
    },
    onError: () => toast.error("Couldn't save your meal. Try again."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card border-border max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle className="font-heading">{editMeal ? "Edit meal" : "Log a meal"}</DialogTitle></DialogHeader>
        <div className="space-y-4 pt-2">
          <div>
            <p className="text-xs text-muted-foreground mb-2">Tap what you ate</p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_FOODS.map(f => (
                <button key={f.name} onClick={() => addFood(f.name, f.protein)}
                  className="text-left bg-secondary border border-border rounded-xl px-3 py-1.5 active:border-primary transition-colors">
                  <span className="block text-xs font-heading font-semibold">{f.name}</span>
                  <span className="block text-[10px] text-muted-foreground">{f.portion} · {f.protein}g</span>
                </button>
              ))}
            </div>
          </div>

          {savedMeals.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground mb-2">Your saved meals</p>
              <div className="flex flex-wrap gap-1.5">
                {savedMeals.map(m => (
                  <span key={m.id} className="flex items-center bg-secondary border border-border rounded-xl max-w-full">
                    <button onClick={() => addFood(m.name, Number(m.protein_g) || 0)} className="text-left pl-3 py-1.5 min-w-0">
                      <span className="block text-xs font-heading font-semibold truncate">{m.name}</span>
                      <span className="block text-[10px] text-muted-foreground">{Math.round(m.protein_g || 0)}g</span>
                    </button>
                    <button onClick={() => deleteSaved(m.id)} aria-label={`Remove ${m.name}`} className="p-2.5 text-muted-foreground"><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-[1fr_6rem] gap-3">
            <div>
              <Label htmlFor="meal-name" className="text-xs text-muted-foreground mb-1.5 block">Meal</Label>
              <Input id="meal-name" value={form.name} onChange={e => set({ name: e.target.value })} placeholder="Steak and eggs" className="bg-secondary border-border" />
            </div>
            <div>
              <Label htmlFor="meal-protein" className="text-xs text-muted-foreground mb-1.5 block">Protein (g)</Label>
              <Input id="meal-protein" type="number" inputMode="numeric" value={form.protein} onChange={e => set({ protein: e.target.value })} placeholder="0" className="bg-secondary border-border" />
            </div>
          </div>

          <div>
            <p className="text-xs text-muted-foreground mb-1.5">Was it real food?</p>
            <div className="flex gap-2">
              {[{ value: true, label: "Real food" }, { value: false, label: "Processed" }].map(({ value, label }) => (
                <button key={label} onClick={() => set({ real: value })} aria-pressed={form.real === value}
                  className={cn("flex-1 py-2.5 rounded-xl text-sm font-heading font-semibold border-2 transition-colors",
                    form.real === value ? "border-primary bg-primary/10 text-primary" : "border-border bg-secondary text-muted-foreground")}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-1 bg-secondary rounded-xl p-1">
            {MEAL_TYPES.map(t => (
              <button key={t} onClick={() => set({ mealType: t })} aria-pressed={form.mealType === t}
                className={cn("flex-1 py-1.5 rounded-lg text-xs font-heading font-medium capitalize transition-colors",
                  form.mealType === t ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
                {t}
              </button>
            ))}
          </div>

          <div>
            <Label htmlFor="meal-date" className="text-xs text-muted-foreground mb-1.5 block">Date</Label>
            <Input id="meal-date" type="date" value={form.date} onChange={e => set({ date: e.target.value })} className="bg-secondary border-border" />
          </div>
          <Textarea placeholder="Notes (optional)" value={form.notes} onChange={e => set({ notes: e.target.value })} className="bg-secondary border-border resize-none" />

          <Button onClick={() => mutation.mutate()} disabled={mutation.isPending || !form.name.trim() || !form.date} className="w-full font-heading font-semibold">
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}{editMeal ? "Update meal" : "Log meal"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
