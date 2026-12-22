import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Plus, Loader2, UtensilsCrossed, TrendingUp, Calendar } from "lucide-react";
import MealCard from "../components/MealCard";
import LogMealDialog from "../components/LogMealDialog";
import NutritionHistory from "../components/NutritionHistory";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { PageTitle } from "@/components/TribeLogo";
import { cn } from "@/lib/utils";
import { DEFAULT_PROTEIN_GOAL, isRealFood, localDate, sumProtein } from "@/lib/nutrition";

const TABS = [
  { id: "today", label: "Today", icon: Calendar },
  { id: "history", label: "Trends", icon: TrendingUp },
];

function ProteinRing({ value, goal }) {
  const r = 52;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(1, value / goal);
  return (
    <div className="relative h-36 w-36 flex-shrink-0">
      <svg className="absolute inset-0 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="hsl(var(--secondary))" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke="hsl(var(--primary))" strokeWidth="10"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - pct)}
          strokeLinecap={pct > 0 ? "round" : "butt"} className="transition-all duration-700" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-heading font-bold tabular-nums">{value}g</span>
        <span className="text-[11px] text-muted-foreground">of {goal}g protein</span>
      </div>
    </div>
  );
}

export default function Nutrition() {
  const [tab, setTab] = useState("today");
  const [formOpen, setFormOpen] = useState(false);
  const [editMeal, setEditMeal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const { data: meals = [], isLoading } = useQuery({
    queryKey: ["meals"],
    queryFn: async () => {
      const { data } = await supabase.from("meals").select("*").eq("user_id", user.id).order("date", { ascending: false }).limit(200);
      return data || [];
    },
    enabled: !!user,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from("meals").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["meals"] }); toast.success("Meal deleted"); setDeleteTarget(null); },
    onError: () => toast.error("Couldn't delete that meal"),
  });

  const today = localDate();
  const todayMeals = meals.filter(m => m.date === today);
  const protein = sumProtein(todayMeals);
  const goal = user?.protein_goal || DEFAULT_PROTEIN_GOAL;
  const left = goal - protein;
  const rated = todayMeals.filter(m => isRealFood(m) !== null);
  const real = rated.filter(m => isRealFood(m)).length;

  const openLog = (meal = null) => { setEditMeal(meal); setFormOpen(true); };

  return (
    <div className="max-w-lg mx-auto">
      <div className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl px-4 py-4 border-b border-border">
        <div className="flex items-center justify-between mb-3">
          <PageTitle>Nutrition</PageTitle>
          <Button size="sm" onClick={() => openLog()} className="rounded-full font-heading"><Plus className="h-4 w-4 mr-1" /> Log</Button>
        </div>
        <div className="flex gap-1 bg-secondary rounded-xl p-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setTab(id)}
              className={cn("flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-sm font-heading font-medium transition-colors",
                tab === id ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
              <Icon className="h-3.5 w-3.5" />{label}
            </button>
          ))}
        </div>
      </div>

      {tab === "today" && (
        <>
          <div className="mx-4 mt-4 bg-card rounded-2xl border border-border p-5 flex items-center gap-5">
            <ProteinRing value={protein} goal={goal} />
            <div className="min-w-0 space-y-4">
              <div>
                <p className="font-heading font-bold text-lg leading-tight">{left > 0 ? `${left}g to go` : "Protein done"}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{left > 0 ? "Build your next meal around it." : "You hit your target today."}</p>
              </div>
              <div>
                <p className="font-heading font-bold text-lg leading-tight">{rated.length ? `${real} of ${rated.length}` : "0"}</p>
                <p className="text-xs text-muted-foreground mt-0.5">real food meals</p>
              </div>
            </div>
          </div>
          <div className="p-4 space-y-3">
            {isLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
            ) : todayMeals.length === 0 ? (
              <div className="text-center py-14">
                <UtensilsCrossed className="h-10 w-10 text-primary/50 mx-auto mb-4" />
                <h3 className="font-heading font-semibold text-lg">Nothing logged today</h3>
                <p className="text-sm text-muted-foreground mt-1">No calorie counting. Just protein and real food.</p>
                <Button onClick={() => openLog()} className="mt-4 rounded-full font-heading" size="sm"><Plus className="h-4 w-4 mr-1" />Log your first meal</Button>
              </div>
            ) : todayMeals.map(m => <MealCard key={m.id} meal={m} onEdit={openLog} onDelete={setDeleteTarget} />)}
          </div>
        </>
      )}

      {tab === "history" && (
        <div className="p-4">
          {meals.length === 0 ? (
            <div className="text-center py-20"><TrendingUp className="h-10 w-10 text-primary/50 mx-auto mb-3" /><p className="text-sm text-muted-foreground">Log meals to see your trends</p></div>
          ) : <NutritionHistory meals={meals} proteinGoal={goal} />}
        </div>
      )}

      <LogMealDialog open={formOpen} onOpenChange={setFormOpen} editMeal={editMeal} />
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-heading">Delete meal?</AlertDialogTitle>
            <AlertDialogDescription>This action can't be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteMutation.mutate(deleteTarget.id)} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
