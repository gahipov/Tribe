import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Beef, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useMeals } from "@/hooks/useTribeData";
import { DEFAULT_PROTEIN_GOAL, QUICK_FOODS, isRealFood, localDate, sumProtein } from "@/lib/nutrition";
import { Button } from "@/components/ui/button";
import { Card, Confirm, EmptyState, Loading, Screen, ScreenHeader, Section, Segments } from "@/components/Screen";
import MealRow from "@/components/MealRow";
import LogMealDialog from "@/components/LogMealDialog";
import NutritionHistory from "@/components/NutritionHistory";

const TABS = [{ id: "today", label: "Today" }, { id: "history", label: "Trends" }];

// Half a sun's path: it climbs over the horizon as protein comes in
function ProteinArc({ value, goal }) {
  const share = Math.min(1, value / goal);
  const length = Math.PI * 120;
  const angle = Math.PI * (1 - share);
  return (
    <div className="relative mx-auto max-w-[300px]">
      <svg viewBox="0 0 280 156" role="img" aria-label={`${value} of ${goal} grams of protein`} className="block w-full">
        <path d="M20 140a120 120 0 0 1 240 0" fill="none" stroke="#fff" strokeOpacity="0.14" strokeWidth="16" strokeLinecap="round" />
        {share > 0 && <path d="M20 140a120 120 0 0 1 240 0" fill="none" stroke="#ffd23f" strokeWidth="16" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - share)} className="transition-all duration-700" />}
        <circle cx={140 + 120 * Math.cos(angle)} cy={140 - 120 * Math.sin(angle)} r="14" fill="#ffd23f" stroke="#7a2a1e" strokeWidth="4" className="transition-all duration-700" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <p className="font-display text-[64px] leading-none tabular-nums">{value}</p>
        <p className="mt-1.5 text-[15px] font-medium text-bone/80">of {goal} g protein</p>
      </div>
    </div>
  );
}

export default function Nutrition() {
  const [tab, setTab] = useState("today");
  const [sheet, setSheet] = useState({ open: false }); // { open, meal, food }
  const [deleteTarget, setDeleteTarget] = useState(null);
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: meals = [], isLoading } = useMeals();

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from("meals").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["meals"] }); toast.success("Meal deleted"); },
    onError: () => toast.error("Couldn't delete that meal. Try again."),
    onSettled: () => setDeleteTarget(null),
  });

  const todayMeals = meals.filter((m) => m.date === localDate());
  const protein = sumProtein(todayMeals);
  const goal = user?.protein_goal || DEFAULT_PROTEIN_GOAL;
  const left = goal - protein;
  const rated = todayMeals.filter((m) => isRealFood(m) !== null);
  const real = rated.filter(isRealFood).length;
  const log = (options = {}) => setSheet({ open: true, ...options });

  return (
    <Screen>
      <ScreenHeader title="Eat"><Button size="sm" onClick={() => log()}><Plus />Log meal</Button></ScreenHeader>
      <Segments items={TABS} value={tab} onChange={setTab} />

      {tab === "today" && (
        <>
          <div className="rounded-[28px] bg-embers px-5 pb-5 pt-6 text-bone">
            <ProteinArc value={protein} goal={goal} />
            <div className="mt-6 grid grid-cols-2 divide-x divide-white/15 border-t border-white/15 pt-4 text-center">
              <div>
                <p className="text-xl font-bold tabular-nums">{left > 0 ? `${left} g to go` : "Target hit"}</p>
                <p className="text-sm text-bone/75">{left > 0 ? "Eat more protein" : "Nice work"}</p>
              </div>
              <div>
                <p className="text-xl font-bold tabular-nums">{rated.length ? `${real} of ${rated.length}` : "None yet"}</p>
                <p className="text-sm text-bone/75">real food meals</p>
              </div>
            </div>
          </div>

          <Section title="Quick add">
            <div className="-mx-5 flex snap-x gap-2 overflow-x-auto px-5">
              {QUICK_FOODS.map((f) => (
                <button key={f.name} onClick={() => log({ food: f })} className="flex-shrink-0 snap-start scroll-ml-5 rounded-2xl bg-card px-4 py-3 text-left transition active:scale-95">
                  <span className="block text-[15px] font-bold">{f.name}</span>
                  <span className="block text-[13px] tabular-nums text-muted-foreground">{f.portion} · {f.protein} g</span>
                </button>
              ))}
            </div>
          </Section>

          <Section title="Today's meals">
            {isLoading ? <Loading /> : todayMeals.length === 0 ? (
              <EmptyState icon={Beef} title="Nothing logged today" text="No calorie counting. Just protein and real food.">
                <Button onClick={() => log()}><Plus />Log your first meal</Button>
              </EmptyState>
            ) : (
              <Card className="divide-y divide-char/10">
                {todayMeals.map((m) => <MealRow key={m.id} meal={m} onOpen={() => log({ meal: m })} />)}
              </Card>
            )}
          </Section>
        </>
      )}

      {tab === "history" && (isLoading ? <Loading /> : <NutritionHistory meals={meals} proteinGoal={goal} />)}

      <LogMealDialog
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        editMeal={sheet.meal}
        startWith={sheet.food}
        onDelete={(meal) => { setSheet((s) => ({ ...s, open: false })); setDeleteTarget(meal); }}
      />
      <Confirm open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete this meal?" text="You can't undo this." onConfirm={() => deleteMutation.mutate(deleteTarget.id)} />
    </Screen>
  );
}
